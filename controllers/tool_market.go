package controllers

import (
	"bookstark/internal/toolpackage"
	"bookstark/middleware"
	"bookstark/models"
	"database/sql"
	"encoding/json"
	"html/template"
	"net/http"
	"net/url"
	"strconv"

	"github.com/gin-gonic/gin"
)

type marketTool struct {
	models.ToolMetadata
	PublishURL   string             `json:"publish_url,omitempty"`
	Owner        int64              `json:"-"`
	ArticleID    sql.NullInt64      `json:"-"`
	Files        []toolpackage.File `json:"files,omitempty"`
	ResourceBase string             `json:"resource_base,omitempty"`
	ID           int64              `json:"id"`
	Title        string             `json:"title"`
	Description  string             `json:"description"`
	Author       string             `json:"author"`
	Source       string             `json:"source"`
	Revision     string             `json:"revision"`
	Content      string             `json:"content,omitempty"`
}

func canPublishTools(c *gin.Context) bool {
	settings := readMarketSettings(c)
	return middleware.GetMemberID(c) > 0 && settings.Enabled && (isAdmin(c) || settings.MembersPublish)
}

func ToolMarketPage(c *gin.Context) {
	if raw, exists := c.GetQuery("open"); exists {
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || id == 0 {
			c.Status(http.StatusNotFound)
			return
		}
		query := c.Request.URL.Query()
		query.Del("open")
		query.Del("return")
		query.Set("type", "tool")
		back := "/shares"
		if query.Encode() != "" {
			back += "?" + query.Encode()
		}
		c.Header("Cache-Control", "private, no-store")
		c.Redirect(http.StatusFound, "/tools/run/"+strconv.FormatInt(id, 10)+"?return="+url.QueryEscape(back))
		return
	}
	query := c.Request.URL.Query()
	query.Set("type", "tool")
	c.Header("Cache-Control", "private, no-store")
	c.Redirect(http.StatusFound, "/shares?"+query.Encode())
}

type marketControlOption struct {
	Value    string
	Label    string
	Selected bool
	Href     string
}

func marketSelectOptions(specs [][3]string, current string, isEn bool) ([]marketControlOption, string) {
	selected := specs[0][0]
	for _, spec := range specs {
		if spec[0] == current {
			selected = current
			break
		}
	}
	opts := make([]marketControlOption, 0, len(specs))
	for _, spec := range specs {
		label := spec[1]
		if isEn {
			label = spec[2]
		}
		opts = append(opts, marketControlOption{
			Value:    spec[0],
			Label:    label,
			Selected: spec[0] == selected,
		})
	}
	return opts, selected
}

func marketCategoryHref(raw url.Values, cat string) string {
	q := url.Values{}
	for k, vals := range raw {
		if k == "page" || k == "selected" || k == "tab" {
			continue
		}
		for _, v := range vals {
			q.Add(k, v)
		}
	}
	q.Set("type", "tool")
	if cat == "all" {
		q.Del("category")
	} else {
		q.Set("category", cat)
	}
	return "/shares?" + q.Encode()
}

// Tools use the same plaza shell and fragment navigation as other public tabs.
func publicToolFeedPage(c *gin.Context) {
	partial := c.GetHeader("X-BookStark-Feed") == "content"
	data := commonData(c, "shares")
	data["Type"] = "tool"
	data["Background"] = nil
	data["LoginURL"] = "/login?next=" + url.QueryEscape(c.Request.URL.RequestURI())
	addPublicWidgetData(data, !partial)
	data["CanConfigureTools"] = isAdmin(c)
	data["CanPublishTools"] = canPublishTools(c)
	data["MarketListLayout"] = c.Query("layout") == "list"
	isEn := data["Lang"] == "en"
	stateOpts, selectedState := marketSelectOptions([][3]string{
		{"all", "全部状态", "All statuses"},
		{"installed", "已安装", "Installed"},
		{"updates", "有更新", "Updates available"},
		{"uninstalled", "未安装", "Not installed"},
	}, c.Query("status"), isEn)
	sortOpts, selectedSort := marketSelectOptions([][3]string{
		{"recent", "最近使用", "Recently used"},
		{"updated", "最近更新", "Recently updated"},
		{"name", "名称", "Name"},
		{"size", "下载大小", "Download size"},
	}, c.Query("sort"), isEn)
	catOpts, _ := marketSelectOptions([][3]string{
		{"all", "全部", "All"},
		{"document", "文档处理", "Documents"},
		{"image", "图片处理", "Images"},
		{"media", "音视频", "Media"},
		{"development", "开发", "Development"},
		{"productivity", "效率", "Productivity"},
		{"other", "其他", "Other"},
	}, c.Query("category"), isEn)
	rawQuery := c.Request.URL.Query()
	for i := range catOpts {
		catOpts[i].Href = marketCategoryHref(rawQuery, catOpts[i].Value)
	}
	data["MarketQuery"] = c.Query("q")
	data["MarketStateOptions"] = stateOpts
	data["MarketSortOptions"] = sortOpts
	data["MarketCategories"] = catOpts
	data["MarketFilterActive"] = selectedState != "all" || selectedSort != "recent"
	state, _ := json.Marshal(gin.H{"kind": "tool", "account": data["Account"]})
	data["PublicFeedStateJSON"] = template.JS(state)
	if partial {
		c.HTML(http.StatusOK, "public-tool-content", data)
		return
	}
	c.HTML(http.StatusOK, "public_feed.html", data)
}

func ToolMarketCatalog(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	if !readMarketSettings(c).Enabled {
		c.JSON(503, gin.H{"error": "market_disabled"})
		return
	}
	rows, err := models.DB.Query(publishedToolSelect + " ORDER BY v.created DESC,ts.tool_id DESC")
	if err != nil {
		c.JSON(500, gin.H{"error": "catalog_unavailable"})
		return
	}
	defer rows.Close()
	items := []marketTool{}
	for rows.Next() {
		var item marketTool
		var raw string
		var updated int64
		if err := rows.Scan(&item.Owner, &item.ArticleID, &item.ID, &item.Title, &item.Description, &item.Author, &item.Source, &item.Revision, &raw, &item.ResourceBase, &updated); err != nil {
			c.JSON(500, gin.H{"error": "catalog_unavailable"})
			return
		}
		if err := json.Unmarshal([]byte(raw), &item.ToolMetadata); err != nil {
			toolAPIError(c, err)
			return
		}
		item.Updated = updated
		item.Package = ""
		item.ResourceBase = ""
		if canPublishTools(c) && checkOwnership(c, item.Owner) {
			if item.SourceKind == "package" {
				item.PublishURL = "/market/packages/" + strconv.FormatInt(item.ID, 10)
			} else {
				item.PublishURL = "/market/publish/" + strconv.FormatInt(item.ArticleID.Int64, 10)
			}
		}
		items = append(items, item)
	}
	if rows.Err() != nil {
		c.JSON(500, gin.H{"error": "catalog_unavailable"})
		return
	}
	rows.Close()
	c.JSON(200, gin.H{"tools": items, "market": gin.H{"name": readMarketSettings(c).Name}})
}

func ToolMarketItem(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.Status(404)
		return
	}
	item, err := loadPublishedTool(id)
	if err != nil {
		c.Status(404)
		return
	}
	if !mayInstallTool(c, item.ToolMetadata) {
		return
	}
	if c.Query("metadata") != "1" {
		if err := loadPublishedToolContent(&item); err != nil {
			c.Status(404)
			return
		}
	}
	c.JSON(200, item)
}

func decodeMarketContent(raw string) (string, error) {
	return models.DecodeToolHTML(raw)
}
