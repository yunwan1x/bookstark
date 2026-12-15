package controllers

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Reuse only the public layout. The authenticated summary, recent visits and
// HTML never enter Cache Storage. Member selection is not a URL parameter.
func OfflineHomeShell(c *gin.Context) {
	c.Header("Cache-Control", "public, max-age=0, must-revalidate")
	c.Header("X-BookStark-Shell", "home-v1")
	c.HTML(http.StatusOK, "home.html", offlineShellData("home"))
}
