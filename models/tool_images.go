package models

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"image"
	_ "image/gif"
	"image/jpeg"
	"image/png"
	"io"
	"regexp"
	"strings"
	"time"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const ToolImageLimit = 16 << 20
const previewEdge = 960

// Keep hot metadata separate from payloads. Reading a preview must not read
// the overflow pages of the original, including when the original is a GIF.
const imageSchema = `
 CREATE TABLE IF NOT EXISTS tool_images(
 id INTEGER PRIMARY KEY, owner INTEGER NOT NULL, tool INTEGER NOT NULL, root TEXT NOT NULL,
 digest TEXT NOT NULL, mime TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL,
 size INTEGER NOT NULL, preview_size INTEGER NOT NULL, touched INTEGER NOT NULL,
 UNIQUE(owner,tool,root,digest));
 CREATE INDEX IF NOT EXISTS tool_images_age ON tool_images(touched);
 CREATE TABLE IF NOT EXISTS tool_image_data(
 image_id INTEGER NOT NULL REFERENCES tool_images(id) ON DELETE CASCADE,
 preview INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(image_id,preview)) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS tool_image_refs(
 seq INTEGER NOT NULL REFERENCES records(seq) ON DELETE CASCADE, digest TEXT NOT NULL,
 PRIMARY KEY(seq,digest)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS tool_image_ref_lookup ON tool_image_refs(digest,seq);
 CREATE TRIGGER IF NOT EXISTS tool_image_detach BEFORE DELETE ON records
 WHEN EXISTS (SELECT 1 FROM tool_image_refs WHERE seq=old.seq)
 BEGIN
 UPDATE tool_images SET touched=unixepoch() WHERE owner=old.owner AND tool=old.tool AND root=old.root
 AND digest IN (SELECT digest FROM tool_image_refs WHERE seq=old.seq);
 END;
`

var imageKey = regexp.MustCompile("^[a-f0-9]{64}$")
var imageRef = regexp.MustCompile("attachment://([a-f0-9]{64})")
var ErrInvalidImage = errors.New("invalid tool image")
var decodeSlot = make(chan struct{}, 1)

func imageDigest(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// Index only the content collections. Sync baselines are not live notes.
func indexRecordImages(tx *sql.Tx, namespace, bucket string, seq int64, body json.RawMessage) error {
	if !(namespace == "nav-notes" && (bucket == "notes" || bucket == "trash") || namespace == "nav-drafts" && bucket == "drafts") {
		return nil
	}
	var doc struct {
		Text, Base string
		Item       struct {
			Content string
			Item    struct{ Content string }
		}
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return ErrRecordInput
	}
	for _, field := range []string{doc.Text, doc.Base, doc.Item.Content, doc.Item.Item.Content} {
		for _, match := range imageRef.FindAllStringSubmatch(field, -1) {
			if _, err := tx.Exec("INSERT OR IGNORE INTO tool_image_refs(seq,digest) VALUES(?,?)", seq, match[1]); err != nil {
				return err
			}
		}
	}
	return nil
}

func makePreview(data []byte) (image.Config, string, []byte, error) {
	cfg, kind, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 32768 || cfg.Height > 32768 || int64(cfg.Width)*int64(cfg.Height) > 32_000_000 {
		return cfg, "", nil, ErrInvalidImage
	}
	switch kind {
	case "png", "jpeg", "gif", "webp":
	default:
		return cfg, "", nil, ErrInvalidImage
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return cfg, "", nil, ErrInvalidImage
	}
	w, h := cfg.Width, cfg.Height
	if edge := max(w, h); edge > previewEdge {
		w = max(1, w*previewEdge/edge)
		h = max(1, h*previewEdge/edge)
	}
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.ApproxBiLinear.Scale(dst, dst.Bounds(), src, src.Bounds(), draw.Src, nil)
	var out bytes.Buffer
	if dst.Opaque() {
		err = jpeg.Encode(&out, dst, &jpeg.Options{Quality: 82})
	} else {
		err = png.Encode(&out, dst)
	}
	return cfg, "image/" + kind, out.Bytes(), err
}

func imageInstall(member, id int64, revision, instance, digest string, write bool) (string, error) {
	if !imageKey.MatchString(digest) {
		return "", ErrInvalidImage
	}
	if FilesDB == nil {
		return "", errors.New("files.db unavailable")
	}
	t, err := GetInstalledTool(member, id)
	if err != nil {
		return "", err
	}
	if t.Revision != revision || t.Instance != instance {
		return "", ErrToolConflict
	}
	if !t.Permissions.ReadFiles || write && !t.Permissions.SaveFiles {
		return "", ErrToolPermission
	}
	return toolDataRoot(t), nil
}

func ReadToolImage(ctx context.Context, member, id int64, revision, instance, digest string, preview bool) ([]byte, error) {
	l := toolLock(member, id)
	l.Lock()
	defer l.Unlock()
	root, err := imageInstall(member, id, revision, instance, digest, false)
	if err != nil {
		return nil, err
	}
	var data []byte
	err = FilesDB.QueryRowContext(ctx, `SELECT d.data FROM tool_images i JOIN tool_image_data d ON i.id=d.image_id
 WHERE i.owner=? AND i.tool=? AND i.root=? AND i.digest=? AND d.preview=?`, member, id, root, digest, preview).Scan(&data)
	return data, err
}

func PutToolImage(ctx context.Context, member, id int64, revision, instance, digest string, reader io.Reader) error {
	if _, err := imageInstall(member, id, revision, instance, digest, true); err != nil {
		return err
	}
	settings := GetWebDAVSettings()
	limit := int64(ToolImageLimit)
	if settings.FileMaxBytes > 0 {
		limit = min(limit, settings.FileMaxBytes)
	}
	data, err := io.ReadAll(io.LimitReader(reader, limit+1))
	if err != nil {
		return err
	}
	if int64(len(data)) > limit {
		return ErrDAVFileTooLarge
	}
	if imageDigest(data) != digest {
		return ErrInvalidImage
	}
	select {
	case decodeSlot <- struct{}{}:
		defer func() { <-decodeSlot }()
	case <-ctx.Done():
		return ctx.Err()
	}
	l := toolLock(member, id)
	l.Lock()
	defer l.Unlock()
	root, err := imageInstall(member, id, revision, instance, digest, true)
	if err != nil {
		return err
	}
	return storeImage(ctx, member, id, root, digest, data, settings.UserQuotaBytes)
}

func storeImage(ctx context.Context, member, id int64, root, digest string, data []byte, quota int64) error {
	r, err := FilesDB.ExecContext(ctx, "UPDATE tool_images SET touched=unixepoch() WHERE owner=? AND tool=? AND root=? AND digest=?", member, id, root, digest)
	if err != nil {
		return err
	}
	if n, err := r.RowsAffected(); err != nil || n > 0 {
		return err
	}
	cfg, mime, thumb, err := makePreview(data)
	if err != nil {
		return err
	}
	tx, err := FilesDB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if quota > 0 {
		var used int64
		if err = tx.QueryRow("SELECT COALESCE(SUM(size+preview_size),0) FROM tool_images WHERE owner=?", member).Scan(&used); err != nil {
			return err
		}
		if used+int64(len(data)+len(thumb)) > quota {
			return ErrDAVQuotaExceeded
		}
	}
	res, err := tx.Exec(`INSERT INTO tool_images(owner,tool,root,digest,mime,width,height,size,preview_size,touched)
 VALUES(?,?,?,?,?,?,?,?,?,unixepoch())`, member, id, root, digest, mime, cfg.Width, cfg.Height, len(data), len(thumb))
	if err != nil {
		return err
	}
	key, err := res.LastInsertId()
	if err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO tool_image_data(image_id,preview,data) VALUES(?,0,?),(?,1,?)", key, data, key, thumb); err != nil {
		return err
	}
	return tx.Commit()
}

// snapshotImages scans only live manifests and the parts they still point to.
// Missing or corrupt data must stop collection for the entire installation.
func snapshotImages(ctx context.Context, owner int64, root string) (map[string]bool, error) {
	if WebDAVDB == nil {
		return nil, errors.New("snapshot store unavailable")
	}
	dir := root + "/backups"
	live := map[string]bool{}
	nodes, err := ListDAVNodes(owner, dir)
	if errors.Is(err, ErrDAVNotFound) {
		return live, nil
	}
	if err != nil {
		return nil, err
	}
	read := func(name string) ([]byte, error) {
		_, blob, reader, err := ReadDAVFileContext(ctx, owner, dir+"/"+name)
		if err != nil {
			return nil, err
		}
		defer reader.Close()
		if blob.OriginalSize > 64<<20 {
			return nil, errors.New("snapshot exceeds scan limit")
		}
		b, err := io.ReadAll(reader)
		if err != nil {
			return nil, err
		}
		if int64(len(b)) != blob.OriginalSize || !json.Valid(b) {
			return nil, ErrDAVCorruptBlob
		}
		for _, m := range imageRef.FindAllSubmatch(b, -1) {
			live[string(m[1])] = true
		}
		return b, nil
	}
	visited := map[string]bool{}
	for _, n := range nodes {
		if n.IsDir || !strings.HasSuffix(n.Name, ".json") {
			continue
		}
		b, err := read(n.Name)
		if err != nil {
			return nil, err
		}
		var manifest struct {
			Format string
			Parts  map[string]string
		}
		if err = json.Unmarshal(b, &manifest); err != nil {
			return nil, err
		}
		if manifest.Format == "" {
			continue
		}
		if manifest.Format != "nav-shards-1" || manifest.Parts == nil {
			return nil, ErrDAVCorruptBlob
		}
		for _, key := range manifest.Parts {
			if !imageKey.MatchString(key) {
				return nil, ErrDAVCorruptBlob
			}
			if visited[key] {
				continue
			}
			part, err := read("parts/" + key + ".json")
			if err != nil {
				return nil, err
			}
			if imageDigest(part) != key {
				return nil, ErrDAVCorruptBlob
			}
			visited[key] = true
		}
	}
	return live, nil
}

type imageScope struct {
	owner, tool int64
	root        string
}

const orphanPredicate = `touched<=? AND NOT EXISTS(
 SELECT 1 FROM tool_image_refs f JOIN records r ON r.seq=f.seq
 WHERE f.digest=tool_images.digest AND r.owner=tool_images.owner AND r.tool=tool_images.tool AND r.root=tool_images.root)`

func collectImages(ctx context.Context, s imageScope, cutoff int64) error {
	lock := toolLock(s.owner, s.tool)
	lock.Lock()
	defer lock.Unlock()
	live, err := snapshotImages(ctx, s.owner, s.root)
	if err != nil {
		return err
	}
	tx, err := FilesDB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for key := range live {
		if _, err = tx.Exec("UPDATE tool_images SET touched=unixepoch() WHERE owner=? AND tool=? AND root=? AND digest=?", s.owner, s.tool, s.root, key); err != nil {
			return err
		}
	}
	if _, err = tx.Exec("DELETE FROM tool_images WHERE owner=? AND tool=? AND root=? AND "+orphanPredicate, s.owner, s.tool, s.root, cutoff); err != nil {
		return err
	}
	return tx.Commit()
}

func CollectToolImages(ctx context.Context) error {
	cutoff := time.Now().Add(-7 * 24 * time.Hour).Unix()
	rows, err := FilesDB.QueryContext(ctx, "SELECT DISTINCT owner,tool,root FROM tool_images WHERE "+orphanPredicate, cutoff)
	if err != nil {
		return err
	}
	var scopes []imageScope
	for rows.Next() {
		var s imageScope
		if err = rows.Scan(&s.owner, &s.tool, &s.root); err != nil {
			rows.Close()
			return err
		}
		scopes = append(scopes, s)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	var first error
	for _, s := range scopes {
		if err = collectImages(ctx, s, cutoff); err != nil && first == nil {
			first = err
		}
	}
	return first
}
