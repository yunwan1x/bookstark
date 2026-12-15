package controllers_test

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOfflineBookmarkShellEmptyAndPublic(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	user := testOfflineBrowser(t, app, 1)
	guest := offlineBrowser{t: t, app: app}
	plain := guest.request("/pwa/shell/bookmarks", nil, 200)
	req := httptest.NewRequest("GET", "/pwa/shell/bookmarks?label=PRIVATE_TEST_TOKEN&member_id=1", nil)
	for k, v := range map[string]string{"token": user.token, "csrf_token": user.csrf, "lang": "en"} {
		req.AddCookie(&http.Cookie{Name: k, Value: v})
	}
	w := httptest.NewRecorder()
	app.ServeHTTP(w, req)
	if w.Code != 200 || w.Header().Get("X-BookStark-Shell") != "bookmarks-v1" || !strings.HasPrefix(w.Header().Get("Cache-Control"), "public,") || len(w.Result().Cookies()) != 0 || !bytes.Equal(plain.Body.Bytes(), w.Body.Bytes()) {
		t.Fatalf("shell must not depend on cookies or request data; status %d", w.Code)
	}
	html := w.Body.String()
	for _, secret := range []string{"PRIVATE_TEST_TOKEN", user.token, user.csrf, `data-member="1"`, "ZgotmplZ"} {
		if strings.Contains(html, secret) {
			t.Fatal("private data or template error in bookmark shell")
		}
	}
	normal := user.request("/bookmarks", nil, 200)
	if normal.Header().Get("Cache-Control") != "private, no-store" || normal.Header().Get("X-BookStark-Shell") != "" || normal.Header().Get("X-BookStark-View") != "bookmarks-v1" || !strings.Contains(normal.Body.String(), `data-member="1"`) {
		t.Fatal("normal page must stay private")
	}
	for _, shared := range []string{`id="bm-list"`, `id="bm-add-btn"`, `id="bm-search"`, `id="bm-pagination"`, "/static/js/bookmarks.js?", "/static/js/local-first.js?"} {
		if !strings.Contains(html, shared) || !strings.Contains(normal.Body.String(), shared) {
			t.Fatalf("missing shared markup or logic %q", shared)
		}
	}
	if !strings.Contains(html, `data-local-state="loading" data-bookmarks-shell`) || !strings.Contains(html, `id="bs-shell-gate"`) {
		t.Fatal("bookmark shell missing gate")
	}
	public := guest.request("/bookmarks", nil, 200)
	if strings.Contains(public.Body.String(), `id="bm-add-btn"`) || strings.Contains(public.Body.String(), "/static/js/local-first.js?") {
		t.Fatal("guest page must not initialize private data")
	}
}
