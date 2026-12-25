package controllers_test

import (
	"bookstark/conf"
	"bookstark/middleware"
	"bookstark/models"
	"bookstark/tools"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func openBuiltin(t *testing.T, router http.Handler, token, key string) int64 {
	t.Helper()
	w := adminAssetRequest(router, token, "POST", "/api/tool-builtins/"+key, nil)
	var result map[string]int64
	if w.Code != 200 || w.Header().Get("Cache-Control") != "private, no-store" ||
		json.Unmarshal(w.Body.Bytes(), &result) != nil || len(result) != 1 ||
		result["id"] == 0 || result["id"] >= 1<<53 {
		t.Fatalf("open %s: %d %s", key, w.Code, w.Body.String())
	}
	return result["id"]
}

func TestBuiltinToolRequiresAuthAndCSRF(t *testing.T) {
	router, token := initAssetControllerTest(t)
	const route = "/api/tool-builtins/vault"
	request := func(r *http.Request, want int) {
		t.Helper()
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("request: %d, want %d: %s", w.Code, want, w.Body.String())
		}
	}
	request(httptest.NewRequest("POST", route, nil), 401)
	jwt, err := middleware.GenerateToken(1, conf.App.AdminAccount, middleware.RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest("POST", route, nil)
	r.AddCookie(&http.Cookie{Name: "token", Value: jwt})
	r.AddCookie(&http.Cookie{Name: "csrf_token", Value: "test-csrf"})
	request(r, 403)
	if w := adminAssetRequest(router, token, "POST", "/api/tool-builtins/terminal", nil); w.Code != 404 {
		t.Fatalf("unlisted tool: %d", w.Code)
	}
	if items, err := models.ListInstalledTools(1); err != nil || len(items) != 0 {
		t.Fatalf("unexpected install: %+v, %v", items, err)
	}
	r.Header.Set("X-CSRF-Token", "test-csrf")
	request(r, 200)
}

func TestBuiltinToolLazyInstalls(t *testing.T) {
	router, token := initAssetControllerTest(t)
	if err := models.BatchUpdateSettings(map[string]string{"tool_market_enabled": "0"}); err != nil {
		t.Fatal(err)
	}
	for i, key := range []string{"vault", "tv", "radio"} {
		id := openBuiltin(t, router, token, key)
		row, err := models.GetInstalledTool(1, id)
		if err != nil {
			t.Fatal(err)
		}
		if row.SourceKind != "builtin" || row.Source != "builtin:"+key || row.Spatial == nil ||
			row.Spatial.Template != key || row.Revision == "" || row.Title == "" ||
			row.Permissions.SocketTCP || row.Permissions.ReadFiles != (key == "vault") || row.Permissions.SaveFiles != (key == "vault") {
			t.Fatalf("unexpected %s: %+v", key, row)
		}
		program, _, err := models.GetInstalledToolRuntime(1, id, "", "")
		if err != nil || !strings.Contains(program.Content, "app.js") || len(program.PackageFiles) < 3 {
			t.Fatalf("missing program: %s, %v", key, err)
		}
		if key == "vault" {
			for _, file := range []string{"font-awesome.css", "fa-solid-900.woff2", "dialog.css", "components.css", "vault-crypto-compat.js", "jsQR.js", "qrcode.js"} {
				if _, err := models.GetDAVNode(1, row.Assets+"/"+file); err != nil {
					t.Fatalf("missing bundled vault file %s: %v", file, err)
				}
			}
		}
		if openBuiltin(t, router, token, key) != id {
			t.Fatal("id changed")
		}
		again, err := models.GetInstalledTool(1, id)
		if err != nil || again.Instance != row.Instance || again.Assets != row.Assets {
			t.Fatal("reopening reinstalled this program")
		}
		if items, err := models.ListInstalledTools(1); err != nil || len(items) != i+1 {
			t.Fatalf("unexpected install count %d: %v", len(items), err)
		}
		if w := adminAssetRequest(router, token, "PUT", fmt.Sprintf("/api/tool-installs/%d", id), map[string]any{}); w.Code != 403 {
			t.Fatalf("reserved id accepted by marketplace: %d", w.Code)
		}
	}
}

func TestBuiltinToolUpdateKeepsMemberData(t *testing.T) {
	router, token := initAssetControllerTest(t)
	id := openBuiltin(t, router, token, "vault")
	before, err := models.GetInstalledTool(1, id)
	if err != nil {
		t.Fatal(err)
	}
	if err = models.WriteInstalledToolValue(1, id, before.Revision, before.Instance, "set", "language", "en"); err != nil {
		t.Fatal(err)
	}
	set := models.ToolFileOperation{Op: "secret_set", Path: "test-vault", Value: "private test ciphertext"}
	if _, err = models.ExecuteToolFileOperation(1, id, before.Revision, before.Instance, set); err != nil {
		t.Fatal(err)
	}
	if _, err = models.DB.Exec("UPDATE md_tool_installs SET revision='older' WHERE tool_id=? AND member_id=1", id); err != nil {
		t.Fatal(err)
	}
	if openBuiltin(t, router, token, "vault") != id {
		t.Fatal("upgrading changed tool identity")
	}
	now, err := models.GetInstalledTool(1, id)
	if err != nil || now.Instance != before.Instance || now.Assets == before.Assets || now.Revision != before.Revision {
		t.Fatalf("upgrade: %+v, %v", now, err)
	}
	get := models.ToolFileOperation{Op: "secret_get", Path: set.Path}
	if value, err := models.ExecuteToolFileOperation(1, id, now.Revision, now.Instance, get); err != nil || value != set.Value {
		t.Fatalf("lost vault on upgrade: %v", err)
	}
	if values, err := models.GetInstalledToolValues(1, id); err != nil || values["language"] != "en" {
		t.Fatal("lost settings on upgrade")
	}
	other := &models.Member{Account: "other-builtin", Password: "test-only", Role: 1}
	if err = other.Insert(); err != nil {
		t.Fatal(err)
	}
	otherToken, err := models.CreateApiToken(other.MemberID, "test")
	if err != nil {
		t.Fatal(err)
	}
	otherID := openBuiltin(t, router, otherToken.Token, "vault")
	otherRow, err := models.GetInstalledTool(other.MemberID, otherID)
	if err != nil || otherRow.Instance == now.Instance {
		t.Fatal("cross-member instance")
	}
	if value, err := models.ExecuteToolFileOperation(other.MemberID, otherID, otherRow.Revision, otherRow.Instance, get); err != nil || value != nil {
		t.Fatal("cross-member vault content")
	}
}

func TestBuiltinToolRecognizesOnlyTrustedMarketArchive(t *testing.T) {
	router, token := initPackageWorkflow(t)
	files := make(map[string][]byte)
	assets, err := tools.Assets("vault-2fa", os.DirFS("static"), os.DirFS("templates"))
	if err != nil {
		t.Fatal(err)
	}
	for _, asset := range assets {
		files[asset.Name] = asset.Data
	}
	install := func() int64 {
		t.Helper()
		up := packageWorkflowUploadOK(t, router, token, files, 0)
		pub := packageWorkflowPublish(t, router, token, up, "1.2.1", "login")
		w := adminAssetRequest(router, token, "PUT", fmt.Sprintf("/api/tool-installs/%d", up.ID), map[string]any{"revision": pub.Revision})
		if w.Code != 200 {
			t.Fatalf("install: %d %s", w.Code, w.Body.String())
		}
		return up.ID
	}
	real := install()
	// Same manifest, appearance, permissions, version, title and file count.
	original := files["app.js"]
	files["app.js"] = append(original, []byte("\n// modified")...)
	other := install()
	for id, expected := range map[int64]bool{real: true, other: false} {
		row, err := models.GetInstalledTool(1, id)
		if err != nil || allowVaultSnapshot(1, row) != expected {
			t.Fatalf("unexpected offline vault grant for tool %d: %v", id, err)
		}
	}
	if err := models.PatchInstalledTool(1, other, nil, new(int64)); err != nil {
		t.Fatal(err)
	}
	before, err := models.GetInstalledTool(1, real)
	if err != nil {
		t.Fatal(err)
	}
	if id := openBuiltin(t, router, token, "vault"); id != real {
		t.Fatalf("did not reuse exact installation %d, got %d", real, id)
	}
	after, err := models.GetInstalledTool(1, real)
	if err != nil || before.Assets != after.Assets || before.Instance != after.Instance || after.SourceKind != "package" {
		t.Fatal("market installation was modified")
	}
	if err := models.DeleteInstalledTool(1, real, before.Revision, before.Instance); err != nil {
		t.Fatal(err)
	}
	id := openBuiltin(t, router, token, "vault")
	if id == other || id == real {
		t.Fatal("untrusted archive acted as built-in")
	}
	if items, err := models.ListInstalledTools(1); err != nil || len(items) != 2 {
		t.Fatal("unrelated install was replaced")
	}
	row, err := models.GetInstalledTool(1, id)
	if err != nil {
		t.Fatal(err)
	}
	if err = models.WriteInstalledToolValue(1, id, row.Revision, row.Instance, "set", "setting", "retained"); err != nil {
		t.Fatal(err)
	}
	if err = models.DeleteInstalledTool(1, id, row.Revision, row.Instance, true); err != nil {
		t.Fatal(err)
	}
	files["app.js"] = original
	install()
	if openBuiltin(t, router, token, "vault") != id {
		t.Fatal("newly installed market copy displaced retained vault")
	}
	if values, err := models.GetInstalledToolValues(1, id); err != nil || values["setting"] != "retained" {
		t.Fatal("retained data lost")
	}
}
