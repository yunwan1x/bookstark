package controllers

import (
	"bookstark/middleware"
	"bookstark/models"
	"bookstark/tools"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"net/http"
	"os"
	"slices"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

// Local market IDs grow from 1, remote IDs are negative. Keep the built-in
// range exactly representable in JS and separate from both catalogs.
const builtinBase int64 = 1 << 52

// File tree of the standalone ZIP. Its shared CSS is unminified even in a
// production host. Never trust a marketplace title, version or spatial hint.
const vaultSnapshotPackage = "f86a39b8e87f08a671e9304c8785368305dde39731f0209eb12136ce846453ca"

func reservedBuiltinID(id int64) bool { return id >= builtinBase && id < builtinBase+256 }

type builtinProgram struct {
	id        int64
	directory string
	// Trusted file-tree digests from earlier standalone ZIPs. A market's
	// publication hash includes its own URL and upload token, so it cannot
	// identify the same ZIP across different installations.
	previous []string
}

var builtinPrograms = map[string]builtinProgram{
	"radio": {builtinBase + 1, "radio", nil},
	"vault": {builtinBase + 2, "vault-2fa", []string{
		"397265f290145547b48d03ccfcf22fcdb27e1aa00d65bd051ff040f4db5e7d91", // 1.2.0
		"ac203c59c95093e990e31efa81e2779aeff133b71e87da8981018b31458d6e6e", // 1.2.0 standalone
		vaultSnapshotPackage,
	}},
	"tv": {builtinBase + 3, "live-tv", []string{
		"152d846d6dcae459df5f04d9c7604491dfb3e940f9bf3433533e59c2f2ecd193", // 1.2.0
		"2bc94fb4427a31a152ed921f6ab45b6d342bcc92cd0ab9effa9ecd76b2f07ffa", // 1.2.1
	}},
}

func allowVaultSnapshot(member int64, t *models.InstalledTool) bool {
	if t.Spatial == nil || t.Spatial.Template != "vault" || t.Distribution != "files" ||
		t.Entry != "index.html" || !t.Permissions.ReadFiles || t.Assets == "" {
		return false
	}
	if t.SourceKind == "builtin" {
		return t.ID == builtinPrograms["vault"].id && t.Source == "builtin:vault"
	}
	if t.SourceKind != "package" {
		return false
	}
	digest, err := installedProgramDigest(member, t.Assets)
	return err == nil && digest == vaultSnapshotPackage
}

func programDigest(files map[string]string) string {
	sum := sha256.New()
	for _, name := range slices.Sorted(maps.Keys(files)) {
		fmt.Fprintf(sum, "%s\x00%s\n", name, files[name])
	}
	return fmt.Sprintf("%x", sum.Sum(nil))
}

func buildBuiltin(key string, program builtinProgram, static, templates fs.FS) (models.InstalledTool, error) {
	t := models.InstalledTool{ID: program.id, Source: "builtin:" + key, Author: "BookStark"}
	assets, err := tools.Assets(program.directory, static, templates)
	if err != nil {
		return t, err
	}
	hashes := make(map[string]string, len(assets))
	for _, asset := range assets {
		if asset.Name == "tool.json" {
			if err := json.Unmarshal(asset.Data, &t.ToolMetadata); err != nil {
				return t, err
			}
		}
		hashes[asset.Name] = fmt.Sprintf("%x", sha256.Sum256(asset.Data))
		t.Size += int64(len(asset.Data))
	}
	if len(hashes) != len(assets) || hashes[t.Entry] == "" || t.Spatial == nil || t.Spatial.Template != key {
		return t, fmt.Errorf("invalid built-in %s package", key)
	}
	t.SourceKind, t.Distribution = "builtin", "files"
	t.Title, t.Description = t.ToolMetadata.Title, t.ToolMetadata.Description
	t.Permissions = t.Permissions.Effective()
	t.AssetCount, t.Resources = len(assets), assets
	t.Hash = programDigest(hashes)
	t.Revision = t.Hash
	return t, nil
}

// Identify an existing copy by its full installed archive, since anyone
// can claim a spatial template. DAV ETags are SHA-256 of the
// original bytes, so this never opens the user's vault or settings.
func installedProgramDigest(member int64, root string) (string, error) {
	root, err := models.NormalizeDAVPath(root)
	if err != nil || root == "" {
		return "", models.ErrDAVInvalidPath
	}
	hashes := make(map[string]string)
	dirs := []string{root}
	for len(dirs) > 0 {
		nodes, err := models.ListDAVNodes(member, dirs[0])
		if err != nil {
			return "", err
		}
		dirs = dirs[1:]
		for _, node := range nodes {
			if node.IsDir {
				dirs = append(dirs, node.Path)
			} else {
				hashes[strings.TrimPrefix(node.Path, root+"/")] = node.ETag
			}
		}
	}
	return programDigest(hashes), nil
}

func ensureBuiltin(member int64, t models.InstalledTool, previous []string) (int64, error) {
	old, err := models.GetInstalledTool(member, t.ID)
	var expected, instance string
	switch {
	case err == nil:
		// Once a built-in owns this data, installing a second copy from the
		// market must not silently switch vaults on the next visit.
		if old.SourceKind != t.SourceKind || old.Source != t.Source {
			return 0, models.ErrToolConflict
		}
		if old.Revision == t.Revision {
			return t.ID, nil
		}
		expected, instance = old.Revision, old.Instance
	case errors.Is(err, sql.ErrNoRows):
		// A kept-data uninstall still owns its original ID and directory.
		// Let SaveInstalledTool restore them even if another copy now exists.
		var retained bool
		if err := models.DB.QueryRow("SELECT EXISTS(SELECT 1 FROM md_tool_retained WHERE member_id=? AND tool_id=?)", member, t.ID).Scan(&retained); err != nil {
			return 0, err
		}
		if retained {
			break
		}
		installed, err := models.ListInstalledTools(member)
		if err != nil {
			return 0, err
		}
		for _, row := range installed {
			if row.SourceKind != "package" || row.Distribution != "files" || row.Entry != t.Entry || row.Assets == "" ||
				row.Spatial == nil || row.Spatial.Template != t.Spatial.Template || !row.Permissions.SameManaged(t.Permissions) {
				continue
			}
			hash, err := installedProgramDigest(member, row.Assets)
			if errors.Is(err, models.ErrDAVNotFound) {
				continue
			}
			if err != nil {
				return 0, err
			}
			if hash == t.Hash || slices.Contains(previous, hash) {
				// Vault ciphertext is bound to this member, tool ID and data path.
				return row.ID, nil
			}
		}
	default:
		return 0, err
	}
	err = models.SaveInstalledTool(member, t, expected, instance)
	if errors.Is(err, models.ErrToolConflict) {
		// Another tab may have just opened the same built-in.
		if now, e := models.GetInstalledTool(member, t.ID); e == nil && now.Source == t.Source && now.Revision == t.Revision {
			return t.ID, nil
		}
	}
	return t.ID, err
}

// OpenBuiltinTool provisions only the requested tool, on an authenticated
// POST. Browsing the village never writes installations or opens a tool.
func OpenBuiltinTool(static, templates fs.FS) gin.HandlerFunc {
	if static == nil {
		static = os.DirFS("static")
	}
	if templates == nil {
		templates = os.DirFS("templates")
	}
	packages := make(map[string]func() (models.InstalledTool, error))
	for key, program := range builtinPrograms {
		packages[key] = sync.OnceValues(func() (models.InstalledTool, error) {
			return buildBuiltin(key, program, static, templates)
		})
	}
	return func(c *gin.Context) {
		c.Header("Cache-Control", "private, no-store")
		key := c.Param("key")
		load := packages[key]
		if load == nil {
			c.Status(http.StatusNotFound)
			return
		}
		if models.WebDAVDB == nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "storage_unavailable"})
			return
		}
		t, err := load()
		if err != nil {
			toolAPIError(c, err)
			return
		}
		id, err := ensureBuiltin(middleware.GetMemberID(c), t, builtinPrograms[key].previous)
		if err != nil {
			toolAPIError(c, err)
			return
		}
		c.JSON(http.StatusOK, gin.H{"id": id})
	}
}
