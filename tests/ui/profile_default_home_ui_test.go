package ui

import (
	"os"
	"strings"
	"testing"
)

func TestProfileDefaultHomeSettingUI(t *testing.T) {
	tpl, err := os.ReadFile("templates/profile.html")
	if err != nil {
		t.Fatalf("ReadFile(profile.html) error = %v", err)
	}
	text := string(tpl)

	for _, required := range []string{
		`id="default-home"`,
		`profile.field.default_home`,
		`<option value="notes"`,
		`<option value="tasks"`,
		`<option value="articles"`,
		`<option value="books"`,
		`<option value="bookmarks"`,
		`<option value="shares"`,
		`<option value="search"`,
		`default_home:document.getElementById('default-home').value`,
	} {
		if !strings.Contains(text, required) {
			t.Fatalf("profile default home UI missing %q", required)
		}
	}
	if strings.Contains(text, `<option value="nav"`) {
		t.Fatal("profile offers retired website navigation as default home")
	}
}
