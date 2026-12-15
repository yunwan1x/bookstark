package main

import (
	"bookstark/models"
	"testing"
	"time"
)

func TestLocalBookmarksNetworkBrowser(t *testing.T) {
	runIsolatedBrowser(t, "pwa_local_bookmarks_network_test.cjs", func(t *testing.T) {
		m := &models.Member{
			Account: "bookstark-fixture-b", Email: "other-offline@example.invalid",
			Password: "disposable-offline-b-only", Status: 1, Role: 1, CreateTime: time.Now(),
		}
		if err := m.Insert(); err != nil {
			t.Fatal(err)
		}
	})
}
