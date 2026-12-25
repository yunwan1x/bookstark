package controllers

import (
	"bookstark/internal/toolstorage"
	"bookstark/middleware"
	"bookstark/models"
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

func installIdentity(c *gin.Context) (int64, int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	member := middleware.GetMemberID(c)
	if err != nil || id == 0 || member <= 0 {
		c.Status(http.StatusNotFound)
		return 0, 0, false
	}
	return member, id, true
}
func toolErrorStatus(err error) (string, int) {
	code, status := "storage_failed", 500
	switch {
	case errors.Is(err, models.ErrToolPermission):
		code, status = "permission_denied", 403
	case errors.Is(err, models.ErrToolConflict):
		code, status = "conflict", 409
	case errors.Is(err, sql.ErrNoRows) || errors.Is(err, models.ErrDAVNotFound):
		code, status = "not_found", 404
	case errors.Is(err, models.ErrDAVAlreadyExists):
		code, status = "already_exists", 409
	case errors.Is(err, models.ErrToolDirectoryNotEmpty):
		code, status = "directory_not_empty", 409
	case errors.Is(err, models.ErrDAVNotDirectory):
		code, status = "not_directory", 400
	case errors.Is(err, models.ErrDAVIsDirectory):
		code, status = "is_directory", 400
	case errors.Is(err, models.ErrDAVQuotaExceeded) || errors.Is(err, models.ErrDAVFileTooLarge):
		code, status = "quota_exceeded", 413
	case errors.Is(err, models.ErrDAVInvalidPath):
		code, status = "invalid_path", 400
	case errors.Is(err, models.ErrToolCleanupPending):
		code, status = "cleanup_pending", 503
	}
	return code, status
}
func toolAPIError(c *gin.Context, err error) {
	code, status := toolErrorStatus(err)
	c.JSON(status, gin.H{"error": code})
}
func ListToolInstalls(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	member := middleware.GetMemberID(c)
	if err := models.CleanupToolResources(member); err != nil {
		toolAPIError(c, fmt.Errorf("%w: %v", models.ErrToolCleanupPending, err))
		return
	}
	items, err := models.ListInstalledTools(member)
	if err != nil {
		toolAPIError(c, err)
		return
	}
	c.JSON(200, gin.H{"tools": items})
}

// Only negotiate compression for the two responses containing localStorage.
// Small replies and clients that opt out continue to receive plain JSON.
func toolValuesResponse(c *gin.Context, payload any) {
	c.Writer.Header().Add("Vary", "Accept-Encoding")
	if !acceptsHTTPEncoding(c.GetHeader("Accept-Encoding"), "gzip") {
		c.JSON(http.StatusOK, payload)
		return
	}
	data, err := json.Marshal(payload)
	if err != nil {
		toolAPIError(c, err)
		return
	}
	if compressed, err := toolstorage.Gzip(data); err == nil && compressed != nil {
		c.Header("Content-Encoding", "gzip")
		data = compressed
	}
	c.Data(http.StatusOK, "application/json; charset=utf-8", data)
}

func GetToolInstall(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	if c.Query("part") == "runtime" {
		cachedRevision, cachedAssets := cachedToolContent(c.GetHeader("X-BookStark-Tool-Content"))
		runtime, unchanged, err := models.GetInstalledToolRuntime(member, id, cachedRevision, cachedAssets)
		if err != nil {
			toolAPIError(c, err)
			return
		}
		if !unchanged {
			runtime.Content, err = decodeMarketContent(runtime.Content)
			if err != nil {
				toolAPIError(c, err)
				return
			}
		}
		toolValuesResponse(c, struct {
			*models.InstalledTool
			ContentUnchanged bool `json:"content_unchanged,omitempty"`
			OfflineVault     bool `json:"offline_vault,omitempty"`
		}{runtime, unchanged, allowVaultSnapshot(member, runtime)})
		return
	}
	t, err := models.GetInstalledTool(member, id)
	if err != nil {
		toolAPIError(c, err)
		return
	}
	switch c.Query("part") {
	case "package":
		raw, err := models.GetInstalledToolContent(member, id)
		if err != nil {
			toolAPIError(c, err)
			return
		}
		content, err := decodeMarketContent(raw)
		if err != nil {
			toolAPIError(c, err)
			return
		}
		c.JSON(200, gin.H{"id": id, "content": content, "revision": t.Revision, "instance": t.Instance})
	case "data":
		values, err := models.GetInstalledToolValues(member, id)
		if err != nil {
			toolAPIError(c, err)
			return
		}
		toolValuesResponse(c, gin.H{"id": id, "values": values})
	default:
		c.JSON(200, t)
	}
}

func cachedToolContent(hint string) (revision, assets string) {
	revision, assetBase, ok := strings.Cut(hint, " ")
	if !ok || revision == "" || !strings.HasPrefix(assetBase, "/api/tool-assets/") {
		return "", ""
	}
	instance, epoch, ok := strings.Cut(strings.TrimPrefix(assetBase, "/api/tool-assets/"), "/")
	epoch, trailingSlash := strings.CutSuffix(epoch, "/")
	if !ok || !trailingSlash || !toolInstanceLabel.MatchString(instance) || !toolInstanceLabel.MatchString(epoch) {
		return "", ""
	}
	return revision, "/BookStark/tools/" + instance + "/assets/" + epoch
}

const toolInstallProgressType = "application/x-ndjson"

type toolInstallProgress struct {
	Stage     string `json:"stage"`
	Completed int    `json:"completed,omitempty"`
	Total     int    `json:"total,omitempty"`
	Error     string `json:"error,omitempty"`
}

func InstallMarketTool(router http.Handler) gin.HandlerFunc {
	return func(c *gin.Context) {
		member, id, ok := installIdentity(c)
		if !ok {
			return
		}
		if reservedBuiltinID(id) {
			toolAPIError(c, models.ErrToolPermission)
			return
		}
		var req struct {
			Hash     string `json:"hash"`
			Revision string `json:"revision"`
			Expected string `json:"expected"`
			Instance string `json:"instance"`
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
		if c.ShouldBindJSON(&req) != nil {
			c.Status(400)
			return
		}
		pkg, err := loadPublishedTool(id)
		origin := strings.TrimSuffix(readMarketSettings(c).PublicURL, "/market")
		fetch := localToolFetch(router, origin)
		if id < 0 {
			pkg, origin, err = remoteTool(c.Request.Context(), member, id)
			fetch = marketResourceFetch(origin)
		}
		if err != nil {
			if id < 0 {
				remoteMarketError(c, err)
			} else {
				c.Status(404)
			}
			return
		}
		if req.Revision != pkg.Revision || (req.Hash != "" && req.Hash != pkg.Hash) {
			toolAPIError(c, models.ErrToolConflict)
			return
		}
		base := pkg.ResourceBase
		ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Minute)
		defer cancel()
		if id > 0 && !mayInstallTool(c, pkg.ToolMetadata) {
			return
		}
		if id > 0 {
			if err := loadPublishedToolContent(&pkg); err != nil {
				c.Status(404)
				return
			}
		}
		var report func(completed, total int)
		var emit func(toolInstallProgress)
		if c.GetHeader("Accept") == toolInstallProgressType {
			c.Header("Content-Type", toolInstallProgressType+"; charset=utf-8")
			c.Header("Cache-Control", "no-store")
			c.Header("X-Accel-Buffering", "no")
			encoder := json.NewEncoder(c.Writer)
			emit = func(event toolInstallProgress) {
				if encoder.Encode(event) == nil {
					c.Writer.Flush()
				}
			}
			report = func(completed, total int) {
				emit(toolInstallProgress{Stage: "resources", Completed: completed, Total: total})
			}
			total := 0
			if pkg.Distribution == "files" {
				total = len(pkg.Files)
			}
			report(0, total)
		}
		content, resources, err := installToolResources(ctx, member, id, pkg, origin, base, fetch, report)
		if err != nil {
			if emit != nil {
				emit(toolInstallProgress{Stage: "error", Error: "resource_download_failed"})
			} else {
				c.JSON(422, gin.H{"error": "resource_download_failed"})
			}
			return
		}
		if emit != nil {
			emit(toolInstallProgress{Stage: "saving"})
		}
		t := models.InstalledTool{ToolMetadata: pkg.ToolMetadata, ID: id, Title: pkg.Title, Description: pkg.Description, Author: pkg.Author, Source: pkg.Source, Revision: pkg.Revision, Content: content, Resources: resources}
		if err = models.SaveInstalledTool(member, t, req.Expected, req.Instance); err != nil {
			if emit != nil {
				code, _ := toolErrorStatus(err)
				emit(toolInstallProgress{Stage: "error", Error: code})
			} else {
				toolAPIError(c, err)
			}
			return
		}
		if emit != nil {
			emit(toolInstallProgress{Stage: "done"})
			return
		}
		c.JSON(200, gin.H{"ok": true})
	}
}
func DeleteToolInstall(c *gin.Context) {
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	var req struct {
		KeepData bool   `json:"keep_data"`
		Revision string `json:"revision"`
		Instance string `json:"instance"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
	if c.ShouldBindJSON(&req) != nil {
		c.Status(400)
		return
	}
	if err := models.DeleteInstalledTool(member, id, req.Revision, req.Instance, req.KeepData); err != nil {
		toolAPIError(c, err)
		return
	}
	c.JSON(200, gin.H{"ok": true})
}
func PatchToolInstall(c *gin.Context) {
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	var req struct {
		Pinned *bool  `json:"pinned"`
		Used   *int64 `json:"used"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
	if c.ShouldBindJSON(&req) != nil {
		c.Status(400)
		return
	}
	if err := models.PatchInstalledTool(member, id, req.Pinned, req.Used); err != nil {
		toolAPIError(c, err)
		return
	}
	c.JSON(200, gin.H{"ok": true})
}
func WriteToolInstallData(c *gin.Context) {
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	var req struct {
		Revision string `json:"revision"`
		Instance string `json:"instance"`
		Op       string `json:"op"`
		Key      string `json:"key"`
		Value    string `json:"value"`
	}
	const maxBody = 6 << 20
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBody)
	switch strings.ToLower(strings.TrimSpace(c.GetHeader("Content-Encoding"))) {
	case "", "identity":
	case "gzip":
		data, err := toolstorage.Gunzip(c.Request.Body, maxBody)
		if err != nil {
			c.Status(http.StatusBadRequest)
			return
		}
		c.Request.Body = io.NopCloser(bytes.NewReader(data))
		c.Request.ContentLength = int64(len(data))
	default:
		c.Status(http.StatusUnsupportedMediaType)
		return
	}
	if c.ShouldBindJSON(&req) != nil {
		c.Status(400)
		return
	}
	if err := models.WriteInstalledToolValue(member, id, req.Revision, req.Instance, req.Op, req.Key, req.Value); err != nil {
		toolAPIError(c, err)
		return
	}
	c.JSON(200, gin.H{"ok": true})
}
func GetToolInstallStorage(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	usage, err := models.GetInstalledToolStorage(member, id)
	if err != nil {
		toolAPIError(c, err)
		return
	}
	account := ""
	if m, err := models.GetMemberByID(member); err == nil && m != nil {
		account = m.Account
	}
	hasPassword := false
	if models.WebDAVDB != nil {
		hasPassword, _ = models.HasDAVAppPassword(member)
	}
	webdavEndpoint := absoluteRequestURL(c, "/dav")
	webdavInstallURL := absoluteRequestURL(c, "/dav"+usage.InstallPath)
	webdavDataURL := absoluteRequestURL(c, "/dav"+usage.DataPath)
	c.JSON(200, gin.H{
		"id":           id,
		"record_count": usage.RecordCount, "record_bytes": usage.RecordBytes,
		"values_bytes":        usage.ValuesBytes,
		"values_stored_bytes": usage.ValuesStoredBytes,
		"values_key_count":    usage.ValuesKeyCount,
		"data_file_count":     usage.DataFileCount,
		"data_logical_bytes":  usage.DataLogicalBytes,
		"data_stored_bytes":   usage.DataStoredBytes,
		"asset_file_count":    usage.AssetFileCount,
		"asset_logical_bytes": usage.AssetLogicalBytes,
		"asset_stored_bytes":  usage.AssetStoredBytes,
		"total_logical_bytes": usage.TotalLogicalBytes,
		"total_stored_bytes":  usage.TotalStoredBytes,
		"install_path":        usage.InstallPath,
		"data_path":           usage.DataPath,
		"webdav_endpoint":     webdavEndpoint,
		"webdav_install_url":  webdavInstallURL,
		"webdav_data_url":     webdavDataURL,
		"webdav_account":      account,
		"has_webdav_password": hasPassword,
	})
}
func ClearToolInstallData(c *gin.Context) {
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	var req struct {
		Revision string `json:"revision"`
		Instance string `json:"instance"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
	if c.ShouldBindJSON(&req) != nil {
		c.Status(400)
		return
	}
	if err := models.ClearInstalledToolData(member, id, req.Revision, req.Instance); err != nil {
		toolAPIError(c, err)
		return
	}
	c.JSON(200, gin.H{"ok": true})
}
func ToolInstallFile(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	if models.WebDAVDB == nil {
		toolAPIError(c, errors.New("file storage unavailable"))
		return
	}
	if c.Request.Method == http.MethodPut {
		limit := models.GetWebDAVSettings().FileMaxBytes
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, limit)
		err := models.PutToolResource(member, id, c.GetHeader("X-Tool-Revision"), c.GetHeader("X-Tool-Instance"), "data", c.Param("filepath"), c.ContentType(), c.Request.Body)
		if err != nil {
			toolAPIError(c, err)
			return
		}
		c.JSON(200, gin.H{"ok": true})
		return
	}
	t, err := models.GetInstalledTool(member, id)
	if err != nil {
		toolAPIError(c, err)
		return
	}
	if t.Revision != c.GetHeader("X-Tool-Revision") || t.Instance != c.GetHeader("X-Tool-Instance") {
		toolAPIError(c, models.ErrToolConflict)
		return
	}
	if !t.Permissions.ReadFiles {
		toolAPIError(c, models.ErrToolPermission)
		return
	}
	p, err := models.ToolResourcePath(t, "data", c.Param("filepath"))
	if err != nil {
		toolAPIError(c, err)
		return
	}
	node, blob, reader, err := models.ReadDAVFileContext(c.Request.Context(), member, p)
	if err != nil {
		toolAPIError(c, err)
		return
	}
	defer reader.Close()
	c.Header("Content-Disposition", "attachment")
	c.Header("X-Content-Type-Options", "nosniff")
	c.DataFromReader(200, blob.OriginalSize, node.MIMEType, reader, nil)
}

// Metadata and tree operations are JSON to preserve names and to avoid WebDAV
// headers or paths ever exposing the rest of the account's file system.
func ToolInstallFileOperation(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	var request models.ToolFileOperation
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 2<<20)
	if c.ShouldBindJSON(&request) != nil {
		c.Status(400)
		return
	}
	result, err := models.ExecuteToolFileOperation(member, id, c.GetHeader("X-Tool-Revision"), c.GetHeader("X-Tool-Instance"), request)
	if err != nil {
		toolAPIError(c, err)
		return
	}
	c.JSON(200, gin.H{"result": result})
}

func ToolDatabase(c *gin.Context) {
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	var req models.RecordRequest
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 16<<20)
	if c.ShouldBindJSON(&req) != nil {
		c.JSON(400, gin.H{"error": "invalid_record"})
		return
	}
	page, err := models.ToolRecords(c.Request.Context(), member, id, req)
	if errors.Is(err, models.ErrRecordConflict) {
		c.JSON(409, gin.H{"error": "record_conflict"})
		return
	}
	if errors.Is(err, models.ErrRecordInput) {
		c.JSON(400, gin.H{"error": "invalid_record"})
		return
	}
	if err != nil {
		toolAPIError(c, err)
		return
	}
	c.JSON(200, gin.H{"ok": true, "rows": page.Rows, "more": page.More, "epoch": page.Epoch})
}

func ToolImage(c *gin.Context) {
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	revision, instance, key := c.GetHeader("X-Tool-Revision"), c.GetHeader("X-Tool-Instance"), c.Param("digest")
	c.Header("Cache-Control", "private, no-store")
	var err error
	if c.Request.Method == http.MethodPut {
		err = models.PutToolImage(c.Request.Context(), member, id, revision, instance, key, c.Request.Body)
		if err == nil {
			c.JSON(200, gin.H{"ok": true})
			return
		}
	} else {
		var data []byte
		data, err = models.ReadToolImage(c.Request.Context(), member, id, revision, instance, key, c.Query("preview") == "1")
		if err == nil {
			c.Header("X-Content-Type-Options", "nosniff")
			c.Data(200, http.DetectContentType(data), data)
			return
		}
	}
	if errors.Is(err, models.ErrInvalidImage) {
		c.JSON(400, gin.H{"error": "invalid_image"})
		return
	}
	toolAPIError(c, err)
}
