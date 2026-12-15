package main

import (
	"bookstark/conf"
	"testing"
)

func TestPWALauncherBrowser(t *testing.T) {
	runIsolatedBrowser(t, "pwa_launcher_browser.cjs", func(t *testing.T) {
		conf.LoadAssetHashes(EmbedFS.StaticFS, "asset-hashes.json")
	})
}
