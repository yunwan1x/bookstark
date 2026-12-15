package controllers_test

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestToolMarketSSRControls(t *testing.T) {
	router, _ := initAssetControllerTest(t)

	req := httptest.NewRequest("GET", "/shares?type=tool", nil)
	req.AddCookie(&http.Cookie{Name: "lang", Value: "zh"})
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	body := w.Body.String()
	for _, want := range []string{
		`<option value="all" selected>全部状态</option>`,
		`<option value="installed">已安装</option>`,
		`<option value="recent" selected>最近使用</option>`,
		`<option value="updated">最近更新</option>`,
		`data-category="all" aria-current="page">全部</a>`,
		`data-category="media">音视频</a>`,
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("default SSR HTML missing %q", want)
		}
	}

	reqFiltered := httptest.NewRequest("GET", "/shares?type=tool&status=installed&sort=updated&category=media&q=cctv", nil)
	reqFiltered.Header.Set("X-BookStark-Feed", "content")
	reqFiltered.AddCookie(&http.Cookie{Name: "lang", Value: "en"})
	wFiltered := httptest.NewRecorder()
	router.ServeHTTP(wFiltered, reqFiltered)
	if wFiltered.Code != 200 {
		t.Fatalf("expected 200 for partial, got %d", wFiltered.Code)
	}
	fbody := wFiltered.Body.String()
	for _, want := range []string{
		`value="cctv"`,
		`<option value="installed" selected>Installed</option>`,
		`<option value="updated" selected>Recently updated</option>`,
		`data-category="media" aria-current="page">Media</a>`,
		`has-active-filter`,
	} {
		if !strings.Contains(fbody, want) {
			t.Fatalf("filtered en partial SSR HTML missing %q", want)
		}
	}
}
