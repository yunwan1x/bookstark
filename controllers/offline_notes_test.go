package controllers_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"bookstark/middleware"
	"bookstark/models"
)

const (
	offlineAPI  = "/api/offline/v1/"
	offlinePush = offlineAPI + "notes/push"
	offlinePull = offlineAPI + "notes/pull?member_id=1"
)

// Run the actual deployed router and browser cookie/CSRF flow against temporary SQLite.
type offlineBrowser struct {
	t           *testing.T
	app         http.Handler
	token, csrf string
}

func testOfflineBrowser(t *testing.T, app http.Handler, member int64) offlineBrowser {
	t.Helper()
	m, err := models.GetMemberByID(member)
	if err != nil {
		t.Fatal(err)
	}
	jwt, err := middleware.GenerateToken(m.MemberID, m.Account, m.Role)
	if err != nil {
		t.Fatal(err)
	}
	b := offlineBrowser{t: t, app: app, token: jwt}
	r := b.request(offlineAPI+"session", nil, 200)
	if !strings.Contains(r.Body.String(), fmt.Sprintf(`"member_id":%d`, member)) {
		t.Fatal(r.Body)
	}
	for _, c := range r.Result().Cookies() {
		if c.Name == "csrf_token" {
			b.csrf = c.Value
		}
	}
	if b.csrf == "" {
		t.Fatal("session did not issue a CSRF cookie")
	}
	return b
}

func (b offlineBrowser) request(url string, body any, want int, owner ...string) *httptest.ResponseRecorder {
	b.t.Helper()
	method := http.MethodGet
	var buf bytes.Buffer
	if body != nil {
		method = http.MethodPost
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			b.t.Fatal(err)
		}
	}
	req := httptest.NewRequest(method, url, &buf)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-BookStark-Offline-Policy", "reject")
	if b.token != "" {
		req.AddCookie(&http.Cookie{Name: "token", Value: b.token})
	}
	if b.csrf != "" {
		req.AddCookie(&http.Cookie{Name: "csrf_token", Value: b.csrf})
		req.Header.Set("X-CSRF-Token", b.csrf)
	}
	for _, v := range owner {
		req.Header.Add("X-BookStark-Offline-Member", v)
	}
	w := httptest.NewRecorder()
	b.app.ServeHTTP(w, req)
	if (want == 403 || want == 404) && strings.Contains(w.Body.String(), `"current"`) {
		b.t.Fatal("a rejected request exposed content")
	}
	if w.Code != want {
		b.t.Fatalf("%s: got %d, expected %d: %s", url, w.Code, want, w.Body)
	}
	if strings.HasPrefix(url, offlineAPI) && (w.Header().Get("Cache-Control") != "private, no-store" || w.Header().Get("Access-Control-Allow-Origin") != "") {
		b.t.Fatalf("incorrect offline response policy: %v", w.Header())
	}
	return w
}

func (b offlineBrowser) push(op map[string]any) models.OfflineNoteAck {
	b.t.Helper()
	w := b.request(offlinePush, op, 200)
	var response struct{ Data models.OfflineNoteAck }
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || response.Data.BlogID <= 0 || response.Data.OpID != op["op_id"] || response.Data.MemberID != 1 {
		b.t.Fatalf("bad receipt %s: %v", w.Body, err)
	}
	return response.Data
}
func (b offlineBrowser) pull(after int64, limit int) models.OfflineNotePage {
	b.t.Helper()
	w := b.request(fmt.Sprintf("%s&after=%d&limit=%d", offlinePull, after, limit), nil, 200)
	var response struct{ Data models.OfflineNotePage }
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || response.Data.MemberID != 1 || response.Data.Notes == nil || response.Data.Removed == nil {
		b.t.Fatalf("bad page: %s (%v)", w.Body, err)
	}
	return response.Data
}

func TestOfflineNotesAccountCSRFAndScope(t *testing.T) {
	app, apiToken := initAssetControllerTest(t)
	guest := offlineBrowser{t: t, app: app}
	guest.request(offlineAPI+"session", nil, 401)
	guest.request(offlinePull, nil, 401)
	guest.request(offlinePush, map[string]any{}, 401)
	if r := adminAssetRequest(app, apiToken, http.MethodGet, offlineAPI+"session", nil); r.Code != 401 {
		t.Fatal("browser session required")
	}
	a := testOfflineBrowser(t, app, 1)
	op := map[string]any{"op_id": "op-create", "kind": "create", "member_id": 1, "blog_content": "A private note"}
	noCSRF := a
	noCSRF.csrf = ""
	if r := noCSRF.request(offlinePush, op, 403); !strings.Contains(r.Body.String(), `"csrf_error":true`) {
		t.Fatal(r.Body)
	}
	bMember := models.Member{Account: "local-b", Email: "test-b@example.invalid", Status: 1, Role: 1, CreateTime: time.Now()}
	if err := bMember.Insert(); err != nil {
		t.Fatal(err)
	}
	b := testOfflineBrowser(t, app, bMember.MemberID)
	b.request(offlinePull, nil, 403)
	b.request(offlinePush, op, 403)
	// Header check also covers existing API endpoints even when body has no owner.
	b.request("/api/blogs", map[string]any{"blog_type": "note", "blog_content": "must not be replayed"}, 403, "1")
	a.request(offlinePush, op, 403, "1", "2")
	a.request(offlineAPI+"notes/pull", nil, 403)
	a.request(offlinePull+"&limit=101", nil, 422)
	a.request(offlinePull+"&after=-1", nil, 422)
	for _, extra := range []string{"password", "labels", "visibility", "blog_type", "location_name"} {
		op[extra] = "unsupported"
		a.request(offlinePush, op, 422)
		delete(op, extra)
	}
	a.request(offlinePush, map[string]any{"op_id": "op-update", "kind": "update", "blog_id": 1, "member_id": 1, "blog_content": "no version"}, 422)
	original := a.push(op)
	if original.Replayed {
		t.Fatal("rejected request should not have a receipt")
	}
	otherPull := offlineAPI + "notes/pull?member_id=" + strconv.FormatInt(bMember.MemberID, 10)
	if w := b.request(otherPull, nil, 200); strings.Contains(w.Body.String(), "A private note") || !strings.Contains(w.Body.String(), `"notes":[]`) {
		t.Fatal(w.Body)
	}
	for _, kind := range []string{"update", "conflict_copy"} {
		b.request(offlinePush, map[string]any{"kind": kind, "member_id": bMember.MemberID, "op_id": kind, "blog_id": original.BlogID, "blog_content": "other", "base_version": 0}, 404)
	}
	op["member_id"] = bMember.MemberID
	op["blog_content"] = "B private note"
	b.request(offlinePush, op, 200)
	if page := a.pull(0, 30); len(page.Notes) != 1 || page.Notes[0].Content != "A private note" {
		t.Fatal(page)
	}
	if _, err := models.DB.Exec("UPDATE md_members SET status=0 WHERE member_id=?", bMember.MemberID); err != nil {
		t.Fatal(err)
	}
	b.request(offlinePush, op, 401)
}

func TestOfflineNotesReplayAndConflictCopy(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	create := map[string]any{"op_id": "create-once", "kind": "create", "member_id": 1, "blog_title": "我的标题", "blog_content": "原笔记"}
	original := a.push(create)
	// Server commit succeeded but the client did not receive the response.
	if replay := a.push(create); !replay.Replayed || replay.BlogID != original.BlogID || replay.Version != 1 {
		t.Fatal(replay)
	}
	create["blog_content"] = "different payload"
	if w := a.request(offlinePush, create, 409); !strings.Contains(w.Body.String(), "op_id_reused") {
		t.Fatal(w.Body)
	}
	update := map[string]any{"op_id": "update-1", "kind": "update", "member_id": 1, "blog_id": original.BlogID, "base_version": 1, "blog_content": "云端版", "blog_title": "不得改标题"}
	if ack := a.push(update); ack.Version != 2 || ack.BlogID != original.BlogID {
		t.Fatal(ack)
	}
	if replay := a.push(update); !replay.Replayed || replay.Version != 2 {
		t.Fatal(replay)
	}
	update["op_id"] = "update-2"
	update["blog_content"] = "未上传本机版"
	w := a.request(offlinePush, update, 409)
	var conflict struct {
		Reason  string
		Current models.OfflineNote
	}
	if err := json.Unmarshal(w.Body.Bytes(), &conflict); err != nil || conflict.Reason != "version_conflict" || conflict.Current.Content != "云端版" || conflict.Current.BlogID != original.BlogID || conflict.Current.Version != 2 || conflict.Current.Title != "我的标题" || conflict.Current.Modified.IsZero() {
		t.Fatal(w.Body, err)
	}
	update["kind"] = "conflict_copy"
	update["op_id"] = "copy-once"
	copyAck := a.push(update)
	if replay := a.push(update); !replay.Replayed || replay.BlogID != copyAck.BlogID || replay.BlogID == original.BlogID {
		t.Fatal(replay)
	}
	if n := len(a.pull(0, 30).Notes); n != 2 {
		t.Fatalf("expected 2 notes, got %d", n)
	}
	prev, err := models.GetBlogByID(original.BlogID)
	if err != nil || prev.BlogContent != "云端版" || prev.BlogTitle != "我的标题" || prev.Version != 2 {
		t.Fatalf("original changed %+v %v", prev, err)
	}
	copyNote, err := models.GetBlogByID(copyAck.BlogID)
	if err != nil || copyNote.BlogContent != "未上传本机版" || !strings.HasPrefix(copyNote.BlogTitle, "冲突副本") || copyNote.Visibility != 0 || copyNote.MemberID != 1 {
		t.Fatal(copyNote, err)
	}
}

func TestOfflineNotesOnlineEditsAndTombstones(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	insert := func(id, kind, editor, password string, visibility int) int64 {
		b := models.Blog{MemberID: 1, BlogIdentify: id, BlogTitle: id, BlogContent: "正文/" + id, BlogType: kind, EditorType: editor, Password: password, Visibility: visibility}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
		return b.BlogID
	}
	insert("public", "note", "markdown", "", 1)
	insert("article", "article", "markdown", "", 0)
	insert("html", "note", "html", "", 0)
	insert("encrypted", "note", "markdown", "test-password", 0)
	id := insert("eligible", "note", "markdown", "", 0)
	page := a.pull(0, 30)
	if len(page.Notes) != 1 || page.Notes[0].BlogID != id || page.Notes[0].Content != "正文/eligible" || page.Notes[0].Created.IsZero() {
		t.Fatal(page)
	}
	online, err := models.GetBlogByID(id)
	if err != nil {
		t.Fatal(err)
	}
	online.BlogContent = "来自旧编辑器"
	if err := online.Update(); err != nil {
		t.Fatal(err)
	}
	page = a.pull(page.Cursor, 30)
	if len(page.Notes) != 1 || page.Notes[0].Version != 2 || page.Notes[0].Content != online.BlogContent {
		t.Fatal(page)
	}
	if _, err := models.CreateShare("blog", id, 1, ""); err != nil {
		t.Fatal(err)
	}
	page = a.pull(page.Cursor, 30)
	if len(page.Notes) != 0 || len(page.Removed) != 1 || page.Removed[0] != id {
		t.Fatal(page)
	}
	a.request(offlinePush, map[string]any{"kind": "update", "member_id": 1, "op_id": "rejected", "blog_id": id, "blog_content": "不会覆盖分享", "base_version": 2}, 404)
	if err := models.DeleteShare("blog", id); err != nil {
		t.Fatal(err)
	}
	page = a.pull(page.Cursor, 30)
	if len(page.Notes) != 1 || page.Notes[0].BlogID != id {
		t.Fatal(page)
	}
	if err := models.DeleteBlog(id); err != nil {
		t.Fatal(err)
	}
	page = a.pull(page.Cursor, 30)
	if len(page.Notes) != 0 || len(page.Removed) != 1 || page.Removed[0] != id {
		t.Fatal(page)
	}
	if end := a.pull(page.Cursor, 30); end.HasMore || end.Cursor != page.Cursor || len(end.Removed) != 0 {
		t.Fatal(end)
	}
}
