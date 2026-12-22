package controllers

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"bookstark/services/worldtv"
)

const (
	externalProxyMaxBytes        = 8 << 20 // 8 MiB
	externalProxyCacheTTL        = 5 * time.Minute
	externalProxyMaxCacheEntries = 32
	externalProxyMaxCacheBytes   = 32 << 20 // 32 MiB
	externalProxyTimeout         = 35 * time.Second
	externalProxyRateWindow      = time.Minute
	externalProxyRateLimit       = 30
)

var allowedProxyExactHosts = map[string]struct{}{
	"github.com":                           {},
	"raw.githubusercontent.com":            {},
	"gist.githubusercontent.com":           {},
	"api.github.com":                       {},
	"codeload.github.com":                  {},
	"objects.githubusercontent.com":        {},
	"release-assets.githubusercontent.com": {},
}

var safeProxyMediaTypes = map[string]bool{
	"application/json":              true,
	"text/plain":                    true,
	"application/vnd.apple.mpegurl": true,
	"audio/mpegurl":                 true,
	"application/x-mpegurl":         true,
	"application/xml":               true,
	"text/xml":                      true,
	"text/csv":                      true,
	"text/markdown":                 true,
	"application/octet-stream":      true,
}

// IsAllowedProxyHost reports whether host is permitted for the public
// frontend-triggered fetch proxy (GitHub ecosystem & GitHub Pages).
func IsAllowedProxyHost(host string) bool {
	h := strings.ToLower(strings.TrimSuffix(strings.TrimSpace(host), "."))
	if h == "" {
		return false
	}
	if _, ok := allowedProxyExactHosts[h]; ok {
		return true
	}
	if strings.HasSuffix(h, ".github.io") {
		sub := strings.TrimSuffix(h, ".github.io")
		if sub == "" || strings.HasPrefix(sub, ".") || strings.HasSuffix(sub, ".") || strings.Contains(sub, "..") {
			return false
		}
		return true
	}
	return false
}

func safeProxyContentType(raw string) string {
	mediaType, params, err := mime.ParseMediaType(raw)
	if err != nil {
		return "text/plain; charset=utf-8"
	}
	mediaType = strings.ToLower(strings.TrimSpace(mediaType))
	if !safeProxyMediaTypes[mediaType] {
		return "text/plain; charset=utf-8"
	}
	if cs := strings.TrimSpace(params["charset"]); cs != "" {
		return mediaType + "; charset=" + cs
	}
	return mediaType
}

type proxyCacheEntry struct {
	url         string
	body        []byte
	contentType string
	etag        string
	fetchedAt   time.Time
	expiresAt   time.Time
}

type proxyInFlight struct {
	done        chan struct{}
	entry       proxyCacheEntry
	cacheStatus string
	statusCode  int
	errMsg      string
}

type proxyRateBucket struct {
	windowStart time.Time
	count       int
}

type externalProxy struct {
	client       *http.Client
	now          func() time.Time
	cacheTTL     time.Duration
	maxBytes     int64
	rateLimit    int
	rateWindow   time.Duration
	allowHost    func(string) bool
	validateURL  func(string) error

	mu         sync.Mutex
	cache      map[string]proxyCacheEntry
	cacheBytes int64
	inFlight   map[string]*proxyInFlight
	rates      map[string]proxyRateBucket
}

func newDefaultProxyHTTPClient(allowHost func(string) bool) *http.Client {
	client := worldtv.NewHTTPClient()
	client.Timeout = externalProxyTimeout
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 {
			return errors.New("上游重定向次数过多")
		}
		if err := worldtv.ValidateSource(req.URL.String()); err != nil {
			return err
		}
		if !allowHost(req.URL.Hostname()) {
			return errors.New("上游重定向目标域名不在代理白名单内")
		}
		return nil
	}
	return client
}

func newExternalProxy(client *http.Client) *externalProxy {
	allow := IsAllowedProxyHost
	if client == nil {
		client = newDefaultProxyHTTPClient(allow)
	}
	return &externalProxy{
		client:      client,
		now:         time.Now,
		cacheTTL:    externalProxyCacheTTL,
		maxBytes:    externalProxyMaxBytes,
		rateLimit:   externalProxyRateLimit,
		rateWindow:  externalProxyRateWindow,
		allowHost:   allow,
		validateURL: worldtv.ValidateSource,
		cache:       make(map[string]proxyCacheEntry),
		inFlight:    make(map[string]*proxyInFlight),
		rates:       make(map[string]proxyRateBucket),
	}
}

var defaultExternalProxy = newExternalProxy(nil)

// ExternalFetchProxy handles GET /api/proxy/fetch?url=<https_url>[&refresh=1].
// It proxies frontend-triggered GET requests to allowlisted public hosts
// (GitHub / GitHub Pages) with SSRF public-IP pinning, bounded ETag cache,
// in-flight deduplication, and sanitized response headers.
func ExternalFetchProxy(c *gin.Context) {
	defaultExternalProxy.Handle(c)
}

func (p *externalProxy) allowRateLocked(ip string, now time.Time) bool {
	if p.rateLimit <= 0 {
		return true
	}
	if len(p.rates) > 4096 {
		for k, b := range p.rates {
			if now.Sub(b.windowStart) >= p.rateWindow {
				delete(p.rates, k)
			}
		}
	}
	b := p.rates[ip]
	if b.windowStart.IsZero() || now.Sub(b.windowStart) >= p.rateWindow {
		p.rates[ip] = proxyRateBucket{windowStart: now, count: 1}
		return true
	}
	if b.count >= p.rateLimit {
		return false
	}
	b.count++
	p.rates[ip] = b
	return true
}

func (p *externalProxy) putCacheLocked(entry proxyCacheEntry) {
	if old, ok := p.cache[entry.url]; ok {
		p.cacheBytes -= int64(len(old.body))
		delete(p.cache, entry.url)
	}
	if int64(len(entry.body)) > externalProxyMaxCacheBytes {
		return
	}
	for len(p.cache) >= externalProxyMaxCacheEntries || p.cacheBytes+int64(len(entry.body)) > externalProxyMaxCacheBytes {
		var oldestKey string
		var oldestTime time.Time
		for k, v := range p.cache {
			if oldestKey == "" || v.fetchedAt.Before(oldestTime) {
				oldestKey = k
				oldestTime = v.fetchedAt
			}
		}
		if oldestKey == "" {
			break
		}
		p.cacheBytes -= int64(len(p.cache[oldestKey].body))
		delete(p.cache, oldestKey)
	}
	p.cache[entry.url] = entry
	p.cacheBytes += int64(len(entry.body))
}

func (p *externalProxy) writeEntry(c *gin.Context, entry proxyCacheEntry, cacheStatus string) {
	c.Header("Cache-Control", "no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Content-Security-Policy", "sandbox; default-src 'none'")
	c.Header("X-Proxy-Cache", cacheStatus)
	if entry.etag != "" {
		c.Header("X-Upstream-ETag", entry.etag)
	}
	c.Data(http.StatusOK, entry.contentType, entry.body)
}

func (p *externalProxy) Handle(c *gin.Context) {
	rawURL := strings.TrimSpace(c.Query("url"))
	if rawURL == "" {
		apiError(c, http.StatusBadRequest, "缺少 url 参数")
		return
	}
	if err := p.validateURL(rawURL); err != nil {
		apiError(c, http.StatusBadRequest, err.Error())
		return
	}
	parsed, err := url.Parse(rawURL)
	if err != nil || !p.allowHost(parsed.Hostname()) {
		apiError(c, http.StatusForbidden, "该域名不在服务端代理白名单内")
		return
	}

	refresh := c.Query("refresh") == "1" || strings.EqualFold(c.Query("refresh"), "true")
	now := p.now()

	p.mu.Lock()
	cached, hasCached := p.cache[rawURL]
	if hasCached && !refresh && now.Before(cached.expiresAt) {
		p.mu.Unlock()
		p.writeEntry(c, cached, "HIT")
		return
	}
	if flight, ok := p.inFlight[rawURL]; ok {
		p.mu.Unlock()
		select {
		case <-flight.done:
			if flight.errMsg != "" {
				apiError(c, flight.statusCode, flight.errMsg)
				return
			}
			p.writeEntry(c, flight.entry, flight.cacheStatus)
		case <-c.Request.Context().Done():
			apiError(c, http.StatusRequestTimeout, "请求已取消")
		}
		return
	}
	if !p.allowRateLocked(c.ClientIP(), now) {
		p.mu.Unlock()
		apiError(c, http.StatusTooManyRequests, "请求过于频繁，请稍后再试")
		return
	}
	flight := &proxyInFlight{done: make(chan struct{})}
	p.inFlight[rawURL] = flight
	p.mu.Unlock()

	entry, cacheStatus, statusCode, errMsg := p.fetchUpstream(rawURL, cached, hasCached)

	p.mu.Lock()
	if errMsg == "" {
		p.putCacheLocked(entry)
	}
	flight.entry = entry
	flight.cacheStatus = cacheStatus
	flight.statusCode = statusCode
	flight.errMsg = errMsg
	delete(p.inFlight, rawURL)
	close(flight.done)
	p.mu.Unlock()

	if errMsg != "" {
		apiError(c, statusCode, errMsg)
		return
	}
	p.writeEntry(c, entry, cacheStatus)
}

func (p *externalProxy) fetchUpstream(rawURL string, cached proxyCacheEntry, hasCached bool) (proxyCacheEntry, string, int, string) {
	ctx, cancel := context.WithTimeout(context.Background(), externalProxyTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return proxyCacheEntry{}, "", http.StatusBadRequest, "无效的请求地址"
	}
	req.Header.Set("User-Agent", "BookStark-Proxy/1.0")
	if hasCached && cached.etag != "" {
		req.Header.Set("If-None-Match", cached.etag)
	}

	resp, err := p.client.Do(req)
	if err != nil {
		return proxyCacheEntry{}, "", http.StatusBadGateway, "服务端代理拉取失败，请稍后重试"
	}
	defer resp.Body.Close()

	now := p.now()
	if resp.StatusCode == http.StatusNotModified && hasCached {
		cached.fetchedAt = now
		cached.expiresAt = now.Add(p.cacheTTL)
		if et := strings.TrimSpace(resp.Header.Get("ETag")); et != "" {
			cached.etag = et
		}
		return cached, "REVALIDATED", http.StatusOK, ""
	}
	if resp.StatusCode != http.StatusOK {
		return proxyCacheEntry{}, "", http.StatusBadGateway, fmt.Sprintf("上游服务返回 HTTP %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, p.maxBytes+1))
	if err != nil {
		return proxyCacheEntry{}, "", http.StatusBadGateway, "读取上游响应失败"
	}
	if int64(len(body)) > p.maxBytes {
		return proxyCacheEntry{}, "", http.StatusRequestEntityTooLarge, "上游响应超过 8 MiB 上限"
	}

	entry := proxyCacheEntry{
		url:         rawURL,
		body:        body,
		contentType: safeProxyContentType(resp.Header.Get("Content-Type")),
		etag:        strings.TrimSpace(resp.Header.Get("ETag")),
		fetchedAt:   now,
		expiresAt:   now.Add(p.cacheTTL),
	}
	return entry, "MISS", http.StatusOK, ""
}
