package models

import (
	"path/filepath"
	"testing"
)

func TestExtractNoteSummaryAndSafeImageURL(t *testing.T) {
	cases := []struct {
		name       string
		title      string
		content    string
		encrypted  bool
		wantTitle  string
		wantThumb  string
		wantImages int
	}{
		{
			name:       "truncated markdown image only note",
			title:      "![1000109680](/upload-files/note/2026/07/05/178325",
			content:    "![1000109680](/upload-files/note/2026/07/05/178325.jpg)",
			wantTitle:  DefaultImageNoteTitle,
			wantThumb:  "/upload-files/note/2026/07/05/178325.jpg",
			wantImages: 1,
		},
		{
			name:       "multi image note with generic camera alt",
			title:      "![IMG_20260705_1200](/upload-files/note/a.png",
			content:    "![IMG_20260705_1200](/upload-files/note/a.png)\n![1000109652](/upload-files/note/b.png)\n![photo](/upload-files/note/c.webp)",
			wantTitle:  DefaultImageNoteTitle,
			wantThumb:  "/upload-files/note/a.png",
			wantImages: 3,
		},
		{
			name:       "image first then text extracts first text line",
			title:      "![1000109680](/upload-files/note/2026/07/05/178325",
			content:    "![1000109680](/upload-files/note/2026/07/05/178325.jpg)\n\n## 周末徒步记录\n天气很好",
			wantTitle:  "周末徒步记录",
			wantThumb:  "/upload-files/note/2026/07/05/178325.jpg",
			wantImages: 1,
		},
		{
			name:       "pure image note with meaningful alt uses alt",
			title:      "![合肥天鹅湖夜景](/upload-files/note/swan.jpg)",
			content:    "![合肥天鹅湖夜景](/upload-files/note/swan.jpg)",
			wantTitle:  "合肥天鹅湖夜景",
			wantThumb:  "/upload-files/note/swan.jpg",
			wantImages: 1,
		},
		{
			name:       "normal titled note preserves title and never leaks body",
			title:      "note-00",
			content:    "NEVER_RETURN_CONTENT",
			wantTitle:  "note-00",
			wantThumb:  "",
			wantImages: 0,
		},
		{
			name:       "normal titled note with image keeps title and attaches thumb",
			title:      "设计草图",
			content:    "正文说明\n![草图](/upload-files/note/sketch.png \"草图\")",
			wantTitle:  "设计草图",
			wantThumb:  "/upload-files/note/sketch.png",
			wantImages: 1,
		},
		{
			name:       "encrypted note never inspects content",
			title:      "![1000109680](/upload-files/note/secret",
			content:    "ENC:v1:opaque",
			encrypted:  true,
			wantTitle:  "加密笔记",
			wantThumb:  "",
			wantImages: 0,
		},
		{
			name:       "unsafe image urls rejected",
			title:      "![x](javascript:alert(1))",
			content:    "![x](javascript:alert(1))\n![y](/upload-files/../etc/passwd)\n![z](data:image/svg+xml,<svg/>)\n<img src=\"//evil.example/a.png\">",
			wantTitle:  DefaultImageNoteTitle,
			wantThumb:  "",
			wantImages: 0,
		},
		{
			name:       "html img tag supported",
			title:      `<img src="/upload-files/note/p.webp"`,
			content:    `<img src="/upload-files/note/p.webp" alt="手绘地图">`,
			wantTitle:  "手绘地图",
			wantThumb:  "/upload-files/note/p.webp",
			wantImages: 1,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			gotTitle, gotThumb, gotCount := ExtractNoteSummary(tc.title, tc.content, tc.encrypted)
			if gotTitle != tc.wantTitle || gotThumb != tc.wantThumb || gotCount != tc.wantImages {
				t.Fatalf("ExtractNoteSummary() = (%q, %q, %d), want (%q, %q, %d)",
					gotTitle, gotThumb, gotCount, tc.wantTitle, tc.wantThumb, tc.wantImages)
			}
		})
	}
}

func TestHomeSectionsUntaggedAndRecentEnrichImageOnlyNotes(t *testing.T) {
	if err := InitDB(filepath.Join(t.TempDir(), "home-note-img.db")); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = DB.Close() })

	res, err := DB.Exec(`INSERT INTO md_blogs(blog_title,blog_identify,blog_type,blog_content,member_id,create_time,modify_time)
		VALUES(?,?,?,?,1,'2026-07-12 10:00:00','2026-07-12 10:00:00')`,
		"![1000109680](/upload-files/note/2026/07/05/178325",
		"img-note-1",
		"note",
		"![1000109680](/upload-files/note/2026/07/05/178325.jpg)\n![1000109681](/upload-files/note/2026/07/05/178326.jpg)",
	)
	if err != nil {
		t.Fatal(err)
	}
	blogID, _ := res.LastInsertId()

	sections, err := ListHomeSections(1, "updated")
	if err != nil {
		t.Fatal(err)
	}
	notes := sections[0]
	if len(notes.Items) != 1 {
		t.Fatalf("expected 1 note, got %+v", notes.Items)
	}
	got := notes.Items[0]
	if got.Title != DefaultImageNoteTitle || got.Thumb != "/upload-files/note/2026/07/05/178325.jpg" || got.ImageCount != 2 {
		t.Fatalf("unexpected home note item: %+v", got)
	}

	untagged, err := ListHomeUntagged(1, 0, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(untagged) != 1 || untagged[0].Title != DefaultImageNoteTitle || untagged[0].Thumb != "/upload-files/note/2026/07/05/178325.jpg" || untagged[0].ImageCount != 2 {
		t.Fatalf("unexpected untagged item: %+v", untagged)
	}

	if err := RecordRecentContent(1, "blog", blogID, ""); err != nil {
		t.Fatal(err)
	}
	recent, err := ListRecentContent(1, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(recent) != 1 || recent[0].Title != DefaultImageNoteTitle || recent[0].Thumb != "/upload-files/note/2026/07/05/178325.jpg" || recent[0].ImageCount != 2 {
		t.Fatalf("unexpected recent item: %+v", recent)
	}
}

func TestHomeTaskImages(t *testing.T) {
	if err := InitDB(filepath.Join(t.TempDir(), "home-task-img.db")); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = DB.Close() })
	const content = `![123](/upload-files/note/1.webp)<img src="/upload-files/note/2.png">![x](javascript:bad)`
	if _, err := DB.Exec("INSERT INTO md_tasks(member_id,content,create_time,modify_time) VALUES(1,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", content); err != nil {
		t.Fatal(err)
	}
	sections, err := ListHomeSections(1, "updated")
	if err != nil {
		t.Fatal(err)
	}
	for _, section := range sections {
		if section.Key != "tasks" {
			continue
		}
		if len(section.Items) != 1 {
			t.Fatalf("expected one task, got %+v", section.Items)
		}
		item := section.Items[0]
		if item.Title != "图片待办" || item.Thumb != "/upload-files/note/1.webp" || item.ImageCount != 2 {
			t.Fatalf("unexpected home task: %+v", item)
		}
		return
	}
	t.Fatal("missing task section")
}
