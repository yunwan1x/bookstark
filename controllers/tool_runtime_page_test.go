package controllers_test

import (
	"bookstark/models"
	"bytes"
	"encoding/json"
	"html"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"
)

func TestOfflineToolsShellNeverContainsMemberData(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	user := testOfflineBrowser(t, app, 1)
	tool := models.InstalledTool{ID: 12, Title: "PRIVATE_TOOL_TITLE", Content: "PRIVATE_TOOL_HTML", Revision: strings.Repeat("a", 64)}
	if err := models.SaveInstalledTool(1, tool, "", ""); err != nil {
		t.Fatal(err)
	}
	guest := (offlineBrowser{t: t, app: app}).request("/pwa/shell/tools", nil, 200)
	req := httptest.NewRequest("GET", "/pwa/shell/tools?member_id=1&id=12&return=NEVER_REFLECT", nil)
	for k, v := range map[string]string{"token": user.token, "csrf_token": user.csrf, "lang": "en"} {
		req.AddCookie(&http.Cookie{Name: k, Value: v})
	}
	w := httptest.NewRecorder()
	app.ServeHTTP(w, req)
	if w.Code != 200 || w.Header().Get("X-BookStark-Shell") != "tools-v1" || !strings.HasPrefix(w.Header().Get("Cache-Control"), "public,") ||
		len(w.Result().Cookies()) != 0 || !bytes.Equal(w.Body.Bytes(), guest.Body.Bytes()) {
		t.Fatal("tool shell must be identical for guests and authenticated users")
	}
	body := w.Body.String()
	for _, secret := range []string{"NEVER_REFLECT", tool.Title, tool.Content, tool.Revision, user.token, user.csrf, "data-member=\"1\"", "data-market-workspace=\"member-1\"", "ZgotmplZ"} {
		if strings.Contains(body, secret) {
			t.Fatal("private data or template error in tool shell")
		}
	}
	for _, want := range []string{"data-local-state=\"loading\"", "/static/js/local-first.js?", "/static/js/tool-runner.js?"} {
		if !strings.Contains(body, want) {
			t.Fatalf("missing tool shell dependency %q", want)
		}
	}
	for _, path := range []string{"/tools/run/12", "/shares?type=tool&status=installed"} {
		normal := user.request(path, nil, 200)
		if normal.Header().Get("Cache-Control") != "private, no-store" || normal.Header().Get("X-BookStark-Shell") != "" {
			t.Fatalf("%s must stay private", path)
		}
	}
}

func TestToolRuntimeLoginReturn(t *testing.T) {
	router, _ := initAssetControllerTest(t)
	for _, tc := range []struct{ next, want string }{
		{"/tools/run/12", "/tools/run/12"},
		{"/tools/run/-7", "/tools/run/-7"},
		{"/tools/run/12?view=voxel", "/tools/run/12?view=voxel"},
		{"/tools/run/12?view=other", "/"},
		{"/tools/run/12?view=voxel&view=voxel", "/"},
		{"/tools/run/12?view=voxel&return=%2Fmarket", "/"},
		{"/tools/run/12?return=%2Fmarket%3Fstatus%3Dinstalled", "/tools/run/12?return=%2Fmarket%3Fstatus%3Dinstalled"},
		{"/tools/run/12?return=" + url.QueryEscape("/shares?type=tool&category=image"), "/tools/run/12?return=" + url.QueryEscape("/shares?category=image&type=tool")},
		{"/tools/run/0", "/"}, {"/tools/run/01", "/"}, {"/tools/run/%31", "/"}, {"/tools/run/1/foo", "/"},
		{"//example.test/tools/run/12", "/"}, {"/tools/run/1?open=2", "/"},
		{"/tools/run/1?return=%2Fmarket&return=%2Fmarket", "/"},
		{"/tools/run/1?return=%2Fmarket&extra=1", "/"},
		{"/tools/run/1?return=" + url.QueryEscape("/shares?type=book"), "/"},
		{"/tools/run/1?return=" + url.QueryEscape("/shares?type=tool&server=x"), "/"},
		{"/tools/run/1?return=" + url.QueryEscape("/market?open=2"), "/"},
		{"/tools/run/1?return=" + url.QueryEscape("https://example.test/market"), "/"},
	} {
		w := adminAssetRequest(router, "", "GET", "/login?next="+url.QueryEscape(tc.next), nil)
		encoded, _ := json.Marshal(tc.want)
		if w.Code != 200 || !strings.Contains(w.Body.String(), "window.location.href = "+string(encoded)+";") {
			t.Errorf("login return for %q: want %q", tc.next, tc.want)
		}
	}
}

func TestInstalledToolRuntimeUsesPrivateStandalonePage(t *testing.T) {
	router, admin := initAssetControllerTest(t)
	for _, id := range []string{"12", "-7"} {
		path := "/tools/run/" + id + "?return=%2Fmarket%3Fstatus%3Dinstalled"
		guest := httptest.NewRecorder()
		router.ServeHTTP(guest, httptest.NewRequest("GET", path, nil))
		login, err := url.Parse(guest.Header().Get("Location"))
		if guest.Code != 302 || err != nil || login.Path != "/login" || login.Query().Get("next") != path {
			t.Fatalf("login return lost: %d %s", guest.Code, guest.Header().Get("Location"))
		}
		response := adminAssetRequest(router, admin, "GET", path, nil)
		if response.Code != 200 || response.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatal(response.Code, response.Body.String())
		}
		body := response.Body.String()
		for _, want := range []string{`class="tool-runtime-body"`, `id="toolRuntime"`, `id="toolRuntimeBack"`, `id="toolRuntimeFullscreen"`, `id="toolRuntimeSaveError"`, `id="toolRuntimeNewTab"`, `id="toolRuntimeClearData"`, `/static/css/html-frame.css`, `/static/js/tool-runner.js`, `/static/js/i18n.js`, `window.__I18N_MESSAGES`, `data-bs-action-dropdown-toggle`} {
			if !strings.Contains(body, want) {
				t.Fatalf("missing runtime %s", want)
			}
		}
		for _, old := range []string{`id="marketMain"`, `id="marketRunner"`, `id="marketSaveStatus"`, `class="site-footer`, `class="public-info"`, `/static/js/tool-market.js`} {
			if strings.Contains(body, old) {
				t.Fatalf("old market UI remained in runtime: %s", old)
			}
		}
	}
	for _, path := range []string{"/tools/run/0", "/tools/run/no-id"} {
		response := adminAssetRequest(router, admin, "GET", path, nil)
		if response.Code != 404 {
			t.Fatal("invalid runtime ID accepted")
		}
	}
	market := adminAssetRequest(router, admin, "GET", "/shares?type=tool", nil).Body.String()
	if strings.Contains(market, `id="marketRunner"`) || strings.Contains(market, `/static/js/tool-runner.js`) {
		t.Fatal("market still includes the old runner")
	}
}

func TestToolRuntimeInitialIdentityIsPrivateAndEscaped(t *testing.T) {
	router, admin := initAssetControllerTest(t)
	title := `收音机 </title><script id="runtime-injected">alert(1)</script>`
	for _, id := range []int64{12, -7} {
		tool := models.InstalledTool{ID: id, Title: title, Content: "PRIVATE_TOOL_HTML", Revision: strings.Repeat("a", 64), ToolMetadata: models.ToolMetadata{Category: "media", Icon: "github", IconStyle: "brands", IconColor: "#4F46E5"}}
		if err := models.SaveInstalledTool(1, tool, "", ""); err != nil {
			t.Fatal(err)
		}
		row, err := models.GetInstalledTool(1, id)
		if err != nil {
			t.Fatal(err)
		}
		if err := models.WriteInstalledToolValue(1, id, row.Revision, row.Instance, "set", "private", "PRIVATE_TOOL_VALUE"); err != nil {
			t.Fatal(err)
		}
		response := adminAssetRequest(router, admin, "GET", "/tools/run/"+strconv.FormatInt(id, 10), nil)
		body := response.Body.String()
		if response.Code != 200 || !strings.Contains(body, html.EscapeString(title)) || !strings.Contains(body, `class="fa-brands fa-github"`) || !strings.Contains(body, `--tool-icon-color:#4f46e5`) {
			t.Fatal("initial tool identity missing or invalid", response.Code, body)
		}
		for _, forbidden := range []string{`<script id="runtime-injected">`, "PRIVATE_TOOL_HTML", "PRIVATE_TOOL_VALUE", `id="toolRuntimeSkeleton"`, `skeleton-card-title`, `class="tool-runtime-title is-pending"`} {
			if strings.Contains(body, forbidden) {
				t.Fatal("unexpected initial runtime content:", forbidden)
			}
		}
	}
	other := &models.Member{Account: "runtime-other", Password: "test-password", Email: "runtime-other@example.test", Status: 0, Role: 1}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	if err := models.SaveInstalledTool(other.MemberID, models.InstalledTool{ID: 99, Title: "OTHER_ACCOUNT_TOOL_TITLE", Revision: "private-revision"}, "", ""); err != nil {
		t.Fatal(err)
	}
	body := adminAssetRequest(router, admin, "GET", "/tools/run/99", nil).Body.String()
	if strings.Contains(body, "OTHER_ACCOUNT_TOOL_TITLE") || !strings.Contains(body, `class="tool-runtime-title is-pending"`) {
		t.Fatal("another account's installed identity leaked")
	}
}

func TestLegacyToolOpenRedirectsToStandaloneRuntime(t *testing.T) {
	router, admin := initAssetControllerTest(t)
	response := adminAssetRequest(router, admin, "GET", "/market?open=-7&status=installed&category=image", nil)
	target, err := url.Parse(response.Header().Get("Location"))
	if response.Code != 302 || err != nil || target.Path != "/tools/run/-7" {
		t.Fatal(response.Code, response.Header().Get("Location"))
	}
	back, err := url.Parse(target.Query().Get("return"))
	if err != nil || back.Path != "/shares" || back.Query().Get("type") != "tool" || back.Query().Get("status") != "installed" || back.Query().Get("category") != "image" || back.Query().Has("open") {
		t.Fatal("legacy redirect lost market filters")
	}
}

func TestToolRuntimeVoxelViewRenders3DLoadingTheme(t *testing.T) {
	router, admin := initAssetControllerTest(t)
	voxelResp := adminAssetRequest(router, admin, "GET", "/tools/run/12?view=voxel", nil)
	if voxelResp.Code != 200 {
		t.Fatalf("voxel runtime status = %d", voxelResp.Code)
	}
	voxelBody := voxelResp.Body.String()
	for _, want := range []string{
		`--voxel-attic:url('/static/images/world-attic.webp?v=`,
		`<body class="tool-runtime-body" data-voxel`,
		`id="toolPullbar" data-voxel`,
		`id="toolRuntimeState" class="tool-runtime-state" data-voxel data-phase="loading"`,
		`class="voxel-stage-bay"`,
		`class="voxel-leds"`,
		`<p id="toolRuntimeHint">`,
		`href="/world"`,
	} {
		if !strings.Contains(voxelBody, want) {
			t.Errorf("voxel runtime page missing %q", want)
		}
	}

	plainResp := adminAssetRequest(router, admin, "GET", "/tools/run/12", nil)
	if plainResp.Code != 200 {
		t.Fatalf("plain runtime status = %d", plainResp.Code)
	}
	plainBody := plainResp.Body.String()
	for _, forbidden := range []string{`--voxel-attic`, `data-voxel`} {
		if strings.Contains(plainBody, forbidden) {
			t.Errorf("plain 2D runtime page must not include %q", forbidden)
		}
	}
	if !strings.Contains(plainBody, `<p id="toolRuntimeHint" hidden></p>`) {
		t.Errorf("plain 2D runtime page should keep hint hidden initially")
	}
}
