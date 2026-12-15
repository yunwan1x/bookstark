package controllers_test

import (
	"net/http"
	"strings"
	"testing"

	"bookstark/models"
)

// Assert what the browser actually gets, not just the existence of template branches.
func TestEditorAndAssetScriptDelivery(t *testing.T) {
	router, token := initAssetControllerTest(t)
	for _, kind := range []string{"html", "markdown"} {
		b := &models.Blog{BlogTitle: kind, BlogIdentify: "asset-" + kind, BlogType: "article", EditorType: kind, MemberID: 1}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
	}
	for _, test := range []struct {
		url                  string
		cherry, cm, terminal bool
	}{
		{"/tools", false, false, false},
		{"/tools?type=markdown", true, false, false},
		{"/tools?type=mindmap", false, false, false},
		{"/tools?draft=local", true, false, false},
		{"/tools?draft=local&type=drawing", true, false, false},
		{"/blogs/asset-html/edit", false, true, false},
		{"/blogs/asset-markdown/edit", true, false, false},
		{"/admin/assets", false, false, true},
		{"/admin/assets/ssh-hosts/123/docker", false, false, true},
		{"/admin/assets/ssh-hosts/123/files", false, true, false},
		{"/admin/assets/webdav-servers/123/files", false, true, false},
	} {
		rec := adminAssetRequest(router, token, http.MethodGet, test.url, nil)
		if rec.Code != http.StatusOK {
			t.Errorf("%s: status %d", test.url, rec.Code)
			continue
		}
		for script, want := range map[string]bool{
			"cherry-markdown.js":     test.cherry,
			"codemirror-html.min.js": test.cm,
			"xterm/xterm.js":         test.terminal,
			"xterm/addon-fit.js":     test.terminal,
			"code-editor-modal.js":   test.cm && strings.HasPrefix(test.url, "/admin/assets/"),
		} {
			if have := strings.Contains(rec.Body.String(), `src="/static/js/`+script+`?v=`); have != want {
				t.Errorf("%s: %s present=%t, want %t", test.url, script, have, want)
			}
		}
	}
}
