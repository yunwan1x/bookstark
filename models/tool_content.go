package models

import (
	"bookstark/internal/toolpackage"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
)

const MaxToolHTML = 20 << 20

func DecodeToolHTML(encoded string) (string, error) {
	if !IsCompressedContent(encoded) {
		if IsEncrypted(encoded) || len(encoded) > MaxToolHTML {
			return "", fmt.Errorf("invalid tool HTML")
		}
		return encoded, nil
	}
	data, err := CompressedContentGzipBytes(encoded)
	if err != nil {
		return "", err
	}
	reader, err := gzip.NewReader(bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	defer reader.Close()
	content, err := io.ReadAll(io.LimitReader(reader, MaxToolHTML+1))
	if err != nil {
		return "", err
	}
	if len(content) > MaxToolHTML {
		return "", fmt.Errorf("invalid tool HTML")
	}
	return string(content), nil
}

// ToolReferenceDigest binds a version to the exact HTML and runtime policy
// delivered by the marketplace. Keep its wire representation stable.
func ToolReferenceDigest(m ToolMetadata, title, description, content, base string, files []toolpackage.File) (string, error) {
	manifest := struct {
		Entry       string             `json:"entry,omitempty"`
		Files       []toolpackage.File `json:"files,omitempty"`
		Version     string             `json:"version"`
		Title       string             `json:"title"`
		Description string             `json:"description"`
		Permissions ToolPermissions    `json:"permissions"`
		Access      string             `json:"access"`
		Members     []int64            `json:"members,omitempty"`
		Content     string             `json:"content"`
		Base        string             `json:"resource_base"`
	}{m.Entry, files, m.Version, title, description, m.Permissions, m.Access, m.Members, content, base}
	data, err := json.Marshal(manifest)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%x", sha256.Sum256(data)), nil
}

// ReadToolVersionContent resolves a package's immutable entry or the linked
// article's current source. An old article revision cannot serve a newer body.
func ReadToolVersionContent(id int64, revision string, m ToolMetadata) (string, []toolpackage.File, error) {
	if m.Distribution == "files" {
		p, err := GetToolPackage(m.Package)
		if err != nil {
			return "", nil, err
		}
		body, _, err := ReadToolPackageFile(p, m.Entry)
		if err != nil {
			return "", nil, err
		}
		if len(body) > MaxToolHTML {
			return "", nil, fmt.Errorf("invalid tool HTML size")
		}
		return string(body), p.Files, nil
	}
	var raw string
	err := DB.QueryRow(`SELECT b.blog_content FROM md_tool_releases r
		JOIN md_tools s USING(tool_id) JOIN md_blogs b ON b.blog_id=s.blog_id
		WHERE r.tool_id=? AND r.revision=? AND b.password='' AND
		      b.editor_type='html' AND b.blog_type='article'`, id, revision).Scan(&raw)
	if err != nil {
		return "", nil, err
	}
	body, err := DecodeToolHTML(raw)
	return body, nil, err
}

// RefreshArticleToolReferences updates the active publication and any pending
// review in the same transaction as an article edit.
func refreshArticleToolReferences(tx *sql.Tx, blog *Blog) error {
	rows, err := tx.Query(`SELECT v.tool_id,v.revision,v.metadata,v.resource_base,v.status,r.title,r.description
		FROM md_tools s JOIN md_tool_versions v USING(tool_id)
		LEFT JOIN md_tool_releases r ON r.tool_id=v.tool_id AND r.revision=v.revision
		WHERE s.blog_id=? AND (r.tool_id IS NOT NULL OR v.status='pending')`, blog.BlogID)
	if err != nil {
		return err
	}
	type version struct {
		id                       int64
		revision, metadata, base string
		status                   string
		title, description       sql.NullString
	}
	var versions []version
	for rows.Next() {
		var v version
		if err := rows.Scan(&v.id, &v.revision, &v.metadata, &v.base, &v.status, &v.title, &v.description); err != nil {
			rows.Close()
			return err
		}
		versions = append(versions, v)
	}
	err = rows.Err()
	rows.Close()
	if err != nil || len(versions) == 0 {
		return err
	}
	if blog.Password != "" || IsEncrypted(blog.BlogContent) || blog.EditorType != "html" || blog.BlogType != "article" {
		return nil
	}
	content, err := DecodeToolHTML(blog.BlogContent)
	if err != nil {
		return err
	}
	for _, v := range versions {
		var m ToolMetadata
		if err := json.Unmarshal([]byte(v.metadata), &m); err != nil {
			return err
		}
		title, description := m.Title, m.Description
		if v.title.Valid {
			title, description = v.title.String, v.description.String
		}
		digest, err := ToolReferenceDigest(m, title, description, content, v.base, nil)
		if err != nil {
			return err
		}
		if digest == m.Hash {
			continue
		}
		m.Hash = digest
		m.Size = int64(len(content))
		currentRevision := fmt.Sprintf("%x", sha256.Sum256([]byte(v.revision+":"+digest)))
		encoded, err := json.Marshal(m)
		if err != nil {
			return err
		}
		if _, err := tx.Exec("UPDATE md_tool_versions SET revision=?,metadata=? WHERE revision=?", currentRevision, string(encoded), v.revision); err != nil {
			return err
		}
		if v.status == "published" {
			if _, err := tx.Exec("UPDATE md_tool_releases SET revision=? WHERE tool_id=? AND revision=?", currentRevision, v.id, v.revision); err != nil {
				return err
			}
		}
	}
	return nil
}
