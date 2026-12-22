package controllers

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

type proxyRoundTripFunc func(*http.Request) (*http.Response, error)

func (f proxyRoundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func setupExternalProxyRouter(p *externalProxy) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/api/proxy/fetch", p.Handle)
	return r
}

func TestIsAllowedProxyHost(t *testing.T) {
	allowed := []string{
		"github.com",
		"GITHUB.COM",
		"raw.githubusercontent.com",
		"gist.githubusercontent.com",
		"api.github.com",
		"codeload.github.com",
		"objects.githubusercontent.com",
		"release-assets.githubusercontent.com",
		"iptv-org.github.io",
		"my-org.github.io.",
	}
	for _, h := range allowed {
		if !IsAllowedProxyHost(h) {
			t.Errorf("expected host %q to be allowed", h)
		}
	}

	denied := []string{
		"",
		"github.io",
		".github.io",
		"evilgithub.io",
		"github.com.evil.example",
		"example.com",
		"127.0.0.1",
		"localhost",
		"169.254.169.254",
	}
	for _, h := range denied {
		if IsAllowedProxyHost(h) {
			t.Errorf("expected host %q to be denied", h)
		}
	}
}

func TestExternalFetchProxyValidationAndAllowlist(t *testing.T) {
	p := newExternalProxy(&http.Client{
		Transport: proxyRoundTripFunc(func(r *http.Request) (*http.Response, error) {
			t.Fatalf("unexpected upstream request for %s", r.URL)
			return nil, nil
		}),
	})
	router := setupExternalProxyRouter(p)

	cases := []struct {
		name   string
		query  string
		status int
	}{
		{"missing url", "", http.StatusBadRequest},
		{"http scheme", "url=" + url.QueryEscape("http://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8"), http.StatusBadRequest},
		{"localhost", "url=" + url.QueryEscape("https://localhost/playlist.m3u8"), http.StatusBadRequest},
		{"private ip", "url=" + url.QueryEscape("https://10.0.0.1/playlist.m3u8"), http.StatusBadRequest},
		{"credentials", "url=" + url.QueryEscape("https://user:pass@raw.githubusercontent.com/a"), http.StatusBadRequest},
		{"unlisted host", "url=" + url.QueryEscape("https://example.com/playlist.m3u8"), http.StatusForbidden},
		{"bare github.io", "url=" + url.QueryEscape("https://github.io/playlist.m3u8"), http.StatusForbidden},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/proxy/fetch?"+tc.query, nil)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			if w.Code != tc.status {
				t.Fatalf("got status %d, want %d; body=%s", w.Code, tc.status, w.Body.String())
			}
		})
	}
}

func TestExternalFetchProxyCacheRevalidateAndSanitizeHeaders(t *testing.T) {
	var upstreamHits atomic.Int32
	currentBody := "#EXTM3U\n#EXTINF:-1,Demo 1\nhttps://stream.example/a.m3u8\n"
	currentETag := `"etag-v1"`
	currentContentType := "text/html; charset=utf-8"

	var mu sync.Mutex
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upstreamHits.Add(1)
		mu.Lock()
		body, etag, ct := currentBody, currentETag, currentContentType
		mu.Unlock()
		if r.Header.Get("If-None-Match") == etag {
			w.Header().Set("ETag", etag)
			w.WriteHeader(http.StatusNotModified)
			return
		}
		w.Header().Set("ETag", etag)
		w.Header().Set("Content-Type", ct)
		w.Header().Set("Set-Cookie", "evil=1")
		_, _ = w.Write([]byte(body))
	}))
	defer srv.Close()

	srvURL, _ := url.Parse(srv.URL)
	p := newExternalProxy(&http.Client{
		Transport: proxyRoundTripFunc(func(r *http.Request) (*http.Response, error) {
			cloned := r.Clone(r.Context())
			cloned.URL.Scheme = srvURL.Scheme
			cloned.URL.Host = srvURL.Host
			return http.DefaultTransport.RoundTrip(cloned)
		}),
	})
	now := time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)
	p.now = func() time.Time { return now }
	router := setupExternalProxyRouter(p)

	target := "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8"
	doGet := func(extra string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "/api/proxy/fetch?url="+url.QueryEscape(target)+extra, nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w
	}

	// 1. First request -> MISS, HTML coerced to text/plain, CSP sandboxed, Set-Cookie stripped.
	w1 := doGet("")
	if w1.Code != http.StatusOK || w1.Header().Get("X-Proxy-Cache") != "MISS" {
		t.Fatalf("first fetch: code=%d cache=%q body=%s", w1.Code, w1.Header().Get("X-Proxy-Cache"), w1.Body.String())
	}
	if !strings.HasPrefix(w1.Header().Get("Content-Type"), "text/plain") {
		t.Fatalf("expected sanitized text/plain content type, got %q", w1.Header().Get("Content-Type"))
	}
	if w1.Header().Get("Set-Cookie") != "" {
		t.Fatalf("expected Set-Cookie stripped, got %q", w1.Header().Get("Set-Cookie"))
	}
	if !strings.Contains(w1.Header().Get("Content-Security-Policy"), "sandbox") {
		t.Fatalf("expected sandbox CSP, got %q", w1.Header().Get("Content-Security-Policy"))
	}
	if upstreamHits.Load() != 1 {
		t.Fatalf("expected 1 upstream hit, got %d", upstreamHits.Load())
	}

	// 2. Second request within TTL -> HIT without upstream call.
	w2 := doGet("")
	if w2.Code != http.StatusOK || w2.Header().Get("X-Proxy-Cache") != "HIT" {
		t.Fatalf("second fetch: code=%d cache=%q", w2.Code, w2.Header().Get("X-Proxy-Cache"))
	}
	if upstreamHits.Load() != 1 {
		t.Fatalf("expected still 1 upstream hit, got %d", upstreamHits.Load())
	}

	// 3. Explicit refresh=1 with unchanged ETag -> REVALIDATED via 304.
	w3 := doGet("&refresh=1")
	if w3.Code != http.StatusOK || w3.Header().Get("X-Proxy-Cache") != "REVALIDATED" {
		t.Fatalf("refresh 304: code=%d cache=%q", w3.Code, w3.Header().Get("X-Proxy-Cache"))
	}
	if w3.Body.String() != currentBody || upstreamHits.Load() != 2 {
		t.Fatalf("unexpected body or hit count=%d", upstreamHits.Load())
	}

	// 4. Upstream content updates + refresh=1 -> MISS with new body and preserved mpegurl type.
	mu.Lock()
	currentBody = "#EXTM3U\n#EXTINF:-1,Demo 2\nhttps://stream.example/b.m3u8\n"
	currentETag = `"etag-v2"`
	currentContentType = "application/vnd.apple.mpegurl; charset=utf-8"
	mu.Unlock()

	w4 := doGet("&refresh=1")
	if w4.Code != http.StatusOK || w4.Header().Get("X-Proxy-Cache") != "MISS" {
		t.Fatalf("refresh 200: code=%d cache=%q", w4.Code, w4.Header().Get("X-Proxy-Cache"))
	}
	if !strings.Contains(w4.Body.String(), "Demo 2") {
		t.Fatalf("expected updated body, got %q", w4.Body.String())
	}
	if !strings.HasPrefix(w4.Header().Get("Content-Type"), "application/vnd.apple.mpegurl") {
		t.Fatalf("expected mpegurl content type, got %q", w4.Header().Get("Content-Type"))
	}
}

func TestExternalFetchProxySingleflightAndLimits(t *testing.T) {
	var hits atomic.Int32
	gate := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if r.URL.Path == "/huge" {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(strings.Repeat("a", 2048)))
			return
		}
		<-gate
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("#EXTM3U\n"))
	}))
	defer srv.Close()

	srvURL, _ := url.Parse(srv.URL)
	p := newExternalProxy(&http.Client{
		Transport: proxyRoundTripFunc(func(r *http.Request) (*http.Response, error) {
			cloned := r.Clone(r.Context())
			cloned.URL.Scheme = srvURL.Scheme
			cloned.URL.Host = srvURL.Host
			return http.DefaultTransport.RoundTrip(cloned)
		}),
	})
	p.maxBytes = 1024
	p.rateLimit = 2
	router := setupExternalProxyRouter(p)

	// 1. Concurrent requests for same URL coalesce into 1 upstream request.
	target := "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8"
	var wg sync.WaitGroup
	codes := make([]int, 4)
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			req := httptest.NewRequest(http.MethodGet, "/api/proxy/fetch?url="+url.QueryEscape(target), nil)
			req.RemoteAddr = "203.0.113.10:12345"
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			codes[idx] = w.Code
		}(i)
	}
	time.Sleep(40 * time.Millisecond)
	close(gate)
	wg.Wait()
	for i, code := range codes {
		if code != http.StatusOK {
			t.Fatalf("goroutine %d got %d, want 200", i, code)
		}
	}
	if hits.Load() != 1 {
		t.Fatalf("expected 1 coalesced upstream hit, got %d", hits.Load())
	}

	// 2. Oversized upstream response -> 413.
	hugeReq := httptest.NewRequest(http.MethodGet, "/api/proxy/fetch?url="+url.QueryEscape("https://raw.githubusercontent.com/huge"), nil)
	hugeReq.RemoteAddr = "203.0.113.10:12345"
	hugeW := httptest.NewRecorder()
	router.ServeHTTP(hugeW, hugeReq)
	if hugeW.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized got %d, want 413: %s", hugeW.Code, hugeW.Body.String())
	}

	// 3. Third upstream miss from same IP within window -> 429 rate limited.
	rateReq := httptest.NewRequest(http.MethodGet, "/api/proxy/fetch?url="+url.QueryEscape(fmt.Sprintf("https://iptv-org.github.io/iptv/test.m3u")), nil)
	rateReq.RemoteAddr = "203.0.113.10:12345"
	rateW := httptest.NewRecorder()
	router.ServeHTTP(rateW, rateReq)
	if rateW.Code != http.StatusTooManyRequests {
		t.Fatalf("rate-limited got %d, want 429: %s", rateW.Code, rateW.Body.String())
	}
}
