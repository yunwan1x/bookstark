package models

import (
	"bookstark/internal/toolpackage"
	"bytes"
	"encoding/json"
	"path/filepath"
	"testing"
)

func TestInstalledToolRoomOptIn(t *testing.T) {
	initAssetTestDB(t)
	if err := InitWebDAVDB(filepath.Join(t.TempDir(), "room.db")); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { WebDAVDB.Close(); WebDAVDB = nil })

	// Neither a matching title nor a template supplied by a catalog is enough.
	tool := InstalledTool{
		ID: 42, Title: "密码箱 & 2FA 验证码",
		ToolMetadata: ToolMetadata{Entry: "index.html", Distribution: "files", Spatial: &ToolSpatial{Template: "vault"}},
		Resources: []toolpackage.Asset{
			{Name: "index.html", MIME: "text/html", Data: []byte("<main>Room</main>")},
			{Name: "tool.json", MIME: "application/json"},
		},
	}
	var revision, instance string
	for _, tc := range []struct{ version, manifest, want string }{
		{"1.0.0", `{"entry":"index.html"}`, ""},
		{"1.0.1", `{"entry":"other.html","spatial":{"template":"tv"}}`, ""},
		{"1.0.2", `{"entry":"index.html","spatial":{"template":"room","other":"ignore"}}`, "room"},
		{"1.0.3", `{"entry":"index.html","spatial":{"template":"unknown"}}`, ""},
		{"1.0.4", `{"entry":"index.html","spatial":{"template":"radio"}}`, "radio"},
	} {
		tool.Revision, tool.Version = tc.version, tc.version
		tool.Resources[1].Data = []byte(tc.manifest)
		if err := SaveInstalledTool(1, tool, revision, instance); err != nil {
			t.Fatal(err)
		}
		rows, err := ListInstalledTools(1)
		if err != nil || len(rows) != 1 {
			t.Fatalf("list installed tools: %d rows, %v", len(rows), err)
		}
		row := rows[0]
		revision, instance = row.Revision, row.Instance
		if tc.want == "" {
			if row.Spatial != nil {
				t.Fatalf("unexpected room for %s: %+v", tc.version, row.Spatial)
			}
			continue
		}
		if row.Spatial == nil || row.Spatial.Template != tc.want {
			t.Fatalf("room not installed: %+v", row.Spatial)
		}
		var output bytes.Buffer
		if err := ExportInstalledTool(t.Context(), 1, tool.ID, revision, instance, &output); err != nil {
			t.Fatal(err)
		}
		archive, err := toolpackage.Unpack(bytes.NewReader(output.Bytes()), int64(output.Len()))
		if err != nil {
			t.Fatal(err)
		}
		var manifest struct{ Spatial map[string]string }
		if json.Unmarshal(archive.Config, &manifest) != nil || len(manifest.Spatial) != 1 || manifest.Spatial["template"] != tc.want {
			t.Fatalf("export should keep only the template: %s", archive.Config)
		}
	}
}
