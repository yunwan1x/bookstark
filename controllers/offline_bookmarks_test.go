package controllers_test

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"

	"bookstark/models"
)

const (
	offlineBookmarkPush = offlineAPI + "bookmarks/push"
	offlineBookmarkPull = offlineAPI + "bookmarks/pull?member_id=1"
)

func (b offlineBrowser) bookmarkPage(after int64, limit int) models.OfflineBookmarkPage {
	b.t.Helper()
	w := b.request(fmt.Sprintf("%s&after=%d&limit=%d", offlineBookmarkPull, after, limit), nil, 200)
	var payload struct{ Data models.OfflineBookmarkPage }
	if err := json.Unmarshal(w.Body.Bytes(), &payload); err != nil || payload.Data.MemberID != 1 || payload.Data.Bookmarks == nil || payload.Data.Removed == nil {
		b.t.Fatal("invalid bookmark page", err, w.Body)
	}
	return payload.Data
}
func (b offlineBrowser) pushBookmark(op map[string]any) models.OfflineBookmarkAck {
	b.t.Helper()
	w := b.request(offlineBookmarkPush, op, 200, "1")
	var payload struct{ Data models.OfflineBookmarkAck }
	if err := json.Unmarshal(w.Body.Bytes(), &payload); err != nil || payload.Data.MemberID != 1 || payload.Data.OpID != op["op_id"] || payload.Data.BookmarkID <= 0 || payload.Data.Version <= 0 {
		b.t.Fatal("invalid bookmark receipt", err, w.Body)
	}
	return payload.Data
}

func TestOfflineBookmarksCreateReplayAndFieldWrites(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	create := map[string]any{"kind": "create", "op_id": "original", "member_id": 1, "title": "原题", "url": "https://example.invalid/item?q=1", "description": "说明"}
	first := a.pushBookmark(create)
	if ack := a.pushBookmark(create); !ack.Replayed || ack.BookmarkID != first.BookmarkID || ack.Version != first.Version {
		t.Fatal(ack)
	}
	create["title"] = "would overwrite"
	if w := a.request(offlineBookmarkPush, create, 409); !strings.Contains(w.Body.String(), "op_id_reused") {
		t.Fatal(w.Body)
	}
	create["op_id"] = "other-create"
	if w := a.request(offlineBookmarkPush, create, 409); !strings.Contains(w.Body.String(), "duplicate_url") || strings.Contains(w.Body.String(), "current") {
		t.Fatal(w.Body)
	}
	page := a.bookmarkPage(0, 30)
	if len(page.Bookmarks) != 1 || page.Bookmarks[0].Title != "原题" || page.Bookmarks[0].Labels == nil || page.Bookmarks[0].Version != first.Version || page.Bookmarks[0].Created.IsZero() {
		t.Fatal(page)
	}
	write := func(name, kind, field string, value any, version int64) models.OfflineBookmarkAck {
		t.Helper()
		return a.pushBookmark(map[string]any{"member_id": 1, "op_id": name, "kind": kind, "bookmark_id": first.BookmarkID, "base_version": version, field: value})
	}
	title := write("title", "title", "title", "改名", first.Version)
	description := write("clear", "description", "description", "", title.Version)
	pinned := write("pin", "set_pinned", "is_pinned", true, description.Version)
	if ack := write("pin", "set_pinned", "is_pinned", true, description.Version); !ack.Replayed || ack.Version != pinned.Version {
		t.Fatal(ack)
	}
	if ack := write("pin-again", "set_pinned", "is_pinned", true, pinned.Version); ack.Replayed || ack.Version != pinned.Version {
		t.Fatal(ack)
	}
	changed := a.bookmarkPage(page.Cursor, 30)
	if len(changed.Bookmarks) != 1 || changed.Bookmarks[0].Title != "改名" || changed.Bookmarks[0].Description != "" || !changed.Bookmarks[0].Pinned || changed.Bookmarks[0].URL != create["url"] {
		t.Fatal(changed)
	}
	stale := map[string]any{"member_id": 1, "op_id": "stale", "bookmark_id": first.BookmarkID, "kind": "title", "title": "stale local", "base_version": first.Version}
	w := a.request(offlineBookmarkPush, stale, 409)
	var conflict struct {
		Reason  string
		Current models.OfflineBookmark
	}
	if err := json.Unmarshal(w.Body.Bytes(), &conflict); err != nil || conflict.Reason != "version_conflict" || conflict.Current.Title != "改名" || conflict.Current.Version != pinned.Version {
		t.Fatal(w.Body, err)
	}
	write("unpin", "set_pinned", "is_pinned", false, pinned.Version)
	stored, err := models.GetBookmarkByID(first.BookmarkID)
	if err != nil || stored.IsPublic || stored.IsPinned || stored.Title != "改名" || stored.OrderSort != 1 || stored.MemberID != 1 {
		t.Fatal(stored, err)
	}
}

func TestOfflineBookmarksShareRevocationAndLabels(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	a.request("/api/bookmarks", map[string]any{"title": "from browser", "url": "http://example.invalid/old", "labels": "alpha"}, 200)
	page := a.bookmarkPage(0, 30)
	if len(page.Bookmarks) != 1 || len(page.Bookmarks[0].Labels) != 1 || page.Bookmarks[0].Labels[0] != "alpha" {
		t.Fatal(page)
	}
	id := page.Bookmarks[0].BookmarkID
	label := models.Label{LabelName: "beta"}
	if err := label.Insert(); err != nil {
		t.Fatal(err)
	}
	if err := models.BindLabels(label.LabelID, []int64{id}, "bookmark"); err != nil {
		t.Fatal(err)
	}
	page = a.bookmarkPage(page.Cursor, 30)
	if len(page.Bookmarks) != 1 || strings.Join(page.Bookmarks[0].Labels, ",") != "alpha,beta" {
		t.Fatal(page)
	}
	label.LabelName = "gamma"
	if err := label.Update(); err != nil {
		t.Fatal(err)
	}
	page = a.bookmarkPage(page.Cursor, 30)
	if len(page.Bookmarks) != 1 || strings.Join(page.Bookmarks[0].Labels, ",") != "alpha,gamma" {
		t.Fatal(page)
	}
	edit := map[string]any{"member_id": 1, "kind": "description", "description": "preserve labels", "op_id": "field", "bookmark_id": id, "base_version": page.Bookmarks[0].Version}
	a.pushBookmark(edit)
	if labels, err := models.GetLabelsByResource(id, "bookmark"); err != nil || len(labels) != 2 {
		t.Fatal(labels, err)
	}
	if err := models.UnbindLabels(label.LabelID, []int64{id}, "bookmark"); err != nil {
		t.Fatal(err)
	}
	page = a.bookmarkPage(page.Cursor, 30)
	if len(page.Bookmarks) != 1 || strings.Join(page.Bookmarks[0].Labels, ",") != "alpha" {
		t.Fatal(page)
	}
	edit["op_id"] = "stale-while-shared"
	assertRevoked := func() {
		t.Helper()
		page = a.bookmarkPage(page.Cursor, 30)
		if len(page.Bookmarks) != 0 || len(page.Removed) != 1 || page.Removed[0] != id {
			t.Fatal(page)
		}
		a.request(offlineBookmarkPush, edit, 404)
	}
	if _, err := models.CreateShare("bookmark", id, 1, ""); err != nil {
		t.Fatal(err)
	}
	assertRevoked()
	if err := models.DeleteShare("bookmark", id); err != nil {
		t.Fatal(err)
	}
	page = a.bookmarkPage(page.Cursor, 30)
	if len(page.Bookmarks) != 1 || page.Bookmarks[0].BookmarkID != id {
		t.Fatal(page)
	}
	if err := models.ToggleBookmarkPublic(id, true); err != nil {
		t.Fatal(err)
	}
	assertRevoked()
	if err := models.ToggleBookmarkPublic(id, false); err != nil {
		t.Fatal(err)
	}
	page = a.bookmarkPage(page.Cursor, 30)
	if len(page.Bookmarks) != 1 || page.Bookmarks[0].BookmarkID != id {
		t.Fatal(page)
	}
	if err := models.DeleteBookmark(id); err != nil {
		t.Fatal(err)
	}
	assertRevoked()
}

func TestOfflineBookmarksAccountsAndValidation(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	guest := offlineBrowser{t: t, app: app}
	op := map[string]any{"member_id": 1, "op_id": "same-id", "kind": "create", "title": "A private", "url": "https://example.invalid/"}
	guest.request(offlineBookmarkPull, nil, 401)
	guest.request(offlineBookmarkPush, op, 401)
	noCSRF := a
	noCSRF.csrf = ""
	noCSRF.request(offlineBookmarkPush, op, 403)
	a.request(offlineBookmarkPull+"&limit=0", nil, 422)
	for _, key := range []string{"labels", "label", "order_sort", "is_public", "favicon"} {
		op[key] = true
		a.request(offlineBookmarkPush, op, 422)
		delete(op, key)
	}
	for _, address := range []string{"file:///tmp/local", "https://", "http://:123/path", "relative/path", "https://user@example.invalid/", "https://example.invalid/" + strings.Repeat("x", 2048)} {
		op["url"] = address
		a.request(offlineBookmarkPush, op, 422)
	}
	op["url"] = "https://example.invalid/"
	original := a.pushBookmark(op)
	other := models.Member{Account: "bookmark-b", Email: "bm-b@example.invalid", Status: 1, Role: 1, CreateTime: time.Now()}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	b := testOfflineBrowser(t, app, other.MemberID)
	b.request(offlineBookmarkPull, nil, 403)
	b.request(offlineBookmarkPush, op, 403)
	op["member_id"] = other.MemberID
	op["title"] = "B private"
	b.request(offlineBookmarkPush, op, 403, "1")
	// The same URL and op_id are independent in a different member's vault.
	b.request(offlineBookmarkPush, op, 200)
	own := fmt.Sprintf("%sbookmarks/pull?member_id=%d", offlineAPI, other.MemberID)
	if w := b.request(own, nil, 200); strings.Contains(w.Body.String(), "A private") || !strings.Contains(w.Body.String(), "B private") {
		t.Fatal(w.Body)
	}
	b.request(offlineBookmarkPush, map[string]any{"member_id": other.MemberID, "kind": "title", "title": "changed", "op_id": "cannot-edit", "bookmark_id": original.BookmarkID, "base_version": original.Version}, 404)
	secret := models.Bookmark{MemberID: 1, URL: "https://private@example.invalid/", Title: "do not include this"}
	if err := secret.Insert(); err != nil {
		t.Fatal(err)
	}
	if page := a.bookmarkPage(0, 30); len(page.Bookmarks) != 1 || page.Bookmarks[0].Title != "A private" {
		t.Fatal(page)
	}
}
