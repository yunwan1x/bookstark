package cloudauth

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var qrSessionID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,256}$`)

type QR struct {
	Content string `json:"content,omitempty"`
	Image   string `json:"image,omitempty"`
	id      string
	time    string
	sign    string
}

func (client Client) StartQR(ctx context.Context, p Provider, app App, verifier string) (QR, error) {
	switch p.ID {
	case "115":
		var result reply
		sum := sha256.Sum256([]byte(verifier))
		args := url.Values{"client_id": {app.ClientID}, "code_challenge": {base64.StdEncoding.EncodeToString(sum[:])}, "code_challenge_method": {"sha256"}}
		if err := client.request(ctx, http.MethodPost, "https://passportapi.115.com/open/authDeviceCode", args, nil, &result); err != nil {
			return QR{}, err
		}
		var data struct {
			UID     string          `json:"uid"`
			Time    json.RawMessage `json:"time"`
			Sign    string          `json:"sign"`
			Content string          `json:"qrcode"`
		}
		if !successful115(result.State) || json.Unmarshal(result.Data, &data) != nil || !qrSessionID.MatchString(data.UID) ||
			data.Sign == "" || len(data.Content) == 0 || len(data.Content) > 1024 {
			return QR{}, errors.New("115 did not issue a QR code")
		}
		stamp := strings.Trim(string(data.Time), `"`)
		if _, err := strconv.ParseInt(stamp, 10, 64); err != nil {
			return QR{}, errors.New("invalid 115 QR timestamp")
		}
		return QR{Content: data.Content, id: data.UID, time: stamp, sign: data.Sign}, nil
	case "aliyun":
		var result struct {
			SID   string `json:"sid"`
			Image string `json:"qrCodeUrl"`
		}
		body := map[string]any{"client_id": app.ClientID, "scopes": strings.Split(p.Scope, ","), "code_challenge": challenge(verifier), "code_challenge_method": "S256"}
		if err := client.request(ctx, http.MethodPost, "https://openapi.alipan.com/oauth/authorize/qrcode", nil, body, &result); err != nil {
			return QR{}, err
		}
		if !qrSessionID.MatchString(result.SID) {
			return QR{}, errors.New("Alipan did not issue a QR code")
		}
		image, err := client.alipanQRImage(ctx, result.Image)
		return QR{Image: image, id: result.SID}, err
	}
	return QR{}, errors.New("cloud provider does not support QR authorization")
}

// Deliver only the image bytes so the tool can display the code inside its network sandbox.
func (client Client) alipanQRImage(ctx context.Context, imageURL string) (string, error) {
	const maxSize = 256 << 10
	invalid := errors.New("Alipan did not provide a valid QR image")
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, imageURL, nil)
	if err != nil || !validDownloadURL("aliyun", req.URL) {
		return "", invalid
	}
	httpClient := http.Client{Timeout: 8 * time.Second}
	if client.HTTP != nil {
		httpClient.Transport = client.HTTP.Transport
	}
	httpClient.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) > 2 || !validDownloadURL("aliyun", req.URL) {
			return http.ErrUseLastResponse
		}
		return nil
	}
	response, err := httpClient.Do(req)
	if err != nil {
		return "", invalid
	}
	defer response.Body.Close()
	data, err := io.ReadAll(io.LimitReader(response.Body, maxSize+1))
	kind := http.DetectContentType(data)
	if err != nil || response.StatusCode != http.StatusOK || len(data) > maxSize ||
		(kind != "image/png" && kind != "image/jpeg" && kind != "image/gif" && kind != "image/webp") {
		return "", invalid
	}
	return "data:" + kind + ";base64," + base64.StdEncoding.EncodeToString(data), nil
}

func (client Client) PollQR(ctx context.Context, p Provider, app App, qr QR, verifier string) (string, Token, error) {
	if p.ID == "115" {
		var result reply
		args := url.Values{"uid": {qr.id}, "time": {qr.time}, "sign": {qr.sign}}
		if err := client.request(ctx, http.MethodGet, "https://qrcodeapi.115.com/get/status/", args, nil, &result); err != nil {
			return "", Token{}, err
		}
		if !successful115(result.State) {
			return "expired", Token{}, nil
		}
		var data struct {
			Status int `json:"status"`
		}
		_ = json.Unmarshal(result.Data, &data)
		switch data.Status {
		case 2:
			token, err := client.token(ctx, p, "https://passportapi.115.com/open/deviceCodeToToken",
				url.Values{"uid": {qr.id}, "code_verifier": {verifier}}, "")
			return "authorized", token, err
		case 1:
			return "scanned", Token{}, nil
		case -1:
			return "expired", Token{}, nil
		case -2:
			return "cancelled", Token{}, nil
		default:
			return "waiting", Token{}, nil
		}
	}
	var result struct {
		Status string `json:"status"`
		Code   string `json:"authCode"`
	}
	endpoint := "https://openapi.alipan.com/oauth/qrcode/" + url.PathEscape(qr.id) + "/status"
	if err := client.request(ctx, http.MethodGet, endpoint, nil, nil, &result); err != nil {
		return "", Token{}, err
	}
	switch result.Status {
	case "LoginSuccess":
		if result.Code == "" {
			return "", Token{}, errors.New("Alipan did not return the authorization code")
		}
		token, err := client.Exchange(ctx, p, app, "", result.Code, verifier)
		return "authorized", token, err
	case "ScanSuccess":
		return "scanned", Token{}, nil
	case "QRCodeExpired":
		return "expired", Token{}, nil
	case "WaitLogin":
		return "waiting", Token{}, nil
	default:
		return "", Token{}, errors.New("unrecognized Alipan QR status")
	}
}
