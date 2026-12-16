package controllers_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/gin-gonic/gin"

	"bookstark/conf"
	"bookstark/models"
	"bookstark/routers"
)

var controllerTestDBMu sync.Mutex

func initAssetControllerTest(t *testing.T) (*gin.Engine, string) {
	t.Helper()
	controllerTestDBMu.Lock()
	conf.LoadDefaults()
	conf.App.DBPath = filepath.Join(t.TempDir(), "asset-controller.db")
	if models.DB != nil {
		_ = models.DB.Close()
		models.DB = nil
	}
	if err := models.InitDB(conf.App.DBPath); err != nil {
		controllerTestDBMu.Unlock()
		t.Fatalf("InitDB() error = %v", err)
	}
	if err := models.InitWebDAVDB(filepath.Join(t.TempDir(), "asset-controller-webdav.db")); err != nil {
		controllerTestDBMu.Unlock()
		t.Fatal(err)
	}
	admin, err := models.GetMemberByAccount(conf.App.AdminAccount)
	if err != nil {
		controllerTestDBMu.Unlock()
		t.Fatalf("GetMemberByAccount() error = %v", err)
	}
	token, err := models.CreateApiToken(admin.MemberID, "asset-test")
	if err != nil {
		controllerTestDBMu.Unlock()
		t.Fatalf("CreateApiToken() error = %v", err)
	}
	wd, err := os.Getwd()
	if err != nil {
		controllerTestDBMu.Unlock()
		t.Fatalf("Getwd() error = %v", err)
	}
	if filepath.Base(wd) == "controllers" {
		if err := os.Chdir(".."); err != nil {
			controllerTestDBMu.Unlock()
			t.Fatalf("Chdir(repo root) error = %v", err)
		}
	}
	t.Cleanup(func() {
		_ = os.Chdir(wd)
		if models.WebDAVDB != nil {
			_ = models.WebDAVDB.Close()
			models.WebDAVDB = nil
		}
		if models.DB != nil {
			_ = models.DB.Close()
			models.DB = nil
		}
		controllerTestDBMu.Unlock()
	})
	return routers.Setup(), token.Token
}

func adminAssetRequest(router http.Handler, token string, method, path string, body any) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Token "+token)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	return w
}
