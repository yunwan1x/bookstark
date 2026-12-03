package routers

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/andybalholm/brotli"
)

func TestStaticAssetCompression(t *testing.T) {
	source := strings.Repeat("console.log('static asset');\n", 100)
	modified := time.Date(2026, time.January, 1, 8, 0, 0, 0, time.UTC)
	files := http.FS(fstest.MapFS{
		"app.js":     {Data: []byte(source), ModTime: modified},
		"icon.woff2": {Data: []byte("font")},
		"index.html": {Data: []byte("<html></html>")},
	})
	handler := http.StripPrefix("/static", newStaticAssets(files, true))
	for _, test := range []struct {
		name, method, path, accept, byteRange, conditional string
		encoding, body                                     string
		status                                             int
	}{
		{name: "brotli", path: "app.js", accept: "gzip, br", encoding: "br", body: source, status: 200},
		{name: "gzip preferred", path: "app.js", accept: "br;q=0.5, gzip", encoding: "gzip", body: source, status: 200},
		{name: "brotli disabled", path: "app.js", accept: "br;q=0, *;q=1", encoding: "gzip", body: source, status: 200},
		{name: "no encoding", path: "app.js", body: source, status: 200},
		{name: "identity preferred", path: "app.js", accept: "br;q=0.5, identity", body: source, status: 200},
		{name: "range", path: "app.js", accept: "br", byteRange: "bytes=0-6", body: source[:7], status: 206},
		{name: "head", method: "HEAD", path: "app.js", accept: "br", encoding: "br", status: 200},
		{name: "conditional", path: "app.js", accept: "br", conditional: modified.Format(http.TimeFormat), status: 304},
		{name: "font", path: "icon.woff2", accept: "br", body: "font", status: 200},
		{name: "no acceptable encoding", path: "app.js", accept: "*;q=0", body: "Not Acceptable\n", status: 406},
		{name: "not found", path: "missing.js", accept: "br", body: "404 page not found\n", status: 404},
		{name: "index redirect", path: "index.html", accept: "br", status: 301},
	} {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest(test.method, "/static/"+test.path, nil)
			req.Header.Set("Accept-Encoding", test.accept)
			req.Header.Set("Range", test.byteRange)
			req.Header.Set("If-Modified-Since", test.conditional)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != test.status || rec.Header().Get("Content-Encoding") != test.encoding {
				t.Fatalf("got status %d encoding %q, want %d %q", rec.Code, rec.Header().Get("Content-Encoding"), test.status, test.encoding)
			}
			if test.path == "app.js" && rec.Header().Get("Vary") != "Accept-Encoding" {
				t.Fatalf("Vary = %q", rec.Header().Get("Vary"))
			}
			if test.path == "app.js" && test.status == 200 && !strings.Contains(rec.Header().Get("Content-Type"), "javascript") {
				t.Fatalf("Content-Type = %q", rec.Header().Get("Content-Type"))
			}
			if test.method == "HEAD" {
				size, err := strconv.Atoi(rec.Header().Get("Content-Length"))
				if err != nil || size <= 0 || size >= len(source) {
					t.Fatalf("HEAD Content-Length = %q", rec.Header().Get("Content-Length"))
				}
			}
			var reader io.Reader = rec.Body
			switch {
			case test.method == "HEAD":
			case test.encoding == "br":
				reader = brotli.NewReader(reader)
			case test.encoding == "gzip":
				decoded, err := gzip.NewReader(reader)
				if err != nil {
					t.Fatal(err)
				}
				defer decoded.Close()
				reader = decoded
			}
			body, err := io.ReadAll(reader)
			if err != nil || string(body) != test.body {
				t.Fatalf("body length = %d, want %d, error = %v", len(body), len(test.body), err)
			}
		})
	}
}
