package controllers

import (
	"bookstark/conf"
	"bookstark/internal/toolsecrets"
	"bookstark/middleware"
	"bookstark/models"
	"bookstark/services/cloudauth"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	qrcode "github.com/skip2/go-qrcode"
)

const cloudSettingPrefix = "cloud_drive_oauth_v1_"
const CloudDriveOAuthCallbackPath = cloudauth.CallbackPath
const defaultCloudToolID = 248

var cloudProviders = []string{"onedrive", "onedrive-china", "gdrive", "115", "aliyun", "baidu"}
var cloudKey = regexp.MustCompile(`^[a-zA-Z0-9_-]{43}$`)
var cloudHTTP = cloudauth.Client{}
var cloudSettingsLock sync.Mutex
var cloudRefreshLocks [64]sync.Mutex

type cloudAppVersion struct {
	cloudauth.App
	Version string
	Origin  string
	QR      bool
}

type cloudAppSetting struct {
	Draft   *cloudAppVersion
	Live    *cloudAppVersion
	Test    string
	QRTest  string
	Enabled bool
}

type cloudTestStatus struct {
	ID         string `json:"id"`
	AppID      string `json:"app_id"`
	Tenant     string `json:"tenant"`
	QR         bool   `json:"qr"`
	Configured bool   `json:"configured"`
	Enabled    bool   `json:"enabled"`
	Changed    bool   `json:"changed"`
	Test       string `json:"test"`
	QRTest     string `json:"qr_test"`
	Callback   string `json:"callback"`
}

func cloudToolID() int64 {
	if id, err := strconv.ParseInt(os.Getenv("BOOKSTARK_CLOUD_TOOL_ID"), 10, 64); err == nil && id > 0 {
		return id
	}
	return defaultCloudToolID
}

func cloudOrigin(c *gin.Context) string {
	origin := strings.TrimRight(models.GetSetting("tool_market_public_url"), "/")
	if origin == "" {
		origin = requestToolOrigin(c)
		if c.GetHeader("X-Forwarded-Proto") == "https" {
			origin = "https://" + c.Request.Host
		}
	}
	return origin
}

func cloudConfig(id string, app *cloudAppVersion) cloudauth.Config {
	return cloudauth.Config{ToolID: cloudToolID(), Origin: app.Origin, Apps: map[string]cloudauth.App{id: app.App}}
}

func readCloudSetting(id string) (cloudAppSetting, error) {
	var s cloudAppSetting
	key := cloudSettingPrefix + id
	value := models.GetSetting(key)
	if value == "" {
		return s, nil
	}
	raw, err := toolsecrets.Decrypt(conf.App.DBPath+".tool-secrets.key", key, value)
	if err != nil {
		return s, err
	}
	return s, json.Unmarshal([]byte(raw), &s)
}

func writeCloudSetting(id string, s cloudAppSetting) error {
	key := cloudSettingPrefix + id
	raw, err := json.Marshal(s)
	if err != nil {
		return err
	}
	encrypted, err := toolsecrets.Encrypt(conf.App.DBPath+".tool-secrets.key", key, string(raw))
	if err != nil {
		return err
	}
	return models.BatchUpdateSettings(map[string]string{key: encrypted})
}

func cloudSummary(c *gin.Context, id string, s cloudAppSetting) cloudTestStatus {
	result := cloudTestStatus{ID: id, Enabled: s.Enabled, Test: s.Test, QRTest: s.QRTest, Callback: cloudOrigin(c) + cloudauth.CallbackPath}
	if s.Draft != nil {
		result.AppID, result.Tenant, result.QR, result.Configured = s.Draft.ClientID, s.Draft.Tenant, s.Draft.QR, true
		result.Callback = cloudConfig(id, s.Draft).RedirectURI()
		result.Changed = s.Live == nil || s.Live.Version != s.Draft.Version
	}
	return result
}

func CloudDriveSettingsPage(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Redirect(http.StatusFound, "/admin/system?tab=settings#cloud-drive")
}

type cloudRequest struct {
	Action     string `json:"action"`
	Provider   string `json:"provider"`
	Method     string `json:"method"`
	Session    string `json:"session"`
	Connection string `json:"connection"`
	Path       string `json:"path"`
	AppID      string `json:"app_id"`
	Secret     string `json:"secret"`
	Tenant     string `json:"tenant"`
	QR         bool   `json:"qr"`
}

func bindCloudRequest(c *gin.Context, r *cloudRequest) bool {
	c.Header("Cache-Control", "private, no-store")
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 16<<10)
	if c.ShouldBindJSON(r) != nil {
		c.JSON(400, gin.H{"error": "invalid_request"})
		return false
	}
	return true
}

func cloudError(c *gin.Context, err error) {
	if errors.Is(err, cloudauth.ErrReauthorize) {
		c.JSON(409, gin.H{"error": "reauthorize"})
		return
	}
	if errors.Is(err, models.ErrToolConflict) {
		c.JSON(409, gin.H{"error": "installation_changed"})
		return
	}
	c.JSON(502, gin.H{"error": "cloud_request_failed"})
}

func CloudDriveAdminSettings(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	if c.Request.Method == http.MethodGet {
		items := make([]cloudTestStatus, 0, len(cloudProviders))
		for _, id := range cloudProviders {
			s, err := readCloudSetting(id)
			if err != nil {
				cloudError(c, err)
				return
			}
			items = append(items, cloudSummary(c, id, s))
		}
		c.JSON(200, gin.H{"providers": items})
		return
	}
	var r cloudRequest
	if !bindCloudRequest(c, &r) {
		return
	}
	if r.Action == "status" || r.Action == "cancel" {
		cloudSessionAction(c, r, cloudOwner{Member: middleware.GetMemberID(c)}, true)
		return
	}
	providerAllowed := false
	for _, id := range cloudProviders {
		if id == r.Provider {
			providerAllowed = true
			break
		}
	}
	if !providerAllowed {
		c.JSON(400, gin.H{"error": "unknown_provider"})
		return
	}
	if r.Action == "start" {
		s, err := readCloudSetting(r.Provider)
		if err != nil {
			cloudError(c, err)
			return
		}
		if s.Draft == nil {
			c.JSON(409, gin.H{"error": "not_configured"})
			return
		}
		beginCloudSession(c, r, cloudOwner{Member: middleware.GetMemberID(c)}, s.Draft, true)
		return
	}
	cloudSettingsLock.Lock()
	defer cloudSettingsLock.Unlock()
	s, err := readCloudSetting(r.Provider)
	if err != nil {
		cloudError(c, err)
		return
	}
	switch r.Action {
	case "save":
		r.AppID, r.Secret, r.Tenant = strings.TrimSpace(r.AppID), strings.TrimSpace(r.Secret), strings.TrimSpace(r.Tenant)
		if r.Secret == "" && s.Draft != nil && s.Draft.ClientID == r.AppID {
			r.Secret = s.Draft.ClientSecret
		}
		if len(r.AppID) > 400 || len(r.Secret) > 1024 || len(r.Tenant) > 255 {
			c.JSON(400, gin.H{"error": "invalid_credentials"})
			return
		}
		v, err := cloudauth.RandomID()
		if err != nil {
			cloudError(c, err)
			return
		}
		draft := &cloudAppVersion{App: cloudauth.App{ClientID: r.AppID, ClientSecret: r.Secret, Tenant: r.Tenant}, Version: v, Origin: cloudOrigin(c), QR: r.QR}
		p, _, ok := cloudConfig(r.Provider, draft).Provider(r.Provider)
		if !ok || (r.QR && !p.QR) {
			c.JSON(400, gin.H{"error": "invalid_credentials_or_callback"})
			return
		}
		s.Draft, s.Test, s.QRTest = draft, "", ""
	case "enable":
		if s.Draft == nil || s.Test != "passed" || s.Draft.QR && s.QRTest != "passed" {
			c.JSON(409, gin.H{"error": "test_required"})
			return
		}
		s.Live, s.Enabled = s.Draft, true
	case "disable":
		s.Enabled = false
	default:
		c.JSON(400, gin.H{"error": "invalid_action"})
		return
	}
	if err := writeCloudSetting(r.Provider, s); err != nil {
		cloudError(c, err)
		return
	}
	c.JSON(200, cloudSummary(c, r.Provider, s))
}

type cloudOwner struct {
	Member   int64
	Tool     int64
	Revision string
	Instance string
}

type cloudConnection struct {
	Provider string
	AppID    string
	Token    cloudauth.Token
	Invalid  bool
}

func (o cloudOwner) secret(op, key, value string) (any, error) {
	return models.ExecuteToolManagedOAuthSecret(o.Member, o.Tool, o.Revision, o.Instance, op, key, value)
}

type cloudSession struct {
	mu         sync.Mutex
	Owner      cloudOwner
	Provider   cloudauth.Provider
	App        cloudauth.App
	Version    string
	State      string
	Callback   string
	Verifier   string
	Method     string
	QR         cloudauth.QR
	Admin      bool
	Expires    time.Time
	Status     string
	Connection string
}

var cloudSessions = struct {
	sync.Mutex
	Items map[string]*cloudSession
}{Items: make(map[string]*cloudSession)}

func findCloudSession(id string) *cloudSession {
	if !cloudKey.MatchString(id) {
		return nil
	}
	cloudSessions.Lock()
	defer cloudSessions.Unlock()
	return cloudSessions.Items[id]
}

func beginCloudSession(c *gin.Context, r cloudRequest, owner cloudOwner, version *cloudAppVersion, admin bool) {
	config := cloudConfig(r.Provider, version)
	p, app, ok := config.Provider(r.Provider)
	if !ok || (r.Method != "browser" && r.Method != "qr") || (r.Method == "qr" && (!p.QR || !version.QR)) {
		c.JSON(409, gin.H{"error": "method_unavailable"})
		return
	}
	state, err := cloudauth.RandomID()
	if err != nil {
		cloudError(c, err)
		return
	}
	verifier, err := cloudauth.RandomID()
	if err != nil {
		cloudError(c, err)
		return
	}
	now := time.Now()
	s := &cloudSession{Owner: owner, Provider: p, App: app, Version: version.Version, State: state, Callback: config.RedirectURI(),
		Verifier: verifier, Method: r.Method, Admin: admin, Expires: now.Add(5 * time.Minute), Status: "waiting"}
	result := gin.H{"session": state, "status": s.Status}
	if r.Method == "qr" {
		s.Expires = now.Add(2 * time.Minute)
		s.QR, err = cloudHTTP.StartQR(c.Request.Context(), p, app, verifier)
		if err != nil {
			cloudError(c, err)
			return
		}
		image := s.QR.Image
		if s.QR.Content != "" {
			png, err := qrcode.Encode(s.QR.Content, qrcode.Medium, 200)
			if err != nil {
				cloudError(c, err)
				return
			}
			image = "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
		}
		result["qr_image"] = image
	} else {
		result["authorize_url"] = p.Authorize(app, s.Callback, state, verifier)
	}
	result["expires_at"] = s.Expires.Unix()
	cloudSessions.Lock()
	for id, existing := range cloudSessions.Items {
		if now.After(existing.Expires) || (existing.Owner == owner && existing.Admin == admin) {
			delete(cloudSessions.Items, id)
		}
	}
	if len(cloudSessions.Items) >= 1024 {
		cloudSessions.Unlock()
		c.JSON(429, gin.H{"error": "try_again_later"})
		return
	}
	cloudSessions.Items[state] = s
	cloudSessions.Unlock()
	c.JSON(200, result)
}

func (s *cloudSession) finish(ctx context.Context, t cloudauth.Token, err error) {
	if err != nil {
		s.Status = "auth_failed"
	} else {
		err = cloudHTTP.CheckRoot(ctx, s.Provider.ID, t.Access)
		if err != nil {
			s.Status = "directory_failed"
		} else {
			s.Status = "passed"
		}
	}
	if findCloudSession(s.State) != s {
		s.Status = "cancelled"
		return
	}
	if s.Admin {
		cloudSettingsLock.Lock()
		defer cloudSettingsLock.Unlock()
		setting, readErr := readCloudSetting(s.Provider.ID)
		if readErr != nil || setting.Draft == nil || setting.Draft.Version != s.Version {
			s.Status = "configuration_changed"
			return
		}
		if s.Method == "qr" {
			setting.QRTest = s.Status
		} else {
			setting.Test = s.Status
		}
		if writeCloudSetting(s.Provider.ID, setting) != nil {
			s.Status = "storage_failed"
		}
		return
	}
	if s.Status != "passed" {
		return
	}
	setting, readErr := readCloudSetting(s.Provider.ID)
	if readErr != nil || !setting.Enabled || setting.Live == nil || setting.Live.Version != s.Version {
		s.Status = "configuration_changed"
		return
	}
	link, idErr := cloudauth.RandomID()
	payload, marshalErr := json.Marshal(cloudConnection{Provider: s.Provider.ID, AppID: s.App.ClientID, Token: t})
	if idErr != nil || marshalErr != nil {
		s.Status = "storage_failed"
		return
	}
	if _, err = s.Owner.secret("secret_set", link, string(payload)); err != nil {
		s.Status = "storage_failed"
		return
	}
	s.Connection = link
}

func cloudSessionAction(c *gin.Context, r cloudRequest, owner cloudOwner, admin bool) {
	s := findCloudSession(r.Session)
	if s == nil || s.Owner != owner || s.Admin != admin {
		c.JSON(404, gin.H{"error": "session_not_found"})
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if r.Action == "cancel" {
		if s.Status == "waiting" || s.Status == "scanned" {
			s.Status = "cancelled"
		} else if s.Status == "passed" && s.Connection != "" {
			if _, err := owner.secret("secret_remove", s.Connection, ""); err != nil {
				cloudError(c, err)
				return
			}
			s.Status, s.Connection = "cancelled", ""
		}
	} else if s.Status == "waiting" || s.Status == "scanned" {
		if time.Now().After(s.Expires) {
			s.Status = "expired"
		} else if s.Method == "qr" {
			status, t, err := cloudHTTP.PollQR(c.Request.Context(), s.Provider, s.App, s.QR, s.Verifier)
			if status == "authorized" {
				s.finish(c.Request.Context(), t, err)
			} else if err == nil {
				s.Status = status
			}
		}
	}
	c.JSON(200, gin.H{"status": s.Status, "connection": s.Connection, "provider": s.Provider.ID})
}

func CloudDriveOAuthCallback(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Header("Referrer-Policy", "no-referrer")
	c.Header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
	s := findCloudSession(c.Query("state"))
	message := "授权请求已失效，请返回 BookStark 重新连接。"
	if s != nil && s.Method == "browser" && s.Owner.Member == middleware.GetMemberID(c) {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.Status == "waiting" && time.Now().Before(s.Expires) {
			if value := c.Query("code"); value != "" && len(value) <= 8192 && c.Query("error") == "" {
				ctx, cancel := context.WithTimeout(c.Request.Context(), 35*time.Second)
				defer cancel()
				t, err := cloudHTTP.Exchange(ctx, s.Provider, s.App, s.Callback, value, s.Verifier)
				s.finish(ctx, t, err)
			} else {
				s.Status = "cancelled"
			}
		}
		if s.Status == "passed" {
			message = "授权完成，可以关闭此页面并返回 BookStark。"
		} else {
			message = "请返回 BookStark 查看授权结果。"
		}
	}
	c.Data(200, "text/html; charset=utf-8", []byte("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width, initial-scale=1'><title>BookStark</title><main><h1>网盘授权</h1><p>"+message+"</p></main>"))
}

func CloudDriveToolOAuth(c *gin.Context) {
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	t, err := models.GetInstalledTool(member, id)
	if err != nil || id != cloudToolID() || t.Source != "market" || t.Distribution != "files" || !t.Permissions.ReadFiles || !t.Permissions.SaveFiles {
		c.JSON(403, gin.H{"error": "cloud_tool_only"})
		return
	}
	owner := cloudOwner{Member: member, Tool: id, Revision: c.GetHeader("X-Tool-Revision"), Instance: c.GetHeader("X-Tool-Instance")}
	if t.Revision != owner.Revision || t.Instance != owner.Instance {
		cloudError(c, models.ErrToolConflict)
		return
	}
	var r cloudRequest
	if !bindCloudRequest(c, &r) {
		return
	}
	switch r.Action {
	case "providers":
		items := []gin.H{}
		for _, id := range cloudProviders {
			setting, err := readCloudSetting(id)
			if err != nil {
				cloudError(c, err)
				return
			}
			if setting.Enabled && setting.Live != nil {
				items = append(items, gin.H{"id": id, "qr": setting.Live.QR})
			}
		}
		c.JSON(200, gin.H{"providers": items})
	case "start":
		if !knownCloudProvider(r.Provider) {
			c.JSON(400, gin.H{"error": "unknown_provider"})
			return
		}
		setting, err := readCloudSetting(r.Provider)
		if err != nil {
			cloudError(c, err)
			return
		}
		if !setting.Enabled || setting.Live == nil {
			c.JSON(409, gin.H{"error": "provider_disabled"})
			return
		}
		beginCloudSession(c, r, owner, setting.Live, false)
	case "status", "cancel":
		cloudSessionAction(c, r, owner, false)
	case "disconnect":
		if !cloudKey.MatchString(r.Connection) {
			c.JSON(400, gin.H{"error": "invalid_connection"})
			return
		}
		lock := &cloudRefreshLocks[(int(member)+int(r.Connection[0]))%len(cloudRefreshLocks)]
		lock.Lock()
		defer lock.Unlock()
		if _, err := owner.secret("secret_remove", r.Connection, ""); err != nil {
			cloudError(c, err)
			return
		}
		c.JSON(200, gin.H{"ok": true})
	case "access", "list", "download":
		conn, err := getCloudAccess(c.Request.Context(), owner, r.Connection)
		if err != nil {
			cloudError(c, err)
			return
		}
		if r.Action == "access" {
			if conn.Provider != "gdrive" && conn.Provider != "onedrive" && conn.Provider != "onedrive-china" {
				c.JSON(400, gin.H{"error": "unsupported_action"})
				return
			}
			c.JSON(200, gin.H{"access": conn.Token.Access, "expires_at": conn.Token.ExpiresAt.Unix()})
			return
		}
		ctx, cancel := context.WithTimeout(c.Request.Context(), 25*time.Second)
		defer cancel()
		if r.Action == "download" {
			down, err := cloudHTTP.Download(ctx, conn.Provider, conn.Token.Access, r.Path)
			if err != nil {
				cloudError(c, err)
				return
			}
			c.JSON(200, down)
			return
		}
		files, err := cloudHTTP.List(ctx, conn.Provider, conn.Token.Access, r.Path)
		if err != nil {
			cloudError(c, err)
			return
		}
		c.JSON(200, gin.H{"entries": files})
	default:
		c.JSON(400, gin.H{"error": "invalid_action"})
	}
}

func knownCloudProvider(id string) bool {
	for _, known := range cloudProviders {
		if id == known {
			return true
		}
	}
	return false
}

func getCloudAccess(ctx context.Context, owner cloudOwner, link string) (cloudConnection, error) {
	var conn cloudConnection
	if !cloudKey.MatchString(link) {
		return conn, cloudauth.ErrReauthorize
	}
	lock := &cloudRefreshLocks[(int(owner.Member)+int(link[0]))%len(cloudRefreshLocks)]
	lock.Lock()
	defer lock.Unlock()
	raw, err := owner.secret("secret_get", link, "")
	if err != nil {
		return conn, err
	}
	data, ok := raw.(string)
	if !ok || json.Unmarshal([]byte(data), &conn) != nil || conn.Invalid || !knownCloudProvider(conn.Provider) {
		return conn, cloudauth.ErrReauthorize
	}
	setting, err := readCloudSetting(conn.Provider)
	if err != nil {
		return conn, err
	}
	if setting.Live == nil || setting.Live.ClientID != conn.AppID {
		return conn, cloudauth.ErrReauthorize
	}
	if time.Until(conn.Token.ExpiresAt) > time.Minute {
		return conn, nil
	}
	p, app, ok := cloudConfig(conn.Provider, setting.Live).Provider(conn.Provider)
	if !ok {
		return conn, cloudauth.ErrReauthorize
	}
	token, err := cloudHTTP.Refresh(ctx, p, app, conn.Token.Refresh)
	if err != nil {
		if errors.Is(err, cloudauth.ErrReauthorize) {
			conn.Invalid = true
			conn.Token = cloudauth.Token{}
			if err := saveCloudAccess(owner, link, conn); err != nil {
				return conn, fmt.Errorf("mark expired connection: %w", err)
			}
		}
		return conn, err
	}
	conn.Token = token
	return conn, saveCloudAccess(owner, link, conn)
}

func saveCloudAccess(owner cloudOwner, link string, conn cloudConnection) error {
	data, err := json.Marshal(conn)
	if err != nil {
		return err
	}
	_, err = owner.secret("secret_set", link, string(data))
	return err
}
