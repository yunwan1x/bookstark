package models

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

// Only data from this projection may cross the offline boundary. Evaluate it
// again at write time: a note may since have been shared, encrypted or deleted.
const offlineEligible = `b.blog_type='note' AND b.editor_type='markdown' AND b.visibility=0
    AND b.password='' AND substr(COALESCE(b.blog_content,''),1,7)<>'ENC:v1:'
    AND NOT EXISTS (SELECT 1 FROM md_shares s WHERE s.share_type='blog' AND s.target_id=b.blog_id)`

// The change index contains no content. Each (owner, note) has at most ONE row;
// changing the sequence number makes even same-second edits visible, including
// writes from the original online editors, imports, sharing and trash restore.
// A deleted/ineligible row remains a tombstone for clients offline indefinitely.
func initOfflineNotes() error {
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	const touch = ` ON CONFLICT(member_id,blog_id) DO UPDATE SET seq=excluded.seq;`
	const oldNote = `INSERT INTO md_offline_note_changes(member_id,blog_id) VALUES(OLD.member_id,OLD.blog_id)` + touch
	const newNote = `INSERT INTO md_offline_note_changes(member_id,blog_id) VALUES(NEW.member_id,NEW.blog_id)` + touch
	const byShare = `INSERT INTO md_offline_note_changes(member_id,blog_id)
        SELECT member_id,blog_id FROM md_blogs WHERE blog_type='note' AND blog_id=`
	for _, query := range []string{
		`CREATE TABLE IF NOT EXISTS md_offline_note_receipts (
            member_id INTEGER NOT NULL REFERENCES md_members(member_id) ON DELETE CASCADE,
            op_id TEXT NOT NULL, digest BLOB NOT NULL, blog_id INTEGER NOT NULL DEFAULT 0,
            version INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(member_id,op_id)) WITHOUT ROWID`,
		`CREATE TABLE IF NOT EXISTS md_offline_note_changes (
            seq INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, blog_id INTEGER NOT NULL, UNIQUE(member_id,blog_id))`,
		`CREATE INDEX IF NOT EXISTS idx_offline_note_cursor ON md_offline_note_changes(member_id,seq)`,
		`CREATE TRIGGER IF NOT EXISTS offline_note_created AFTER INSERT ON md_blogs WHEN NEW.blog_type='note' BEGIN ` + newNote + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_note_deleted AFTER DELETE ON md_blogs WHEN OLD.blog_type='note' BEGIN ` + oldNote + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_note_edited AFTER UPDATE ON md_blogs WHEN NEW.blog_type='note' BEGIN ` + newNote + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_note_moved AFTER UPDATE ON md_blogs WHEN OLD.blog_type='note'
           AND (NEW.blog_type<>'note' OR NEW.member_id<>OLD.member_id OR NEW.blog_id<>OLD.blog_id) BEGIN ` + oldNote + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_note_shared AFTER INSERT ON md_shares WHEN NEW.share_type='blog' BEGIN ` + byShare + `NEW.target_id` + touch + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_note_unshared AFTER DELETE ON md_shares WHEN OLD.share_type='blog' BEGIN ` + byShare + `OLD.target_id` + touch + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_note_share_changed AFTER UPDATE OF target_id,share_type ON md_shares BEGIN ` +
			byShare + `OLD.target_id AND OLD.share_type='blog'` + touch + byShare + `NEW.target_id AND NEW.share_type='blog'` + touch + ` END`,
	} {
		if _, err = tx.Exec(query); err != nil {
			return err
		}
	}
	var seeded bool
	if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM md_offline_note_changes)").Scan(&seeded); err != nil {
		return err
	}
	if !seeded {
		// Prepare recently modified notes first. Commit bootstrap and triggers together.
		if _, err = tx.Exec(`INSERT INTO md_offline_note_changes(member_id,blog_id)
            SELECT b.member_id,b.blog_id FROM md_blogs b WHERE ` + offlineEligible + ` ORDER BY b.modify_time DESC,b.blog_id DESC`); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type OfflineNote struct {
	BlogID   int64     `json:"blog_id"`
	Title    string    `json:"blog_title"`
	Content  string    `json:"blog_content"`
	Version  int       `json:"version"`
	Modified time.Time `json:"modify_time"`
	Created  time.Time `json:"create_time"`
}

type OfflineNotePage struct {
	MemberID int64         `json:"member_id"`
	Notes    []OfflineNote `json:"notes"`
	Removed  []int64       `json:"removed"`
	Cursor   int64         `json:"cursor"`
	HasMore  bool          `json:"has_more"`
}

func PullOfflineNotes(ctx context.Context, member, after int64, limit int) (*OfflineNotePage, error) {
	// One SQLite read snapshot; advance the cursor only through delivered rows.
	rows, err := DB.QueryContext(ctx, `SELECT c.seq,c.blog_id,b.blog_id,b.blog_title,COALESCE(b.blog_content,''),b.version,b.modify_time,b.create_time
        FROM md_offline_note_changes c
        LEFT JOIN md_blogs b ON b.blog_id=c.blog_id AND b.member_id=c.member_id AND `+offlineEligible+`
        WHERE c.member_id=? AND c.seq>? ORDER BY c.seq LIMIT ?`, member, after, limit+1)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := &OfflineNotePage{MemberID: member, Cursor: after, Notes: []OfflineNote{}, Removed: []int64{}}
	size := 0
	for rows.Next() {
		if len(result.Notes)+len(result.Removed) >= limit {
			result.HasMore = true
			break
		}
		var seq, id int64
		var current sql.NullInt64
		var title sql.NullString
		var version sql.NullInt64
		var modified, created sql.NullTime
		var content string
		if err := rows.Scan(&seq, &id, &current, &title, &content, &version, &modified, &created); err != nil {
			return nil, err
		}
		if current.Valid {
			// Also bound aggregate page bytes on a slow link. Always make progress.
			if len(result.Notes) > 0 && size+len(content) > 1<<20 {
				result.HasMore = true
				break
			}
			size += len(content)
			result.Notes = append(result.Notes, OfflineNote{BlogID: id, Title: title.String, Content: content, Version: int(version.Int64), Modified: modified.Time, Created: created.Time})
		} else {
			result.Removed = append(result.Removed, id)
		}
		result.Cursor = seq
	}
	return result, rows.Err()
}

var (
	ErrOfflineInvalid = errors.New("invalid offline note")

	ErrOfflineMissing = errors.New("offline note not available")
	ErrOfflineOpID    = errors.New("offline operation ID reused")
	offlineOpID       = regexp.MustCompile(`^[a-zA-Z0-9._:-]{1,128}$`)
)

// OfflineNoteConflict is a point-in-time read of an eligible note, not an
// acknowledgement. Do not persist the user's text in receipts or error logs.
type OfflineNoteConflict struct {
	Current OfflineNote
}

func (*OfflineNoteConflict) Error() string { return "offline note version conflict" }

type OfflineNoteMutation struct {
	MemberID    int64  `json:"member_id"`
	OpID        string `json:"op_id"`
	Kind        string `json:"kind"`
	BlogID      int64  `json:"blog_id"`
	BaseVersion *int   `json:"base_version"`
	Title       string `json:"blog_title"`
	Content     string `json:"blog_content"`
	// Older clients submit a stale title even for body-only edits. Omit false
	// so their queued operations keep exactly the same receipt digest.
	UpdateTitle bool `json:"update_title,omitempty"`
}

type OfflineNoteAck struct {
	MemberID int64  `json:"member_id"`
	OpID     string `json:"op_id"`
	BlogID   int64  `json:"blog_id"`
	Version  int    `json:"version"`
	Replayed bool   `json:"replayed"`
}

func (m OfflineNoteMutation) valid(member int64) bool {
	if member < 1 || member != m.MemberID || !offlineOpID.MatchString(m.OpID) || len(m.Title) > 200 || len(m.Content) > 500000 ||
		strings.TrimSpace(m.Content) == "" || IsEncrypted(m.Content) {
		return false
	}
	switch m.Kind {
	case "create":
		return m.BlogID == 0 && (m.BaseVersion == nil || *m.BaseVersion == 0)
	case "update", "conflict_copy":
		return m.BlogID > 0 && m.BaseVersion != nil && *m.BaseVersion >= 0
	}
	return false
}

func PushOfflineNote(ctx context.Context, member int64, m OfflineNoteMutation) (*OfflineNoteAck, error) {
	if !m.valid(member) {
		return nil, ErrOfflineInvalid
	}
	payload, err := json.Marshal(m)
	if err != nil {
		return nil, err
	}
	digest := sha256.Sum256(payload)
	tx, err := DB.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	// Acquire the SQLite writer before any reads. Concurrent retries cannot both
	// claim a receipt, and a crash cannot commit a note without its receipt.
	claim, err := tx.ExecContext(ctx, `INSERT INTO md_offline_note_receipts(member_id,op_id,digest) VALUES(?,?,?)
        ON CONFLICT(member_id,op_id) DO NOTHING`, member, m.OpID, digest[:])
	if err != nil {
		return nil, err
	}
	n, err := claim.RowsAffected()
	if err != nil {
		return nil, err
	}
	ack := &OfflineNoteAck{MemberID: member, OpID: m.OpID}
	if n == 0 {
		err = tx.QueryRowContext(ctx, `SELECT blog_id,version FROM md_offline_note_receipts WHERE member_id=? AND op_id=? AND digest=?`,
			member, m.OpID, digest[:]).Scan(&ack.BlogID, &ack.Version)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrOfflineOpID
		}
		if err != nil {
			return nil, err
		}
		ack.Replayed = true
		return ack, nil
	}
	if m.Kind == "update" {
		err = tx.QueryRowContext(ctx, `UPDATE md_blogs AS b SET blog_content=?,blog_title=CASE WHEN ? THEN ? ELSE blog_title END,modify_time=?,modify_at=?,version=version+1
            WHERE b.member_id=? AND b.blog_id=? AND b.version=? AND `+offlineEligible+` RETURNING blog_id,version`,
			m.Content, m.UpdateTitle, strings.TrimSpace(m.Title), time.Now().Format("2006-01-02 15:04:05"), member, member, m.BlogID, *m.BaseVersion).Scan(&ack.BlogID, &ack.Version)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
	}
	if m.Kind != "create" && ack.BlogID == 0 {
		var current OfflineNote
		err = tx.QueryRowContext(ctx, `SELECT b.blog_id,b.blog_title,COALESCE(b.blog_content,''),b.version,b.modify_time,b.create_time
            FROM md_blogs b WHERE b.member_id=? AND b.blog_id=? AND `+offlineEligible,
			member, m.BlogID).Scan(&current.BlogID, &current.Title, &current.Content, &current.Version, &current.Modified, &current.Created)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrOfflineMissing
		}
		if err != nil {
			return nil, err
		}
		if m.Kind == "update" || current.Version <= *m.BaseVersion {
			return nil, &OfflineNoteConflict{Current: current}
		}
	}
	if m.Kind != "update" {
		title := strings.TrimSpace(m.Title)
		if title == "" {
			title = "笔记 " + time.Now().Format("2006-01-02 15:04")
		}
		if m.Kind == "conflict_copy" {
			title = "冲突副本 · " + title
			for len(title) > 200 {
				_, width := utf8.DecodeLastRuneInString(title)
				title = title[:len(title)-width]
			}
		}
		b := &Blog{BlogTitle: title, BlogIdentify: "note-" + uuid.NewString(), MemberID: member, BlogType: "note", EditorType: "markdown", BlogContent: m.Content}
		if err := b.insertWith(tx); err != nil {
			return nil, err
		}
		if b.BlogID <= 0 {
			return nil, errors.New("offline note has no ID")
		}
		ack.BlogID, ack.Version = b.BlogID, 1
	}
	saved, err := tx.ExecContext(ctx, `UPDATE md_offline_note_receipts SET blog_id=?,version=? WHERE member_id=? AND op_id=?`,
		ack.BlogID, ack.Version, member, m.OpID)
	if err != nil {
		return nil, err
	}
	if n, err := saved.RowsAffected(); err != nil || n != 1 {
		return nil, errors.New("offline receipt not saved")
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return ack, nil
}
