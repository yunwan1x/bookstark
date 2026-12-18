package controllers_test

import (
	"net/http"
	"testing"

	"bookstark/conf"
	"bookstark/models"
)

func TestDefaultHomeRedirectsByProfileSetting(t *testing.T) {
	router, token := initAssetControllerTest(t)
	admin, err := models.GetMemberByAccount(conf.App.AdminAccount)
	if err != nil {
		t.Fatalf("GetMemberByAccount() error = %v", err)
	}

	w := adminAssetRequest(router, token, http.MethodGet, "/", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("default home status=%d, want 200", w.Code)
	}

	for home, location := range map[string]string{
		"tasks":     "/notes?tab=tasks",
		"articles":  "/notes?tab=articles",
		"books":     "/books",
		"bookmarks": "/bookmarks",
		"shares":    "/shares",
		"search":    "/search",
	} {
		w = adminAssetRequest(router, token, http.MethodPut, "/api/profile", map[string]any{
			"email":        admin.Email,
			"default_home": home,
		})
		if w.Code != http.StatusOK {
			t.Fatalf("PUT /api/profile default_home=%s status=%d body=%s", home, w.Code, w.Body.String())
		}
		w = adminAssetRequest(router, token, http.MethodGet, "/", nil)
		if w.Code != http.StatusFound || w.Header().Get("Location") != location {
			t.Fatalf("home=%s status=%d location=%q, want 302 %s", home, w.Code, w.Header().Get("Location"), location)
		}
	}
}

func TestRetiredWebsiteNavigation(t *testing.T) {
	router, token := initAssetControllerTest(t)
	admin, err := models.GetMemberByAccount(conf.App.AdminAccount)
	if err != nil {
		t.Fatalf("GetMemberByAccount() error = %v", err)
	}

	w := adminAssetRequest(router, token, http.MethodPut, "/api/profile", map[string]any{
		"email":        admin.Email,
		"default_home": "nav",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("PUT /api/profile default_home=nav status=%d, want 400; body=%s", w.Code, w.Body.String())
	}
	if _, err := models.DB.Exec("UPDATE md_members SET default_home='nav' WHERE member_id=?", admin.MemberID); err != nil {
		t.Fatal(err)
	}
	w = adminAssetRequest(router, token, http.MethodGet, "/", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("GET / with nav default status=%d, want 200; location=%q", w.Code, w.Header().Get("Location"))
	}
	for _, route := range []struct{ method, path string }{
		{http.MethodGet, "/nav"},
		{http.MethodGet, "/api/bookmarks-grouped"},
		{http.MethodPost, "/api/bookmarks/batch-show-nav"},
		{http.MethodPost, "/api/bookmarks/batch-hide-nav"},
		{http.MethodPatch, "/api/bookmarks/1/nav-visible"},
	} {
		w = adminAssetRequest(router, token, route.method, route.path, nil)
		if w.Code != http.StatusNotFound {
			t.Fatalf("%s %s status=%d, want 404", route.method, route.path, w.Code)
		}
	}
	w = adminAssetRequest(router, token, http.MethodPut, "/api/admin/settings", map[string]string{
		"nav_max_items": "300",
	})
	if _, exists := models.GetSettingValue("nav_max_items"); w.Code != http.StatusOK || exists {
		t.Fatalf("saving stale settings status=%d, retired setting exists=%v", w.Code, exists)
	}
}

func TestBookmarkBatchDeleteRejectsRetiredNavigationFilter(t *testing.T) {
	router, token := initAssetControllerTest(t)
	admin, err := models.GetMemberByAccount(conf.App.AdminAccount)
	if err != nil {
		t.Fatal(err)
	}
	link := &models.Bookmark{Title: "Keep this bookmark", URL: "https://example.com/keep", MemberID: admin.MemberID}
	if err := link.Insert(); err != nil {
		t.Fatal(err)
	}
	w := adminAssetRequest(router, token, http.MethodPost, "/api/bookmarks/batch-delete", map[string]any{
		"filter": map[string]string{"scope": "mine", "nav_visible": "1"},
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("stale batch filter status=%d, want 400; body=%s", w.Code, w.Body.String())
	}
	if _, err := models.GetBookmarkByID(link.BookmarkID); err != nil {
		t.Fatalf("bookmark should survive a stale batch request: %v", err)
	}
	w = adminAssetRequest(router, token, http.MethodPost, "/api/bookmarks/batch-delete", map[string]any{
		"filter": map[string]string{"scope": "mine", "keyword": link.Title},
	})
	if w.Code != http.StatusOK {
		t.Fatalf("supported batch filter status=%d, want 200; body=%s", w.Code, w.Body.String())
	}
}

func TestUpdateProfileRejectsInvalidDefaultHome(t *testing.T) {
	router, token := initAssetControllerTest(t)
	admin, err := models.GetMemberByAccount(conf.App.AdminAccount)
	if err != nil {
		t.Fatalf("GetMemberByAccount() error = %v", err)
	}

	w := adminAssetRequest(router, token, http.MethodPut, "/api/profile", map[string]any{
		"email":        admin.Email,
		"default_home": "https://example.com",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("invalid default_home status=%d body=%s, want 400", w.Code, w.Body.String())
	}
}
