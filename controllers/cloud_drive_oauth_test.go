package controllers

import (
	"bookstark/conf"
	"bookstark/models"
	"bookstark/services/cloudauth"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

type cloudTestTransport func(*http.Request) (*http.Response, error)

func (f cloudTestTransport) RoundTrip(request *http.Request) (*http.Response, error) {
	return f(request)
}

func TestCloudDriveManagedOAuthLifecycle(t *testing.T) {
	oldApp, oldHTTP := conf.App, cloudHTTP
	conf.LoadDefaults()
	conf.App.DBPath = filepath.Join(t.TempDir(), "main.db")
	if err := models.InitDB(conf.App.DBPath); err != nil {
		t.Fatal(err)
	}
	if err := models.InitWebDAVDB(filepath.Join(t.TempDir(), "webdav.db")); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = models.DB.Close()
		models.DB = nil
		_ = models.WebDAVDB.Close()
		models.WebDAVDB = nil
		conf.App, cloudHTTP = oldApp, oldHTTP
		cloudSessions.Lock()
		clear(cloudSessions.Items)
		cloudSessions.Unlock()
	})
	t.Setenv("BOOKSTARK_CLOUD_TOOL_ID", "248")
	if err := models.BatchUpdateSettings(map[string]string{"tool_market_public_url": "https://workspace.example"}); err != nil {
		t.Fatal(err)
	}
	const secret = "google-fixture-private"
	const refresh = "google-fixture-refresh"
	lastSecret := ""
	failDirectory := true
	cloudHTTP = cloudauth.Client{HTTP: &http.Client{Transport: cloudTestTransport(func(r *http.Request) (*http.Response, error) {
		status, payload := 200, ""
		switch r.URL.Host {
		case "oauth2.googleapis.com":
			if err := r.ParseForm(); err != nil {
				t.Fatal(err)
			}
			lastSecret = r.Form.Get("client_secret")
			if r.Form.Get("grant_type") != "authorization_code" || r.Form.Get("code_verifier") == "" {
				t.Fatalf("invalid code exchange: %v", r.Form)
			}
			payload = `{"access_token":"fixture-access","refresh_token":"` + refresh + `","expires_in":3600}`
		case "www.googleapis.com":
			if r.Header.Get("Authorization") != "Bearer fixture-access" {
				t.Fatal("root requested without bearer token")
			}
			payload = `{"files":[]}`
			if failDirectory {
				status = 403
				payload = `{"error":"insufficient_scope"}`
			}
		default:
			t.Fatalf("unexpected provider request %s", r.URL.Host)
		}
		return &http.Response{StatusCode: status, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(payload))}, nil
	})}}
	// A fixture install identical to the cloud-drive publication's runtime identity.
	_, err := models.DB.Exec(`INSERT INTO md_tool_installs
		(member_id,tool_id,title,description,author,source,revision,instance,content,assets,installed)
		VALUES(1,248,'Cloud Drive','','','market','version-1','abc123','','assets',1)`)
	if err != nil {
		t.Fatal(err)
	}
	tx, err := models.DB.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if err = models.SaveToolMetadata(tx, 1, 248, models.ToolMetadata{Distribution: "files", Permissions: models.ToolPermissions{Schema: 1, ReadFiles: true, SaveFiles: true}}); err != nil {
		t.Fatal(err)
	}
	if err = tx.Commit(); err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	router.Use(func(c *gin.Context) {
		member := int64(1)
		if c.GetHeader("X-Test-Member") == "other" {
			member = 2
		}
		c.Set("memberID", member)
	})
	router.POST("/admin", CloudDriveAdminSettings)
	router.GET("/admin", CloudDriveAdminSettings)
	router.POST("/tools/:id", CloudDriveToolOAuth)
	router.GET(cloudauth.CallbackPath, CloudDriveOAuthCallback)
	request := func(method, route string, data any, want int) map[string]any {
		t.Helper()
		var body io.Reader
		if data != nil {
			raw, _ := json.Marshal(data)
			body = strings.NewReader(string(raw))
		}
		q := httptest.NewRequest(method, route, body)
		q.Header.Set("Content-Type", "application/json")
		q.Header.Set("X-Tool-Revision", "version-1")
		q.Header.Set("X-Tool-Instance", "abc123")
		res := httptest.NewRecorder()
		router.ServeHTTP(res, q)
		if res.Code != want {
			t.Fatalf("%s %s status=%d body=%s want %d", method, route, res.Code, res.Body.String(), want)
		}
		if strings.Contains(res.Body.String(), secret) || strings.Contains(res.Body.String(), refresh) {
			t.Fatal("secret exposed in response")
		}
		var out map[string]any
		_ = json.Unmarshal(res.Body.Bytes(), &out)
		return out
	}
	send := func(route, action string, extra map[string]any, want int) map[string]any {
		v := map[string]any{"action": action, "provider": "gdrive"}
		for key, value := range extra {
			v[key] = value
		}
		return request("POST", route, v, want)
	}
	begin := func(route string) string {
		t.Helper()
		start := send(route, "start", map[string]any{"method": "browser"}, 200)
		u, err := url.Parse(start["authorize_url"].(string))
		if err != nil || u.Host != "accounts.google.com" || u.Query().Get("access_type") != "offline" || u.Query().Get("code_challenge") == "" {
			t.Fatalf("invalid authorization URL: %v", u)
		}
		id := start["session"].(string)
		if u.Query().Get("state") != id || u.Query().Get("redirect_uri") != "https://workspace.example"+cloudauth.CallbackPath {
			t.Fatal("redirect or state mismatch")
		}
		return id
	}
	finish := func(id string) {
		request("GET", cloudauth.CallbackPath+"?state="+id+"&code=fixture-code", nil, 200)
	}
	save := send("/admin", "save", map[string]any{"app_id": "fixture-client", "secret": secret}, 200)
	if save["configured"] != true || strings.Contains(models.GetSetting(cloudSettingPrefix+"gdrive"), secret) {
		t.Fatal("configuration is not encrypted")
	}
	request("GET", "/admin", nil, 200)
	send("/admin", "enable", nil, 409)
	s := begin("/admin")
	finish(s)
	result := send("/admin", "status", map[string]any{"session": s}, 200)
	if result["status"] != "directory_failed" {
		t.Fatalf("expected permission failure: %v", result)
	}
	send("/admin", "enable", nil, 409)
	failDirectory = false
	s = begin("/admin")
	finish(s)
	if got := send("/admin", "status", map[string]any{"session": s}, 200)["status"]; got != "passed" {
		t.Fatal(got)
	}
	send("/admin", "enable", nil, 200)
	available := send("/tools/248", "providers", nil, 200)
	if fmt.Sprint(available["providers"]) != "[map[id:gdrive qr:false]]" {
		t.Fatal(available)
	}
	// Saving a candidate must not change the live client or its access to existing users.
	send("/admin", "save", map[string]any{"app_id": "fixture-client", "secret": "updated-candidate"}, 200)
	s = begin("/tools/248")
	finish(s)
	if lastSecret != secret {
		t.Fatal("a draft replaced running credentials")
	}
	status := send("/tools/248", "status", map[string]any{"session": s}, 200)
	if status["status"] != "passed" {
		t.Fatal(status)
	}
	connection := status["connection"].(string)
	access := send("/tools/248", "access", map[string]any{"connection": connection}, 200)
	if access["access"] != "fixture-access" {
		t.Fatal("short-lived access token absent")
	}
	_, err = models.ExecuteToolFileOperation(1, 248, "version-1", "abc123", models.ToolFileOperation{Op: "secret_get", Path: "managed-oauth-" + connection})
	if err != models.ErrToolPermission {
		t.Fatal("managed secret available through generic tool storage")
	}
	send("/tools/248", "disconnect", map[string]any{"connection": connection}, 200)
	send("/tools/248", "access", map[string]any{"connection": connection}, 409)
}
