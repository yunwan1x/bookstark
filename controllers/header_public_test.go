package controllers_test

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"bookstark/models"
)

func TestAnonymousHeaderKeepsPublicBookmarksUnderCollections(t *testing.T) {
	router, _ := initAssetControllerTest(t)

	req := httptest.NewRequest(http.MethodGet, "/bookmarks", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("GET /bookmarks status = %d body=%s", w.Code, w.Body.String())
	}
	body := w.Body.String()
	headerStart := strings.Index(body, "<header ")
	headerEnd := strings.Index(body, "</header>")
	if headerStart == -1 || headerEnd == -1 || headerEnd <= headerStart {
		t.Fatalf("GET /bookmarks should render header")
	}
	header := body[headerStart : headerEnd+len("</header>")]
	for _, forbidden := range []string{
		`id="header-knowledge-menu"`,
		`id="header-assets-menu"`,
		`href="/nav"`,
		`专题`,
	} {
		if strings.Contains(header, forbidden) {
			t.Fatalf("anonymous header shows unavailable menu item %q", forbidden)
		}
	}
	for _, required := range []string{
		`id="header-collections-menu"`,
		`href="/bookmarks" class="header-menu-item`,
		`href="/shares"`,
	} {
		if !strings.Contains(header, required) {
			t.Fatalf("anonymous header should keep public menu item %q", required)
		}
	}
}

func TestHeaderShowsAdminSubmenusOnlyToAdmins(t *testing.T) {
	router, adminToken := initAssetControllerTest(t)
	member := &models.Member{Account: "menu-member", Password: "test-only", Role: 1}
	if err := member.Insert(); err != nil {
		t.Fatal(err)
	}
	token, err := models.CreateApiToken(member.MemberID, "menu-test")
	if err != nil {
		t.Fatal(err)
	}
	for _, role := range []struct {
		name  string
		token string
		admin bool
	}{
		{name: "member", token: token.Token},
		{name: "admin", token: adminToken, admin: true},
	} {
		t.Run(role.name, func(t *testing.T) {
			w := adminAssetRequest(router, role.token, http.MethodGet, "/bookmarks", nil)
			if w.Code != http.StatusOK {
				t.Fatalf("bookmarks status = %d", w.Code)
			}
			_, header, _ := strings.Cut(w.Body.String(), "<header ")
			header, _, _ = strings.Cut(header, "</header>")
			for _, item := range []string{
				`href="/topics" class="header-menu-item`,
				`href="/bookmarks" class="header-menu-item`,
				`href="/notes?tab=tasks" class="header-menu-item`,
				`href="/books" class="header-menu-item`,
			} {
				if !strings.Contains(header, item) {
					t.Errorf("missing shared menu item %s", item)
				}
			}
			if strings.Contains(header, `href="/labels" class="header-menu-item`) != role.admin {
				t.Error("unexpected visibility for admin labels menu item")
			}
			if strings.Contains(header, "/admin/assets") {
				t.Error("retired assets menu item is visible")
			}
		})
	}
}
