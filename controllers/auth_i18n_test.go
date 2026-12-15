package controllers_test

import (
	"encoding/json"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"testing"

	"bookstark/i18n"
	"bookstark/models"
)

func TestAuthI18nSmallBundle(t *testing.T) {
	router, _ := initAssetControllerTest(t)
	if err := models.BatchUpdateSettings(map[string]string{
		"mail_enabled": "1", "password_reset_enabled": "1", "smtp_host": "smtp.example.test",
		"mail_from_address": "test@example.test", "mail_public_url": "https://books.example.test",
	}); err != nil {
		t.Fatal(err)
	}
	get := func(path, lang string) string {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.AddCookie(&http.Cookie{Name: "lang", Value: lang})
		res := httptest.NewRecorder()
		router.ServeHTTP(res, req)
		if res.Code != http.StatusOK {
			t.Fatalf("%s (%s): HTTP %d", path, lang, res.Code)
		}
		return res.Body.String()
	}
	inline := regexp.MustCompile(`window\.__I18N_MESSAGES\s*=\s*([^\n]+);`)
	scripts := regexp.MustCompile(`<script[^>]*\bsrc="/(static/js/[\w./-]+\.js)\b`)
	literal := regexp.MustCompile(`\b__\(\s*['"]([^'"]+)['"]\s*\)`)
	for _, lang := range []string{"zh", "en", "unsupported"} {
		full := i18n.JSBundle(lang)
		var api map[string]string
		if err := json.Unmarshal([]byte(get("/api/lang/bundle?lang="+lang, lang)), &api); err != nil || !maps.Equal(api, full) {
			t.Fatalf("full language API changed for %s: %v", lang, err)
		}
		for _, path := range []string{"/login", "/register", "/forgot-password", "/reset-password"} {
			body := get(path, lang)
			match := inline.FindStringSubmatch(body)
			if match == nil || len(match[1]) > 8*1024 {
				t.Fatalf("%s (%s): missing inline dictionary or exceeded 8 KiB", path, lang)
			}
			var messages map[string]string
			if err := json.Unmarshal([]byte(match[1]), &messages); err != nil {
				t.Fatal(err)
			}
			// Include native-compat and any newly added script, not just inline calls.
			for _, script := range scripts.FindAllStringSubmatch(body, -1) {
				data, err := os.ReadFile(script[1])
				if err != nil {
					t.Fatal(err)
				}
				body += "\n" + string(data)
			}
			calls := literal.FindAllStringSubmatch(body, -1)
			if len(calls) == 0 {
				t.Fatalf("%s: no translation calls checked", path)
			}
			for _, call := range calls {
				if key := call[1]; messages[key] == "" || messages[key] != full[key] {
					t.Errorf("%s (%s): missing or wrong translation for %q", path, lang, key)
				}
			}
		}
	}
}
