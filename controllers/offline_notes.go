package controllers

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"bookstark/middleware"
	"bookstark/models"
)

func OfflineSession(c *gin.Context) {
	apiSuccess(c, gin.H{"member_id": middleware.GetMemberID(c)})
}

func offlineError(c *gin.Context, status int, reason, message string) {
	c.JSON(status, gin.H{"code": status, "message": message, "reason": reason})
}

func offlineOwnerMatches(c *gin.Context, expected int64) bool {
	if expected <= 0 || expected != middleware.GetMemberID(c) {
		offlineError(c, http.StatusForbidden, "member_mismatch", "请登录原账号同步")
		return false
	}
	return true
}

func PullOfflineNotes(c *gin.Context) {
	expected, _ := strconv.ParseInt(c.Query("member_id"), 10, 64)
	if !offlineOwnerMatches(c, expected) {
		return
	}
	after, afterErr := strconv.ParseInt(c.DefaultQuery("after", "0"), 10, 64)
	limit, limitErr := strconv.Atoi(c.DefaultQuery("limit", "30"))
	if afterErr != nil || after < 0 || limitErr != nil || limit < 1 || limit > 100 {
		offlineError(c, http.StatusUnprocessableEntity, "invalid_page", "分页参数错误")
		return
	}
	page, err := models.PullOfflineNotes(c.Request.Context(), middleware.GetMemberID(c), after, limit)
	if err != nil {
		offlineError(c, http.StatusServiceUnavailable, "temporary_error", "暂时无法读取笔记，请稍后重试")
		return
	}
	apiSuccess(c, page)
}

func PushOfflineNote(c *gin.Context) {
	// A note is limited to 500 KB; JSON escaping can expand each byte sixfold.
	dec := json.NewDecoder(http.MaxBytesReader(c.Writer, c.Request.Body, 3<<20))
	dec.DisallowUnknownFields()
	var op models.OfflineNoteMutation
	if c.ContentType() != "application/json" || dec.Decode(&op) != nil || dec.Decode(&struct{}{}) != io.EOF {
		offlineError(c, http.StatusUnprocessableEntity, "invalid_note", "离线笔记格式错误")
		return
	}
	if !offlineOwnerMatches(c, op.MemberID) {
		return
	}
	ack, err := models.PushOfflineNote(c.Request.Context(), middleware.GetMemberID(c), op)
	var conflict *models.OfflineNoteConflict
	switch {
	case err == nil:
		apiSuccess(c, ack)
	case errors.Is(err, models.ErrOfflineInvalid):
		offlineError(c, http.StatusUnprocessableEntity, "invalid_note", "笔记内容或版本参数不正确")
	case errors.As(err, &conflict):
		c.JSON(http.StatusConflict, gin.H{"code": http.StatusConflict, "reason": "version_conflict",
			"message": "笔记已在其他设备修改，请合并或保留两个版本", "current": conflict.Current})
	case errors.Is(err, models.ErrOfflineOpID):
		offlineError(c, http.StatusConflict, "op_id_reused", "操作标识已用于另一项修改")
	case errors.Is(err, models.ErrOfflineMissing):
		offlineError(c, http.StatusNotFound, "not_available", "该笔记已不适用离线同步，请保留本地修改")
	default:
		offlineError(c, http.StatusServiceUnavailable, "temporary_error", "暂时无法同步，请稍后重试")
	}
}
