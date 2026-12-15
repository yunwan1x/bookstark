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

func PullOfflineBookmarks(c *gin.Context) {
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
	page, err := models.PullOfflineBookmarks(c.Request.Context(), middleware.GetMemberID(c), after, limit)
	if err != nil {
		offlineError(c, http.StatusServiceUnavailable, "temporary_error", "暂时无法读取书签，请稍后重试")
		return
	}
	apiSuccess(c, page)
}

func PushOfflineBookmark(c *gin.Context) {
	dec := json.NewDecoder(http.MaxBytesReader(c.Writer, c.Request.Body, 32<<10))
	dec.DisallowUnknownFields()
	var op models.OfflineBookmarkMutation
	if c.ContentType() != "application/json" || dec.Decode(&op) != nil || dec.Decode(&struct{}{}) != io.EOF {
		offlineError(c, http.StatusUnprocessableEntity, "invalid_bookmark", "离线书签格式错误")
		return
	}
	if !offlineOwnerMatches(c, op.MemberID) {
		return
	}
	ack, err := models.PushOfflineBookmark(c.Request.Context(), middleware.GetMemberID(c), op)
	var conflict *models.OfflineBookmarkConflict
	switch {
	case err == nil:
		apiSuccess(c, ack)
	case errors.Is(err, models.ErrOfflineInvalid):
		offlineError(c, http.StatusUnprocessableEntity, "invalid_bookmark", "书签地址、内容或版本参数不正确")
	case errors.As(err, &conflict):
		c.JSON(http.StatusConflict, gin.H{"code": http.StatusConflict, "reason": "version_conflict", "message": "其他设备已更新此书签，请核对修改", "current": conflict.Current})
	case errors.Is(err, models.ErrBookmarkDuplicateURL):
		offlineError(c, http.StatusConflict, "duplicate_url", "此链接已有书签，请保留本地修改并核对")
	case errors.Is(err, models.ErrOfflineOpID):
		offlineError(c, http.StatusConflict, "op_id_reused", "操作标识已用于另一项修改")
	case errors.Is(err, models.ErrOfflineMissing):
		offlineError(c, http.StatusNotFound, "not_available", "此书签不能离线修改，请保留本地内容")
	default:
		offlineError(c, http.StatusServiceUnavailable, "temporary_error", "暂时无法同步，请稍后重试")
	}
}
