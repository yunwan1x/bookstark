package controllers

import (
	"bookstark/models"
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

func syncResponse(c *gin.Context, v any, e error) {
	switch {
	case e == nil:
		c.JSON(200, v)
	case errors.Is(e, models.ErrRecordInput), errors.Is(e, models.ErrInvalidImage):
		c.JSON(400, gin.H{"error": "invalid_record"})
	case errors.Is(e, models.ErrRecordConflict):
		c.JSON(409, gin.H{"error": "record_conflict"})
	default:
		toolAPIError(c, e)
	}
}
func NoteSyncConfig(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	member, id, ok := installIdentity(c)
	if !ok {
		return
	}
	var q models.NoteConfig
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 16<<10)
	if c.ShouldBindJSON(&q) != nil {
		c.Status(400)
		return
	}
	result, e := models.ConfigureNotes(member, id, q)
	syncResponse(c, result, e)
}

// Deliberately independent of cookies and full-account API tokens.
func NoteExchange(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	token, ok := strings.CutPrefix(c.GetHeader("Authorization"), "Bearer ")
	if !ok {
		c.Status(401)
		return
	}
	a, e := models.NoteAccessFor(token)
	if e != nil {
		c.Status(401)
		return
	}
	ctx := c.Request.Context()
	key := c.Param("digest")
	switch c.Request.Method {
	case http.MethodGet:
		linked, err := a.HasImage(key, true)
		if err != nil || !linked {
			c.Status(404)
			return
		}
		data, err := models.ReadToolImage(ctx, a.Owner, a.Tool, a.Revision, a.Instance, key, false)
		if err != nil {
			toolAPIError(c, err)
			return
		}
		c.Data(200, "application/octet-stream", data)
	case http.MethodPut:
		err := models.PutToolImage(ctx, a.Owner, a.Tool, a.Revision, a.Instance, key, c.Request.Body)
		syncResponse(c, gin.H{"ok": true}, err)
	default:
		var q models.NoteExchange
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 16<<20)
		if c.ShouldBindJSON(&q) != nil {
			c.Status(400)
			return
		}
		result, err := a.Exchange(ctx, q)
		syncResponse(c, result, err)
	}
}
