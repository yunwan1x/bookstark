package main

import (
	"bookstark/conf"
	"testing"
)

func TestPWASameScreenNetworkBrowser(t *testing.T) {
	runIsolatedBrowser(t, "pwa_same_screen_network_test.cjs", func(t *testing.T) {
		conf.LoadAssetHashes(EmbedFS.StaticFS, "asset-hashes.json")
	})
}
