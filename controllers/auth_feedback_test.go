package controllers_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"bookstark/models"
)

var authFixtureID atomic.Uint32

func TestAuthFeedbackLocale(t *testing.T) {
	// Limiters persist across repeated runs in the same process.
	id := authFixtureID.Add(1)
	addr := fmt.Sprintf("[2001:db8::186:%x]:1234", id)
	account := fmt.Sprintf("auth-fixture-%d", id)
	unknown := fmt.Sprintf("unknown-fixture-%d", id)
	router, _ := initAssetControllerTest(t)
	check := func(lang, path string, body map[string]string, status int, want string) {
		t.Helper()
		payload, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(payload))
		req.RemoteAddr = addr
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-CSRF-Token", "test-csrf")
		req.AddCookie(&http.Cookie{Name: "csrf_token", Value: "test-csrf"})
		if lang != "" {
			req.AddCookie(&http.Cookie{Name: "lang", Value: lang})
		}
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		var result map[string]any
		code := status
		if status == http.StatusOK {
			code = 0
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil || rec.Code != status ||
			len(result) != 2 || result["code"] != float64(code) || result["message"] != want {
			t.Errorf("POST %s (lang %q) expected HTTP %d and only code %d, message %q; got HTTP %d, code %v, message %q, fields %d",
				path, lang, status, code, want, rec.Code, result["code"], result["message"], len(result))
		}
	}
	settings := func(values map[string]string) {
		t.Helper()
		if err := models.BatchUpdateSettings(values); err != nil {
			t.Fatal(err)
		}
	}
	const login, register = "/api/login", "/api/register"
	const forgot, reset = "/api/password/forgot", "/api/password/reset"
	check("en", login, nil, 400, "Please enter account and password")
	for _, lang := range []string{"zh", "unsupported", ""} {
		check(lang, login, nil, 400, "请输入账号和密码")
	}
	check("en", forgot, nil, 503, "Password recovery is unavailable. Please contact an administrator.")
	check("unsupported", reset, nil, 503, "找回密码服务暂不可用，请联系管理员")

	settings(map[string]string{"invite_code_enabled": "1", "invite_code": "fixture"})
	reg := map[string]string{"account": account, "email": "auth-fixture@example.invalid", "password": "test-secret", "confirm_password": "test-secret"}
	check("en", register, reg, 400, "Please enter invite code")
	reg["invite_code"] = "wrong"
	check("en", register, reg, 400, "Invalid invite code")
	check("zh", register, reg, 400, "邀请码错误")
	reg["invite_code"] = "fixture"
	check("en", register, reg, 200, "Registration successful. You can now log in.")
	check("en", register, reg, 400, "Registration failed, account or email may already exist")
	settings(map[string]string{"invite_code_enabled": "0"})
	reg["account"], reg["email"] = "pending-fixture", "pending-fixture@example.invalid"
	check("en", register, reg, 200, "Registration successful. Please wait for administrator approval.")
	check("en", login, reg, 403, "Account pending approval")

	// Wrong passwords and missing accounts must remain indistinguishable.
	for _, loginAccount := range []string{account, unknown} {
		input := map[string]string{"account": loginAccount, "password": "wrong"}
		check("en", login, input, 401, "Invalid account or password")
		check("zh", login, input, 401, "账号或密码错误")
	}
	// Only the temporary SQLite outbox is used. No mail worker is started.
	settings(map[string]string{
		"mail_enabled": "1", "password_reset_enabled": "1",
		"smtp_host": "smtp.example.invalid", "mail_from_address": "notify@example.invalid",
		"mail_public_url": "https://books.example.invalid",
	})
	check("en", forgot, map[string]string{"identity": " "}, 400, "Enter a valid account or registered email address.")
	for _, identity := range []string{account, unknown} {
		input := map[string]string{"identity": identity}
		check("en", forgot, input, 200, "If the account exists, a reset email will be sent to its registered address.")
		check("zh", forgot, input, 200, "如果账号存在，重置密码邮件将发送到注册邮箱")
	}
	member, err := models.GetMemberByAccount(account)
	if err != nil {
		t.Fatal(err)
	}
	token, _, err := models.CreatePasswordResetToken(member.MemberID, "192.0.2.186", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	update := map[string]string{"token": token, "new_password": "changed-secret", "confirm_password": "changed-secret"}
	check("en", reset, update, 200, "Password reset. Log in with your new password.")
	check("en", reset, update, 400, "The reset link is invalid or has expired.")
	check("zh", reset, update, 400, "重置链接无效或已过期")
}
