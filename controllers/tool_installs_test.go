package controllers_test

import (
	"bookstark/conf"
	"bookstark/models"
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"io"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func TestToolInstallDatabaseLifecycle(t *testing.T) {
	router, token := initAssetControllerTest(t)
	models.BatchUpdateSettings(map[string]string{"tool_market_login_required": "0"})
	davPath := filepath.Join(t.TempDir(), "files.db")
	if err := models.InitWebDAVDB(davPath); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { models.WebDAVDB.Close(); models.WebDAVDB = nil })
	blog := &models.Blog{BlogTitle: "Database tool", BlogIdentify: "database-tool", MemberID: 1, BlogType: "article", EditorType: "html", Visibility: 1, BlogContent: "<h1>v1</h1>"}
	if err := blog.Insert(); err != nil {
		t.Fatal(err)
	}
	id := blog.BlogID
	base := "/api/tool-installs/" + strconv.FormatInt(id, 10)
	catalog := func() map[string]any {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest("GET", "/api/tool-market/"+strconv.FormatInt(id, 10), nil))
		var pkg map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &pkg); err != nil {
			t.Fatal(err)
		}
		return pkg
	}
	install := func(old *models.InstalledTool) {
		if w := adminAssetRequest(router, token, "POST", "/api/blogs/"+strconv.FormatInt(id, 10)+"/tool", nil); w.Code != 200 {
			t.Fatal(w.Body.String())
		}
		req := map[string]any{"revision": catalog()["revision"]}
		if old != nil {
			req["expected"] = old.Revision
			req["instance"] = old.Instance
		}
		w := adminAssetRequest(router, token, "PUT", base, req)
		if w.Code != 200 {
			t.Fatalf("install %d: %s", w.Code, w.Body.String())
		}
	}
	meta := func() *models.InstalledTool {
		row, err := models.GetInstalledTool(1, id)
		if err != nil {
			t.Fatal(err)
		}
		return row
	}
	guest := httptest.NewRecorder()
	router.ServeHTTP(guest, httptest.NewRequest("GET", "/api/tool-installs", nil))
	if guest.Code != 401 {
		t.Fatalf("guest: %d", guest.Code)
	}
	install(nil)
	first := meta()
	// Exercise the actual HTTP codec, then keep this value through the
	// existing plain POST, upgrade and database restart checks.
	formatted := strings.Repeat("  indented 中文 & <code>\n", 1200)
	body, _ := json.Marshal(map[string]string{"revision": first.Revision, "instance": first.Instance, "op": "set", "key": "doc", "value": formatted})
	var packed bytes.Buffer
	zw := gzip.NewWriter(&packed)
	zw.Write(body)
	zw.Close()
	post := func(b []byte, encoding string) int {
		req := httptest.NewRequest("POST", base+"/data", bytes.NewReader(b))
		req.Header.Set("Authorization", "Token "+token)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Content-Encoding", encoding)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w.Code
	}
	if post(packed.Bytes(), "gzip") != 200 || post(packed.Bytes()[:packed.Len()-1], "gzip") != 400 || post(body, "other") != 415 {
		t.Fatal("unexpected compressed write status")
	}
	usage, err := models.GetInstalledToolStorage(1, id)
	if err != nil || usage.ValuesStoredBytes <= 0 || usage.ValuesStoredBytes >= usage.ValuesBytes {
		t.Fatalf("storage usage: %+v %v", usage, err)
	}
	for _, part := range []string{"runtime", "data"} {
		for _, accept := range []string{"gzip", "gzip;q=0"} {
			req := httptest.NewRequest("GET", base+"?part="+part, nil)
			req.Header.Set("Authorization", "Token "+token)
			req.Header.Set("Accept-Encoding", accept)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			var reader io.Reader = w.Body
			if (w.Header().Get("Content-Encoding") == "gzip") != (accept == "gzip") {
				t.Fatalf("negotiation %s %s", part, accept)
			}
			if accept == "gzip" {
				zr, err := gzip.NewReader(reader)
				if err != nil {
					t.Fatal(err)
				}
				defer zr.Close()
				reader = zr
			}
			var got struct{ Values map[string]string }
			if err := json.NewDecoder(reader).Decode(&got); err != nil || got.Values["doc"] != formatted {
				t.Fatalf("read %s: %v", part, err)
			}
		}
	}
	other := &models.Member{Account: "market-other", Password: "test-password", Email: "market-other@example.test", Status: 0, Role: 1}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	otherToken, err := models.CreateApiToken(other.MemberID, "market-test")
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []string{"", "?part=runtime", "?part=data"} {
		if w := adminAssetRequest(router, otherToken.Token, "GET", base+part, nil); w.Code != 404 {
			t.Fatalf("other account accessed installation: %d", w.Code)
		}
	}

	w := adminAssetRequest(router, token, "POST", base+"/data", map[string]any{"revision": first.Revision, "instance": first.Instance, "op": "set", "key": "progress", "value": "42"})
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	getRuntime := func(bearer, hint string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		req := httptest.NewRequest("GET", base+"?part=runtime", nil)
		req.Header.Set("Authorization", "Token "+bearer)
		req.Header.Set("X-BookStark-Tool-Content", hint)
		router.ServeHTTP(w, req)
		return w
	}
	firstHint := first.Revision + " " + first.AssetBase
	if w := getRuntime(token, firstHint); w.Code != 200 || w.Header().Get("Cache-Control") != "private, no-store" || strings.Contains(w.Body.String(), `"content":`) || !strings.Contains(w.Body.String(), `"content_unchanged":true`) || !strings.Contains(w.Body.String(), `"progress":"42"`) {
		t.Fatalf("runtime cache hint did not skip only the unchanged HTML: %d %s", w.Code, w.Body.String())
	}
	if w := getRuntime(otherToken.Token, firstHint); w.Code != 404 {
		t.Fatalf("cache hint disclosed another account's runtime: %d", w.Code)
	}
	put := func(area, name, value string) {
		if err := models.PutToolResource(1, id, first.Revision, first.Instance, area, name, "text/plain", strings.NewReader(value)); err != nil {
			t.Fatal(err)
		}
	}
	put("assets", "old.js", "shared source")
	put("assets", "obsolete.js", "exclusive resource")
	put("data", "save.txt", "user file")
	shared, _ := models.GetDAVNode(1, first.Assets+"/old.js")
	exclusive, _ := models.GetDAVNode(1, first.Assets+"/obsolete.js")
	if _, _, err := models.PutDAVFile(1, "/original.js", "text/plain", strings.NewReader("shared source"), 1<<20, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := models.DB.Exec("UPDATE md_blogs SET blog_content=? WHERE blog_id=?", "<h1>v2</h1>", id); err != nil {
		t.Fatal(err)
	}
	install(first)
	second := meta()
	if second.Revision == first.Revision || second.Instance != first.Instance {
		t.Fatal("bad current revision")
	}
	for _, hint := range []string{firstHint, second.Revision + " " + first.AssetBase} {
		if w := getRuntime(token, hint); w.Code != 200 || !strings.Contains(w.Body.String(), `"content":`) || strings.Contains(w.Body.String(), `"content_unchanged":true`) {
			t.Fatalf("stale cache hint skipped current HTML: %d %s", w.Code, w.Body.String())
		}
	}
	content, err := models.GetInstalledToolContent(1, id)
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := models.DecodeContentForType("html", content)
	if err != nil || !strings.Contains(decoded, "<h1>v2</h1>") {
		t.Fatal("current code not replaced")
	}
	if _, err := models.GetDAVNode(1, first.Assets); !errors.Is(err, models.ErrDAVNotFound) {
		t.Fatalf("old resources remain: %v", err)
	}
	var n int
	if err := models.WebDAVDB.QueryRow("SELECT COUNT(*) FROM dav_blobs WHERE blob_id=?", *exclusive.BlobID).Scan(&n); err != nil || n != 0 {
		t.Fatal("unused blob not released")
	}
	if err := models.WebDAVDB.QueryRow("SELECT ref_count FROM dav_blobs WHERE blob_id=?", *shared.BlobID).Scan(&n); err != nil || n != 1 {
		t.Fatal("shared blob damaged")
	}
	values, err := models.GetInstalledToolValues(1, id)
	if err != nil || values["progress"] != "42" || values["doc"] != formatted {
		t.Fatal("update lost user data")
	}
	dataPath, err := models.ToolResourcePath(second, "data", "save.txt")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = models.GetDAVNode(1, dataPath); err != nil {
		t.Fatal("update lost data file")
	}
	if _, err = models.GetInstalledTool(2, id); err == nil {
		t.Fatal("account isolation failed")
	}
	for _, name := range []string{"../original.js", "a/../../original.js", "/../original.js"} {
		if _, err := models.ToolResourcePath(second, "data", name); err == nil {
			t.Fatal("path traversal accepted")
		}
	}
	dbPath := conf.App.DBPath
	if err := models.DB.Close(); err != nil {
		t.Fatal(err)
	}
	if err := models.InitDB(dbPath); err != nil {
		t.Fatal(err)
	}
	if row := meta(); row.Revision != second.Revision {
		t.Fatal("installation did not survive restart")
	}
	if values, err := models.GetInstalledToolValues(1, id); err != nil || values["progress"] != "42" || values["doc"] != formatted {
		t.Fatal("data did not survive restart")
	}
	// Both stores must survive a retry when resource cleanup is temporarily unavailable.
	if err = models.WebDAVDB.Close(); err != nil {
		t.Fatal(err)
	}
	w = adminAssetRequest(router, token, "DELETE", base, map[string]string{"revision": second.Revision, "instance": second.Instance})
	if w.Code != 503 || !strings.Contains(w.Body.String(), "cleanup_pending") {
		t.Fatalf("cleanup failure hidden: %d %s", w.Code, w.Body.String())
	}
	if _, err := models.GetInstalledTool(1, id); err == nil {
		t.Fatal("uninstall retained code/data")
	}
	if err = models.InitWebDAVDB(davPath); err != nil {
		t.Fatal(err)
	}
	w = adminAssetRequest(router, token, "GET", "/api/tool-installs", nil)
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	if _, err := models.GetDAVNode(1, dataPath); !errors.Is(err, models.ErrDAVNotFound) {
		t.Fatal("uninstall retained files")
	}
	if _, err := models.GetDAVNode(1, "/original.js"); err != nil {
		t.Fatal("deleted source resource")
	}
	if err := models.DB.QueryRow("SELECT COUNT(*) FROM md_tool_cleanup").Scan(&n); err != nil || n != 0 {
		t.Fatal("cleanup queue not cleared")
	}
	install(nil)
	third := meta()
	if third.Instance == first.Instance {
		t.Fatal("installation instance reused")
	}
	values, err = models.GetInstalledToolValues(1, id)
	if err != nil || len(values) != 0 {
		t.Fatal("reinstall restored deleted data")
	}
	w = adminAssetRequest(router, token, "DELETE", base, map[string]string{"revision": third.Revision, "instance": first.Instance})
	if w.Code != 409 {
		t.Fatal("stale uninstall removed fresh install")
	}
	w = adminAssetRequest(router, token, "DELETE", base, map[string]string{"revision": third.Revision, "instance": third.Instance})
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
}

func TestToolInstallStorageAndClearData(t *testing.T) {
	router, adminToken := initAssetControllerTest(t)
	models.BatchUpdateSettings(map[string]string{"tool_market_login_required": "0"})
	davPath := filepath.Join(t.TempDir(), "files.db")
	if err := models.InitWebDAVDB(davPath); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { models.WebDAVDB.Close(); models.WebDAVDB = nil })

	blog := &models.Blog{BlogTitle: "Storage tool", BlogIdentify: "storage-tool", MemberID: 1, BlogType: "article", EditorType: "html", Visibility: 1, BlogContent: "<h1>storage</h1>"}
	if err := blog.Insert(); err != nil {
		t.Fatal(err)
	}
	id := blog.BlogID
	base := "/api/tool-installs/" + strconv.FormatInt(id, 10)
	if w := adminAssetRequest(router, adminToken, "POST", "/api/blogs/"+strconv.FormatInt(id, 10)+"/tool", nil); w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest("GET", "/api/tool-market/"+strconv.FormatInt(id, 10), nil))
	var pkg map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &pkg); err != nil {
		t.Fatal(err)
	}
	revision := pkg["revision"].(string)

	// Install for admin and for a normal user.
	if w := adminAssetRequest(router, adminToken, "PUT", base, map[string]any{"revision": revision}); w.Code != 200 {
		t.Fatalf("admin install %d: %s", w.Code, w.Body.String())
	}
	other := &models.Member{Account: "normal-user", Password: "test-password", Email: "normal-user@example.test", Status: 1, Role: 1}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	otherToken, err := models.CreateApiToken(other.MemberID, "normal-test")
	if err != nil {
		t.Fatal(err)
	}
	if w := adminAssetRequest(router, otherToken.Token, "PUT", base, map[string]any{"revision": revision}); w.Code != 200 {
		t.Fatalf("other install %d: %s", w.Code, w.Body.String())
	}

	adminInst, err := models.GetInstalledTool(1, id)
	if err != nil {
		t.Fatal(err)
	}
	otherInst, err := models.GetInstalledTool(other.MemberID, id)
	if err != nil {
		t.Fatal(err)
	}

	// Write values, files, and encrypted secret for admin; values and file for normal user.
	if w := adminAssetRequest(router, adminToken, "POST", base+"/data", map[string]any{"revision": adminInst.Revision, "instance": adminInst.Instance, "op": "set", "key": "theme", "value": "dark"}); w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	if err := models.PutToolResource(1, id, adminInst.Revision, adminInst.Instance, "data", "notes/a.txt", "text/plain", strings.NewReader("admin-note-payload")); err != nil {
		t.Fatal(err)
	}
	if _, err := models.ExecuteToolFileOperation(1, id, adminInst.Revision, adminInst.Instance, models.ToolFileOperation{Op: "secret_set", Path: "ssh_key", Value: "super-secret-value"}); err != nil {
		t.Fatal(err)
	}
	if w := adminAssetRequest(router, otherToken.Token, "POST", base+"/data", map[string]any{"revision": otherInst.Revision, "instance": otherInst.Instance, "op": "set", "key": "theme", "value": "light"}); w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	if err := models.PutToolResource(other.MemberID, id, otherInst.Revision, otherInst.Instance, "data", "user.txt", "text/plain", strings.NewReader("other-user-file")); err != nil {
		t.Fatal(err)
	}

	readStorage := func(bearer string) map[string]any {
		t.Helper()
		resp := adminAssetRequest(router, bearer, "GET", base+"/storage", nil)
		if resp.Code != 200 || resp.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatalf("storage %d: %s", resp.Code, resp.Body.String())
		}
		var out map[string]any
		if err := json.Unmarshal(resp.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}

	adminStorage := readStorage(adminToken)
	if adminStorage["install_path"] != "/BookStark/tools/"+adminInst.Instance {
		t.Fatalf("unexpected install_path: %v", adminStorage["install_path"])
	}
	if adminStorage["data_path"] != "/BookStark/tools/"+adminInst.Instance+"/data" {
		t.Fatalf("unexpected data_path: %v", adminStorage["data_path"])
	}
	if adminStorage["webdav_endpoint"] != "http://example.com/dav" {
		t.Fatalf("unexpected webdav_endpoint: %v", adminStorage["webdav_endpoint"])
	}
	if adminStorage["webdav_install_url"] != "http://example.com/dav/BookStark/tools/"+adminInst.Instance {
		t.Fatalf("unexpected webdav_install_url: %v", adminStorage["webdav_install_url"])
	}
	if int(adminStorage["values_key_count"].(float64)) != 1 || int64(adminStorage["values_bytes"].(float64)) <= 0 {
		t.Fatalf("unexpected values storage: %v", adminStorage)
	}
	if int64(adminStorage["data_file_count"].(float64)) != 2 || int64(adminStorage["data_logical_bytes"].(float64)) <= 0 {
		t.Fatalf("expected 2 data files (note + secret): %v", adminStorage)
	}
	if int64(adminStorage["asset_file_count"].(float64)) < 1 || int64(adminStorage["asset_logical_bytes"].(float64)) <= 0 {
		t.Fatalf("expected asset files: %v", adminStorage)
	}

	// Normal user sees only their own storage and clearing only wipes their own data.
	otherStorage := readStorage(otherToken.Token)
	if otherStorage["webdav_account"] != "normal-user" || otherStorage["install_path"] != "/BookStark/tools/"+otherInst.Instance {
		t.Fatalf("other user storage leaked or mismatched: %v", otherStorage)
	}
	if int64(otherStorage["data_file_count"].(float64)) != 1 {
		t.Fatalf("expected 1 data file for normal user: %v", otherStorage)
	}

	// Conflict when revision/instance mismatches.
	if w := adminAssetRequest(router, adminToken, "DELETE", base+"/data", map[string]any{"revision": adminInst.Revision, "instance": otherInst.Instance}); w.Code != 409 {
		t.Fatalf("expected 409 on wrong instance: %d", w.Code)
	}

	// Normal user clears their own data.
	if w := adminAssetRequest(router, otherToken.Token, "DELETE", base+"/data", map[string]any{"revision": otherInst.Revision, "instance": otherInst.Instance}); w.Code != 200 {
		t.Fatalf("other clear data %d: %s", w.Code, w.Body.String())
	}
	otherAfter := readStorage(otherToken.Token)
	if int64(otherAfter["values_bytes"].(float64)) != 0 || int64(otherAfter["data_file_count"].(float64)) != 0 || int64(otherAfter["asset_file_count"].(float64)) < 1 {
		t.Fatalf("other user data not cleared or assets removed: %v", otherAfter)
	}

	// Admin data must remain completely untouched after normal user clears their data.
	adminValues, err := models.GetInstalledToolValues(1, id)
	if err != nil || adminValues["theme"] != "dark" {
		t.Fatalf("admin values affected by other user clear: %v %v", adminValues, err)
	}
	secretVal, err := models.ExecuteToolFileOperation(1, id, adminInst.Revision, adminInst.Instance, models.ToolFileOperation{Op: "secret_get", Path: "ssh_key"})
	if err != nil || secretVal != "super-secret-value" {
		t.Fatalf("admin secret affected: %v %v", secretVal, err)
	}

	// Admin clears admin's own data.
	if w := adminAssetRequest(router, adminToken, "DELETE", base+"/data", map[string]any{"revision": adminInst.Revision, "instance": adminInst.Instance}); w.Code != 200 {
		t.Fatalf("admin clear data %d: %s", w.Code, w.Body.String())
	}
	adminAfter := readStorage(adminToken)
	if int64(adminAfter["values_bytes"].(float64)) != 0 || int(adminAfter["values_key_count"].(float64)) != 0 || int64(adminAfter["data_file_count"].(float64)) != 0 || int64(adminAfter["data_logical_bytes"].(float64)) != 0 {
		t.Fatalf("admin data not cleared: %v", adminAfter)
	}
	if int64(adminAfter["asset_file_count"].(float64)) < 1 {
		t.Fatalf("admin assets damaged on clear: %v", adminAfter)
	}
	secretAfter, err := models.ExecuteToolFileOperation(1, id, adminInst.Revision, adminInst.Instance, models.ToolFileOperation{Op: "secret_get", Path: "ssh_key"})
	if err != nil || secretAfter != nil {
		t.Fatalf("admin secret survived clear: %v %v", secretAfter, err)
	}
	// Idempotent second clear when already empty.
	if w := adminAssetRequest(router, adminToken, "DELETE", base+"/data", map[string]any{"revision": adminInst.Revision, "instance": adminInst.Instance}); w.Code != 200 {
		t.Fatalf("second clear failed %d: %s", w.Code, w.Body.String())
	}
}
