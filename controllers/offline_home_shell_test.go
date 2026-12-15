package controllers_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOfflineHomeShellNeverContainsMemberData(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	user := testOfflineBrowser(t, app, 1)
	user.push(map[string]any{"kind": "create", "member_id": 1, "op_id": "shell-private", "blog_content": "SYNTHETIC_PRIVATE_NOTE"})
	guest := (offlineBrowser{t: t, app: app}).request("/pwa/shell/home", nil, 200)
	req := httptest.NewRequest("GET", "/pwa/shell/home?member_id=1&keyword=NEVER_REFLECT", nil)
	for k, v := range map[string]string{"token": user.token, "csrf_token": user.csrf, "lang": "en"} {
		req.AddCookie(&http.Cookie{Name: k, Value: v})
	}
	w := httptest.NewRecorder()
	app.ServeHTTP(w, req)
	if w.Code != 200 || w.Header().Get("X-BookStark-Shell") != "home-v1" || !strings.HasPrefix(w.Header().Get("Cache-Control"), "public,") || len(w.Result().Cookies()) != 0 || !bytes.Equal(guest.Body.Bytes(), w.Body.Bytes()) {
		t.Fatalf("shell must be a public, identical response regardless of account: status=%d", w.Code)
	}
	html := w.Body.String()
	for _, secret := range []string{"NEVER_REFLECT", "SYNTHETIC_PRIVATE_NOTE", user.token, user.csrf, `data-member="1"`, "ZgotmplZ"} {
		if strings.Contains(html, secret) {
			t.Fatal("private data or template error in layout")
		}
	}
	normal := user.request("/home", nil, 200)
	if normal.Header().Get("Cache-Control") != "private, no-store" || normal.Header().Get("X-BookStark-Shell") != "" || normal.Header().Get("X-BookStark-View") != "home-v1" || !strings.Contains(normal.Body.String(), `data-member="1"`) {
		t.Fatal("authenticated page must stay private")
	}
	for _, shared := range []string{`id="homeGrid"`, `id="homeCreate"`, `id="homeFilters"`, "/static/js/home.js?", "/static/js/local-first.js?", "/static/js/home-local.js?"} {
		if !strings.Contains(html, shared) || !strings.Contains(normal.Body.String(), shared) {
			t.Fatalf("missing shared markup or logic %q", shared)
		}
	}
	if !strings.Contains(html, `data-home-shell data-local-state="loading"`) || !strings.Contains(html, `id="bs-shell-gate"`) {
		t.Fatal("shell missing identity gate")
	}

	anon := (offlineBrowser{t: t, app: app}).request("/", nil, 200)
	if anon.Header().Get("X-BookStark-View") != "public-feed-v1" || strings.Contains(anon.Body.String(), "data-home-shell") {
		t.Fatal("anonymous root must remain public")
	}
	api := user.request("/api/home", nil, 200, "1")
	var summary struct {
		Member int64 `json:"member_id"`
	}
	if json.Unmarshal(api.Body.Bytes(), &summary) != nil || summary.Member != 1 || api.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatal("dashboard identity must be verified")
	}
	user.request("/api/home", nil, 403, "2")
}
