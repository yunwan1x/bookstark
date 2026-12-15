// Package tools bundles the three village programs at build time. Assets are
// only served through an installed tool's normal sandbox and storage bridge.
package tools

import (
	"bookstark/internal/toolpackage"
	"embed"
	"fmt"
	"io/fs"
	"mime"
	"path"
	"regexp"
	"strings"
)

//go:embed radio/web live-tv/web vault-2fa/web vault-2fa/vendor
var bundled embed.FS

// Assets returns the same program tree as each tool's stand-alone package.
func Assets(directory string, static, templates fs.FS) ([]toolpackage.Asset, error) {
	var files []toolpackage.Asset
	add := func(name string, data []byte) {
		typ := mime.TypeByExtension(path.Ext(name))
		if typ == "" {
			typ = "application/octet-stream"
		}
		files = append(files, toolpackage.Asset{Name: name, MIME: typ, Data: data})
	}
	include := func(root string) error {
		return fs.WalkDir(bundled, root, func(name string, entry fs.DirEntry, err error) error {
			if err != nil || entry.IsDir() {
				return err
			}
			data, err := bundled.ReadFile(name)
			if err != nil {
				return err
			}
			add(strings.TrimPrefix(name, root+"/"), data)
			return nil
		})
	}
	if err := include(directory + "/web"); err != nil {
		return nil, err
	}
	if directory != "vault-2fa" {
		return files, nil
	}
	// Keep the shared files, licenses and relative font URLs in sync with
	// vault-2fa/build.py without embedding a second copy of the host assets.
	if err := include("vault-2fa/vendor"); err != nil {
		return nil, err
	}
	for _, name := range []string{"webfonts/fa-solid-900.woff2", "webfonts/fa-regular-400.woff2", "webfonts/font-awesome-license.txt", "css/components.css", "css/font-awesome.min.css"} {
		data, err := fs.ReadFile(static, name)
		if err != nil {
			return nil, err
		}
		switch path.Base(name) {
		case "font-awesome.min.css":
			data = regexp.MustCompile(`,url\([^)]*\.ttf\) format\("truetype"\)`).ReplaceAll(data, nil)
			add("font-awesome.css", []byte(strings.ReplaceAll(string(data), "../webfonts/", "./")))
		case "font-awesome-license.txt":
			add("LICENSE-font-awesome.txt", data)
		default:
			add(path.Base(name), data)
		}
	}
	base, err := fs.ReadFile(templates, "base.html")
	if err != nil {
		return nil, err
	}
	_, dialog, found := strings.Cut(string(base), `{{define "dialog-styles"}}`)
	_, style, opened := strings.Cut(dialog, "<style>")
	css, _, closed := strings.Cut(style, "</style>")
	if !found || !opened || !closed {
		return nil, fmt.Errorf("missing dialog styles for built-in vault")
	}
	add("dialog.css", []byte(css))
	return files, nil
}
