package main

import (
	"bookstark/internal/toolpackage"
	"bookstark/models"
	"context"
	"encoding/json"
	"mime"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func TestNavRecordsBrowser(t *testing.T) {
	if os.Getenv("BOOKSTARK_BROWSER_TEST") != "1" {
		t.Skip("browser opt-in")
	}
	dir := t.TempDir()
	if out, err := exec.Command("python3", "tools/nav-notes/build.py", "--output", dir).CombinedOutput(); err != nil {
		t.Fatal(err, string(out))
	}
	runIsolatedBrowser(t, "nav_records_test.cjs", func(t *testing.T) {
		if err := models.InitFilesDB(filepath.Join(dir, "files.db")); err != nil {
			t.Fatal(err)
		}
		if err := models.InitWebDAVDB(filepath.Join(dir, "dav.db")); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { models.FilesDB.Close(); models.FilesDB = nil; models.WebDAVDB.Close(); models.WebDAVDB = nil })
		root := filepath.Join(dir, "package")
		tool := models.InstalledTool{ID: 244, Title: "test", Revision: "v3", ToolMetadata: models.ToolMetadata{Distribution: "files", Entry: "index.html", Permissions: models.ToolPermissions{Schema: 1, ReadFiles: true, SaveFiles: true}}}
		if err := filepath.Walk(root, func(p string, i os.FileInfo, err error) error {
			if err != nil || i.IsDir() {
				return err
			}
			b, err := os.ReadFile(p)
			if err != nil {
				return err
			}
			n, _ := filepath.Rel(root, p)
			tool.Resources = append(tool.Resources, toolpackage.Asset{Name: filepath.ToSlash(n), MIME: mime.TypeByExtension(filepath.Ext(p)), Data: b})
			return nil
		}); err != nil {
			t.Fatal(err)
		}
		if err := models.SaveInstalledTool(1, tool, "", ""); err != nil {
			t.Fatal(err)
		}
		tool.ID = 245
		if err := models.SaveInstalledTool(1, tool, "", ""); err != nil {
			t.Fatal(err)
		}
		for _, id := range []int64{244, 245} {
			inst, err := models.GetInstalledTool(1, id)
			if err != nil {
				t.Fatal(err)
			}
			rows := []models.ToolRecord{{Bucket: "settings", ID: "workspace", Value: json.RawMessage(`{"envs":[{"id":"public","name":"公网"},{"id":"lan","name":"内网"}],"defaultEnv":"public"}`)}}
			if id == 244 {
				rows = append(rows, models.ToolRecord{Bucket: "links", ID: "site", Value: json.RawMessage(`{"rank":0,"item":{"id":"site","title":"Test","defaultUrl":"https://example.com"}}`)},
					models.ToolRecord{Bucket: "notes", ID: "old", Value: json.RawMessage(`{"rank":0,"item":{"id":"old","content":"existing record"}}`)},
					models.ToolRecord{Bucket: "notes", ID: "old2", Value: json.RawMessage(`{"rank":1,"item":{"id":"old2","content":"second record"}}`)})
			} else {
				rows = append(rows, models.ToolRecord{Bucket: "notes", ID: "remote", Value: json.RawMessage(`{"rank":0,"item":{"id":"remote","content":"from remote"}}`)})
			}
			if _, err = models.ToolRecords(context.Background(), 1, id, models.RecordRequest{Revision: inst.Revision, Instance: inst.Instance, Op: "batch", Name: "nav-notes", Rows: rows}); err != nil {
				t.Fatal(err)
			}
		}
	})
}
