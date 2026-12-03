package models

import (
	"bookstark/internal/toolpackage"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
)

// MigrateToolContent runs after both databases are open. Installation assets
// use the same staging and cleanup journal as a normal update.
func MigrateToolContent() error {
	if err := migrateToolVersionContent(); err != nil {
		return err
	}
	rows, err := DB.Query("SELECT member_id,tool_id FROM md_tool_installs WHERE entry_file='' AND content<>''")
	if err != nil {
		return err
	}
	var ids [][2]int64
	for rows.Next() {
		var id [2]int64
		if err = rows.Scan(&id[0], &id[1]); err != nil {
			rows.Close()
			return err
		}
		ids = append(ids, id)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := migrateToolInstallation(id[0], id[1]); err != nil {
			return fmt.Errorf("migrate tool installation %d: %w", id[1], err)
		}
	}
	return nil
}

func migrateToolVersionContent() error {
	rows, err := DB.Query(`SELECT v.revision,v.metadata,s.kind,s.blog_id
		FROM md_tool_versions v JOIN md_tools s USING(tool_id) WHERE v.content<>''`)
	if err != nil {
		return err
	}
	articles := map[int64]bool{}
	packages := map[string]string{}
	for rows.Next() {
		var revision, metadata, kind string
		var blogID *int64
		if err := rows.Scan(&revision, &metadata, &kind, &blogID); err != nil {
			rows.Close()
			return err
		}
		if kind == "package" {
			packages[revision] = metadata
		} else if blogID != nil {
			articles[*blogID] = true
		}
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	for revision, raw := range packages {
		var m ToolMetadata
		if err := json.Unmarshal([]byte(raw), &m); err != nil {
			return err
		}
		body, _, err := ReadToolVersionContent(0, revision, m)
		if err != nil {
			return fmt.Errorf("read packaged version for migration: %w", err)
		}
		result, err := DB.Exec("UPDATE md_tool_versions SET content='' WHERE revision=? AND content=?", revision, body)
		if err != nil {
			return err
		}
		if n, err := result.RowsAffected(); err != nil || n != 1 {
			return fmt.Errorf("packaged version differs from its WebDAV entry")
		}
	}
	for id := range articles {
		blog, err := GetBlogByID(id)
		if err != nil {
			return err
		}
		tx, err := DB.Begin()
		if err != nil {
			return err
		}
		err = refreshArticleToolReferences(tx, blog)
		if err == nil {
			_, err = tx.Exec(`UPDATE md_tool_versions SET content='' WHERE tool_id IN
				(SELECT tool_id FROM md_tools WHERE blog_id=?)`, id)
		}
		if err != nil {
			tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

func migrateToolInstallation(member, id int64) error {
	t, err := GetInstalledTool(member, id)
	if err != nil {
		return err
	}
	raw, err := GetInstalledToolContent(member, id)
	if err != nil {
		return err
	}
	body, err := DecodeToolHTML(raw)
	if err != nil {
		return err
	}
	assets, err := readLegacyProgramAssets(member, t.Assets, "")
	if err != nil {
		return err
	}
	t.Content = strings.ReplaceAll(body, t.AssetBase, toolpackage.Prefix)
	t.Resources = assets
	rawArchive := false
	if t.Distribution == "files" {
		// Link the original archive bytes only when they reproduce the installed
		// program exactly. An old download can outlive its marketplace package.
		if originals, ok := matchingArchiveAssets(t, body); ok {
			t.Resources = originals
			rawArchive = true
		}
	}
	if !rawArchive {
		for i, asset := range t.Resources {
			if IsToolTextAsset(asset.Name, asset.MIME) {
				t.Resources[i].Data = bytes.ReplaceAll(asset.Data, []byte(t.AssetBase), []byte(toolpackage.Prefix))
			}
		}
	}
	return saveInstalledTool(member, *t, t.Revision, t.Instance, true, rawArchive)
}

func readLegacyProgramAssets(member int64, dir, prefix string) ([]toolpackage.Asset, error) {
	nodes, err := ListDAVNodes(member, dir)
	if errors.Is(err, ErrDAVNotFound) && prefix == "" {
		return nil, nil // A previously installed inline tool could have no files.
	}
	if err != nil {
		return nil, err
	}
	var assets []toolpackage.Asset
	for _, node := range nodes {
		name := prefix + node.Name
		if !toolpackage.ValidName(name) {
			return nil, ErrDAVInvalidPath
		}
		if node.IsDir {
			nested, err := readLegacyProgramAssets(member, node.Path, name+"/")
			if err != nil {
				return nil, err
			}
			assets = append(assets, nested...)
			continue
		}
		_, _, reader, err := ReadDAVFile(member, node.Path)
		if err != nil {
			return nil, err
		}
		data, err := io.ReadAll(io.LimitReader(reader, toolpackage.MaxFile+1))
		reader.Close()
		if err != nil {
			return nil, err
		}
		if len(data) > toolpackage.MaxFile {
			return nil, ErrDAVFileTooLarge
		}
		assets = append(assets, toolpackage.Asset{Name: name, MIME: node.MIMEType, Data: data})
	}
	return assets, nil
}

func matchingArchiveAssets(t *InstalledTool, runtimeBody string) ([]toolpackage.Asset, bool) {
	p, err := GetToolPackage(t.Package)
	if err != nil || len(p.Files) != len(t.Resources) {
		return nil, false
	}
	names := make(map[string]bool, len(t.Resources))
	files := make(map[string]toolpackage.Asset, len(t.Resources))
	for _, f := range t.Resources {
		names[f.Name], files[f.Name] = true, f
	}
	var result []toolpackage.Asset
	for _, f := range p.Files {
		old, ok := files[f.Name]
		if !ok {
			return nil, false
		}
		data, _, err := ReadToolPackageFile(p, f.Name)
		if err != nil {
			return nil, false
		}
		rewritten := string(data)
		if IsToolTextAsset(f.Name, old.MIME) {
			rewritten = strings.ReplaceAll(toolpackage.RewriteArchiveRoots(rewritten, names), toolpackage.Prefix, t.AssetBase)
		}
		if rewritten != string(old.Data) {
			return nil, false
		}
		if f.Name == t.Entry {
			content, err := toolpackage.StripArchiveIntegrity(string(data), t.Entry, names)
			if err != nil || strings.ReplaceAll(toolpackage.RewriteArchiveRoots(content, names), toolpackage.Prefix, t.AssetBase) != runtimeBody {
				return nil, false
			}
		}
		result = append(result, toolpackage.Asset{Name: f.Name, MIME: old.MIME, Data: data})
	}
	return result, names[t.Entry]
}
