package models

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"
)

// FilesDB stores tool records and independently addressable images.
var FilesDB *sql.DB
var ErrRecordConflict = errors.New("record_conflict")
var ErrRecordInput = errors.New("invalid_record")
var recordName = regexp.MustCompile("^[a-zA-Z0-9_-]{1,64}$")

func InitFilesDB(path string) error {
	db, err := sql.Open("sqlite", sqliteDSN(path))
	if err != nil {
		return err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS record_resets(owner INTEGER NOT NULL,tool INTEGER NOT NULL,root TEXT NOT NULL,
 epoch INTEGER NOT NULL,PRIMARY KEY(owner,tool,root));
 CREATE TABLE IF NOT EXISTS records(
 seq INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL, tool INTEGER NOT NULL, root TEXT NOT NULL,
 namespace TEXT NOT NULL, bucket TEXT NOT NULL, key TEXT NOT NULL,
 version INTEGER NOT NULL, body TEXT, UNIQUE(owner,tool,root,namespace,bucket,key));
 CREATE INDEX IF NOT EXISTS records_changes ON records(owner,tool,root,namespace,seq);
 CREATE INDEX IF NOT EXISTS records_page ON records(owner,tool,root,namespace,bucket,seq);
 CREATE VIRTUAL TABLE IF NOT EXISTS record_search USING fts5(text,tokenize='trigram');
 CREATE TRIGGER IF NOT EXISTS records_drop AFTER DELETE ON records WHEN old.body IS NOT NULL BEGIN
 DELETE FROM record_search WHERE rowid=old.seq; END;
 ` + imageSchema + noteSyncSchema)
	if err != nil {
		db.Close()
		return err
	}
	if FilesDB != nil {
		FilesDB.Close()
	}
	FilesDB = db
	return nil
}

type ToolRecord struct {
	Bucket  string          `json:"bucket"`
	ID      string          `json:"id"`
	Version int64           `json:"version"`
	Seq     int64           `json:"seq,omitempty"`
	Value   json.RawMessage `json:"value"`
}
type RecordRequest struct {
	Epoch    *int64       `json:"epoch"`
	Revision string       `json:"revision"`
	Instance string       `json:"instance"`
	Name     string       `json:"name"`
	Op       string       `json:"op"`
	Bucket   string       `json:"bucket"`
	ID       string       `json:"id"`
	After    int64        `json:"after"`
	Limit    int          `json:"limit"`
	Search   string       `json:"search"`
	Desc     bool         `json:"desc"`
	Rows     []ToolRecord `json:"rows"`
}
type RecordPage struct {
	Epoch int64        `json:"epoch"`
	Rows  []ToolRecord `json:"rows"`
	More  bool         `json:"more"`
}

func ClearToolRecords(member, id int64, root string) error {
	if FilesDB == nil {
		return nil
	}
	tx, err := FilesDB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("DELETE FROM note_sync WHERE owner=? AND tool=?", member, id); err != nil {
		return err
	}
	if _, err = tx.Exec("DELETE FROM records WHERE owner=? AND tool=? AND root=?", member, id, root); err != nil {
		return err
	}
	if _, err = tx.Exec("DELETE FROM tool_images WHERE owner=? AND tool=? AND root=?", member, id, root); err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO record_resets(owner,tool,root,epoch) VALUES(?,?,?,1) ON CONFLICT(owner,tool,root) DO UPDATE SET epoch=epoch+1", member, id, root); err != nil {
		return err
	}
	return tx.Commit()
}

func ToolRecords(ctx context.Context, member, id int64, q RecordRequest) (RecordPage, error) {
	lock := toolLock(member, id)
	lock.Lock()
	defer lock.Unlock()
	t, err := GetInstalledTool(member, id)
	if err != nil {
		return RecordPage{}, err
	}
	if t.Instance != q.Instance || t.Revision != q.Revision {
		return RecordPage{}, ErrToolConflict
	}
	if !t.Permissions.ReadFiles || (q.Op == "batch" && !t.Permissions.SaveFiles) {
		return RecordPage{}, ErrToolPermission
	}
	return recordPage(ctx, member, id, toolDataRoot(t), q)
}

const recordScope = "owner=? AND tool=? AND root=? AND namespace=?"

func recordPage(ctx context.Context, member, id int64, root string, q RecordRequest) (RecordPage, error) {
	page := RecordPage{Rows: []ToolRecord{}}
	if FilesDB == nil {
		return page, errors.New("files.db unavailable")
	}
	if !recordName.MatchString(q.Name) || q.After < 0 || len(q.Search) > 512 {
		return page, ErrRecordInput
	}
	err := FilesDB.QueryRowContext(ctx, "SELECT epoch FROM record_resets WHERE owner=? AND tool=? AND root=?", member, id, root).Scan(&page.Epoch)
	if err != nil && err != sql.ErrNoRows {
		return page, err
	}
	if q.Epoch != nil && *q.Epoch != page.Epoch {
		return page, ErrRecordConflict
	}
	args := []any{member, id, root, q.Name}
	if q.Op == "batch" {
		if len(q.Rows) == 0 || len(q.Rows) > 60000 {
			return page, ErrRecordInput
		}
		tx, err := FilesDB.BeginTx(ctx, nil)
		if err != nil {
			return page, err
		}
		defer tx.Rollback()
		for _, r := range q.Rows {
			if !recordName.MatchString(r.Bucket) || len(r.ID) == 0 || len(r.ID) > 512 || r.Version < 0 || len(r.Value) > 6<<20 {
				return page, ErrRecordInput
			}
			key := append(args, r.Bucket, r.ID)
			var version, seq int64
			var old sql.NullString
			err = tx.QueryRowContext(ctx, "SELECT seq,version,body FROM records WHERE "+recordScope+" AND bucket=? AND key=?", key...).Scan(&seq, &version, &old)
			if err != nil && err != sql.ErrNoRows {
				return page, err
			}
			var body any
			if len(r.Value) > 0 && string(r.Value) != "null" {
				if !json.Valid(r.Value) || r.Value[0] != '{' {
					return page, ErrRecordInput
				}
				body = string(r.Value)
			}
			if r.Version != version {
				// A retry after a lost response may only acknowledge the identical successor.
				if r.Version+1 != version || old.Valid != (body != nil) || (old.Valid && old.String != body) {
					return page, ErrRecordConflict
				}
			} else {
				if seq != 0 {
					if _, err = tx.ExecContext(ctx, "DELETE FROM records WHERE seq=?", seq); err != nil {
						return page, err
					}
				}
				version++
				res, err := tx.ExecContext(ctx, "INSERT INTO records(owner,tool,root,namespace,bucket,key,version,body) VALUES(?,?,?,?,?,?,?,?)", append(key, version, body)...)
				if err != nil {
					return page, err
				}
				seq, err = res.LastInsertId()
				if err != nil {
					return page, err
				}
				if body != nil {
					if err = indexRecordImages(tx, q.Name, r.Bucket, seq, r.Value); err != nil {
						return page, err
					}
					type searchable struct{ Content, Title, Description, DefaultURL string }
					var fields struct {
						searchable
						Item *searchable
					}
					_ = json.Unmarshal(r.Value, &fields)
					if fields.Item != nil {
						fields.searchable = *fields.Item
					}
					_, err = tx.ExecContext(ctx, "INSERT INTO record_search(rowid,text) VALUES(?,?)", seq, strings.Join([]string{fields.Title, fields.Content, fields.Description, fields.DefaultURL}, "\n"))
					if err != nil {
						return page, err
					}
				}
			}
			page.Rows = append(page.Rows, ToolRecord{Bucket: r.Bucket, ID: r.ID, Version: version, Seq: seq})
		}
		return page, tx.Commit()
	}
	if q.Op != "changes" && q.Op != "query" && q.Op != "get" {
		return page, ErrRecordInput
	}
	stmt := "SELECT seq,bucket,key,version,body FROM records WHERE " + recordScope
	order := "ASC"
	if q.Op == "changes" && q.Bucket != "" {
		if !recordName.MatchString(q.Bucket) {
			return page, ErrRecordInput
		}
		stmt += " AND bucket=?"
		args = append(args, q.Bucket)
	}
	if q.Op != "changes" {
		if !recordName.MatchString(q.Bucket) {
			return page, ErrRecordInput
		}
		stmt += " AND bucket=?"
		args = append(args, q.Bucket)
		if q.Op == "get" {
			stmt += " AND key=?"
			args = append(args, q.ID)
		} else {
			stmt += " AND body IS NOT NULL"
		}
		if q.Search != "" {
			if utf8.RuneCountInString(q.Search) >= 3 {
				stmt += " AND seq IN (SELECT rowid FROM record_search WHERE record_search MATCH ?)"
				args = append(args, `"`+strings.ReplaceAll(q.Search, `"`, `""`)+`"`)
			} else {
				stmt += " AND instr(lower(body),lower(?))>0"
				args = append(args, q.Search)
			}
		}
		if q.Desc {
			order = "DESC"
		}
	}
	if q.After > 0 {
		op := ">"
		if order == "DESC" {
			op = "<"
		}
		stmt += " AND seq" + op + "?"
		args = append(args, q.After)
	}
	if q.Limit <= 0 || q.Limit > 500 {
		q.Limit = 100
	}
	stmt += fmt.Sprintf(" ORDER BY seq %s LIMIT %d", order, q.Limit+1)
	rows, err := FilesDB.QueryContext(ctx, stmt, args...)
	if err != nil {
		return page, err
	}
	defer rows.Close()
	size := 0
	for rows.Next() {
		if len(page.Rows) >= q.Limit || size >= 2<<20 {
			page.More = true
			break
		}
		var r ToolRecord
		var v sql.NullString
		if err = rows.Scan(&r.Seq, &r.Bucket, &r.ID, &r.Version, &v); err != nil {
			return page, err
		}
		if v.Valid {
			r.Value = json.RawMessage(v.String)
			size += len(v.String)
		}
		page.Rows = append(page.Rows, r)
	}
	return page, rows.Err()
}
