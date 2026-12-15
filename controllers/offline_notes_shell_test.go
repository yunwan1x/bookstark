package controllers_test

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOfflineNotesShellNeverContainsMemberData(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	user := testOfflineBrowser(t, app, 1)
	user.push(map[string]any{"kind": "create", "member_id": 1, "op_id": "shell-private", "blog_content": "SYNTHETIC_PRIVATE_NOTE"})
	guest := (offlineBrowser{t: t, app: app}).request("/pwa/shell/notes", nil, 200)
	req := httptest.NewRequest("GET", "/pwa/shell/notes?member_id=1&keyword=NEVER_REFLECT", nil)
	for k, v := range map[string]string{"token": user.token, "csrf_token": user.csrf, "lang": "en"} {
		req.AddCookie(&http.Cookie{Name: k, Value: v})
	}
	w := httptest.NewRecorder()
	app.ServeHTTP(w, req)
	if w.Code != 200 || w.Header().Get("X-BookStark-Shell") != "notes-v1" || !strings.HasPrefix(w.Header().Get("Cache-Control"), "public,") || len(w.Result().Cookies()) != 0 || !bytes.Equal(guest.Body.Bytes(), w.Body.Bytes()) {
		t.Fatalf("shell must be a public, identical response regardless of account: status=%d", w.Code)
	}
	html := w.Body.String()
	for _, secret := range []string{"NEVER_REFLECT", "SYNTHETIC_PRIVATE_NOTE", user.token, user.csrf, `data-member="1"`, "ZgotmplZ"} {
		if strings.Contains(html, secret) {
			t.Fatal("private data or template error in layout")
		}
	}
	normal := user.request("/notes", nil, 200)
	if normal.Header().Get("Cache-Control") != "private, no-store" || normal.Header().Get("X-BookStark-Shell") != "" || normal.Header().Get("X-BookStark-View") != "notes-v1" || !strings.Contains(normal.Body.String(), `data-member="1"`) {
		t.Fatal("authenticated page must stay private")
	}
	for _, shared := range []string{`id="composeCard"`, `id="notesTimeline"`, `id="editorOverlay"`, `id="noteViewerOverlay"`, "/static/js/notes.js?", "/static/js/local-first.js?", "bs:notes-ready"} {
		if !strings.Contains(html, shared) || !strings.Contains(normal.Body.String(), shared) {
			t.Fatalf("missing shared markup or logic %q", shared)
		}
	}
	if !strings.Contains(html, `data-local-state="loading" data-notes-shell`) || !strings.Contains(html, `id="bs-shell-gate"`) {
		t.Fatal("shell missing identity gate")
	}
}
