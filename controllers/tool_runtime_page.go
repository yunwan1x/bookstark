package controllers

import (
	"bookstark/middleware"
	"bookstark/models"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

// Only carry a canonical installed-tool ID, the voxel view or the local market's
// display filters through login. Do not accept arbitrary URLs, commands or sources.
func toolRuntimeLoginReturn(raw string) (string, bool) {
	const prefix = "/tools/run/"
	path, query, hasQuery := strings.Cut(raw, "?")
	suffix, ok := strings.CutPrefix(path, prefix)
	if !ok || strings.Contains(raw, "#") {
		return "", false
	}
	id, err := strconv.ParseInt(suffix, 10, 64)
	if err != nil || id == 0 || strconv.FormatInt(id, 10) != suffix {
		return "", false
	}
	if !hasQuery {
		return path, true
	}
	if query == "view=voxel" {
		return path + "?view=voxel", true
	}
	params, err := url.ParseQuery(query)
	if err != nil || len(params) != 1 || len(params["return"]) != 1 || !strings.HasPrefix(query, "return=") {
		return "", false
	}
	back := params.Get("return")
	list, search, _ := strings.Cut(back, "?")
	if (list != "/market" && list != "/shares") || strings.ContainsAny(back, "#\\\r\n") {
		return "", false
	}
	filters, err := url.ParseQuery(search)
	if err != nil || (list == "/shares" && filters.Get("type") != "tool") {
		return "", false
	}
	for key, values := range filters {
		if len(values) != 1 || strings.ContainsAny(values[0], "\\\r\n") {
			return "", false
		}
		switch key {
		case "type":
			if values[0] != "tool" {
				return "", false
			}
		case "category", "status", "sort", "q", "layout", "page", "take", "selected":
			// Display state only; never forward open, server or another return.
		default:
			return "", false
		}
	}
	if len(filters) > 0 {
		list += "?" + filters.Encode()
	}
	return path + "?return=" + url.QueryEscape(list), true
}

// OfflineToolsShell is shared by installed-tool lists and runtimes. Its
// anonymous layout has no install identity, runtime token or request data.
func OfflineToolsShell(c *gin.Context) {
	data := offlineShellData("tools")
	data["PermissionCatalog"] = models.ToolPermissionCatalog
	data["ToolID"] = 0
	c.Header("Cache-Control", "public, max-age=0, must-revalidate")
	c.Header("X-BookStark-Shell", "tools-v1")
	c.HTML(http.StatusOK, "tool_runtime.html", data)
}

func ToolRuntimePage(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.Status(http.StatusNotFound)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	if middleware.GetMemberID(c) <= 0 {
		c.Redirect(http.StatusFound, "/login?next="+url.QueryEscape(c.Request.URL.RequestURI()))
		return
	}
	data := commonData(c, "tools")
	data["Background"] = nil
	data["ToolID"] = id
	data["VoxelView"] = c.Query("view") == "voxel"
	// Read only the installed tool summary, without embedding its HTML or values.
	if tool, err := models.GetInstalledTool(middleware.GetMemberID(c), id); err == nil {
		data["RuntimeName"] = tool.Title
		data["RuntimeFrame"] = toolFrameConfiguration(c, tool)
		icon, style, color := models.ResolveToolAppearance(tool.ToolMetadata)
		data["RuntimeAppearance"] = gin.H{"Class": "fa-" + style + " fa-" + icon, "Color": color, "Background": color + "18"}
	}
	c.HTML(http.StatusOK, "tool_runtime.html", data)
}
