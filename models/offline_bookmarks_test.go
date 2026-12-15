package models

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
)

func TestOfflineBookmarksBootstrapAndConcurrentCreate(t *testing.T) {
	initAssetTestDB(t)
	for _, item := range []*Bookmark{
		{MemberID: 1, URL: "https://example.invalid/private", Title: "private"},
		{MemberID: 1, URL: "https://example.invalid/public", Title: "public", IsPublic: true},
		{MemberID: 1, URL: "https://example.invalid/shared", Title: "shared"},
	} {
		if err := item.Insert(); err != nil {
			t.Fatal(err)
		}
		if item.Title == "shared" {
			if _, err := CreateShare("bookmark", item.BookmarkID, 1, ""); err != nil {
				t.Fatal(err)
			}
		}
	}
	if _, err := DB.Exec("DELETE FROM md_offline_bookmark_changes"); err != nil {
		t.Fatal(err)
	}
	if err := initOfflineBookmarks(); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	page, err := PullOfflineBookmarks(ctx, 1, 0, 30)
	if err != nil || len(page.Bookmarks) != 1 || page.Bookmarks[0].Title != "private" {
		t.Fatal(page, err)
	}
	if err := initOfflineBookmarks(); err != nil {
		t.Fatal(err)
	}
	empty, err := PullOfflineBookmarks(ctx, 1, page.Cursor, 30)
	if err != nil || empty.Cursor != page.Cursor || len(empty.Bookmarks) != 0 || len(empty.Removed) != 0 {
		t.Fatal(empty, err)
	}

	const count = 8
	var ops [count]OfflineBookmarkMutation
	var acks [count]*OfflineBookmarkAck
	var errs [count]error
	var wg sync.WaitGroup
	start := make(chan struct{})
	url := "https://example.invalid/new"
	for i := range ops {
		title := fmt.Sprintf("client-%d", i)
		ops[i] = OfflineBookmarkMutation{MemberID: 1, OpID: fmt.Sprintf("new-%d", i), Kind: "create", URL: &url, Title: &title}
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			acks[i], errs[i] = PushOfflineBookmark(ctx, 1, ops[i])
		}(i)
	}
	close(start)
	wg.Wait()
	winner := -1
	for i, e := range errs {
		if e == nil {
			if winner >= 0 {
				t.Fatal("two clients inserted the same URL")
			}
			winner = i
		} else if !errors.Is(e, ErrBookmarkDuplicateURL) {
			t.Fatal(e)
		}
	}
	if winner < 0 {
		t.Fatal("no winner")
	}
	win := acks[winner]
	replay, err := PushOfflineBookmark(ctx, 1, ops[winner])
	if err != nil || !replay.Replayed || replay.BookmarkID != win.BookmarkID || replay.Version != win.Version {
		t.Fatal(replay, err)
	}
	delta, err := PullOfflineBookmarks(ctx, 1, page.Cursor, 1)
	if err != nil || delta.HasMore || len(delta.Bookmarks) != 1 || delta.Bookmarks[0].Title != *ops[winner].Title {
		t.Fatal(delta, err)
	}
	// Confirm that dirty receipts cannot survive a rollback or change the
	// original, even when the statement itself has already modified the row.
	if _, err := DB.Exec(`CREATE TRIGGER reject_bookmark_receipt BEFORE UPDATE ON md_offline_item_receipts
        WHEN NEW.entity='bookmark' BEGIN SELECT RAISE(ROLLBACK,'receipt failure'); END`); err != nil {
		t.Fatal(err)
	}
	title := "new title"
	edit := OfflineBookmarkMutation{MemberID: 1, OpID: "edit", Kind: "title", BookmarkID: win.BookmarkID, BaseVersion: win.Version, Title: &title}
	if _, err := PushOfflineBookmark(ctx, 1, edit); err == nil {
		t.Fatal("expected rollback")
	}
	if _, err := DB.Exec("DROP TRIGGER reject_bookmark_receipt"); err != nil {
		t.Fatal(err)
	}
	afterRollback, err := PullOfflineBookmarks(ctx, 1, delta.Cursor, 30)
	if err != nil || len(afterRollback.Bookmarks) != 0 || afterRollback.Cursor != delta.Cursor {
		t.Fatal(afterRollback, err)
	}
	ack, err := PushOfflineBookmark(ctx, 1, edit)
	if err != nil || ack.Replayed || ack.Version <= win.Version {
		t.Fatal(ack, err)
	}
}
