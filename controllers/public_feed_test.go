package controllers_test

import (
	"bookstark/middleware"
	"bookstark/models"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestPublicNotesPagingAndPrivacy(t *testing.T) {
	router, _ := initAssetControllerTest(t)
	for i := 0; i <= 22; i++ {
		id := "timeline-" + strconv.Itoa(i)
		b := &models.Blog{BlogIdentify: id, BlogTitle: id, BlogType: "note", MemberID: 1, BlogContent: "**Sample**", Visibility: 1}
		if i == 0 {
			b.Visibility = 0
			b.BlogContent = "PRIVATE_TIMELINE"
		}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
	}
	for _, tc := range []struct {
		page, size, count int
		prev, next        bool
	}{
		{1, 10, 10, false, true}, {2, 10, 10, true, true}, {3, 10, 2, true, false}, {1, 22, 22, false, false},
	} {
		path := func(page int) string {
			return "/notes/public?page=" + strconv.Itoa(page) + "&page_size=" + strconv.Itoa(tc.size)
		}
		w := adminAssetRequest(router, "", "GET", path(tc.page), nil)
		body := w.Body.String()
		if w.Code != 200 || strings.Contains(body, "PRIVATE_TIMELINE") || strings.Count(body, "\"blog_identify\"") != tc.count {
			t.Errorf("%s: unexpected public notes", path(tc.page))
		}
		if !strings.Contains(body, "/static/js/marked.min.js") || !strings.Contains(body, "NotesApp.renderNoteCard(b, false)") {
			t.Fatal("missing public preview renderer")
		}
		for rel, enabled := range map[string]bool{"prev": tc.prev, "next": tc.next} {
			page := tc.page + 1
			if rel == "prev" {
				page = tc.page - 1
			}
			if strings.Contains(body, "rel=\""+rel+"\"") != enabled || (enabled && !strings.Contains(body, strings.ReplaceAll(path(page), "&", "&amp;"))) {
				t.Errorf("%s: incorrect %s link", path(tc.page), rel)
			}
		}
	}
}

func TestPublicFeedPrivacyFiltersAndRendering(t *testing.T) {
	router, token := initAssetControllerTest(t)
	for i, name := range []string{"公开文章一", "公开速记二", "PRIVATE_SENTINEL", "加密文章"} {
		kind := "article"
		if i == 1 {
			kind = "note"
		}
		b := &models.Blog{BlogTitle: name, BlogIdentify: "public-test-" + string(rune('a'+i)), MemberID: 1, BlogType: kind, BlogContent: "正文内容，记录知识与思考。", Visibility: 1}
		if i == 1 {
			b.BlogContent = "## Markdown heading\n\n**正文内容**，记录知识与思考。\n\n- List item\n\n> Quote\n\n```js\nconst safe = '<script>';\n```\n\n![截图](/static/icon-192.png)\n\n<script>window.__noteXss=true</script>\n\n" + strings.Repeat("A full paragraph that must never be clipped.\n\n", 30) + "LAST_VISIBLE_NOTE_LINE"
		}
		if i == 2 {
			b.Visibility = 0
		}
		if i == 3 {
			b.Password = "secret"
			b.BlogContent = "PROTECTED_SENTINEL"
		}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
		if err := models.BindLabelsFromNames(b.BlogID, "blog", []string{"教育", "心理", "PRIVATE_LABEL", "PROTECTED_LABEL"}[i]); err != nil {
			t.Fatal(err)
		}
		if _, err := models.DB.Exec("UPDATE md_blogs SET create_time=?,modify_time=? WHERE blog_id=?", time.Date(2026, 1, i+1, 0, 0, 0, 0, time.UTC), time.Date(2026, 2, 4-i, 0, 0, 0, 0, time.UTC), b.BlogID); err != nil {
			t.Fatal(err)
		}
	}
	book := &models.Book{BookName: "公开书籍", Identify: "public-book", MemberID: 1, Description: "测试书籍简介", CreateTime: time.Now()}
	if err := book.Insert(); err != nil {
		t.Fatal(err)
	}
	if _, err := models.CreateShare("book", book.BookID, 1, ""); err != nil {
		t.Fatal(err)
	}
	for _, pub := range []bool{true, false} {
		name := "PUBLIC_BOOKMARK"
		if !pub {
			name = "PRIVATE_BOOKMARK"
		}
		b := &models.Bookmark{Title: name, URL: "https://example.com/" + name, MemberID: 1, IsPublic: pub}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
		if err := models.BindLabelsFromNames(b.BookmarkID, "bookmark", name+"_LABEL"); err != nil {
			t.Fatal(err)
		}
	}
	for _, path := range []string{"/", "/shares", "/shares?type=note", "/shares?type=book", "/shares?type=bookmark", "/?sort=updated", "/?label=教育", "/?type=note", "/?type=book", "/?type=bookmark", "/?type=bookmark&sort=updated", "/?type=bookmark&keyword=nomatch", "/?type=bookmark&label=PRIVATE_BOOKMARK_LABEL", "/?keyword=不存在", "/?page=2", "/?label=%27%20OR%201=1--"} {
		for _, auth := range []string{"", token} {
			if !strings.HasPrefix(path, "/shares") && auth != "" {
				continue
			} // Personal home is intentionally separate.
			w := adminAssetRequest(router, auth, "GET", path, nil)
			if w.Code != 200 {
				t.Fatalf("%s: %d %s", path, w.Code, w.Body.String())
			}
			html := w.Body.String()
			if strings.Contains(html, `>PRIVATE_BOOKMARK<`) || strings.Contains(html, `>PRIVATE_BOOKMARK_LABEL<`) {
				t.Fatal("private bookmark leaked")
			}
			if path == "/?type=bookmark" && (!strings.Contains(html, `class="bm-row"`) || !strings.Contains(html, `target="_blank"`)) {
				t.Fatal("missing public bookmark row")
			}
			for _, private := range []string{"PRIVATE_SENTINEL", "PRIVATE_LABEL", "PROTECTED_SENTINEL", "PROTECTED_LABEL"} {
				if strings.Contains(html, private) {
					t.Fatalf("%s leaked %s", path, private)
				}
			}
			if !strings.Contains(html, "public-layout") || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
				t.Fatal("missing visitor layout/cache policy")
			}
			if auth != "" && (!strings.Contains(html, `id="main-nav"`) || strings.Contains(html, `class="sh-page"`)) {
				t.Fatal("signed-in layout not unified")
			}
			if auth == "" && strings.Contains(html, `data-public-action=`) {
				t.Fatal("anonymous management controls leaked")
			}
			if path == "/?type=note" && strings.Contains(html, "公开文章一") {
				t.Fatal("type filter failed")
			}
			if path == "/?label=教育" && strings.Contains(html, "公开速记二") {
				t.Fatal("label filter failed")
			}
			if path == "/?sort=updated" && strings.Index(html, "公开文章一") > strings.Index(html, "加密文章") {
				t.Fatal("updated sort failed")
			}
			if path == "/" && strings.Index(html, "公开文章一") < strings.Index(html, "加密文章") {
				t.Fatal("published sort failed")
			}
			if path == "/" && (strings.Contains(html, `public-note-card`) || !strings.Contains(html, `public-items-news`)) {
				t.Fatal("default must be news")
			}
			if path == "/?type=note" && (!strings.Contains(html, `public-note-card`) || strings.Contains(html, `<h2><a href="/shares/public-test-b"`)) {
				t.Fatal("notes should be body-first")
			}
			if path == "/?type=note" && strings.Contains(html, `public-read-link`) {
				t.Fatal("note list should not show redundant detail link")
			}
			if path == "/?type=book" && !strings.Contains(html, `public-book-cover`) {
				t.Fatal("missing bookshelf")
			}
		}
	}
	if dir := os.Getenv("PUBLIC_FEED_SNAPSHOT_DIR"); dir != "" {
		if _, err := models.DB.Exec("UPDATE md_blogs SET is_pinned=1 WHERE blog_identify IN ('public-test-a','public-test-b')"); err != nil {
			t.Fatal(err)
		}
		if _, err := models.DB.Exec("UPDATE md_shares SET is_pinned=1 WHERE share_type='book'"); err != nil {
			t.Fatal(err)
		}
		for _, lang := range []string{"zh", "en"} {
			for _, kind := range []string{"article", "note", "book", "bookmark"} {
				for _, signedIn := range []bool{false, true} {
					req := httptest.NewRequest("GET", "/shares?type="+kind, nil)
					name := "public-feed-" + lang + "-" + kind
					if signedIn {
						req.Header.Set("Authorization", "Token "+token)
						name += "-auth"
					}
					req.AddCookie(&http.Cookie{Name: "lang", Value: lang})
					w := httptest.NewRecorder()
					router.ServeHTTP(w, req)
					if err := os.WriteFile(filepath.Join(dir, name+".html"), w.Body.Bytes(), 0600); err != nil {
						t.Fatal(err)
					}
				}
			}
		}
	}
}

func TestUnifiedFeedManagementPrivacyAndLoginReturn(t *testing.T) {
	router, adminToken := initAssetControllerTest(t)
	owner := &models.Member{Account: "reader-owner", Email: "owner@example.test", Password: "test-only", Role: 1, Status: 1, CreateTime: time.Now()}
	if err := owner.Insert(); err != nil {
		t.Fatal(err)
	}
	other := &models.Member{Account: "reader-other", Email: "other@example.test", Password: "test-only", Role: 1, Status: 1, CreateTime: time.Now()}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	ownerToken, _ := middleware.GenerateToken(owner.MemberID, owner.Account, owner.Role)
	otherToken, _ := middleware.GenerateToken(other.MemberID, other.Account, other.Role)
	blog := &models.Blog{BlogTitle: "Owner public", BlogIdentify: "owned-public", MemberID: owner.MemberID, BlogType: "article", BlogContent: "Original retained", Visibility: 1}
	if err := blog.Insert(); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		token     string
		canManage bool
	}{{"", false}, {ownerToken, true}, {otherToken, false}, {adminToken, true}} {
		w := adminAssetRequest(router, tc.token, "GET", "/shares?type=article", nil)
		if w.Code != 200 {
			t.Fatal(w.Code, w.Body.String())
		}
		if strings.Contains(w.Body.String(), `data-public-action="unpublish"`) != tc.canManage {
			t.Fatal("incorrect ownership controls")
		}
	}
	endpoint := "/api/shares/blog/" + strconv.FormatInt(blog.BlogID, 10)
	if w := adminAssetRequest(router, otherToken, "DELETE", endpoint, nil); w.Code != 403 {
		t.Fatal("non-owner unpublish allowed", w.Code)
	}
	if w := adminAssetRequest(router, ownerToken, "PATCH", endpoint+"/pin", nil); w.Code != 403 {
		t.Fatal("non-admin pin allowed", w.Code)
	}
	if w := adminAssetRequest(router, ownerToken, "DELETE", endpoint, nil); w.Code != 200 {
		t.Fatal(w.Code, w.Body.String())
	}
	saved, err := models.GetBlogByID(blog.BlogID)
	if err != nil || saved.Visibility != 0 || saved.BlogContent != "Original retained" {
		t.Fatal("unpublish must preserve original and make private")
	}
	for _, token := range []string{"", adminToken} {
		if w := adminAssetRequest(router, token, "GET", "/shares", nil); strings.Contains(w.Body.String(), "Owner public") {
			t.Fatal("unpublished entry remains public")
		}
	}
	for _, next := range []string{"/shares?type=note&label=教育&sort=updated&page=2", "https://evil.example/", "//evil.example/", "/shares\\evil.example/"} {
		w := adminAssetRequest(router, "", "GET", "/login?next="+url.QueryEscape(next), nil)
		if w.Code != 200 {
			t.Fatal(w.Code)
		}
		if strings.HasPrefix(next, "/shares?") {
			if !strings.Contains(w.Body.String(), `window.location.href = "/shares?`) {
				t.Fatal("login return lost")
			}
		} else if !strings.Contains(w.Body.String(), `window.location.href = "/"`) {
			t.Fatal("unsafe login return")
		}
	}
}

func TestPublicCommentGuestNicknameIsRequestScoped(t *testing.T) {
	router, token := initAssetControllerTest(t)
	for _, signedIn := range []bool{false, true} {
		req := httptest.NewRequest("GET", "/shares?type=note", nil)
		req.RemoteAddr = "203.0.113.24:1234"
		if signedIn {
			req.Header.Set("Authorization", "Token "+token)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != 200 || w.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatal("personalized comment nickname must not be cached", w.Code)
		}
		if strings.Contains(w.Body.String(), `"guestName":"203.0.113.24"`) == signedIn {
			t.Fatal("IP nickname must be populated only for this anonymous request")
		}
		if signedIn && !strings.Contains(w.Body.String(), `"guestName":""`) {
			t.Fatal("signed-in guest nickname must remain a valid JavaScript string")
		}
	}
}

func TestPublicTagsAdminSettings(t *testing.T) {
	router, token := initAssetControllerTest(t)
	values := map[string]string{"public_feed_tags_article": `{"mode":"manual","labels":[]}`}
	if w := adminAssetRequest(router, "", "PUT", "/api/admin/settings", values); w.Code != 401 {
		t.Fatal("anonymous update allowed", w.Code)
	}
	if w := adminAssetRequest(router, token, "PUT", "/api/admin/settings", values); w.Code != 200 {
		t.Fatal(w.Code, w.Body.String())
	}
	if models.GetPublicTagConfig("article").Mode != "manual" {
		t.Fatal("not persisted")
	}
	values["public_feed_tags_article"] = `{"mode":"bad"}`
	if w := adminAssetRequest(router, token, "PUT", "/api/admin/settings", values); w.Code != 400 {
		t.Fatal("invalid settings accepted", w.Code)
	}
	if models.GetPublicTagConfig("article").Mode != "manual" {
		t.Fatal("invalid save changed state")
	}
	w := adminAssetRequest(router, token, "GET", "/admin/system", nil)
	if w.Code != 200 || strings.Count(w.Body.String(), `class="public-tag-editor"`) != 4 {
		t.Fatal("settings panel missing", w.Code)
	}
	if dir := os.Getenv("PUBLIC_FEED_SNAPSHOT_DIR"); dir != "" {
		if err := os.WriteFile(filepath.Join(dir, "public-tag-settings.html"), w.Body.Bytes(), 0600); err != nil {
			t.Fatal(err)
		}
	}
}

func TestPublicRadioLinkRemoved(t *testing.T) {
	router, _ := initAssetControllerTest(t)
	blog := &models.Blog{BlogTitle: "Radio", BlogIdentify: "radio-web", MemberID: 1, BlogType: "article", BlogContent: "radio", Visibility: 1}
	if err := blog.Insert(); err != nil {
		t.Fatal(err)
	}
	w := adminAssetRequest(router, "", "GET", "/shares?type=book", nil)
	if w.Code != 200 {
		t.Fatal(w.Code, w.Body.String())
	}
	body := w.Body.String()
	if strings.Contains(body, `href="/shares/radio-web"`) || strings.Contains(body, "public-radio-footer") {
		t.Fatalf("public radio widget must not render the full-radio footer link")
	}
	if !strings.Contains(body, `data-hls-src="/static/tv-preview/hls.min.js`) {
		t.Fatalf("public radio audio element must expose lazy hls.js script path")
	}
}

func TestPublicFeedFragmentPrivacyAndCache(t *testing.T) {
	router, token := initAssetControllerTest(t)
	note := &models.Blog{BlogTitle: "AJAX note", BlogIdentify: "ajax-note", BlogType: "note", BlogContent: "</script><script>window.injected=true</script>", MemberID: 1, Visibility: 1}
	if err := note.Insert(); err != nil {
		t.Fatal(err)
	}
	protected := &models.Blog{BlogTitle: "Protected", BlogIdentify: "ajax-protected", BlogType: "note", BlogContent: "FRAGMENT_PRIVATE_CONTENT", Password: "secret", MemberID: 1, Visibility: 1}
	if err := protected.Insert(); err != nil {
		t.Fatal(err)
	}
	for _, auth := range []string{"", token} {
		req := httptest.NewRequest("GET", "/shares?type=note", nil)
		req.Header.Set("X-BookStark-Feed", "content")
		if auth != "" {
			req.Header.Set("Authorization", "Token "+auth)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != 200 {
			t.Fatal(w.Code, w.Body.String())
		}
		html := w.Body.String()
		for _, forbidden := range []string{"<!doctype", `id="publicRadioAudio"`, "FRAGMENT_PRIVATE_CONTENT", "<script>window.injected"} {
			if strings.Contains(html, forbidden) {
				t.Fatalf("fragment contains %s", forbidden)
			}
		}
		if !strings.Contains(html, `class="public-content"`) || !strings.Contains(html, `type="application/json"`) {
			t.Fatal("missing fragment state")
		}
		if w.Header().Get("Cache-Control") != "private, no-store" || w.Header().Get("Vary") != "X-BookStark-Feed" {
			t.Fatal("fragment cache policy")
		}
		if auth == "" && strings.Contains(html, `data-public-action=`) {
			t.Fatal("guest management controls leaked")
		}
	}
}

// The sharer isn't necessarily the editor. Avoid per-card DB work.
func TestPublicFeedManagementBatch(t *testing.T) {
	router, admin := initAssetControllerTest(t)
	account := func(name string) (int64, string) {
		m := &models.Member{Account: name, Email: name + "@example.test", Password: "fixture-only", Role: 1, Status: 1, CreateTime: time.Now()}
		if err := m.Insert(); err != nil {
			t.Fatal(err)
		}
		tok, err := middleware.GenerateToken(m.MemberID, m.Account, m.Role)
		if err != nil {
			t.Fatal(err)
		}
		return m.MemberID, tok
	}
	ownerID, owner := account("feed-owner")
	sharerID, sharer := account("feed-sharer")
	for i := 0; i < 15; i++ {
		key := "batchcard" + strconv.Itoa(i) + "end"
		b := &models.Book{BookName: key, Identify: "edit-only-" + key, MemberID: ownerID, CreateTime: time.Now()}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
		if _, err := models.CreateShare("book", b.BookID, sharerID, ""); err != nil {
			t.Fatal(err)
		}
		a := &models.Blog{BlogTitle: key, BlogIdentify: "article-" + key, MemberID: ownerID, BlogType: "article", BlogContent: "body", Visibility: 1}
		if err := a.Insert(); err != nil {
			t.Fatal(err)
		}
		if i%2 == 0 {
			if _, err := models.CreateShare("blog", a.BlogID, sharerID, ""); err != nil {
				t.Fatal(err)
			}
		}
	}
	// Zero idle connections: each standalone DB operation returns a connection.
	// Allow noise from the async visit-log flusher. This is not a latency test.
	models.DB.SetMaxIdleConns(0)
	defer models.DB.SetMaxIdleConns(5)
	for _, kind := range []string{"article", "book"} {
		check := func(token, keyword string, want int) int64 {
			before := models.DB.Stats().MaxIdleClosed
			w := adminAssetRequest(router, token, "GET", "/shares?type="+kind+"&keyword="+keyword, nil)
			n := models.DB.Stats().MaxIdleClosed - before
			if got := strings.Count(w.Body.String(), `data-public-action="unpublish"`); w.Code != 200 || got != want {
				t.Fatalf("%s status=%d controls=%d want=%d", kind, w.Code, got, want)
			}
			if kind == "book" && strings.Contains(w.Body.String(), "/books/edit-only-batchcard0end/edit") != (want > 0) {
				t.Fatal("book edit link mismatch")
			}
			return n
		}
		small := check(owner, "batchcard0end", 1)
		full := check(owner, "batchcard", 15)
		t.Logf("%s DB returns 1 row: %d, 15 rows: %d", kind, small, full)
		if full > small+4 {
			t.Errorf("%s: per-card queries appeared", kind)
		}
		check("", "batchcard", 0)
		check(sharer, "batchcard", 0)
		check(admin, "batchcard", 15)
	}
	w := adminAssetRequest(router, "", "GET", "/api/shares?type=book&keyword=batchcard", nil)
	if w.Code != 200 || !strings.Contains(w.Body.String(), "batchcard") {
		t.Fatal("missing public list")
	}
	for _, key := range []string{"edit-only-", "OwnerID", "owner_id", "BookIdentify", "book_identify"} {
		if strings.Contains(w.Body.String(), key) {
			t.Fatal("management-only key in public JSON", key)
		}
	}
}
