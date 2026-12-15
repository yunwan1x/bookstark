package main

import "testing"

// Exercises the real embedded app and temporary SQLite behind an opt-in, loopback-only
// fault injection proxy. Run using BOOKSTARK_BROWSER_TEST=1.
func TestLocalFirstNetworkBrowser(t *testing.T) {
	t.Setenv("BOOKSTARK_TEST_ACCOUNT", "admin")
	runIsolatedBrowser(t, "pwa_local_first_network_test.cjs")
}
