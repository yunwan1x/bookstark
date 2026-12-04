package cloudauth

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
)

type fixtureHTTP func(*http.Request) (*http.Response, error)

func (f fixtureHTTP) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestCloudQRFormats(t *testing.T) {
	const verifier = "A-fictional-PKCE-verifier-for-test-only-123456"
	app := App{ClientID: "fixture", ClientSecret: "fixture-secret"}
	steps := []struct{ host, route, body, result string }{
		{"passportapi.115.com", "/open/authDeviceCode", "code_challenge=qfYIHF%2F3GRAyb3kkQWH1n2KK1d87I0klpP%2Bb08MBU2c%3D&code_challenge_method=sha256", `{"state":true,"data":{"uid":"fixture","time":45,"sign":"tag","qrcode":"115://fixture"}}`},
		{"qrcodeapi.115.com", "/get/status/", "", "{\"state\":1,\"data\":{\"status\":1}}"},
		{"qrcodeapi.115.com", "/get/status/", "", "{\"state\":1,\"data\":{\"status\":2}}"},
		{"passportapi.115.com", "/open/deviceCodeToToken", "code_verifier=" + verifier, `{"state":true,"data":{"access_token":"115-access","refresh_token":"115-refresh","expires_in":7200}}`},
		{"openapi.alipan.com", "/oauth/authorize/qrcode", `"code_challenge_method":"S256"`, `{"qrCodeUrl":"https://openapi.alipan.com/fixture","sid":"fixture"}`},
		{"openapi.alipan.com", "/fixture", "", "\x89PNG\r\n\x1a\nfixture"},
		{"openapi.alipan.com", "/oauth/qrcode/fixture/status", "", `{"status":"QRCodeExpired"}`},
	}
	client := Client{HTTP: &http.Client{Transport: fixtureHTTP(func(r *http.Request) (*http.Response, error) {
		if len(steps) == 0 {
			t.Fatalf("unexpected request %s", r.URL.Path)
		}
		step := steps[0]
		steps = steps[1:]
		if r.URL.Host != step.host || r.URL.Path != step.route {
			t.Fatalf("unexpected endpoint %s %s", r.URL.Host, r.URL.Path)
		}
		if step.body != "" {
			raw, err := io.ReadAll(r.Body)
			if err != nil || !strings.Contains(string(raw), step.body) {
				t.Fatalf("request form does not contain %q", step.body)
			}
		}
		if step.host == "qrcodeapi.115.com" && r.URL.Query().Get("time") != "45" {
			t.Fatal("incorrect 115 timestamp")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(step.result)), Header: make(http.Header)}, nil
	})}}
	ctx := t.Context()
	disk := Provider{ID: "115", QR: true}
	q, err := client.StartQR(ctx, disk, app, verifier)
	if err != nil || q.Content != "115://fixture" {
		t.Fatalf("start qr 115: %v", err)
	}
	status, _, err := client.PollQR(ctx, disk, app, q, verifier)
	if err != nil || status != "scanned" {
		t.Fatalf("scanned 115: %v %s", err, status)
	}
	status, token, err := client.PollQR(ctx, disk, app, q, verifier)
	if err != nil || status != "authorized" || token.Refresh != "115-refresh" {
		t.Fatalf("authorized 115: %v %s", err, status)
	}
	ali := Provider{ID: "aliyun", QR: true, Scope: "user:base,file:all:read"}
	q, err = client.StartQR(ctx, ali, app, verifier)
	if err != nil || !strings.HasPrefix(q.Image, "data:image/png;base64,") {
		t.Fatalf("start alipan: %v", err)
	}
	status, _, err = client.PollQR(ctx, ali, app, q, verifier)
	if err != nil || status != "expired" {
		t.Fatalf("expired alipan: %v %s", err, status)
	}
	if len(steps) != 0 {
		t.Fatal("not all test requests executed")
	}
}

func TestCloudDirectoryAdapters(t *testing.T) {
	client := Client{HTTP: &http.Client{Transport: fixtureHTTP(func(r *http.Request) (*http.Response, error) {
		target := r.URL.Host + r.URL.Path
		body := ""
		switch target {
		case "openapi.alipan.com/adrive/v1.0/user/getDriveInfo":
			body = `{"default_drive_id":"fixture"}`
		case "openapi.alipan.com/adrive/v1.0/openFile/list":
			body = `{"items":[{"file_id":"file-id","size":91,"type":"file","name":"样例.txt"}],"next_marker":""}`
		case "pan.baidu.com/rest/2.0/xpan/file":
			if r.URL.Query().Get("dir") != "/" || r.URL.Query().Get("access_token") != "fixture-access" {
				t.Fatal("invalid Baidu list query")
			}
			body = `{"errno":0,"list":[{"fs_id":123456789012345678,"size":91,"server_filename":"样例.txt","isdir":0}]}`
		case "proapi.115.com/open/ufile/files":
			if r.URL.Query().Get("cid") != "0" {
				t.Fatal("invalid 115 home id")
			}
			body = `{"state":true,"count":1,"data":[{"fc":1,"fid":"1234","fn":"样例.txt","fs":"91","upt":1700000000,"pc":"pick"}]}`
		case "proapi.115.com/open/ufile/downurl":
			if err := r.ParseForm(); err != nil || r.Form.Get("pick_code") != "pick" {
				t.Fatal("115 download request missing pick code")
			}
			body = `{"state":true,"data":{"1234":{"url":{"url":"https://download.115.com/file"}}}}`
		default:
			return nil, fmt.Errorf("unexpected endpoint %s", target)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
	})}}
	for _, id := range []string{"115", "aliyun", "baidu"} {
		files, err := client.List(context.Background(), id, "fixture-access", "/")
		if err != nil || len(files) != 1 || files[0].Path != "/样例.txt" || files[0].Directory || files[0].Size != 91 {
			t.Fatalf("list %s: %v %v", id, files, err)
		}
	}
	download, err := client.Download(t.Context(), "115", "fixture-access", "/样例.txt")
	if err != nil || download.URL != "https://download.115.com/file" {
		t.Fatalf("115 download: %v %v", download, err)
	}
}
