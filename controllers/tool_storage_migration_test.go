package controllers_test

import (
	"bookstark/models"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"testing"
)

func TestPublishedArticleTracksEditsWithLocalInstall(t *testing.T) {
	router, token := initPackageWorkflow(t)
	blog := &models.Blog{BlogTitle: "Article tool", BlogIdentify: "live-tool-article", BlogType: "article", EditorType: "html", MemberID: 1, BlogContent: "<h1>First</h1>"}
	if err := blog.Insert(); err != nil {
		t.Fatal(err)
	}
	id := strconv.FormatInt(blog.BlogID, 10)
	w := adminAssetRequest(router, token, "POST", "/api/blogs/"+id+"/tool", map[string]any{"version": "1.0.0"})
	var first packageWorkflowPublication
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &first) != nil {
		t.Fatalf("publish: %d %s", w.Code, w.Body.String())
	}
	w = adminAssetRequest(router, token, "PUT", "/api/tool-installs/"+id, map[string]any{"revision": first.Revision, "hash": first.Metadata.Hash})
	if w.Code != 200 {
		t.Fatalf("install: %d %s", w.Code, w.Body.String())
	}
	blog, err := models.GetBlogByID(blog.BlogID)
	if err != nil {
		t.Fatal(err)
	}
	blog.BlogContent = "<h1>Edited</h1>"
	if err := blog.Update(); err != nil {
		t.Fatal(err)
	}
	var current struct {
		Revision string `json:"revision"`
		Hash     string `json:"hash"`
		Content  string `json:"content"`
	}
	w = adminAssetRequest(router, token, "GET", "/api/tool-market/"+id, nil)
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &current) != nil ||
		current.Revision == first.Revision || current.Hash == first.Metadata.Hash || current.Content != "<h1>Edited</h1>" {
		t.Fatalf("article edit not visible in market: %d %s", w.Code, w.Body.String())
	}
	w = adminAssetRequest(router, token, "GET", "/market/versions/"+first.Revision, nil)
	if w.Code != 404 {
		t.Fatalf("old revision served newer article: %d", w.Code)
	}
	raw, err := models.GetInstalledToolContent(1, blog.BlogID)
	if err != nil || !strings.Contains(raw, "<h1>First</h1>") {
		t.Fatalf("existing installation changed unexpectedly: %q %v", raw, err)
	}
	old, err := models.GetInstalledTool(1, blog.BlogID)
	if err != nil {
		t.Fatal(err)
	}
	w = adminAssetRequest(router, token, "PUT", "/api/tool-installs/"+id, map[string]any{"revision": current.Revision, "hash": current.Hash, "expected": old.Revision, "instance": old.Instance})
	if w.Code != 200 {
		t.Fatalf("update: %d %s", w.Code, w.Body.String())
	}
	raw, err = models.GetInstalledToolContent(1, blog.BlogID)
	if err != nil || !strings.Contains(raw, "<h1>Edited</h1>") {
		t.Fatalf("update retained old article: %q %v", raw, err)
	}
}

func TestToolStorageMigratesLegacyPackageWithExistingData(t *testing.T) {
	router, token := initPackageWorkflow(t)
	files := packageWorkflowFiles("index.html", "1.0.0")
	files["index.html"] = []byte(`<html><head><script src="/assets/main.js"></script></head><body>Tool</body></html>`)
	upload := packageWorkflowUploadOK(t, router, token, files, 0)
	pub := packageWorkflowPublish(t, router, token, upload, "1.0.0", "public")
	w := adminAssetRequest(router, token, "PUT", fmt.Sprintf("/api/tool-installs/%d", upload.ID), map[string]any{"revision": pub.Revision, "hash": pub.Metadata.Hash})
	if w.Code != 200 {
		t.Fatalf("install: %d %s", w.Code, w.Body.String())
	}
	before, err := models.GetInstalledTool(1, upload.ID)
	if err != nil {
		t.Fatal(err)
	}
	body, err := models.GetInstalledToolContent(1, upload.ID)
	if err != nil || !strings.Contains(body, before.AssetBase+"assets/main.js") {
		t.Fatalf("entry URLs not resolved: %q %v", body, err)
	}
	encoded, err := models.EncodeHTMLContent(body)
	if err != nil {
		t.Fatal(err)
	}
	legacyEntry := strings.ReplaceAll(string(files["index.html"]), "/assets/main.js", before.AssetBase+"assets/main.js")
	if _, _, err := models.PutDAVFile(1, before.Assets+"/index.html", "text/html", strings.NewReader(legacyEntry), 1<<20, 1<<30); err != nil {
		t.Fatal(err)
	}
	if _, err := models.DB.Exec("UPDATE md_tool_installs SET entry_file='',archive_files='',content=?,values_json=? WHERE tool_id=?", encoded, `{"kept":"value"}`, upload.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := models.DB.Exec("UPDATE md_tool_versions SET content=? WHERE revision=?", string(files["index.html"]), pub.Revision); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if err := models.MigrateToolContent(); err != nil {
			t.Fatal(err)
		}
	}
	after, err := models.GetInstalledTool(1, upload.ID)
	if err != nil || before.Revision != after.Revision || before.Instance != after.Instance {
		t.Fatalf("installation identity changed: %+v %v", after, err)
	}
	var inline, archive, version string
	if err := models.DB.QueryRow(`SELECT i.content,i.archive_files,v.content FROM md_tool_installs i
		JOIN md_tool_versions v ON i.revision=v.revision WHERE i.tool_id=?`, upload.ID).Scan(&inline, &archive, &version); err != nil || inline != "" || version != "" || archive == "" {
		t.Fatalf("migration retained inline body or lost archive: %d %d %d %v", len(inline), len(version), len(archive), err)
	}
	original, err := models.GetDAVNode(1, "/BookStark/tool-packages/"+upload.Package.Token+"/index.html")
	if err != nil {
		t.Fatal(err)
	}
	entry, err := models.GetDAVNode(1, after.Assets+"/index.html")
	if err != nil || original.BlobID == nil || entry.BlobID == nil || *original.BlobID != *entry.BlobID {
		t.Fatalf("installed entry didn't share archive blob: %+v %v", entry, err)
	}
	values, err := models.GetInstalledToolValues(1, upload.ID)
	if err != nil || values["kept"] != "value" {
		t.Fatalf("user values lost: %v %v", values, err)
	}
	body, err = models.GetInstalledToolContent(1, upload.ID)
	if err != nil || !strings.Contains(body, after.AssetBase+"assets/main.js") {
		t.Fatalf("migrated entry URLs not resolved: %q %v", body, err)
	}
}
