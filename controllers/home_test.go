package controllers_test

import (
	"bookstark/conf"
	"bookstark/models"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestHomeSummaryIsolationOrderAndLinks(t *testing.T) {
	router, token := initAssetControllerTest(t)
	admin, _ := models.GetMemberByAccount(conf.App.AdminAccount)
	other := &models.Member{Account: "home-other", Password: "test-only", Role: 1}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	otherToken, err := models.CreateApiToken(other.MemberID, "home-test")
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 12; i++ {
		b := &models.Blog{BlogTitle: fmt.Sprintf("note-%02d", i), BlogIdentify: fmt.Sprintf("home-note-%d", i), BlogType: "note", MemberID: admin.MemberID, BlogContent: "NEVER_RETURN_CONTENT"}
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
		created := time.Date(2026, 1, i+1, 12, 0, 0, 0, time.UTC)
		modified := time.Date(2026, 2, 12-i, 12, 0, 0, 0, time.UTC)
		if _, err := models.DB.Exec("UPDATE md_blogs SET create_time=?,modify_time=? WHERE blog_id=?", created, modified, b.BlogID); err != nil {
			t.Fatal(err)
		}
	}
	private := &models.Blog{BlogTitle: "OTHER_PRIVATE", BlogIdentify: "other-private", BlogType: "note", MemberID: other.MemberID}
	if err := private.Insert(); err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct{ order, title string }{{"updated", "note-00"}, {"created", "note-11"}} {
		w := adminAssetRequest(router, token, "GET", "/api/home?start=2026-01-01&end=2026-02-28&order="+test.order, nil)
		if w.Code != 200 {
			t.Fatalf("summary: %d %s", w.Code, w.Body.String())
		}
		if !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatal("missing cache policy")
		}
		if strings.Contains(w.Body.String(), "OTHER_PRIVATE") || strings.Contains(w.Body.String(), "NEVER_RETURN_CONTENT") {
			t.Fatal("private content leaked")
		}
		var data struct {
			Sections []models.HomeSection `json:"sections"`
			Stats    models.HomeStats     `json:"stats"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &data); err != nil {
			t.Fatal(err)
		}
		if data.Stats.Notes != 12 {
			t.Fatalf("statistics leaked another owner or respected the item limit: %+v", data.Stats)
		}
		if len(data.Sections) != 8 {
			t.Fatalf("admin sections %d", len(data.Sections))
		}
		notes := data.Sections[0]
		if notes.Total != 12 || len(notes.Items) != 10 || notes.Items[0].Title != test.title {
			t.Fatalf("bad pagination/sort: %+v", notes)
		}
		if !strings.HasPrefix(notes.Items[0].URL, "/notes?tab=notes&id=") || notes.Items[0].Date == "" {
			t.Fatalf("invalid row %+v", notes.Items[0])
		}
	}
	w := adminAssetRequest(router, otherToken.Token, "GET", "/api/home", nil)
	if w.Code != 200 || strings.Contains(w.Body.String(), `"key":"assets"`) || strings.Contains(w.Body.String(), "note-00") {
		t.Fatalf("nonadmin isolation: %d %s", w.Code, w.Body.String())
	}
	var otherData struct {
		Stats models.HomeStats `json:"stats"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &otherData); err != nil || otherData.Stats.Notes != 1 {
		t.Fatalf("nonadmin statistics isolation: %+v, %v", otherData, err)
	}
	w = adminAssetRequest(router, token, "GET", "/api/home?order=unsafe", nil)
	if w.Code != 400 {
		t.Fatal("invalid order accepted")
	}
	for path, want := range map[string]int{"/home": 302, "/api/home": 401} {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		if w.Code != want {
			t.Fatalf("anonymous %s = %d", path, w.Code)
		}
	}
}

func TestWorldPage(t *testing.T) {
	router, token := initAssetControllerTest(t)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/world", nil))
	if w.Code != http.StatusFound || w.Header().Get("Location") != "/login" {
		t.Fatalf("guest world status: %d", w.Code)
	}
	for path, expected := range map[string][]string{
		"/home":  {`href="/world"`},
		"/world": {`href="/home"`, `id="landscape"`, "/static/js/world.js?", "/static/css/world.css?"},
	} {
		page := adminAssetRequest(router, token, "GET", path, nil)
		if page.Code != http.StatusOK || page.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatalf("%s: %d %v", path, page.Code, page.Header())
		}
		for _, text := range expected {
			if !strings.Contains(page.Body.String(), text) {
				t.Errorf("missing %q on %s", text, path)
			}
		}
		if path == "/home" && strings.Contains(page.Body.String(), "world.js") {
			t.Error("the 2D homepage should not load the village")
		}
	}
}

func TestHomeUntaggedQueueAndAppendLabel(t *testing.T) {
	router, token := initAssetControllerTest(t)
	admin, err := models.GetMemberByAccount(conf.App.AdminAccount)
	if err != nil {
		t.Fatal(err)
	}
	other := &models.Member{Account: "untagged-other", Password: "test-only", Role: 1}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	add := func(title, kind string, owner int64) int64 {
		t.Helper()
		blog := &models.Blog{BlogTitle: title, BlogIdentify: title, BlogType: kind, MemberID: owner, BlogContent: "PRIVATE_BODY"}
		if err := blog.Insert(); err != nil {
			t.Fatal(err)
		}
		return blog.BlogID
	}
	for i := range 20 {
		add(fmt.Sprintf("note-%02d", i), "note", admin.MemberID)
	}
	article := add("recent-article", "article", admin.MemberID)
	private := add("OTHER_PRIVATE", "note", other.MemberID)
	post := func(id int64, label string) *httptest.ResponseRecorder {
		return adminAssetRequest(router, token, http.MethodPost, fmt.Sprintf("/api/home/untagged/%d/label", id), map[string]string{"label": label})
	}
	first := adminAssetRequest(router, token, http.MethodGet, "/api/home/untagged", nil)
	var response struct {
		Data struct {
			Items   []models.HomeUntaggedItem `json:"items"`
			HasMore bool                      `json:"has_more"`
		} `json:"data"`
	}
	if first.Code != 200 || !strings.Contains(first.Header().Get("Cache-Control"), "no-store") || strings.Contains(first.Body.String(), "PRIVATE") {
		t.Fatalf("unsafe or failed queue response: %d %s", first.Code, first.Body.String())
	}
	if err := json.Unmarshal(first.Body.Bytes(), &response); err != nil || len(response.Data.Items) != 20 || !response.Data.HasMore ||
		response.Data.Items[0].ID != article || response.Data.Items[0].Type != "article" {
		t.Fatalf("unexpected first page: %+v (%v)", response, err)
	}
	second := adminAssetRequest(router, token, http.MethodGet, "/api/home/untagged?page=2", nil)
	if err := json.Unmarshal(second.Body.Bytes(), &response); err != nil || second.Code != 200 || len(response.Data.Items) != 1 || response.Data.HasMore {
		t.Fatalf("unexpected second page: %d %s (%v)", second.Code, second.Body.String(), err)
	}
	if w := post(private, "must stay private"); w.Code != 404 {
		t.Fatalf("admin could label a different account's note: %d %s", w.Code, w.Body.String())
	}
	if w := post(article, "one,two"); w.Code != 400 {
		t.Fatalf("separated label should fail: %d %s", w.Code, w.Body.String())
	}
	for _, name := range []string{"review", "second", "review"} {
		if w := post(article, name); w.Code != 200 {
			t.Fatalf("append label failed: %d %s", w.Code, w.Body.String())
		}
	}
	tags, err := models.GetLabelsByResource(article, "blog")
	if err != nil || len(tags) != 2 {
		t.Fatalf("append should retain existing labels and be idempotent: %+v (%v)", tags, err)
	}
	w := adminAssetRequest(router, token, http.MethodGet, "/api/home/untagged", nil)
	if w.Code != 200 || strings.Contains(w.Body.String(), "recent-article") {
		t.Fatalf("labeled article still in queue: %d %s", w.Code, w.Body.String())
	}
}

func TestHomeAssetsIncludeSSHAndWebDAV(t *testing.T) {
	router, token := initAssetControllerTest(t)
	for i := 1; i <= 6; i++ {
		created := fmt.Sprintf("2026-01-%02d", i)
		modified := fmt.Sprintf("2026-02-%02d", 7-i)
		if _, err := models.DB.Exec("INSERT INTO md_asset_ssh_hosts(name,host,credential_cipher,create_time,modify_time) VALUES(?,?,?,?,?)", fmt.Sprintf("SSH-%d", i), "PRIVATE_HOST", "PRIVATE_KEY", created, modified); err != nil {
			t.Fatal(err)
		}
		if _, err := models.DB.Exec("INSERT INTO md_asset_webdav_servers(name,url,create_time,modify_time) VALUES(?,?,?,?)", fmt.Sprintf("DAV-%d", i), "https://PRIVATE_DAV", created, modified); err != nil {
			t.Fatal(err)
		}
	}
	for _, order := range []string{"created", "updated"} {
		w := adminAssetRequest(router, token, "GET", "/api/home?start=2026-01-01&end=2026-02-28&order="+order, nil)
		if w.Code != 200 {
			t.Fatalf("summary failed: %s", w.Body.String())
		}
		if strings.Contains(w.Body.String(), "PRIVATE_") {
			t.Fatal("asset connection details leaked")
		}
		var data struct {
			Sections []models.HomeSection `json:"sections"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &data); err != nil {
			t.Fatal(err)
		}
		assets := data.Sections[len(data.Sections)-1]
		if assets.Key != "assets" || assets.Total != 12 || len(assets.Items) != 10 {
			t.Fatalf("wrong combined count: %+v", assets)
		}
		want := "SSH-6"
		if order == "updated" {
			want = "SSH-1"
		}
		if assets.Items[0].Title != want {
			t.Fatalf("wrong sort: %+v", assets.Items[0])
		}
		sshCount, davCount := 0, 0
		for _, item := range assets.Items {
			switch item.Badge {
			case "ssh":
				sshCount++
				if item.URL != fmt.Sprintf("/admin/assets/ssh-hosts/%d/files", item.ID) {
					t.Fatal(item.URL)
				}
			case "webdav":
				davCount++
				if item.URL != fmt.Sprintf("/admin/assets/webdav-servers/%d/files", item.ID) {
					t.Fatal(item.URL)
				}
			default:
				t.Fatal(item.Badge)
			}
		}
		if sshCount != 5 || davCount != 5 {
			t.Fatalf("missing asset type: ssh=%d dav=%d", sshCount, davCount)
		}
	}
}

func TestPersonalHomeEnglishTemplate(t *testing.T) {
	router, token := initAssetControllerTest(t)
	for _, path := range []string{"/books", "/notes", "/topics", "/labels", "/bookmarks", "/shares", "/profile"} {
		req := httptest.NewRequest("GET", path, nil)
		req.Header.Set("Authorization", "Token "+token)
		req.AddCookie(&http.Cookie{Name: "lang", Value: "en"})
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != 200 || !strings.Contains(w.Body.String(), `<html lang="en">`) {
			t.Errorf("wrong language on %s (status %d)", path, w.Code)
		}
	}
	req := httptest.NewRequest("GET", "/home", nil)
	req.Header.Set("Authorization", "Token "+token)
	req.AddCookie(&http.Cookie{Name: "lang", Value: "en"})
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("home response: %d", w.Code)
	}
	for _, expected := range []string{`<html lang="en">`, `<h1 class="sr-only">Personal Home</h1>`, `My content`, `aria-label="Sort by creation time"`, `title="Recently updated"`, `data-created-label="Recently created"`, `aria-label="Filter by date"`, `All sections`, `Capture an idea`, `Per section`, `Latest 10`} {
		if !strings.Contains(w.Body.String(), expected) {
			t.Errorf("missing translation: %s", expected)
		}
	}
	for _, old := range []string{`>个人首页<`, `>最近更新<`, `>新建笔记<`, `>全部模块<`, `>记录新想法<`} {
		if strings.Contains(w.Body.String(), old) {
			t.Errorf("untranslated text: %s", old)
		}
	}
}

func TestHomeStatsOwnerAndWeekBoundary(t *testing.T) {
	router, token := initAssetControllerTest(t)
	loc := time.FixedZone("test-east", 8*60*60)
	now := time.Date(2026, 10, 14, 12, 0, 0, 0, loc)
	start := time.Date(2026, 10, 12, 0, 0, 0, 0, loc)
	for i, created := range []time.Time{start, start.Add(-time.Second), now.Add(time.Hour)} {
		if _, err := models.DB.Exec(`INSERT INTO md_blogs(blog_title,blog_identify,blog_type,member_id,create_time,modify_time) VALUES(?,?,'note',1,?,?)`, "Note", fmt.Sprintf("stat-note-%d", i), created.Format("2006-01-02 15:04:05"), created.Format(time.RFC3339)); err != nil {
			t.Fatal(err)
		}
	}
	queries := []string{
		`INSERT INTO md_blogs(blog_title,blog_identify,blog_type,member_id,create_time,modify_time) VALUES('Article','stat-article','article',1,?,?)`,
		`INSERT INTO md_tasks(content,done,member_id,create_time,modify_time) VALUES('Open',0,1,?,?)`,
		`INSERT INTO md_tasks(content,done,member_id,create_time,modify_time) VALUES('Done',1,1,?,?)`,
		`INSERT INTO md_books(book_name,identify,member_id,create_time,modify_time) VALUES('Book','stat-book',1,?,?)`,
		`INSERT INTO md_bookmark(title,url,member_id,create_time,modify_time) VALUES('Link','https://example.com',1,?,?)`,
		`INSERT INTO md_topics(title,member_id,create_time,modify_time) VALUES('Topic',1,?,?)`,
		`INSERT INTO md_blogs(blog_title,blog_identify,blog_type,member_id,create_time,modify_time) VALUES('Other','stat-other','note',99,?,?)`,
		`INSERT INTO md_tasks(content,done,member_id,create_time,modify_time) VALUES('Other',0,99,?,?)`,
	}
	for i, q := range queries {
		var created any = start.UTC().Format(time.RFC3339)
		if i%2 == 0 {
			created = start
		}
		if _, err := models.DB.Exec(q, created, created); err != nil {
			t.Fatal(err)
		}
	}
	stats, err := models.GetHomeStats(1, now)
	if err != nil || stats != (models.HomeStats{Notes: 3, Articles: 1, PendingTasks: 1, CreatedThisWeek: 7}) {
		t.Fatalf("wrong stats %+v: %v", stats, err)
	}
	stats, err = models.GetHomeStats(1, start.AddDate(0, 0, 7))
	if err != nil || stats.CreatedThisWeek != 0 {
		t.Fatalf("week reset %+v: %v", stats, err)
	}
	stats, err = models.GetHomeStats(100, now)
	if err != nil || stats != (models.HomeStats{}) {
		t.Fatalf("empty account %+v: %v", stats, err)
	}
	w := adminAssetRequest(router, token, "GET", "/api/home", nil)
	if w.Code != 200 {
		t.Fatal(w.Code, w.Body.String())
	}
	if !strings.Contains(w.Body.String(), `"stats":{"notes":3,"articles":1,"pending_tasks":1,`) {
		t.Fatal("home must expose owned statistics", w.Body.String())
	}
	if dir := os.Getenv("HOME_SNAPSHOT_DIR"); dir != "" {
		for _, lang := range []string{"zh", "en"} {
			req := httptest.NewRequest("GET", "/home", nil)
			req.Header.Set("Authorization", "Token "+token)
			req.AddCookie(&http.Cookie{Name: "lang", Value: lang})
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			if w.Code != 200 {
				t.Fatal(w.Code)
			}
			if err := os.WriteFile(filepath.Join(dir, "home-b1-"+lang+".html"), w.Body.Bytes(), 0600); err != nil {
				t.Fatal(err)
			}
		}
	}
}

func TestHomeCalendarFilteringValidationAndDefaults(t *testing.T) {
	router, token := initAssetControllerTest(t)
	for i, day := range []string{"2026-10-01", "2026-10-15", "2026-10-15", "2026-10-16"} {
		_, err := models.DB.Exec(`INSERT INTO md_blogs(blog_title,blog_identify,blog_type,member_id,create_time,modify_time) VALUES(?,?,'note',1,?,?)`, fmt.Sprintf("Calendar %d", i), fmt.Sprintf("calendar-%d", i), day+" 10:00:00", day+" 11:00:00")
		if err != nil {
			t.Fatal(err)
		}
	}
	for _, order := range []string{"created", "updated"} {
		w := adminAssetRequest(router, token, "GET", "/api/home?start=2026-10-15&end=2026-10-15&month=2026-10&limit=5&order="+order, nil)
		var data struct {
			Sections   []models.HomeSection `json:"sections"`
			Start, End string
			Limit      int
		}
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &data) != nil {
			t.Fatal(w.Code, w.Body.String())
		}
		if data.Sections[0].Total != 2 || len(data.Sections[0].Items) != 2 || len(data.Sections[0].Dates) != 3 || data.Limit != 5 {
			t.Fatalf("unexpected filter: %+v", data)
		}
		for _, item := range data.Sections[0].Items {
			if item.Date != "2026-10-15" {
				t.Fatal(item)
			}
		}
	}
	w := adminAssetRequest(router, token, "GET", "/api/home", nil)
	var defaults struct {
		Start, End string
		Limit      int
		Sections   []models.HomeSection
	}
	if err := json.Unmarshal(w.Body.Bytes(), &defaults); err != nil {
		t.Fatal(err)
	}
	if w.Code != 200 || defaults.Start != "" || defaults.End != "" || defaults.Limit != 10 || len(defaults.Sections[0].Items) != 4 {
		t.Fatal(defaults)
	}
	w = adminAssetRequest(router, token, "GET", "/api/home?start=&end=&limit=5&month=2026-10", nil)
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &defaults) != nil || len(defaults.Sections[0].Items) != 4 || len(defaults.Sections[0].Dates) != 3 {
		t.Fatal("all-time filter lost records or activity", w.Body.String())
	}
	w = adminAssetRequest(router, token, "GET", "/api/home?end=2026-10-15&month=2026-10", nil)
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &defaults) != nil || defaults.Sections[0].Total != 3 {
		t.Fatal("end-only filter must include older content", w.Body.String())
	}
	for _, query := range []string{"start=bad", "end=bad", "end=2026-02-30", "start=2026-10-16&end=2026-10-15", "start=2024-01-01&end=2026-10-15", "limit=10000", "limit=abc", "month=bad", "start=2026-02-30"} {
		w := adminAssetRequest(router, token, "GET", "/api/home?"+query, nil)
		if w.Code != 400 {
			t.Fatalf("accepted %s: %d", query, w.Code)
		}
	}
}

func TestHomeActivityWindowCountsAndDeduplication(t *testing.T) {
	router, token := initAssetControllerTest(t)
	today := time.Now().Format("2006-01-02")
	blog := &models.Blog{BlogTitle: "Activity", BlogIdentify: "activity-note", BlogType: "note", MemberID: 1, Visibility: 1}
	if err := blog.Insert(); err != nil {
		t.Fatal(err)
	}
	if _, err := models.CreateShare("blog", blog.BlogID, 1, ""); err != nil {
		t.Fatal(err)
	}
	for _, member := range []int{1, 99} {
		if _, err := models.DB.Exec(`INSERT INTO md_bookmark(title,url,member_id,create_time,modify_time) VALUES('Activity link','https://example.com',?,?,?)`, member, today+" 00:00:00", today+" 00:00:00"); err != nil {
			t.Fatal(err)
		}
	}
	for _, query := range []string{"", "?start=2020-01-01&end=2020-01-01&month=2020-01&limit=5", "?order=created&limit=20"} {
		w := adminAssetRequest(router, token, "GET", "/api/home"+query, nil)
		var data struct {
			Activity map[string]int `json:"activity"`
			Start    string         `json:"activity_start"`
			End      string         `json:"activity_end"`
		}
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &data) != nil {
			t.Fatal(w.Code, w.Body.String())
		}
		if data.Activity[today] != 2 || len(data.Activity) != 1 || data.End != today {
			t.Fatalf("duplicates, owner leak or filtered heatmap: %+v", data)
		}
		start, err := time.ParseInLocation("2006-01-02", data.Start, time.Local)
		if err != nil || start.Weekday() != time.Monday || time.Since(start) < 77*24*time.Hour || time.Since(start) > 84*24*time.Hour {
			t.Fatalf("invalid 12-week window: %+v", data)
		}
	}
}

func TestHomeCalendarViewWindowsAndBoundaries(t *testing.T) {
	router, token := initAssetControllerTest(t)
	for i, day := range []string{"2024-01-01", "2024-02-29", "2024-12-31", "2026-12-28", "2027-01-03", "2027-02-01"} {
		if _, err := models.DB.Exec(`INSERT INTO md_blogs(blog_title,blog_identify,blog_type,member_id,create_time,modify_time) VALUES(?,?,'note',1,?,?)`, "Period", fmt.Sprintf("period-%d", i), day+" 12:00:00", day+" 13:00:00"); err != nil {
			t.Fatal(err)
		}
	}
	for _, test := range []struct {
		view, month, start, end string
		days                    int
	}{
		{"month", "2024-02", "2024-01-01", "2024-12-31", 3},
		{"week", "2027-01", "2026-12-28", "2027-01-31", 2},
		{"day", "2024-02", "2024-01-29", "2024-03-03", 1},
	} {
		for _, order := range []string{"created", "updated"} {
			w := adminAssetRequest(router, token, "GET", "/api/home?view="+test.view+"&month="+test.month+"&end=2000-01-01&limit=5&order="+order, nil)
			var data struct {
				Activity map[string]int       `json:"activity"`
				Start    string               `json:"activity_start"`
				End      string               `json:"activity_end"`
				Sections []models.HomeSection `json:"sections"`
			}
			if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &data) != nil {
				t.Fatal(w.Code, w.Body.String())
			}
			if data.Start != test.start || data.End != test.end || len(data.Activity) != test.days {
				t.Fatalf("%s: %+v", test.view, data)
			}
			for _, count := range data.Activity {
				if count != 1 {
					t.Fatal("wrong aggregation", data)
				}
			}
			if data.Sections[0].Total != 0 {
				t.Fatal("calendar window changed content cutoff")
			}
		}
	}
	w := adminAssetRequest(router, token, "GET", "/api/home?view=year", nil)
	if w.Code != 400 {
		t.Fatal("unsupported view accepted", w.Code)
	}
}

func TestHomeSingleSectionAndRemovedLayout(t *testing.T) {
	router, token := initAssetControllerTest(t)
	page := adminAssetRequest(router, token, "GET", "/home", nil)
	body := page.Body.String()
	if page.Code != 200 || strings.Count(body, `data-section=`) != 1 || !strings.Contains(body, `data-section="notes"`) {
		t.Fatal("initial page must render only the first section")
	}
	for _, obsolete := range []string{"homeCustomize", "homeLayout", "data-loading-layout"} {
		if strings.Contains(body, obsolete) {
			t.Fatal("obsolete customization markup", obsolete)
		}
	}
	summary := adminAssetRequest(router, token, "GET", "/api/home", nil)
	if summary.Code != 200 || strings.Contains(summary.Body.String(), `"layout"`) {
		t.Fatal("summary still exposes layout")
	}
	removed := adminAssetRequest(router, token, "PUT", "/api/home/layout", map[string]any{"layout": []any{}})
	// Unmatched routes use the shared redirect fallback.
	if removed.Code != http.StatusFound && removed.Code != http.StatusNotFound {
		t.Fatal("layout endpoint must be removed", removed.Code)
	}
}
