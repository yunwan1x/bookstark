package middleware

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

// Set before AuthRequired and CSRF, including when either rejects the request.
func OfflineHeaders(c *gin.Context) {
	if strings.HasPrefix(c.Request.URL.Path, "/api/offline/v1/") {
		c.Header("Cache-Control", "private, no-store")
		c.Writer.Header().Add("Vary", "Cookie")
		c.Writer.Header().Del("Access-Control-Allow-Origin")
	}
	c.Next()
}

// This optional precondition never authenticates a request. When another tab
// switches accounts between the replay check and the write, refuse the write.
func CheckOfflineOwner(c *gin.Context) {
	if expected := c.Request.Header.Values("X-BookStark-Offline-Member"); len(expected) > 0 &&
		(len(expected) != 1 || expected[0] != strconv.FormatInt(GetMemberID(c), 10)) {
		c.Header("Cache-Control", "private, no-store")
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"code": 403, "reason": "member_mismatch", "message": "当前账号已切换，请登录原账号同步"})
		return
	}
	c.Next()
}

// The PWA uses only the normal authenticated browser session, never API tokens.
func OfflineCookieOnly(c *gin.Context) {
	_, jwt := c.Get("claims")
	token, _ := c.Cookie("token")
	if !jwt || token == "" || c.GetHeader("Authorization") != "" {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"code": 401, "message": "请登录后同步"})
		return
	}
	c.Next()
}
