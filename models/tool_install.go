package models

import (
	"bookstark/internal/toolpackage"
	"bookstark/internal/toolstorage"
	"bytes"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path"
	"sort"
	"strings"
	"sync"
	"time"
)

var ErrToolPermission = errors.New("tool permission denied")
var ErrToolConflict = errors.New("tool installation changed")
var ErrToolCleanupPending = errors.New("resource cleanup pending")
var toolLocks [64]sync.Mutex

func toolLock(member, id int64) *sync.Mutex {
	return &toolLocks[uint64(member+id)%uint64(len(toolLocks))]
}

type InstalledTool struct {
	ToolMetadata
	ID           int64               `json:"id"`
	Title        string              `json:"title"`
	Description  string              `json:"description"`
	Author       string              `json:"author"`
	Source       string              `json:"source"`
	Revision     string              `json:"revision"`
	Instance     string              `json:"instance"`
	Pinned       bool                `json:"pinned"`
	Used         int64               `json:"used"`
	Installed    int64               `json:"installed"`
	Content      string              `json:"content,omitempty"`
	Values       map[string]string   `json:"values,omitempty"`
	AssetBase    string              `json:"asset_base,omitempty"`
	PackageFiles []string            `json:"package_files,omitempty"`
	Assets       string              `json:"-"`
	Resources    []toolpackage.Asset `json:"-"`
}

func initToolTables() error {
	if err := initToolSourceTables(); err != nil {
		return err
	}
	for _, s := range []string{
		`CREATE TABLE IF NOT EXISTS md_tool_remote_sources(id INTEGER PRIMARY KEY AUTOINCREMENT,member_id INTEGER NOT NULL,origin TEXT NOT NULL,remote_id INTEGER NOT NULL,UNIQUE(member_id,origin,remote_id))`,
		`CREATE TABLE IF NOT EXISTS md_tool_installs(member_id INTEGER NOT NULL REFERENCES md_members(member_id) ON DELETE CASCADE,tool_id INTEGER NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,author TEXT NOT NULL,source TEXT NOT NULL,revision TEXT NOT NULL,instance TEXT NOT NULL,content TEXT NOT NULL,values_json TEXT NOT NULL DEFAULT '{}',assets TEXT NOT NULL,pinned INTEGER NOT NULL DEFAULT 1,used INTEGER NOT NULL DEFAULT 0,installed INTEGER NOT NULL,entry_file TEXT NOT NULL DEFAULT '',archive_files TEXT NOT NULL DEFAULT '',PRIMARY KEY(member_id,tool_id))`,
		`CREATE TABLE IF NOT EXISTS md_tool_cleanup(member_id INTEGER NOT NULL REFERENCES md_members(member_id) ON DELETE CASCADE,tool_id INTEGER NOT NULL,path TEXT NOT NULL,PRIMARY KEY(member_id,path))`,
	} {
		if _, err := DB.Exec(s); err != nil {
			return err
		}
	}
	for _, name := range []string{"entry_file", "archive_files"} {
		var found int
		if err := DB.QueryRow("SELECT count(*) FROM pragma_table_info('md_tool_installs') WHERE name=?", name).Scan(&found); err != nil {
			return err
		}
		if found == 0 {
			if _, err := DB.Exec("ALTER TABLE md_tool_installs ADD COLUMN " + name + " TEXT NOT NULL DEFAULT ''"); err != nil {
				return err
			}
		}
	}
	return initToolMarketTables()
}

const installedToolColumns = "tool_id,title,description,author,source,revision,instance,pinned,used,installed,assets"

func scanInstalledTool(row rowScan) (*InstalledTool, error) {
	var t InstalledTool
	err := row.Scan(&t.ID, &t.Title, &t.Description, &t.Author, &t.Source, &t.Revision, &t.Instance, &t.Pinned, &t.Used, &t.Installed, &t.Assets)
	return &t, err
}
func ListInstalledTools(member int64) ([]InstalledTool, error) {
	rows, err := DB.Query("SELECT "+installedToolColumns+" FROM md_tool_installs WHERE member_id=? ORDER BY pinned DESC,used DESC,installed DESC", member)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []InstalledTool{}
	for rows.Next() {
		t, err := scanInstalledTool(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, *t)
	}
	err = rows.Err()
	rows.Close()
	for i := range result {
		result[i].ToolMetadata = ReadToolMetadata(member, result[i].ID)
	}
	return result, err
}
func GetInstalledTool(member, id int64) (*InstalledTool, error) {
	t, err := scanInstalledTool(DB.QueryRow("SELECT "+installedToolColumns+" FROM md_tool_installs WHERE member_id=? AND tool_id=?", member, id))
	if err == nil {
		t.ToolMetadata = ReadToolMetadata(member, id)
		t.AssetBase = "/api/tool-assets/" + t.Instance + "/" + path.Base(t.Assets) + "/"
	}
	return t, err
}
func GetInstalledToolContent(member, id int64) (string, error) {
	var raw, instance, assets, entry, archive string
	err := DB.QueryRow(`SELECT content,instance,assets,entry_file,archive_files
		FROM md_tool_installs WHERE member_id=? AND tool_id=?`, member, id).
		Scan(&raw, &instance, &assets, &entry, &archive)
	if err != nil {
		return "", err
	}
	return readInstalledToolEntry(member, instance, assets, entry, archive, raw)
}
func GetInstalledToolValues(member, id int64) (map[string]string, error) {
	var raw []byte
	err := DB.QueryRow("SELECT values_json FROM md_tool_installs WHERE member_id=? AND tool_id=?", member, id).Scan(&raw)
	if err != nil {
		return nil, err
	}
	values, _, err := toolstorage.Decode(raw)
	return values, err
}
func toolNonce() (string, error) {
	var b [16]byte
	_, err := rand.Read(b[:])
	return hex.EncodeToString(b[:]), err
}
func toolRoot(instance string) string { return "/BookStark/tools/" + instance }

func packageSpatial(data []byte, entry string) *ToolSpatial {
	var manifest struct {
		Entry   string      `json:"entry"`
		Spatial ToolSpatial `json:"spatial"`
	}
	if len(data) > 16384 || json.Unmarshal(data, &manifest) != nil || manifest.Entry != entry {
		return nil
	}
	switch manifest.Spatial.Template {
	case "tv", "terminal", "vault", "radio", "room":
		return &manifest.Spatial
	default:
		return nil
	}
}

func SaveInstalledTool(member int64, t InstalledTool, expected, instance string) error {
	return saveInstalledTool(member, t, expected, instance, false, t.Distribution == "files")
}

func saveInstalledTool(member int64, t InstalledTool, expected, instance string, migrating, rawArchive bool) error {
	lock := toolLock(member, t.ID)
	lock.Lock()
	defer lock.Unlock()

	old, err := GetInstalledTool(member, t.ID)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	if err == sql.ErrNoRows {
		if expected != "" || instance != "" {
			return ErrToolConflict
		}
		t.Instance, err = toolNonce()
		if err != nil {
			return err
		}
	} else {
		if old.Revision != expected || old.Instance != instance {
			return ErrToolConflict
		}
		if old.Revision == t.Revision && !migrating {
			return ToolCleanupError(cleanupToolResources(member, t.ID))
		}
		t.Instance = old.Instance
	}
	t.DataRoot = ""
	var retainedValues any = "{}"
	if old != nil && old.Instance != "" {
		t.DataRoot = old.DataRoot
	} else {
		_ = DB.QueryRow("SELECT root,values_json FROM md_tool_retained WHERE member_id=? AND tool_id=?", member, t.ID).Scan(&t.DataRoot, &retainedValues)
	}
	epoch, err := toolNonce()
	if err != nil {
		return err
	}
	t.Assets = toolRoot(t.Instance) + "/assets/" + epoch
	// Journal staging before writing files, so failed or interrupted installs are collectible.
	if _, err = DB.Exec("INSERT INTO md_tool_cleanup(member_id,tool_id,path) VALUES(?,?,?)", member, t.ID, t.Assets); err != nil {
		return err
	}
	committed := false
	defer func() {
		if !committed {
			_ = cleanupToolResources(member, t.ID)
		}
	}()
	// Project only a known template from the installed archive into the list.
	// Never trust a market row, title or icon to opt a tool in, and don't
	// reopen a tool's HTML or data when someone browses the village.
	t.Spatial = nil
	names := make(map[string]bool, len(t.Resources))
	for _, resource := range t.Resources {
		names[resource.Name] = true
		if t.Distribution == "files" && resource.Name == "tool.json" {
			t.Spatial = packageSpatial(resource.Data, t.Entry)
		}
	}
	entry, archive := t.Entry, ""
	if t.Distribution == "files" {
		if !names[entry] || !toolpackage.ValidName(entry) {
			return fmt.Errorf("package entry missing")
		}
		if rawArchive {
			encoded, err := json.Marshal(names)
			if err != nil {
				return err
			}
			archive = string(encoded)
		}
	} else {
		entry = ".bookstark-runtime.html"
		for names[entry] {
			entry = "_" + entry
		}
	}
	for _, asset := range t.Resources {
		data := asset.Data
		if asset.Name == entry && !rawArchive {
			data = []byte(t.Content)
		}
		if err = putToolResourceAt(member, t.Assets+"/"+asset.Name, asset.MIME, bytes.NewReader(data)); err != nil {
			return err
		}
	}
	if t.Distribution != "files" {
		if err = putToolResourceAt(member, t.Assets+"/"+entry, "text/html; charset=utf-8", strings.NewReader(t.Content)); err != nil {
			return err
		}
	}
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if old == nil || old.Instance == "" {
		_, err = tx.Exec(`INSERT INTO md_tool_installs(member_id,tool_id,title,description,author,source,revision,instance,content,assets,installed,values_json,entry_file,archive_files) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, member, t.ID, t.Title, t.Description, t.Author, t.Source, t.Revision, t.Instance, "", t.Assets, time.Now().UnixMilli(), retainedValues, entry, archive)
	} else {
		if _, err = tx.Exec(`INSERT OR IGNORE INTO md_tool_cleanup(member_id,tool_id,path) VALUES(?,?,?)`, member, t.ID, old.Assets); err != nil {
			return err
		}
		_, err = tx.Exec(`UPDATE md_tool_installs SET title=?,description=?,author=?,source=?,revision=?,content='',assets=?,entry_file=?,archive_files=? WHERE member_id=? AND tool_id=?`, t.Title, t.Description, t.Author, t.Source, t.Revision, t.Assets, entry, archive, member, t.ID)
	}
	if err != nil {
		return err
	}
	if _, err = tx.Exec("DELETE FROM md_tool_retained WHERE member_id=? AND tool_id=?", member, t.ID); err != nil {
		return err
	}
	if err = SaveToolMetadata(tx, member, t.ID, t.ToolMetadata); err != nil {
		return err
	}
	if _, err = tx.Exec("DELETE FROM md_tool_cleanup WHERE member_id=? AND path=?", member, t.Assets); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	committed = true
	return ToolCleanupError(cleanupToolResources(member, t.ID))
}

func DeleteInstalledTool(member, id int64, revision, instance string, keep ...bool) error {
	lock := toolLock(member, id)
	lock.Lock()
	defer lock.Unlock()
	metadata := ReadToolMetadata(member, id)
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	old, err := scanInstalledTool(tx.QueryRow("SELECT "+installedToolColumns+" FROM md_tool_installs WHERE member_id=? AND tool_id=?", member, id))
	if err == sql.ErrNoRows {
		return ToolCleanupError(cleanupToolResources(member, id))
	}
	if err != nil {
		return err
	}
	if old.Revision != revision || old.Instance != instance {
		return ErrToolConflict
	}
	root := toolRoot(instance)
	dataRoot := metadata.DataRoot
	if dataRoot == "" {
		dataRoot = root + "/data"
	}
	if len(keep) > 0 && keep[0] {
		var values any
		if err = tx.QueryRow("SELECT values_json FROM md_tool_installs WHERE member_id=? AND tool_id=?", member, id).Scan(&values); err != nil {
			return err
		}
		if _, err = tx.Exec(`INSERT INTO md_tool_retained(member_id,tool_id,root,values_json) VALUES(?,?,?,?) ON CONFLICT(member_id,tool_id) DO UPDATE SET root=excluded.root,values_json=excluded.values_json`, member, id, dataRoot, values); err != nil {
			return err
		}
		root = old.Assets
	} else if metadata.DataRoot != "" {
		if _, err = tx.Exec(`INSERT OR IGNORE INTO md_tool_cleanup(member_id,tool_id,path) VALUES(?,?,?)`, member, id, metadata.DataRoot); err != nil {
			return err
		}
	}
	if _, err = tx.Exec(`INSERT OR IGNORE INTO md_tool_cleanup(member_id,tool_id,path) VALUES(?,?,?)`, member, id, root); err != nil {
		return err
	}
	if _, err = tx.Exec("DELETE FROM md_tool_install_metadata WHERE member_id=? AND tool_id=?", member, id); err != nil {
		return err
	}

	if _, err = tx.Exec(`DELETE FROM md_tool_installs WHERE member_id=? AND tool_id=?`, member, id); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	if len(keep) == 0 || !keep[0] {
		if err = ClearToolRecords(member, id, dataRoot); err != nil {
			return err
		}
	}
	return ToolCleanupError(cleanupToolResources(member, id))
}

// Durable cleanup entries bridge the two SQLite stores without keeping version backups.
func cleanupToolResources(member, id int64) error {
	rows, err := DB.Query("SELECT path FROM md_tool_cleanup WHERE member_id=? AND tool_id=?", member, id)
	if err != nil {
		return err
	}
	var paths []string
	for rows.Next() {
		var p string
		if err = rows.Scan(&p); err != nil {
			rows.Close()
			return err
		}
		paths = append(paths, p)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	for _, p := range paths {
		if WebDAVDB == nil {
			return errors.New("tool resource storage unavailable")
		}
		if err = DeleteDAVNode(member, p, true); err != nil && !errors.Is(err, ErrDAVNotFound) {
			return err
		}
		if _, err = DB.Exec("DELETE FROM md_tool_cleanup WHERE member_id=? AND path=?", member, p); err != nil {
			return err
		}
	}
	return nil
}
func CleanupToolResources(member int64) error {
	rows, err := DB.Query("SELECT DISTINCT tool_id FROM md_tool_cleanup WHERE member_id=?", member)
	if err != nil {
		return err
	}
	var ids []int64
	for rows.Next() {
		var id int64
		if err = rows.Scan(&id); err != nil {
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
		lock := toolLock(member, id)
		lock.Lock()
		err = cleanupToolResources(member, id)
		lock.Unlock()
		if err != nil {
			return err
		}
	}
	return nil
}
func PatchInstalledTool(member, id int64, pinned *bool, used *int64) error {
	if pinned == nil && used == nil {
		return nil
	}
	var result sql.Result
	var err error
	if pinned != nil {
		result, err = DB.Exec("UPDATE md_tool_installs SET pinned=? WHERE member_id=? AND tool_id=?", *pinned, member, id)
	} else {
		result, err = DB.Exec("UPDATE md_tool_installs SET used=? WHERE member_id=? AND tool_id=?", time.Now().UnixMilli(), member, id)
	}
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return sql.ErrNoRows
	}
	return err
}
func WriteInstalledToolValue(member, id int64, revision, instance, op, key, value string) error {
	lock := toolLock(member, id)
	lock.Lock()
	defer lock.Unlock()
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var raw []byte
	if err = tx.QueryRow("SELECT values_json FROM md_tool_installs WHERE member_id=? AND tool_id=? AND revision=? AND instance=?", member, id, revision, instance).Scan(&raw); err == sql.ErrNoRows {
		return ErrToolConflict
	} else if err != nil {
		return err
	}
	values, _, err := toolstorage.Decode(raw)
	if err != nil {
		return err
	}
	switch op {
	case "set":
		values[key] = value
	case "remove":
		delete(values, key)
	case "clear":
		values = map[string]string{}
	default:
		return errors.New("invalid storage operation")
	}
	data, err := toolstorage.Encode(values)
	if err != nil {
		return err
	}
	if _, err = tx.Exec("UPDATE md_tool_installs SET values_json=? WHERE member_id=? AND tool_id=?", data, member, id); err != nil {
		return err
	}
	return tx.Commit()
}

type ToolStorageUsage struct {
	RecordCount       int64  `json:"record_count"`
	RecordBytes       int64  `json:"record_bytes"`
	ValuesBytes       int64  `json:"values_bytes"`
	ValuesStoredBytes int64  `json:"values_stored_bytes"`
	ValuesKeyCount    int    `json:"values_key_count"`
	DataFileCount     int64  `json:"data_file_count"`
	DataLogicalBytes  int64  `json:"data_logical_bytes"`
	DataStoredBytes   int64  `json:"data_stored_bytes"`
	AssetFileCount    int64  `json:"asset_file_count"`
	AssetLogicalBytes int64  `json:"asset_logical_bytes"`
	AssetStoredBytes  int64  `json:"asset_stored_bytes"`
	TotalLogicalBytes int64  `json:"total_logical_bytes"`
	TotalStoredBytes  int64  `json:"total_stored_bytes"`
	InstallPath       string `json:"install_path"`
	DataPath          string `json:"data_path"`
}

func toolDataRoot(t *InstalledTool) string {
	if t.DataRoot != "" {
		return t.DataRoot
	}
	return toolRoot(t.Instance) + "/data"
}

func GetInstalledToolStorage(member, id int64) (*ToolStorageUsage, error) {
	lock := toolLock(member, id)
	lock.Lock()
	defer lock.Unlock()

	t, err := GetInstalledTool(member, id)
	if err != nil {
		return nil, err
	}
	var raw []byte
	if err = DB.QueryRow("SELECT values_json FROM md_tool_installs WHERE member_id=? AND tool_id=?", member, id).Scan(&raw); err != nil {
		return nil, err
	}
	values, logicalBytes, err := toolstorage.Decode(raw)
	if err != nil {
		return nil, err
	}

	installRoot := toolRoot(t.Instance)
	dataRoot := toolDataRoot(t)
	usage := &ToolStorageUsage{
		ValuesKeyCount: len(values),
		InstallPath:    installRoot,
		DataPath:       dataRoot,
	}
	if len(values) > 0 {
		usage.ValuesBytes = int64(logicalBytes)
		usage.ValuesStoredBytes = int64(len(raw))
	}
	dataUsage, err := GetDAVSubtreeUsage(member, dataRoot)
	if err != nil {
		return nil, err
	}
	usage.DataFileCount = dataUsage.FileCount
	usage.DataLogicalBytes = dataUsage.LogicalBytes
	usage.DataStoredBytes = dataUsage.StoredBytes

	if t.Assets != "" {
		assetUsage, err := GetDAVSubtreeUsage(member, t.Assets)
		if err != nil {
			return nil, err
		}
		usage.AssetFileCount = assetUsage.FileCount
		usage.AssetLogicalBytes = assetUsage.LogicalBytes
		usage.AssetStoredBytes = assetUsage.StoredBytes
	}
	if FilesDB != nil {
		err = FilesDB.QueryRow("SELECT count(*),COALESCE(SUM(length(CAST(body AS BLOB))),0) FROM records WHERE owner=? AND tool=? AND root=? AND body IS NOT NULL", member, id, dataRoot).Scan(&usage.RecordCount, &usage.RecordBytes)
		if err != nil {
			return nil, err
		}
	}
	if FilesDB != nil {
		var total int64
		if err = FilesDB.QueryRow("SELECT COALESCE(SUM(size+preview_size),0) FROM tool_images WHERE owner=? AND tool=? AND root=?", member, id, dataRoot).Scan(&total); err != nil {
			return nil, err
		}
		usage.RecordBytes += total
	}
	usage.TotalLogicalBytes = usage.RecordBytes + usage.ValuesBytes + usage.DataLogicalBytes + usage.AssetLogicalBytes
	usage.TotalStoredBytes = usage.RecordBytes + usage.ValuesStoredBytes + usage.DataStoredBytes + usage.AssetStoredBytes
	return usage, nil
}

func ClearInstalledToolData(member, id int64, revision, instance string) error {
	lock := toolLock(member, id)
	lock.Lock()
	defer lock.Unlock()

	t, err := GetInstalledTool(member, id)
	if err != nil {
		return err
	}
	if t.Revision != revision || t.Instance != instance {
		return ErrToolConflict
	}
	dataRoot := toolDataRoot(t)
	if err = ClearToolRecords(member, id, dataRoot); err != nil {
		return err
	}
	if WebDAVDB != nil {
		if err = DeleteDAVNode(member, dataRoot, true); err != nil && !errors.Is(err, ErrDAVNotFound) {
			return err
		}
	}
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.Exec("UPDATE md_tool_installs SET values_json='{}' WHERE member_id=? AND tool_id=? AND revision=? AND instance=?", member, id, revision, instance)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return ErrToolConflict
	}
	if _, err = tx.Exec("DELETE FROM md_tool_retained WHERE member_id=? AND tool_id=?", member, id); err != nil {
		return err
	}
	return tx.Commit()
}
func ToolResourcePath(t *InstalledTool, area, name string) (string, error) {
	if area != "assets" && area != "data" {
		return "", ErrDAVInvalidPath
	}
	name = strings.TrimPrefix(name, "/")
	for _, part := range strings.Split(name, "/") {
		if part == ".." || part == "." || part == "" {
			return "", ErrDAVInvalidPath
		}
	}
	normalized, err := NormalizeDAVPath(name)
	if err != nil || normalized == "" {
		return "", ErrDAVInvalidPath
	}
	root := t.Assets
	if area == "data" {
		root = toolRoot(t.Instance) + "/data"
		if t.DataRoot != "" {
			root = t.DataRoot
		}
	}
	return root + "/" + strings.TrimPrefix(normalized, "/"), nil
}
func PutToolResource(member, id int64, revision, instance, area, name, mime string, reader io.Reader) error {
	lock := toolLock(member, id)
	lock.Lock()
	defer lock.Unlock()
	t, err := GetInstalledTool(member, id)
	if err != nil {
		return err
	}
	if t.Revision != revision || t.Instance != instance {
		return ErrToolConflict
	}
	if area == "data" && !t.Permissions.SaveFiles {
		return ErrToolPermission
	}
	p, err := ToolResourcePath(t, area, name)
	if err != nil {
		return err
	}
	return putToolResourceAt(member, p, mime, reader)
}
func putToolResourceAt(member int64, p, mime string, reader io.Reader) error {
	var err error
	if WebDAVDB == nil {
		return errors.New("tool resource storage unavailable")
	}
	if _, err = EnsureDAVRoot(member); err != nil {
		return err
	}
	parts := strings.Split(strings.Trim(path.Dir(p), "/"), "/")
	prefix := ""
	for _, part := range parts {
		prefix += "/" + part
		if _, err = CreateDAVDirectory(member, prefix); err != nil && !errors.Is(err, ErrDAVAlreadyExists) {
			return err
		}
	}
	settings := GetWebDAVSettings()
	_, _, err = PutDAVFile(member, p, mime, reader, settings.FileMaxBytes, settings.UserQuotaBytes)
	return err
}
func ToolCleanupError(err error) error {
	if err != nil {
		return fmt.Errorf("%w: %v", ErrToolCleanupPending, err)
	}
	return nil
}

func GetInstalledToolRuntime(member, id int64, cachedRevision, cachedAssets string) (*InstalledTool, bool, error) {
	var t InstalledTool
	var content sql.NullString
	var values []byte
	var metadata, entry, archive string
	lock := toolLock(member, id)
	lock.Lock()
	defer lock.Unlock()
	err := DB.QueryRow(`SELECT `+installedToolColumns+`,
		CASE WHEN assets<>'' AND assets=? AND revision=? THEN NULL ELSE content END,
		values_json, entry_file, archive_files, COALESCE((SELECT metadata FROM md_tool_install_metadata
			WHERE member_id=md_tool_installs.member_id AND tool_id=md_tool_installs.tool_id), '{}')
		FROM md_tool_installs WHERE member_id=? AND tool_id=?`, cachedAssets, cachedRevision, member, id).
		Scan(&t.ID, &t.Title, &t.Description, &t.Author, &t.Source, &t.Revision, &t.Instance, &t.Pinned, &t.Used, &t.Installed, &t.Assets, &content, &values, &entry, &archive, &metadata)
	if err != nil {
		return nil, false, err
	}
	_ = json.Unmarshal([]byte(metadata), &t.ToolMetadata)
	if content.Valid {
		t.Content, err = readInstalledToolEntry(member, t.Instance, t.Assets, entry, archive, content.String)
		if err != nil {
			return nil, false, err
		}
	}
	t.AssetBase = "/api/tool-assets/" + t.Instance + "/" + path.Base(t.Assets) + "/"
	if archive != "" {
		var archiveMap map[string]bool
		if json.Unmarshal([]byte(archive), &archiveMap) == nil && len(archiveMap) > 0 {
			files := make([]string, 0, len(archiveMap))
			for name, ok := range archiveMap {
				if ok && name != "" && name != entry {
					files = append(files, name)
				}
			}
			sort.Strings(files)
			if len(files) > 0 {
				t.PackageFiles = files
			}
		}
	}
	t.Values, _, err = toolstorage.Decode(values)
	return &t, !content.Valid, err
}
