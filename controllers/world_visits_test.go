package controllers_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"bookstark/models"
)

func TestWorldVisits(t *testing.T) {
	router, token := initAssetControllerTest(t)
	const path = "/api/world/visits"
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("guest visits status: %d", w.Code)
	}
	now := time.Now()
	for _, row := range []struct{ offset, views int }{{-15, 7}, {-6, 2}, {-2, 9}, {0, 12}, {1, 30}} {
		date := now.AddDate(0, 0, row.offset).Format(time.DateOnly)
		if _, err := models.DB.Exec("INSERT INTO md_visit_daily(date,page_views,unique_ips) VALUES (?,?,1)", date, row.views); err != nil {
			t.Fatal(err)
		}
		if _, err := models.DB.Exec("INSERT INTO md_visit_daily_ip(date,ip) VALUES (?,?)", date, "192.0.2.19"); err != nil {
			t.Fatal(err)
		}
	}
	w = adminAssetRequest(router, token, "GET", path, nil)
	if w.Code != http.StatusOK || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") || strings.Contains(w.Body.String(), "192.0.2.19") {
		t.Fatalf("visit summary status, privacy or cache policy: %d %s", w.Code, w.Body)
	}
	var response struct {
		Data struct {
			Today         string   `json:"today"`
			TodayViews    int      `json:"today_views"`
			TodayVisitors int      `json:"today_visitors"`
			TotalViews    int      `json:"total_views"`
			TotalVisitors int      `json:"total_visitors"`
			DailyViews    [7]int64 `json:"daily_views"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	d := response.Data
	if d.Today != now.Format(time.DateOnly) || d.TodayViews != 12 || d.TodayVisitors != 1 || d.TotalViews != 30 || d.TotalVisitors != 1 || d.DailyViews != [7]int64{2, 0, 0, 0, 9, 0, 12} {
		t.Fatalf("unexpected visit summary: %+v", d)
	}
}
