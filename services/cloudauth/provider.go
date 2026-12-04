// Package cloudauth implements the official authorization exchanges used by the cloud drive tool.
package cloudauth

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const CallbackPath = "/tools/cloud-drive/oauth/callback"

var ErrReauthorize = errors.New("cloud authorization has expired")
var tenantName = regexp.MustCompile(`^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*$`)

type App struct {
	ClientID     string `json:"client_id"`
	ClientSecret string `json:"client_secret"`
	Tenant       string `json:"tenant"`
}

type Config struct {
	ToolID int64          `json:"tool_id"`
	Origin string         `json:"origin"`
	Apps   map[string]App `json:"providers"`
}

type Provider struct {
	ID           string
	AuthorizeURL string
	TokenURL     string
	Scope        string
	QR           bool
}

func (c Config) RedirectURI() string {
	return strings.TrimRight(c.Origin, "/") + CallbackPath
}

func (c Config) Valid() bool {
	u, err := url.Parse(c.Origin)
	return err == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil &&
		(u.Path == "/" || u.Path == "") && u.RawQuery == "" && u.Fragment == "" && c.ToolID > 0
}

func (c Config) Provider(id string) (Provider, App, bool) {
	app := c.Apps[id]
	if !c.Valid() || strings.TrimSpace(app.ClientID) == "" || strings.TrimSpace(app.ClientSecret) == "" {
		return Provider{}, App{}, false
	}
	p := Provider{ID: id}
	switch id {
	case "gdrive":
		p.AuthorizeURL = "https://accounts.google.com/o/oauth2/v2/auth"
		p.TokenURL = "https://oauth2.googleapis.com/token"
		p.Scope = "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email"
	case "onedrive", "onedrive-china":
		tenant, host, graph := app.Tenant, "login.microsoftonline.com", "https://graph.microsoft.com"
		if id == "onedrive-china" {
			host, graph = "login.chinacloudapi.cn", "https://microsoftgraph.chinacloudapi.cn"
		}
		if tenant == "" {
			tenant = "common"
			if id == "onedrive-china" {
				tenant = "organizations"
			}
		}
		if !tenantName.MatchString(tenant) {
			return Provider{}, App{}, false
		}
		base := "https://" + host + "/" + tenant + "/oauth2/v2.0/"
		p.AuthorizeURL, p.TokenURL = base+"authorize", base+"token"
		p.Scope = "offline_access " + graph + "/Files.ReadWrite.All"
	case "aliyun":
		p.AuthorizeURL = "https://openapi.alipan.com/oauth/authorize"
		p.TokenURL = "https://openapi.alipan.com/oauth/access_token"
		p.Scope = "user:base,file:all:read"
		p.QR = true
	case "115":
		p.AuthorizeURL = "https://passportapi.115.com/open/authorize"
		p.TokenURL = "https://passportapi.115.com/open/authCodeToToken"
		p.QR = true
	case "baidu":
		p.AuthorizeURL = "https://openapi.baidu.com/oauth/2.0/authorize"
		p.TokenURL = "https://openapi.baidu.com/oauth/2.0/token"
		p.Scope = "basic,netdisk"
	default:
		return Provider{}, App{}, false
	}
	return p, app, true
}

func RandomID() (string, error) {
	var raw [32]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw[:]), nil
}

func challenge(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func (p Provider) Authorize(app App, redirect, state, verifier string) string {
	values := url.Values{"client_id": {app.ClientID}, "redirect_uri": {redirect}, "response_type": {"code"}, "state": {state}}
	if p.Scope != "" {
		values.Set("scope", p.Scope)
	}
	switch p.ID {
	case "gdrive":
		values.Set("access_type", "offline")
		values.Set("prompt", "consent")
		fallthrough
	case "onedrive", "onedrive-china", "aliyun":
		values.Set("code_challenge", challenge(verifier))
		values.Set("code_challenge_method", "S256")
	}
	return p.AuthorizeURL + "?" + values.Encode()
}

type Token struct {
	Access    string    `json:"access_token"`
	Refresh   string    `json:"refresh_token"`
	ExpiresAt time.Time `json:"expires_at"`
}

type reply struct {
	Access  string          `json:"access_token"`
	Refresh string          `json:"refresh_token"`
	Expires json.RawMessage `json:"expires_in"`
	State   json.RawMessage `json:"state"`
	Code    json.RawMessage `json:"code"`
	Errno   int             `json:"errno"`
	Error   string          `json:"error"`
	Data    json.RawMessage `json:"data"`
}

func successful115(state json.RawMessage) bool {
	return string(state) == "true" || string(state) == "1"
}

type Client struct{ HTTP *http.Client }

func (client Client) request(ctx context.Context, method, target string, args url.Values, payload any, result any) error {
	var body io.Reader
	var typ string
	switch {
	case payload != nil:
		raw, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		body = bytes.NewReader(raw)
		typ = "application/json"
	case method == http.MethodGet && len(args) > 0:
		target += "?" + args.Encode()
	case len(args) > 0:
		body = strings.NewReader(args.Encode())
		typ = "application/x-www-form-urlencoded"
	}
	req, err := http.NewRequestWithContext(ctx, method, target, body)
	if err != nil {
		return err
	}
	if typ != "" {
		req.Header.Set("Content-Type", typ)
	}
	h := client.HTTP
	if h == nil {
		h = &http.Client{Timeout: 12 * time.Second, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}
	}
	res, err := h.Do(req)
	if err != nil {
		return errors.New("cloud provider did not respond")
	}
	defer res.Body.Close()
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(result); err != nil {
		return fmt.Errorf("invalid cloud provider response (HTTP %d)", res.StatusCode)
	}
	if res.StatusCode == 429 || res.StatusCode >= 500 {
		return fmt.Errorf("cloud provider temporarily unavailable (HTTP %d)", res.StatusCode)
	}
	return nil
}

func (client Client) token(ctx context.Context, p Provider, endpoint string, params url.Values, original string) (Token, error) {
	var result reply
	var payload any
	if p.ID == "aliyun" {
		obj := make(map[string]string, len(params))
		for k := range params {
			obj[k] = params.Get(k)
		}
		payload = obj
	}
	if err := client.request(ctx, http.MethodPost, endpoint, params, payload, &result); err != nil {
		return Token{}, err
	}
	if p.ID == "115" {
		if !successful115(result.State) {
			switch strings.Trim(string(result.Code), `"`) {
			case "40140116", "40140119", "40140120", "40140137":
				return Token{}, ErrReauthorize
			}
			return Token{}, errors.New("115 rejected the authorization")
		}
		if json.Unmarshal(result.Data, &result) != nil {
			return Token{}, errors.New("invalid 115 token response")
		}
	}
	if result.Error == "invalid_grant" || result.Error == "invalid_refresh_token" || result.Errno == 110 || result.Errno == 111 {
		return Token{}, ErrReauthorize
	}
	if result.Refresh == "" {
		result.Refresh = original
	}
	if result.Access == "" || result.Refresh == "" {
		return Token{}, errors.New("provider did not issue access and refresh credentials")
	}
	seconds, err := strconv.ParseInt(strings.Trim(string(result.Expires), `"`), 10, 64)
	if err != nil || seconds <= 0 || seconds > 31536000 {
		return Token{}, errors.New("invalid cloud token lifetime")
	}
	return Token{Access: result.Access, Refresh: result.Refresh, ExpiresAt: time.Now().Add(time.Duration(seconds) * time.Second)}, nil
}

func (client Client) Exchange(ctx context.Context, p Provider, app App, redirect, code, verifier string) (Token, error) {
	values := url.Values{"client_id": {app.ClientID}, "client_secret": {app.ClientSecret}, "code": {code}, "grant_type": {"authorization_code"}}
	if redirect != "" {
		values.Set("redirect_uri", redirect)
	}
	if p.ID == "aliyun" || p.ID == "gdrive" || strings.HasPrefix(p.ID, "onedrive") {
		values.Set("code_verifier", verifier)
	}
	return client.token(ctx, p, p.TokenURL, values, "")
}

func (client Client) Refresh(ctx context.Context, p Provider, app App, previous string) (Token, error) {
	values := url.Values{"client_id": {app.ClientID}, "client_secret": {app.ClientSecret}, "grant_type": {"refresh_token"}, "refresh_token": {previous}}
	endpoint := p.TokenURL
	if p.ID == "115" {
		endpoint = "https://passportapi.115.com/open/refreshToken"
		values = url.Values{"refresh_token": {previous}}
	}
	return client.token(ctx, p, endpoint, values, previous)
}
