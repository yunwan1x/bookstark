package models

import (
	"context"
	"database/sql/driver"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"bookstark/conf"

	"modernc.org/sqlite"
)

func TestOfflineNotesConcurrentRetries(t *testing.T) {
	initAssetTestDB(t)
	create := OfflineNoteMutation{MemberID: 1, OpID: "simultaneous-create", Kind: "create", Content: "initial"}
	// Race multiple tabs plus resumed service worker, all retrying the same operation.
	const count = 12
	type result struct {
		ack *OfflineNoteAck
		err error
	}
	run := func(op OfflineNoteMutation, unique bool) []result {
		got := make([]result, count)
		var wg sync.WaitGroup
		start := make(chan struct{})
		for i := range got {
			wg.Add(1)
			go func(i int, m OfflineNoteMutation) {
				defer wg.Done()
				<-start
				if unique {
					m.OpID = fmt.Sprintf("device-%d", i)
					m.Content = fmt.Sprintf("write %d", i)
				}
				got[i].ack, got[i].err = PushOfflineNote(context.Background(), 1, m)
			}(i, op)
		}
		close(start)
		wg.Wait()
		return got
	}
	creates := run(create, false)
	applied := 0
	var id int64
	for _, r := range creates {
		if r.err != nil {
			t.Fatal(r.err)
		}
		if id != 0 && id != r.ack.BlogID {
			t.Fatal("same op created multiple notes")
		}
		id = r.ack.BlogID
		if !r.ack.Replayed {
			applied++
		}
	}
	if applied != 1 {
		t.Fatal("wrong number of creates:", applied)
	}
	// Distinct writes with the same base must not overwrite each other.
	base := 1
	update := OfflineNoteMutation{MemberID: 1, Kind: "update", BlogID: id, BaseVersion: &base}
	updates := run(update, true)
	final, err := GetBlogByID(id)
	if err != nil || final.Version != 2 {
		t.Fatal(final, err)
	}
	applied = 0
	for _, r := range updates {
		var conflict *OfflineNoteConflict
		switch {
		case r.err == nil:
			if r.ack.Version != 2 || r.ack.Replayed {
				t.Fatal(r.ack)
			}
			applied++
		case errors.As(r.err, &conflict):
			if conflict.Current.Version != 2 || conflict.Current.Content != final.BlogContent {
				t.Fatal(conflict)
			}
		default:
			t.Fatal(r.err)
		}
	}
	if applied != 1 {
		t.Fatalf("wanted a single accepted write, got %d", applied)
	}
	var receipts int
	if err := DB.QueryRow("SELECT COUNT(*) FROM md_offline_note_receipts").Scan(&receipts); err != nil || receipts != 2 {
		t.Fatal(receipts, err)
	}
}

func TestOfflineNotesCursorBootstrapAndPaging(t *testing.T) {
	initAssetTestDB(t)
	ctx := context.Background()
	var ids []int64
	for i := 0; i < 4; i++ {
		b := Blog{MemberID: 1, BlogType: "note", BlogIdentify: fmt.Sprintf("note-%d", i), BlogContent: strings.Repeat("X", 400000)}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
		ids = append(ids, b.BlogID)
	}
	// Emulate upgrading a database with existing notes and no change index.
	if _, err := DB.Exec("DELETE FROM md_offline_note_changes"); err != nil {
		t.Fatal(err)
	}
	if err := initOfflineNotes(); err != nil {
		t.Fatal(err)
	}
	first, err := PullOfflineNotes(ctx, 1, 0, 30)
	if err != nil || !first.HasMore || len(first.Notes) != 2 {
		t.Fatalf("page count or budget: %v", err)
	}
	seen := map[int64]int{}
	for _, note := range first.Notes {
		seen[note.BlogID] = note.Version
	}
	// Edit an already delivered item while paginating. It must be seen again.
	changed, err := GetBlogByID(first.Notes[0].BlogID)
	if err != nil {
		t.Fatal(err)
	}
	changed.BlogContent = "race with the original snapshot"
	if err := changed.Update(); err != nil {
		t.Fatal(err)
	}
	page := first
	for i := 0; page.HasMore; i++ {
		if i > len(ids) {
			t.Fatal("unbounded pagination")
		}
		next, err := PullOfflineNotes(ctx, 1, page.Cursor, 1)
		if err != nil || len(next.Notes) != 1 || next.Cursor <= page.Cursor {
			t.Fatal("bad bookmark", err)
		}
		page = next
		seen[page.Notes[0].BlogID] = page.Notes[0].Version
	}
	if seen[changed.BlogID] != 2 || len(seen) != len(ids) {
		t.Fatal(seen)
	}
	if err := initOfflineNotes(); err != nil {
		t.Fatal(err)
	}
	next, err := PullOfflineNotes(ctx, 1, page.Cursor, 30)
	if err != nil || len(next.Notes) != 0 || next.HasMore || next.Cursor != page.Cursor {
		t.Fatal("repeated init reset progress", err)
	}
	var count int
	if err := DB.QueryRow("SELECT count(*) FROM md_offline_note_changes").Scan(&count); err != nil || count != len(ids) {
		t.Fatal("index did not compact", err)
	}
}

func TestOfflineNotesCrashBeforeCommit(t *testing.T) {
	const key = "BOOKSTARK_TEST_OFFLINE_CRASH_DATABASE"
	op := OfflineNoteMutation{MemberID: 1, OpID: "crash-between-writes", Kind: "create", Content: "saved exactly once"}
	if path := os.Getenv(key); path != "" {
		// Only the subprocess receives this function. Exit during receipt
		// finalization, after the note & change index but before COMMIT. This
		// bypasses even deferred rollbacks, unlike an ordinary Go error.
		conf.LoadDefaults()
		if err := sqlite.RegisterScalarFunction("end_offline_test_process", 0, func(_ *sqlite.FunctionContext, _ []driver.Value) (driver.Value, error) {
			os.Exit(27)
			return nil, nil
		}); err != nil {
			t.Fatal(err)
		}
		if err := InitDB(path); err != nil {
			t.Fatal(err)
		}
		DB.SetMaxOpenConns(1)
		if _, err := DB.Exec(`CREATE TEMP TRIGGER simulate_crash BEFORE UPDATE ON md_offline_note_receipts
           BEGIN SELECT end_offline_test_process(); END`); err != nil {
			t.Fatal(err)
		}
		_, err := PushOfflineNote(context.Background(), 1, op)
		t.Fatalf("crash point not reached: %v", err)
	}
	assetTestDBMu.Lock()
	t.Cleanup(func() {
		if DB != nil {
			_ = DB.Close()
			DB = nil
		}
		assetTestDBMu.Unlock()
	})
	dbPath := filepath.Join(t.TempDir(), "crash.db")
	cmd := exec.Command(os.Args[0], "-test.run=^TestOfflineNotesCrashBeforeCommit$")
	cmd.Env = append(os.Environ(), key+"="+dbPath)
	output, err := cmd.CombinedOutput()
	var ex *exec.ExitError
	if !errors.As(err, &ex) || ex.ExitCode() != 27 {
		t.Fatalf("child did not reach injected exit: %v %s", err, output)
	}
	conf.LoadDefaults()
	if err := InitDB(dbPath); err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{"md_blogs", "md_offline_note_changes", "md_offline_note_receipts"} {
		var n int
		if err := DB.QueryRow("SELECT count(*) FROM " + table).Scan(&n); err != nil || n != 0 {
			t.Fatalf("partial commit in %s: %d %v", table, n, err)
		}
	}
	ack, err := PushOfflineNote(context.Background(), 1, op)
	if err != nil || ack.Replayed {
		t.Fatal(ack, err)
	}
	if err := DB.Close(); err != nil {
		t.Fatal(err)
	}
	if err := InitDB(dbPath); err != nil {
		t.Fatal(err)
	}
	again, err := PushOfflineNote(context.Background(), 1, op)
	if err != nil || !again.Replayed || again.BlogID != ack.BlogID {
		t.Fatal(again, err)
	}
	notes, err := PullOfflineNotes(context.Background(), 1, 0, 30)
	if err != nil || len(notes.Notes) != 1 || notes.Notes[0].Content != op.Content {
		t.Fatal(notes, err)
	}
}

func TestOfflineNotesTitleRequiresExplicitVersionedUpdate(t *testing.T) {
	initAssetTestDB(t)
	ctx := context.Background()
	a, err := PushOfflineNote(ctx, 1, OfflineNoteMutation{MemberID: 1, Kind: "create", OpID: "new-title-1", Title: "原名", Content: "初稿"})
	if err != nil {
		t.Fatal(err)
	}
	update := OfflineNoteMutation{MemberID: 1, Kind: "update", OpID: "new-title-2", BlogID: a.BlogID, BaseVersion: &a.Version, Title: "旧客户端", Content: "第二版"}
	b, err := PushOfflineNote(ctx, 1, update)
	if err != nil {
		t.Fatal(err)
	}
	doc, err := GetBlogByID(a.BlogID)
	if err != nil || doc.BlogTitle != "原名" {
		t.Fatalf("unexpected overwrite: %+v %v", doc, err)
	}
	update.OpID, update.UpdateTitle, update.Title = "new-title-3", true, "  新标题  "
	var conflict *OfflineNoteConflict
	if _, err := PushOfflineNote(ctx, 1, update); !errors.As(err, &conflict) {
		t.Fatalf("expected stale version: %v", err)
	}
	update.BaseVersion = &b.Version
	if _, err := PushOfflineNote(ctx, 1, update); err != nil {
		t.Fatal(err)
	}
	if ack, err := PushOfflineNote(ctx, 1, update); err != nil || !ack.Replayed {
		t.Fatalf("retry: %+v %v", ack, err)
	}
	doc, err = GetBlogByID(a.BlogID)
	if err != nil || doc.BlogTitle != "新标题" || doc.BlogContent != "第二版" || doc.Version != b.Version+1 {
		t.Fatalf("title and content not saved together: %+v %v", doc, err)
	}
}
