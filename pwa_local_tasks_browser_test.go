package main

import "testing"

func TestLocalTasksNetworkBrowser(t *testing.T) {
	runIsolatedBrowser(t, "pwa_local_tasks_network_test.cjs")
}
