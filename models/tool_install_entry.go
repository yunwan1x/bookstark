package models

import (
	"bookstark/internal/toolpackage"
	"encoding/json"
	"fmt"
	"io"
	"path"
	"strings"
)

// Program assets store archive bytes or a canonical resource URL placeholder.
// Installation-specific URLs exist only in the response served to the instance.
func RewriteInstalledToolAsset(content, assetBase, archive string) (string, error) {
	if archive != "" {
		var names map[string]bool
		if err := json.Unmarshal([]byte(archive), &names); err != nil {
			return "", err
		}
		content = toolpackage.RewriteArchiveRoots(content, names)
	}
	return strings.ReplaceAll(content, toolpackage.Prefix, assetBase), nil
}

func IsToolTextAsset(name, mime string) bool {
	return strings.Contains(mime, "text/") || strings.Contains(mime, "javascript") ||
		strings.HasSuffix(name, ".js") || strings.HasSuffix(name, ".mjs") || strings.HasSuffix(name, ".css")
}

func readInstalledToolEntry(member int64, instance, assets, entry, archive, raw string) (string, error) {
	if entry == "" {
		return raw, nil // Legacy installation until its WebDAV entry is migrated.
	}
	if WebDAVDB == nil || !toolpackage.ValidName(entry) {
		return "", ErrDAVInvalidPath
	}
	_, _, reader, err := ReadDAVFile(member, assets+"/"+entry)
	if err != nil {
		return "", err
	}
	defer reader.Close()
	body, err := io.ReadAll(io.LimitReader(reader, MaxToolHTML+1))
	if err != nil {
		return "", err
	}
	if len(body) > MaxToolHTML {
		return "", fmt.Errorf("invalid tool HTML size")
	}
	content := string(body)
	if archive != "" {
		var names map[string]bool
		if err := json.Unmarshal([]byte(archive), &names); err != nil {
			return "", err
		}
		content, err = toolpackage.StripArchiveIntegrity(content, entry, names)
		if err != nil {
			return "", err
		}
		content = toolpackage.RewriteArchiveRoots(content, names)
	}
	base := "/api/tool-assets/" + instance + "/" + path.Base(assets) + "/"
	return strings.ReplaceAll(content, toolpackage.Prefix, base), nil
}
