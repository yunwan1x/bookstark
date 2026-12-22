package models

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestToolRecords(t *testing.T) {
	path := filepath.Join(t.TempDir(), "files.db")
	old := FilesDB
	FilesDB = nil
	if err := InitFilesDB(path); err != nil {
		t.Fatal(err)
	}
	defer func() { FilesDB.Close(); FilesDB = old }()
	q := RecordRequest{Op: "batch", Name: "test", Rows: []ToolRecord{{Bucket: "notes", ID: "a", Value: json.RawMessage(`{"content":"中文关键词"}`)}, {Bucket: "notes", ID: "b", Value: json.RawMessage(`{"content":"hello"}`)}}}
	run := func(q RecordRequest) RecordPage {
		t.Helper()
		p, e := recordPage(context.Background(), 1, 2, "root", q)
		if e != nil {
			t.Fatal(e)
		}
		return p
	}
	p := run(q)
	cursor := p.Rows[1].Seq
	if run(q).Rows[1].Seq != cursor {
		t.Fatal("non-idempotent")
	}
	q.Rows[0].Version = 1
	q.Rows[0].Value = nil
	q.Rows[1].Value = json.RawMessage(`{"content":"changed"}`)
	if _, err := recordPage(context.Background(), 1, 2, "root", q); !errors.Is(err, ErrRecordConflict) {
		t.Fatal(err)
	}
	if err := InitFilesDB(path); err != nil {
		t.Fatal(err)
	}
	read := RecordRequest{Op: "query", Name: "test", Bucket: "notes", Search: "关键词"}
	if len(run(read).Rows) != 1 {
		t.Fatal("search/rollback")
	}
	read.Search = ""
	read.Limit = 1
	read.Desc = true
	if page := run(read); !page.More || page.Rows[0].ID != "b" {
		t.Fatal(page)
	}
	for _, scope := range []struct {
		m, i int64
		r    string
	}{{2, 2, "root"}, {1, 3, "root"}, {1, 2, "new"}} {
		if p, e := recordPage(context.Background(), scope.m, scope.i, scope.r, read); e != nil || len(p.Rows) != 0 {
			t.Fatal(e, p)
		}
	}
	q.Rows = q.Rows[:1]
	run(q)
	read.Op = "changes"
	read.After = cursor
	if page := run(read); len(page.Rows) != 1 || page.Rows[0].Value != nil || page.Rows[0].Version != 2 {
		t.Fatal(page)
	}
	if err := ClearToolRecords(1, 2, "root"); err != nil {
		t.Fatal(err)
	}
	read.After = 0
	if len(run(read).Rows) != 0 {
		t.Fatal("clear")
	}
}

func TestToolRecordLargeWorkspace(t *testing.T) {
	path := filepath.Join(t.TempDir(), "files.db")
	old := FilesDB
	FilesDB = nil
	if err := InitFilesDB(path); err != nil {
		t.Fatal(err)
	}
	defer func() { FilesDB.Close(); FilesDB = old }()
	run := func(req RecordRequest) RecordPage {
		t.Helper()
		p, err := recordPage(context.Background(), 7, 24, "root", req)
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	q := RecordRequest{Op: "batch", Name: "nav-notes"}
	for i := 0; i < 5000; i++ {
		value, _ := json.Marshal(map[string]any{"item": map[string]string{"content": strings.Repeat("a", 1024)}})
		q.Rows = append(q.Rows, ToolRecord{Bucket: "notes", ID: strconv.Itoa(i), Value: value})
	}
	start := time.Now()
	last := run(q).Rows[4999].Seq
	t.Logf("5000 inserts: %s", time.Since(start))
	q.Rows = []ToolRecord{{Bucket: "notes", ID: "15", Version: 1, Value: json.RawMessage(`{"item":{"content":"edited record"}}`)}}
	run(q)
	p := run(RecordRequest{Name: q.Name, Op: "changes", Bucket: "notes", After: last})
	if p.More || len(p.Rows) != 1 || p.Rows[0].ID != "15" {
		t.Fatalf("delta: %d", len(p.Rows))
	}
	if len(run(RecordRequest{Name: q.Name, Op: "query", Bucket: "notes", Search: "edited"}).Rows) != 1 {
		t.Fatal("nested search")
	}
	if len(run(RecordRequest{Name: q.Name, Op: "changes", Bucket: "links"}).Rows) != 0 {
		t.Fatal("unexpected bucket")
	}
}
