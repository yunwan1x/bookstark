package models

import (
	"path/filepath"
	"sync"
	"testing"
)

var assetTestDBMu sync.Mutex

func initAssetTestDB(t *testing.T) {
	t.Helper()
	assetTestDBMu.Lock()
	if DB != nil {
		_ = DB.Close()
	}
	dbPath := filepath.Join(t.TempDir(), "asset-test.db")
	if err := InitDB(dbPath); err != nil {
		if DB != nil {
			_ = DB.Close()
			DB = nil
		}
		assetTestDBMu.Unlock()
		t.Fatalf("InitDB() error = %v", err)
	}
	t.Cleanup(func() {
		if DB != nil {
			_ = DB.Close()
			DB = nil
		}
		assetTestDBMu.Unlock()
	})
}
