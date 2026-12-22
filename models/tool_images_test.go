package models

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	"image/png"
	"path/filepath"
	"testing"
)

func TestToolImageLifecycle(t *testing.T) {
	setupWebDAVStoreTest(t)
	old := FilesDB
	FilesDB = nil
	if err := InitFilesDB(filepath.Join(t.TempDir(), "files.db")); err != nil {
		t.Fatal(err)
	}
	defer func() { FilesDB.Close(); FilesDB = old }()
	ctx := context.Background()
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	var buf bytes.Buffer
	must(png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 1600, 600))))
	key := imageDigest(buf.Bytes())
	ref := "attachment://" + key
	save := func(owner, quota int64) error { return storeImage(ctx, owner, 244, "/desk", key, buf.Bytes(), quota) }
	if !errors.Is(save(1, 1), ErrDAVQuotaExceeded) {
		t.Fatal("quota")
	}
	if _, _, _, err := makePreview([]byte("broken")); !errors.Is(err, ErrInvalidImage) {
		t.Fatal(err)
	}
	must(save(1, 0))
	must(save(1, 0))
	must(save(2, 0))
	count := func(table string, n int) {
		t.Helper()
		var got int
		must(FilesDB.QueryRow("SELECT COUNT(*) FROM " + table).Scan(&got))
		if got != n {
			t.Fatalf("%s got %d want %d", table, got, n)
		}
	}
	count("tool_image_data", 4)
	var preview []byte
	must(FilesDB.QueryRow("SELECT data FROM tool_image_data WHERE preview=1 LIMIT 1").Scan(&preview))
	cfg, _, err := image.DecodeConfig(bytes.NewReader(preview))
	must(err)
	if cfg.Width != 960 || cfg.Height != 360 {
		t.Fatal(cfg)
	}
	age := func() { _, err := FilesDB.Exec("UPDATE tool_images SET touched=0 WHERE owner=1"); must(err) }
	for _, tc := range []struct{ ns, bucket, body string }{
		{"nav-notes", "notes", `{"item":{"content":"` + ref + `"}}`},
		{"nav-notes", "trash", `{"item":{"item":{"content":"` + ref + `"}}}`},
		{"nav-drafts", "drafts", `{"text":"` + ref + `","base":"` + ref + `"}`},
	} {
		q := RecordRequest{Op: "batch", Name: tc.ns, Rows: []ToolRecord{{Bucket: tc.bucket, ID: "a", Value: json.RawMessage(tc.body)}}}
		run := func() { _, err := recordPage(ctx, 1, 244, "/desk", q); must(err) }
		run()
		count("tool_image_refs", 1)
		age()
		must(CollectToolImages(ctx))
		count("tool_images", 2)
		q.Rows[0].Value = nil
		q.Rows[0].Version = 1
		run()
		count("tool_image_refs", 0)
		must(CollectToolImages(ctx))
		count("tool_images", 2)
	}
	for _, p := range []string{"/desk", "/desk/backups", "/desk/backups/parts"} {
		_, err := CreateDAVDirectory(1, p)
		must(err)
	}
	write := func(name, body string) {
		_, _, err := PutDAVFile(1, "/desk/backups/"+name+".json", "application/json", bytes.NewBufferString(body), 1<<20, 0)
		must(err)
	}
	part := `[{"item":{"content":"` + ref + `"}}]`
	digest := imageDigest([]byte(part))
	write("auto", `{"format":"nav-shards-1","parts":{"notes-0":"`+digest+`"}}`)
	age()
	if CollectToolImages(ctx) == nil {
		t.Fatal("missing part should suspend collection")
	}
	count("tool_images", 2)
	write("parts/"+digest, part)
	must(CollectToolImages(ctx))
	count("tool_images", 2)
	must(DeleteDAVNode(1, "/desk/backups/auto.json", false))
	write("manual", `{"notes":`+part+`}`)
	age()
	must(CollectToolImages(ctx))
	count("tool_images", 2)
	must(DeleteDAVNode(1, "/desk/backups/manual.json", false))
	age()
	must(CollectToolImages(ctx))
	count("tool_images", 1)
	count("tool_image_data", 2)
	must(ClearToolRecords(2, 244, "/desk"))
	count("tool_image_data", 0)
}
