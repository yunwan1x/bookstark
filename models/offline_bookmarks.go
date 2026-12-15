package models

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/url"
	"strings"
	"time"
)

const offlineBookmarkEligible = `b.is_public=0 AND NOT EXISTS
    (SELECT 1 FROM md_shares s WHERE s.share_type='bookmark' AND s.target_id=b.bookmark_id)`

// Sharing and arbitrary label edits can change a bookmark's offline projection
// without changing its modify_time. Index them within the original transaction.
func initOfflineBookmarks() error {
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	const touch = ` ON CONFLICT(member_id,bookmark_id) DO UPDATE SET seq=excluded.seq;`
	const current = `BEGIN INSERT INTO md_offline_bookmark_changes(member_id,bookmark_id) VALUES(NEW.member_id,NEW.bookmark_id)` + touch + ` END`
	const previous = `BEGIN INSERT INTO md_offline_bookmark_changes(member_id,bookmark_id) VALUES(OLD.member_id,OLD.bookmark_id)` + touch + ` END`
	const byID = `INSERT INTO md_offline_bookmark_changes(member_id,bookmark_id)
        SELECT member_id,bookmark_id FROM md_bookmark WHERE is_public=0 AND bookmark_id=`
	const oldShare = byID + `OLD.target_id AND OLD.share_type='bookmark'` + touch
	const newShare = byID + `NEW.target_id AND NEW.share_type='bookmark'` + touch
	const oldTag = byID + `OLD.resource_id AND OLD.relation_type='bookmark'` + touch
	const newTag = byID + `NEW.resource_id AND NEW.relation_type='bookmark'` + touch
	for _, s := range []string{
		offlineItemReceipts,
		`CREATE TABLE IF NOT EXISTS md_offline_bookmark_changes(
            seq INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL,bookmark_id INTEGER NOT NULL,UNIQUE(member_id,bookmark_id))`,
		`CREATE INDEX IF NOT EXISTS idx_offline_bookmark_cursor ON md_offline_bookmark_changes(member_id,seq)`,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_created AFTER INSERT ON md_bookmark WHEN NEW.is_public=0 ` + current,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_changed AFTER UPDATE OF title,url,description,is_pinned,is_public,member_id,bookmark_id
            ON md_bookmark WHEN NEW.is_public=0 ` + current,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_moved AFTER UPDATE OF is_public,member_id,bookmark_id ON md_bookmark
           WHEN OLD.is_public=0 AND (NEW.is_public<>0 OR NEW.member_id<>OLD.member_id OR NEW.bookmark_id<>OLD.bookmark_id) ` + previous,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_deleted AFTER DELETE ON md_bookmark WHEN OLD.is_public=0 ` + previous,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_shared AFTER INSERT ON md_shares WHEN NEW.share_type='bookmark' BEGIN ` + newShare + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_unshared AFTER DELETE ON md_shares WHEN OLD.share_type='bookmark' BEGIN ` + oldShare + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_share_changed AFTER UPDATE OF target_id,share_type ON md_shares BEGIN ` + oldShare + newShare + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_tag_bound AFTER INSERT ON md_label_relation WHEN NEW.relation_type='bookmark' BEGIN ` + newTag + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_tag_unbound AFTER DELETE ON md_label_relation WHEN OLD.relation_type='bookmark' BEGIN ` + oldTag + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_tag_moved AFTER UPDATE OF label_id,relation_type,resource_id ON md_label_relation BEGIN ` + oldTag + newTag + ` END`,
		`CREATE TRIGGER IF NOT EXISTS offline_bookmark_tag_renamed AFTER UPDATE OF label_name ON md_label WHEN OLD.label_name<>NEW.label_name BEGIN
            INSERT INTO md_offline_bookmark_changes(member_id,bookmark_id) SELECT b.member_id,b.bookmark_id FROM md_label_relation r
            JOIN md_bookmark b ON b.bookmark_id=r.resource_id WHERE r.relation_type='bookmark' AND r.label_id=NEW.label_id AND b.is_public=0` + touch + ` END`,
	} {
		if _, err := tx.Exec(s); err != nil {
			return err
		}
	}
	var seeded bool
	if err := tx.QueryRow(`SELECT EXISTS (SELECT 1 FROM md_offline_bookmark_changes)`).Scan(&seeded); err != nil {
		return err
	}
	if !seeded {
		if _, err := tx.Exec(`INSERT INTO md_offline_bookmark_changes(member_id,bookmark_id)
            SELECT b.member_id,b.bookmark_id FROM md_bookmark b WHERE ` + offlineBookmarkEligible + `
            ORDER BY b.is_pinned DESC,b.modify_time DESC,b.bookmark_id DESC`); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type OfflineBookmark struct {
	BookmarkID  int64     `json:"bookmark_id"`
	Title       string    `json:"title"`
	URL         string    `json:"url"`
	Description string    `json:"description"`
	Pinned      bool      `json:"is_pinned"`
	Labels      []string  `json:"labels"`
	Version     int64     `json:"version"`
	Created     time.Time `json:"create_time"`
	Modified    time.Time `json:"modify_time"`
}

type OfflineBookmarkPage struct {
	MemberID  int64             `json:"member_id"`
	Bookmarks []OfflineBookmark `json:"bookmarks"`
	Removed   []int64           `json:"removed"`
	Cursor    int64             `json:"cursor"`
	HasMore   bool              `json:"has_more"`
}

// Read the canonical label relations in the same SQLite snapshot as the
// cursor, not the denormalized label string or a second query per item.
const offlineBookmarkJoin = `SELECT c.bookmark_id,c.seq,b.bookmark_id,b.title,b.url,b.description,b.is_pinned,b.create_time,b.modify_time,
      (SELECT json_group_array(l.label_name ORDER BY l.label_name)
       FROM md_label_relation r JOIN md_label l ON l.label_id=r.label_id
       WHERE r.relation_type='bookmark' AND r.resource_id=b.bookmark_id)
    FROM md_offline_bookmark_changes c LEFT JOIN md_bookmark b
      ON b.member_id=c.member_id AND b.bookmark_id=c.bookmark_id AND ` + offlineBookmarkEligible + `
    WHERE c.member_id=? `

func offlineBookmarkURL(raw string) bool {
	if len(raw) > 2048 {
		return false
	}
	u, err := url.Parse(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Hostname() != "" && u.User == nil
}

func scanOfflineBookmark(row rowScanner) (b OfflineBookmark, removed bool, err error) {
	var live sql.NullInt64
	var title, address, description sql.NullString
	var pinned sql.NullBool
	var created, modified sql.NullTime
	var tags []byte
	err = row.Scan(&b.BookmarkID, &b.Version, &live, &title, &address, &description, &pinned, &created, &modified, &tags)
	if err != nil {
		return b, false, err
	}
	if !live.Valid || !offlineBookmarkURL(address.String) {
		return b, true, nil
	}
	b.Title, b.URL, b.Description, b.Pinned = title.String, address.String, description.String, pinned.Bool
	b.Created, b.Modified = created.Time, modified.Time
	err = json.Unmarshal(tags, &b.Labels)
	return b, false, err
}

func PullOfflineBookmarks(ctx context.Context, member, after int64, limit int) (*OfflineBookmarkPage, error) {
	rows, err := DB.QueryContext(ctx, offlineBookmarkJoin+` AND c.seq>? ORDER BY c.seq LIMIT ?`, member, after, limit+1)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	page := &OfflineBookmarkPage{MemberID: member, Bookmarks: []OfflineBookmark{}, Removed: []int64{}, Cursor: after}
	for rows.Next() {
		if len(page.Bookmarks)+len(page.Removed) == limit {
			page.HasMore = true
			break
		}
		item, removed, err := scanOfflineBookmark(rows)
		if err != nil {
			return nil, err
		}
		if removed {
			page.Removed = append(page.Removed, item.BookmarkID)
		} else {
			page.Bookmarks = append(page.Bookmarks, item)
		}
		page.Cursor = item.Version
	}
	return page, rows.Err()
}

type OfflineBookmarkMutation struct {
	MemberID    int64   `json:"member_id"`
	OpID        string  `json:"op_id"`
	Kind        string  `json:"kind"`
	BookmarkID  int64   `json:"bookmark_id"`
	BaseVersion int64   `json:"base_version"`
	Title       *string `json:"title"`
	URL         *string `json:"url"`
	Description *string `json:"description"`
	Pinned      *bool   `json:"is_pinned"`
}

type OfflineBookmarkAck struct {
	MemberID   int64  `json:"member_id"`
	OpID       string `json:"op_id"`
	BookmarkID int64  `json:"bookmark_id"`
	Version    int64  `json:"version"`
	Replayed   bool   `json:"replayed"`
}

type OfflineBookmarkConflict struct{ Current OfflineBookmark }

func (*OfflineBookmarkConflict) Error() string { return "offline bookmark version conflict" }

var ErrBookmarkDuplicateURL = errors.New("offline bookmark URL already saved")

func (m OfflineBookmarkMutation) valid(member int64) bool {
	if member < 1 || member != m.MemberID || !offlineOpID.MatchString(m.OpID) {
		return false
	}
	if m.Title != nil && (len(*m.Title) > 500 || strings.TrimSpace(*m.Title) == "") {
		return false
	}
	if m.Description != nil && len(*m.Description) > 2000 {
		return false
	}
	if m.Kind == "create" {
		return m.BookmarkID == 0 && m.BaseVersion == 0 && m.Title != nil && m.URL != nil && offlineBookmarkURL(*m.URL)
	}
	if m.BookmarkID < 1 || m.BaseVersion < 1 || m.URL != nil {
		return false
	}
	switch m.Kind {
	case "title":
		return m.Title != nil && m.Description == nil && m.Pinned == nil
	case "description":
		return m.Title == nil && m.Description != nil && m.Pinned == nil
	case "set_pinned":
		return m.Title == nil && m.Description == nil && m.Pinned != nil
	}
	return false
}

func (m OfflineBookmarkMutation) apply(ctx context.Context, tx *sql.Tx, member int64) (int64, int64, error) {
	id := m.BookmarkID
	now := time.Now()
	if m.Kind == "create" {
		var description string
		if m.Description != nil {
			description = *m.Description
		}
		// The online POST is an upsert. An offline "create" must never be one:
		// a URL conflict must not mutate a private, shared or public bookmark.
		err := tx.QueryRowContext(ctx, `INSERT INTO md_bookmark
            (member_id,title,url,description,is_public,is_pinned,order_sort,create_time,modify_time,favicon)
            SELECT ?,?,?,?,0,?,COALESCE(MAX(order_sort),0)+1,?,?,? FROM md_bookmark WHERE member_id=?
            ON CONFLICT(url,member_id) DO NOTHING RETURNING bookmark_id`,
			member, strings.TrimSpace(*m.Title), *m.URL, description, m.Pinned != nil && *m.Pinned, now, now, generateFaviconURL(*m.URL), member).Scan(&id)
		if errors.Is(err, sql.ErrNoRows) {
			return 0, 0, ErrBookmarkDuplicateURL
		}
		if err != nil {
			return 0, 0, err
		}
	} else {
		// applyOfflineItem already holds the writer lock. Enforce eligibility
		// again before sending any current data or applying a field-level edit.
		current, removed, err := scanOfflineBookmark(tx.QueryRowContext(ctx, offlineBookmarkJoin+" AND c.bookmark_id=?", member, id))
		if errors.Is(err, sql.ErrNoRows) || (err == nil && removed) {
			return 0, 0, ErrOfflineMissing
		}
		if err != nil {
			return 0, 0, err
		}
		if current.Version != m.BaseVersion {
			return 0, 0, &OfflineBookmarkConflict{Current: current}
		}
		var column string
		var value, existing any
		switch m.Kind {
		case "title":
			column, value, existing = "title", strings.TrimSpace(*m.Title), current.Title
		case "description":
			column, value, existing = "description", *m.Description, current.Description
		case "set_pinned":
			column, value, existing = "is_pinned", *m.Pinned, current.Pinned
		}
		if value == existing {
			return id, current.Version, nil
		}
		r, err := tx.ExecContext(ctx, `UPDATE md_bookmark AS b SET `+column+`=?, modify_time=?
            WHERE b.member_id=? AND b.bookmark_id=? AND `+offlineBookmarkEligible+`
            AND EXISTS (SELECT 1 FROM md_offline_bookmark_changes c WHERE c.member_id=b.member_id
              AND c.bookmark_id=b.bookmark_id AND c.seq=?)`, value, now, member, id, m.BaseVersion)
		if err != nil {
			return 0, 0, err
		}
		if n, err := r.RowsAffected(); err != nil || n != 1 {
			return 0, 0, errors.New("offline bookmark update failed")
		}
	}
	var version int64
	err := tx.QueryRowContext(ctx, `SELECT seq FROM md_offline_bookmark_changes WHERE member_id=? AND bookmark_id=?`, member, id).Scan(&version)
	return id, version, err
}

func PushOfflineBookmark(ctx context.Context, member int64, m OfflineBookmarkMutation) (*OfflineBookmarkAck, error) {
	if !m.valid(member) {
		return nil, ErrOfflineInvalid
	}
	receipt, err := applyOfflineItem(ctx, member, "bookmark", m.OpID, m)
	if err != nil {
		return nil, err
	}
	return &OfflineBookmarkAck{MemberID: member, OpID: m.OpID, BookmarkID: receipt.ID, Version: receipt.Version, Replayed: receipt.Replayed}, nil
}
