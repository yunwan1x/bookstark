package models

import (
	"path/filepath"
	"testing"
	"time"
)

func TestVisitLogFlushKeepsOriginatingDatabase(t *testing.T) {
	initAssetTestDB(t)
	original := DB
	defer original.Close()
	logs := []VisitLog{{IP: "192.0.2.21", Path: "/bookmarks", MemberID: 1, VisitTime: time.Now()}}
	// A delayed flush may occur while another workspace is being opened.
	DB = nil
	flushVisitLogs(original, logs)
	if err := InitDB(filepath.Join(t.TempDir(), "second.db")); err != nil {
		t.Fatal(err)
	}
	flushVisitLogs(original, logs)
	var visits, unique int
	if err := original.QueryRow("SELECT page_views,unique_ips FROM md_visit_daily").Scan(&visits, &unique); err != nil || visits != 2 || unique != 1 {
		t.Fatal(visits, unique, err)
	}
	if err := original.Close(); err != nil {
		t.Fatal(err)
	}
	// A closed pool fails safely without writing to the replacement.
	flushVisitLogs(original, logs)
	flushVisitLogs(nil, logs)
	if stats, err := GetVisitStats(time.Time{}); err != nil || stats.TotalVisits != 0 {
		t.Fatal(stats, err)
	}
}
