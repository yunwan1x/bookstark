package models

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
	"unicode/utf8"
)

// These tasks have no native version column. Keep just the last revision per
// owner/task, including a tombstone when it disappears from the offline set.
// A sequenced revision includes changes made outside the PWA (e.g. desktop).
func initOfflineTasks() error {
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	const touch = ` ON CONFLICT(member_id,task_id) DO UPDATE SET seq=excluded.seq; END`
	const current = `BEGIN INSERT INTO md_offline_task_changes(member_id,task_id) VALUES(NEW.member_id,NEW.task_id)` + touch
	const previous = `BEGIN INSERT INTO md_offline_task_changes(member_id,task_id) VALUES(OLD.member_id,OLD.task_id)` + touch
	for _, s := range []string{
		offlineItemReceipts,
		`CREATE TABLE IF NOT EXISTS md_offline_task_changes(
            seq INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL,task_id INTEGER NOT NULL, UNIQUE(member_id,task_id))`,
		`CREATE INDEX IF NOT EXISTS idx_offline_task_cursor ON md_offline_task_changes(member_id,seq)`,
		`CREATE TRIGGER IF NOT EXISTS offline_task_created AFTER INSERT ON md_tasks
           WHEN NEW.parent_id=0 AND NEW.topic_id=0 ` + current,
		`CREATE TRIGGER IF NOT EXISTS offline_task_updated AFTER UPDATE ON md_tasks
           WHEN NEW.parent_id=0 AND NEW.topic_id=0 ` + current,
		`CREATE TRIGGER IF NOT EXISTS offline_task_moved AFTER UPDATE ON md_tasks
           WHEN OLD.parent_id=0 AND OLD.topic_id=0 AND
                (NEW.parent_id<>0 OR NEW.topic_id<>0 OR NEW.member_id<>OLD.member_id OR NEW.task_id<>OLD.task_id) ` + previous,
		`CREATE TRIGGER IF NOT EXISTS offline_task_removed AFTER DELETE ON md_tasks
           WHEN OLD.parent_id=0 AND OLD.topic_id=0 ` + previous,
	} {
		if _, err := tx.Exec(s); err != nil {
			return err
		}
	}
	var seeded bool
	if err := tx.QueryRow(`SELECT EXISTS (SELECT 1 FROM md_offline_task_changes)`).Scan(&seeded); err != nil {
		return err
	}
	if !seeded {
		if _, err := tx.Exec(`INSERT INTO md_offline_task_changes(member_id,task_id)
            SELECT member_id,task_id FROM md_tasks WHERE parent_id=0 AND topic_id=0
            ORDER BY done,modify_time DESC,task_id DESC`); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type OfflineTask struct {
	TaskID    int64      `json:"task_id"`
	Content   string     `json:"content"`
	DueDate   string     `json:"due_date"`
	Done      bool       `json:"done"`
	Version   int64      `json:"version"`
	Completed *time.Time `json:"complete_time"`
	Created   time.Time  `json:"create_time"`
	Modified  time.Time  `json:"modify_time"`
}

type OfflineTaskPage struct {
	MemberID int64         `json:"member_id"`
	Tasks    []OfflineTask `json:"tasks"`
	Removed  []int64       `json:"removed"`
	Cursor   int64         `json:"cursor"`
	HasMore  bool          `json:"has_more"`
}

const offlineTaskJoin = `SELECT c.task_id,c.seq,t.task_id,t.content,t.due_date,t.done,t.complete_time,t.create_time,t.modify_time
    FROM md_offline_task_changes c LEFT JOIN md_tasks t
        ON t.member_id=c.member_id AND t.task_id=c.task_id AND t.parent_id=0 AND t.topic_id=0
    WHERE c.member_id=? `

func scanOfflineTask(row taskScanner) (task OfflineTask, removed bool, err error) {
	var live sql.NullInt64
	var content, due sql.NullString
	var done sql.NullBool
	var created, modified sql.NullTime
	err = row.Scan(&task.TaskID, &task.Version, &live, &content, &due, &done, &task.Completed, &created, &modified)
	task.Content, task.DueDate, task.Done = content.String, due.String, done.Bool
	task.Created, task.Modified = created.Time, modified.Time
	return task, !live.Valid, err
}

func PullOfflineTasks(ctx context.Context, member, after int64, limit int) (*OfflineTaskPage, error) {
	rows, err := DB.QueryContext(ctx, offlineTaskJoin+`AND c.seq>? ORDER BY c.seq LIMIT ?`, member, after, limit+1)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	page := &OfflineTaskPage{MemberID: member, Tasks: []OfflineTask{}, Removed: []int64{}, Cursor: after}
	for rows.Next() {
		if len(page.Tasks)+len(page.Removed) == limit {
			page.HasMore = true
			break
		}
		task, removed, err := scanOfflineTask(rows)
		if err != nil {
			return nil, err
		}
		if removed {
			page.Removed = append(page.Removed, task.TaskID)
		} else {
			page.Tasks = append(page.Tasks, task)
		}
		page.Cursor = task.Version
	}
	return page, rows.Err()
}

type OfflineTaskMutation struct {
	MemberID    int64   `json:"member_id"`
	OpID        string  `json:"op_id"`
	Kind        string  `json:"kind"`
	TaskID      int64   `json:"task_id"`
	BaseVersion int64   `json:"base_version"`
	Content     *string `json:"content"`
	DueDate     *string `json:"due_date"`
	Done        *bool   `json:"done"`
}

type OfflineTaskConflict struct{ Current OfflineTask }

func (*OfflineTaskConflict) Error() string { return "offline task version conflict" }

type OfflineTaskAck struct {
	MemberID int64  `json:"member_id"`
	OpID     string `json:"op_id"`
	TaskID   int64  `json:"task_id"`
	Version  int64  `json:"version"`
	Replayed bool   `json:"replayed"`
}

func (m OfflineTaskMutation) valid(member int64) bool {
	if member < 1 || member != m.MemberID || !offlineOpID.MatchString(m.OpID) {
		return false
	}
	if m.Content != nil {
		content := strings.TrimSpace(*m.Content)
		if content == "" || utf8.RuneCountInString(content) > 1000 {
			return false
		}
	}
	// Offline creation uses the calendar date selected at authoring time,
	// never "today+7" computed days later when a queue happens to drain.
	if m.DueDate != nil {
		if _, err := time.Parse(time.DateOnly, *m.DueDate); err != nil {
			return false
		}
	}
	if m.Kind == "create" {
		return m.TaskID == 0 && m.BaseVersion == 0 && m.Content != nil && m.DueDate != nil
	}
	if m.TaskID < 1 || m.BaseVersion < 1 {
		return false
	}
	switch m.Kind {
	case "content":
		return m.Content != nil && m.DueDate == nil && m.Done == nil
	case "due_date":
		return m.Content == nil && m.DueDate != nil && m.Done == nil
	case "set_done":
		return m.Content == nil && m.DueDate == nil && m.Done != nil
	}
	return false
}

func (m OfflineTaskMutation) apply(ctx context.Context, tx *sql.Tx, member int64) (int64, int64, error) {
	id := m.TaskID
	if m.Kind == "create" {
		t := &Task{MemberID: member, Content: strings.TrimSpace(*m.Content), DueDate: *m.DueDate, Done: m.Done != nil && *m.Done}
		if err := createTaskWith(tx, t); err != nil {
			return 0, 0, err
		}
		id = t.TaskID
	} else {
		// Compare the exact revision in the same statement that writes the
		// single field. No-op writes must not change completion timestamps.
		now := time.Now()
		var change, changed string
		var value any
		switch m.Kind {
		case "content":
			change, changed, value = "content=?", "content<>?", strings.TrimSpace(*m.Content)
		case "due_date":
			change, changed, value = "due_date=?", "due_date<>?", *m.DueDate
		case "set_done":
			change, changed, value = "done=?,complete_time=CASE WHEN ? THEN ? ELSE NULL END", "done<>?", *m.Done
		}
		args := []any{value}
		if m.Kind == "set_done" {
			args = append(args, value, now)
		}
		args = append(args, now, member, id, m.BaseVersion, value)
		res, err := tx.ExecContext(ctx, `UPDATE md_tasks SET `+change+`,modify_time=?
            WHERE member_id=? AND task_id=? AND parent_id=0 AND topic_id=0 AND
            EXISTS(SELECT 1 FROM md_offline_task_changes c WHERE c.member_id=md_tasks.member_id
                  AND c.task_id=md_tasks.task_id AND c.seq=?) AND `+changed, args...)
		if err != nil {
			return 0, 0, err
		}
		n, err := res.RowsAffected()
		if err != nil {
			return 0, 0, err
		}
		if n == 0 {
			current, removed, err := scanOfflineTask(tx.QueryRowContext(ctx, offlineTaskJoin+"AND c.task_id=?", member, id))
			if errors.Is(err, sql.ErrNoRows) || (err == nil && removed) {
				return 0, 0, ErrOfflineMissing
			}
			if err != nil {
				return 0, 0, err
			}
			if current.Version != m.BaseVersion {
				return 0, 0, &OfflineTaskConflict{Current: current}
			}
			return id, current.Version, nil
		}
	}
	var revision int64
	err := tx.QueryRowContext(ctx, `SELECT seq FROM md_offline_task_changes WHERE member_id=? AND task_id=?`, member, id).Scan(&revision)
	return id, revision, err
}

func PushOfflineTask(ctx context.Context, member int64, m OfflineTaskMutation) (*OfflineTaskAck, error) {
	if !m.valid(member) {
		return nil, ErrOfflineInvalid
	}
	receipt, err := applyOfflineItem(ctx, member, "task", m.OpID, m)
	if err != nil {
		return nil, err
	}
	return &OfflineTaskAck{MemberID: member, OpID: m.OpID, TaskID: receipt.ID, Version: receipt.Version, Replayed: receipt.Replayed}, nil
}
