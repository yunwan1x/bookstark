package models

import (
	"bookstark/conf"
	"bookstark/internal/toolsecrets"
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"time"
)

// Incoming grants are hashed. Only the runtime host may retrieve the outgoing
// credential. Neither direction uses a general BookStark account token.
const noteSyncSchema = `
CREATE TABLE IF NOT EXISTS note_sync(
 owner INTEGER NOT NULL,tool INTEGER NOT NULL,instance TEXT NOT NULL,
 grant_hash TEXT UNIQUE, binding TEXT, PRIMARY KEY(owner,tool,instance));
`

type NoteConfig struct {
	Op       string `json:"op"`
	Revision string `json:"revision"`
	Instance string `json:"instance"`
	Binding  string `json:"binding"`
}
type NoteAccess struct {
	Owner, Tool        int64
	Revision, Instance string
}

func (a NoteAccess) install() (*InstalledTool, error) {
	t, e := GetInstalledTool(a.Owner, a.Tool)
	if e != nil {
		return nil, e
	}
	if t.Instance != a.Instance || t.Revision != a.Revision {
		return nil, ErrToolConflict
	}
	if !t.Permissions.SaveFiles || !t.Permissions.ReadFiles {
		return nil, ErrToolPermission
	}
	return t, nil
}
func ConfigureNotes(owner, tool int64, q NoteConfig) (map[string]any, error) {
	l := toolLock(owner, tool)
	l.Lock()
	defer l.Unlock()
	a := NoteAccess{owner, tool, q.Revision, q.Instance}
	if _, e := a.install(); e != nil {
		return nil, e
	}
	key := conf.App.DBPath + ".tool-secrets.key"
	scope := fmt.Sprintf("note-sync:%d:%d:%s", owner, tool, q.Instance)
	result := map[string]any{}
	var err error
	switch q.Op {
	case "issue":
		var b [32]byte
		if _, err = rand.Read(b[:]); err != nil {
			return nil, err
		}
		token := "bsn1_" + hex.EncodeToString(b[:])
		_, err = FilesDB.Exec("INSERT INTO note_sync(owner,tool,instance,grant_hash) VALUES(?,?,?,?) ON CONFLICT(owner,tool,instance) DO UPDATE SET grant_hash=excluded.grant_hash", owner, tool, q.Instance, imageDigest([]byte(token)))
		result["token"] = token
	case "revoke":
		_, err = FilesDB.Exec("UPDATE note_sync SET grant_hash=NULL WHERE owner=? AND tool=? AND instance=?", owner, tool, q.Instance)
	case "bind":
		if len(q.Binding) > 4096 || !json.Valid([]byte(q.Binding)) {
			return nil, ErrRecordInput
		}
		cipher, e := toolsecrets.Encrypt(key, scope, q.Binding)
		if e != nil {
			return nil, e
		}
		_, err = FilesDB.Exec("INSERT INTO note_sync(owner,tool,instance,binding) VALUES(?,?,?,?) ON CONFLICT(owner,tool,instance) DO UPDATE SET binding=excluded.binding", owner, tool, q.Instance, cipher)
	case "unbind":
		_, err = FilesDB.Exec("UPDATE note_sync SET binding=NULL WHERE owner=? AND tool=? AND instance=?", owner, tool, q.Instance)
	case "read", "status":
		var secret sql.NullString
		var granted bool
		err = FilesDB.QueryRow("SELECT binding,grant_hash IS NOT NULL FROM note_sync WHERE owner=? AND tool=? AND instance=?", owner, tool, q.Instance).Scan(&secret, &granted)
		if errors.Is(err, sql.ErrNoRows) {
			return result, nil
		}
		if err != nil {
			return nil, err
		}
		result["granted"] = granted
		if secret.Valid && q.Op == "read" {
			result["binding"], err = toolsecrets.Decrypt(key, scope, secret.String)
		}
	default:
		return nil, ErrRecordInput
	}
	return result, err
}

func NoteAccessFor(token string) (NoteAccess, error) {
	var a NoteAccess
	if len(token) != 69 || token[:5] != "bsn1_" {
		return a, ErrToolPermission
	}
	err := FilesDB.QueryRow("SELECT owner,tool,instance FROM note_sync WHERE grant_hash=?", imageDigest([]byte(token))).Scan(&a.Owner, &a.Tool, &a.Instance)
	if err != nil {
		return a, ErrToolPermission
	}
	member, e := GetMemberByID(a.Owner)
	if e != nil || member.Status != 1 {
		return a, ErrToolPermission
	}
	t, e := GetInstalledTool(a.Owner, a.Tool)
	if e != nil || t.Instance != a.Instance || !t.Permissions.SaveFiles || !t.Permissions.ReadFiles {
		return a, ErrToolPermission
	}
	a.Revision = t.Revision
	return a, nil
}

type syncNote struct {
	Content  *string `json:"content"`
	Pinned   bool    `json:"pinned"`
	Archived bool    `json:"archived"`
	Created  int64   `json:"createdAt"`
	Updated  int64   `json:"updatedAt"`
}
type NoteDelta struct {
	Dedup   bool      `json:"dedup,omitempty"`
	ID      string    `json:"id"`
	Version int64     `json:"version"`
	Seq     int64     `json:"seq,omitempty"`
	Note    *syncNote `json:"note"`
}
type NoteExchange struct {
	Op     string      `json:"op"`
	After  int64       `json:"after"`
	Rows   []NoteDelta `json:"rows"`
	Images []string    `json:"images"`
}

func (a NoteAccess) HasImage(key string, linked bool) (bool, error) {
	t, e := a.install()
	if e != nil {
		return false, e
	}
	if !imageKey.MatchString(key) {
		return false, ErrRecordInput
	}
	query := "SELECT EXISTS(SELECT 1 FROM tool_images WHERE owner=? AND tool=? AND root=? AND digest=?)"
	if linked {
		query = `SELECT EXISTS(SELECT 1 FROM records r JOIN tool_image_refs f ON r.seq=f.seq
 WHERE r.owner=? AND r.tool=? AND r.root=? AND r.namespace='nav-notes' AND r.bucket='notes' AND f.digest=?)`
	}
	var ok bool
	e = FilesDB.QueryRow(query, a.Owner, a.Tool, toolDataRoot(t), key).Scan(&ok)
	return ok, e
}

// The peer never receives link IDs, publishing bindings, drafts or trash.
// Versions are compared under the installation lock, before snapshotting.
func (a NoteAccess) Exchange(ctx context.Context, q NoteExchange) (any, error) {
	l := toolLock(a.Owner, a.Tool)
	l.Lock()
	defer l.Unlock()
	t, e := a.install()
	if e != nil {
		return nil, e
	}
	root := toolDataRoot(t)
	run := func(req RecordRequest) (RecordPage, error) {
		req.Name = "nav-notes"
		return recordPage(ctx, a.Owner, a.Tool, root, req)
	}
	switch q.Op {
	case "info":
		p, err := run(RecordRequest{Op: "get", Bucket: "settings", ID: "workspace"})
		if err != nil {
			return nil, err
		}
		if len(p.Rows) != 1 || p.Rows[0].Value == nil {
			return nil, ErrRecordInput
		}
		return map[string]any{"peer": imageDigest([]byte(a.Instance)), "tool": a.Tool}, nil
	case "changes":
		p, err := run(RecordRequest{Op: "changes", Bucket: "notes", After: q.After, Limit: 500})
		if err != nil {
			return nil, err
		}
		out := []NoteDelta{}
		for _, r := range p.Rows {
			var v struct{ Item *syncNote }
			if r.Value != nil {
				if json.Unmarshal(r.Value, &v) != nil || v.Item == nil || v.Item.Content == nil {
					return nil, ErrRecordInput
				}
			}
			out = append(out, NoteDelta{ID: r.ID, Version: r.Version, Seq: r.Seq, Note: v.Item})
		}
		return map[string]any{"rows": out, "more": p.More}, nil
	case "missing":
		if len(q.Images) > 500 {
			return nil, ErrRecordInput
		}
		missing := []string{}
		for _, key := range q.Images {
			found, err := a.HasImage(key, false)
			if err != nil {
				return nil, err
			}
			if !found {
				missing = append(missing, key)
			}
		}
		return missing, nil
	case "apply":
		if len(q.Rows) == 0 || len(q.Rows) > 30000 {
			return nil, ErrRecordInput
		}
	default:
		return nil, ErrRecordInput
	}
	now := time.Now()
	batch := []ToolRecord{}
	for _, change := range q.Rows {
		p, err := run(RecordRequest{Op: "get", Bucket: "notes", ID: change.ID})
		if err != nil {
			return nil, err
		}
		var current ToolRecord
		if len(p.Rows) > 0 {
			current = p.Rows[0]
		}
		if current.Version != change.Version {
			return nil, ErrRecordConflict
		}
		var value struct {
			Rank float64                    `json:"rank"`
			Item map[string]json.RawMessage `json:"item"`
		}
		if current.Value != nil && json.Unmarshal(current.Value, &value) != nil {
			return nil, ErrRecordInput
		}
		r := ToolRecord{Bucket: "notes", ID: change.ID, Version: change.Version}
		if n := change.Note; n != nil {
			if n.Content == nil || len(*n.Content) > 5_000_000 {
				return nil, ErrRecordInput
			}
			for _, match := range imageRef.FindAllStringSubmatch(*n.Content, -1) {
				ok, err := a.HasImage(match[1], false)
				if err != nil {
					return nil, err
				}
				if !ok {
					return nil, ErrInvalidImage
				}
			}
			if value.Item == nil {
				value.Rank = -float64(n.Created)
			}
			body, _ := json.Marshal(n)
			if err = json.Unmarshal(body, &value.Item); err != nil {
				return nil, err
			}
			value.Item["id"], _ = json.Marshal(change.ID)
			r.Value, err = json.Marshal(value)
			if err != nil {
				return nil, err
			}
		} else if current.Value != nil {
			id := fmt.Sprintf("sync-%d-%d", now.UnixNano(), len(batch))
			entry := map[string]any{"id": id, "item": value.Item, "kind": "notes", "index": 0, "deletedAt": now.UnixMilli()}
			if change.Dedup {
				entry["reason"] = "dedup"
			}
			trash, err := json.Marshal(map[string]any{"rank": -now.UnixMilli(), "item": entry})
			if err != nil {
				return nil, err
			}
			batch = append(batch, ToolRecord{Bucket: "trash", ID: id, Value: trash})
		}
		batch = append(batch, r)
	}
	if e = backupBeforeSync(a, root, now); e != nil {
		return nil, e
	}
	_, e = run(RecordRequest{Op: "batch", Rows: batch})
	return map[string]bool{"ok": e == nil}, e
}

func backupBeforeSync(a NoteAccess, root string, now time.Time) error {
	rows, err := FilesDB.Query(`SELECT bucket,body FROM records WHERE owner=? AND tool=? AND root=? AND namespace='nav-notes'
 AND body IS NOT NULL AND (bucket IN ('links','notes','trash') OR (bucket='settings' AND key='workspace'))
 ORDER BY json_extract(body,'$.rank')`, a.Owner, a.Tool, root)
	if err != nil {
		return err
	}
	defer rows.Close()
	var settings map[string]any
	groups := map[string][]json.RawMessage{"links": {}, "notes": {}, "trash": {}}
	for rows.Next() {
		var bucket string
		var b []byte
		if err = rows.Scan(&bucket, &b); err != nil {
			return err
		}
		if bucket == "settings" {
			if err = json.Unmarshal(b, &settings); err != nil {
				return err
			}
		} else {
			var record struct{ Item json.RawMessage }
			if err = json.Unmarshal(b, &record); err != nil {
				return err
			}
			groups[bucket] = append(groups[bucket], record.Item)
		}
	}
	if err = rows.Err(); err != nil {
		return err
	}
	if settings == nil {
		return ErrRecordInput
	}
	for k, v := range groups {
		settings[k] = v
	}
	settings["snapshotTime"] = now.UnixMilli()
	data, err := json.Marshal(settings)
	if err != nil {
		return err
	}
	return putToolResourceAt(a.Owner, fmt.Sprintf("%s/backups/before-sync-%d.json", root, now.UnixNano()), "application/json", bytes.NewReader(data))
}
