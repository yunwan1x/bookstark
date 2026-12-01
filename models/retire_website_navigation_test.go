package models

import (
	"bytes"
	"encoding/json"
	"testing"
	"time"
)

func TestRetiredWebsiteNavigationMigratesExistingDatabase(t *testing.T) {
	initAssetTestDB(t)

	var dbPath string
	if err := DB.QueryRow("SELECT file FROM pragma_database_list WHERE name='main'").Scan(&dbPath); err != nil {
		t.Fatal(err)
	}
	const addLegacyColumn = `ALTER TABLE md_bookmark ADD COLUMN nav_visible INTEGER NOT NULL DEFAULT 1`
	for _, query := range []string{
		addLegacyColumn,
		`UPDATE md_members SET default_home='nav' WHERE member_id=1`,
		`INSERT INTO md_settings (key, value) VALUES ('nav_max_items', '200')`,
	} {
		if _, err := DB.Exec(query); err != nil {
			t.Fatal(err)
		}
	}
	created := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	public := &Bookmark{Title: "Public", URL: "https://example.com/visible", MemberID: 1, IsPublic: true, OrderSort: 42, CreateTime: created, ModifyTime: created.Add(time.Hour)}
	private := &Bookmark{Title: "Private", URL: "https://example.com/hidden", MemberID: 1}
	for _, bookmark := range []*Bookmark{public, private} {
		if err := bookmark.InsertWithTime(); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := DB.Exec("UPDATE md_bookmark SET nav_visible=0, is_pinned=1 WHERE bookmark_id=?", public.BookmarkID); err != nil {
		t.Fatal(err)
	}
	if err := RebindLabels(public.BookmarkID, "bookmark", "reference"); err != nil {
		t.Fatal(err)
	}
	if err := RebindLabels(private.BookmarkID, "bookmark", "personal"); err != nil {
		t.Fatal(err)
	}

	for i := 0; i < 2; i++ {
		if err := DB.Close(); err != nil {
			t.Fatal(err)
		}
		if err := InitDB(dbPath); err != nil {
			t.Fatal(err)
		}
	}
	var hasVisibility bool
	if err := DB.QueryRow("SELECT EXISTS (SELECT 1 FROM pragma_table_info('md_bookmark') WHERE name='nav_visible')").Scan(&hasVisibility); err != nil || hasVisibility {
		t.Fatalf("retired column exists=%v, query error=%v", hasVisibility, err)
	}
	var defaultHome string
	if err := DB.QueryRow("SELECT default_home FROM md_members WHERE member_id=1").Scan(&defaultHome); err != nil || defaultHome != "home" {
		t.Fatalf("default home=%q, query error=%v", defaultHome, err)
	}
	if _, found := GetSettingValue("nav_max_items"); found {
		t.Fatal("retired navigation setting still exists")
	}

	result, err := QueryBookmarks(BookmarkQuery{MemberID: 1})
	if err != nil || len(result.Data) != 2 {
		t.Fatalf("all existing bookmarks must survive: %+v, %v", result, err)
	}
	first := result.Data[0]
	if first.BookmarkID != public.BookmarkID || first.URL != public.URL || !first.IsPublic || !first.IsPinned || first.OrderSort != 42 ||
		!first.CreateTime.Equal(created) || !first.ModifyTime.Equal(created.Add(time.Hour)) || len(first.Labels) != 1 || first.Labels[0] != "reference" {
		t.Fatalf("public bookmark metadata changed: %+v", first)
	}
	if last := result.Data[1]; last.BookmarkID != private.BookmarkID || last.URL != private.URL || last.IsPublic {
		t.Fatalf("private bookmark metadata changed: %+v", last)
	}
	labels, err := ListPublicBookmarkLabels()
	if err != nil || len(labels) != 1 || labels[0] != "reference" {
		t.Fatalf("public labels must follow the bookmark's sharing status: %v, %v", labels, err)
	}
	duplicate := &Bookmark{Title: "Duplicate", URL: public.URL, MemberID: 1}
	if err := duplicate.Insert(); err == nil {
		t.Fatal("bookmark uniqueness constraint was lost")
	}
}

func TestRetiredWebsiteNavigationBackupsAndTrash(t *testing.T) {
	initAssetTestDB(t)

	var oldBackup ExportData
	if err := json.Unmarshal([]byte(`{"bookmarks":[{"title":"Old bookmark","url":"https://example.com/backup","order_sort":42,"is_pinned":1,"is_public":1,"nav_visible":0}]}`), &oldBackup); err != nil {
		t.Fatal(err)
	}
	result, err := ImportExecuteData(&oldBackup, 1, nil, "")
	if err != nil || result.BookmarksImported != 1 || len(result.Errors) != 0 {
		t.Fatalf("import legacy bookmark: %+v, %v", result, err)
	}
	exported, err := ExportAllData(1)
	if err != nil || len(exported.Bookmarks) != 1 {
		t.Fatalf("export bookmark: %+v, %v", exported, err)
	}
	link := exported.Bookmarks[0]
	if link.Title != "Old bookmark" || link.OrderSort != 42 || link.IsPinned != 1 || link.IsPublic != 1 {
		t.Fatalf("retained fields changed: %+v", link)
	}
	data, err := json.Marshal(exported.Bookmarks)
	if err != nil || bytes.Contains(data, []byte("nav_visible")) {
		t.Fatalf("new backup contains retired property: %s, %v", data, err)
	}

	const oldSnapshot = `{"bookmark":{"bookmark_id":50,"title":"From trash","url":"https://example.com/restore","member_id":1,"is_public":true,"is_pinned":true,"nav_visible":true,"order_sort":50,"create_time":"2026-01-02T03:04:05Z","modify_time":"2026-01-02T03:04:05Z"}}`
	if _, err := DB.Exec(`INSERT INTO md_trash (trash_id, resource_type, resource_name, snapshot, member_id, delete_time)
		VALUES (1, 'bookmark', 'From trash', ?, 1, ?)`, oldSnapshot, time.Now()); err != nil {
		t.Fatal(err)
	}
	if err := RestoreFromTrash(1); err != nil {
		t.Fatal(err)
	}
	restored, err := GetBookmarkByID(50)
	if err != nil || restored.Title != "From trash" || !restored.IsPublic || !restored.IsPinned || restored.OrderSort != 50 {
		t.Fatalf("restore legacy bookmark: %+v, %v", restored, err)
	}
}
