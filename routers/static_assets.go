package routers

import (
	"bytes"
	"compress/gzip"
	"io"
	"mime"
	"net/http"
	"path"
	"strconv"
	"strings"
	"sync"

	"github.com/andybalholm/brotli"
)

const maxCompressedAssetCacheSize = 16 << 20

type assetVariant struct {
	name     string
	encoding string
}

type staticAssets struct {
	files http.FileSystem
	raw   http.Handler
	cache bool

	// Serialize cache misses so concurrent requests cannot start a burst of encoders.
	encoder chan struct{}
	mu      sync.RWMutex
	content map[assetVariant][]byte
	size    int
}

func newStaticAssets(files http.FileSystem, cache bool) *staticAssets {
	return &staticAssets{
		files:   files,
		raw:     http.FileServer(files),
		cache:   cache,
		encoder: make(chan struct{}, 1),
		content: make(map[assetVariant][]byte),
	}
}

func (s *staticAssets) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	assetPath := path.Clean("/" + r.URL.Path)
	switch path.Ext(assetPath) {
	case ".css", ".html", ".js", ".json", ".mjs", ".svg":
	default:
		s.raw.ServeHTTP(w, r)
		return
	}

	w.Header().Add("Vary", "Accept-Encoding")
	encoding, identity := assetEncoding(r.Header.Values("Accept-Encoding"))
	if encoding == "" && !identity {
		http.Error(w, http.StatusText(http.StatusNotAcceptable), http.StatusNotAcceptable)
		return
	}
	// Preserve FileServer's index redirect, directory handling and identity byte ranges.
	if encoding == "" || strings.HasSuffix(r.URL.Path, "/index.html") ||
		strings.HasSuffix(r.URL.Path, "/") || (identity && r.Header.Get("Range") != "") {
		s.raw.ServeHTTP(w, r)
		return
	}

	file, err := s.files.Open(assetPath)
	if err != nil {
		s.raw.ServeHTTP(w, r)
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		s.raw.ServeHTTP(w, r)
		return
	}
	content, err := s.compress(r, assetVariant{assetPath, encoding}, file)
	if err != nil || (identity && int64(len(content)) >= info.Size()) {
		s.raw.ServeHTTP(w, r)
		return
	}

	header := w.Header()
	if header.Get("Content-Type") == "" {
		header.Set("Content-Type", mime.TypeByExtension(path.Ext(assetPath)))
	}
	header.Set("Content-Encoding", encoding)
	// ServeContent omits Content-Length for encoded bodies unless serving a range.
	if r.Header.Get("Range") == "" {
		header.Set("Content-Length", strconv.Itoa(len(content)))
	}
	http.ServeContent(w, r, info.Name(), info.ModTime(), bytes.NewReader(content))
}

func (s *staticAssets) cached(variant assetVariant) []byte {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.content[variant]
}

func (s *staticAssets) compress(r *http.Request, variant assetVariant, file io.Reader) ([]byte, error) {
	if content := s.cached(variant); content != nil {
		return content, nil
	}
	select {
	case s.encoder <- struct{}{}:
		defer func() { <-s.encoder }()
	case <-r.Context().Done():
		return nil, r.Context().Err()
	}
	if content := s.cached(variant); content != nil {
		return content, nil
	}

	var buffer bytes.Buffer
	var writer io.WriteCloser
	if variant.encoding == "br" {
		writer = brotli.NewWriterLevel(&buffer, 5)
	} else {
		writer = gzip.NewWriter(&buffer)
	}
	_, copyErr := io.Copy(writer, file)
	closeErr := writer.Close()
	if copyErr != nil {
		return nil, copyErr
	}
	if closeErr != nil {
		return nil, closeErr
	}

	content := buffer.Bytes()
	// Only embedded assets are immutable. Keep the in-memory cache bounded.
	if s.cache && cap(content) <= maxCompressedAssetCacheSize-s.size {
		s.mu.Lock()
		s.content[variant] = content
		s.size += cap(content)
		s.mu.Unlock()
	}
	return content, nil
}

func assetEncoding(headers []string) (encoding string, identity bool) {
	weights := make(map[string]float64)
	for _, header := range headers {
		for _, value := range strings.Split(header, ",") {
			name, params, _ := strings.Cut(value, ";")
			quality := 1.0
			for _, param := range strings.Split(params, ";") {
				key, raw, ok := strings.Cut(strings.TrimSpace(param), "=")
				if ok && strings.EqualFold(strings.TrimSpace(key), "q") {
					q, err := strconv.ParseFloat(strings.TrimSpace(raw), 64)
					quality = 0
					if err == nil && q >= 0 && q <= 1 {
						quality = q
					}
				}
			}
			weights[strings.ToLower(strings.TrimSpace(name))] = quality
		}
	}
	identityWeight, explicitIdentity := weights["identity"]
	wildcard, explicitWildcard := weights["*"]
	identity = (!explicitIdentity && (!explicitWildcard || wildcard > 0)) || identityWeight > 0
	best := identityWeight
	for _, candidate := range []string{"br", "gzip"} {
		weight, explicit := weights[candidate]
		if !explicit {
			weight = wildcard
		}
		if weight > best || (encoding == "" && weight == best && weight > 0) {
			best = weight
			encoding = candidate
		}
	}
	return encoding, identity
}
