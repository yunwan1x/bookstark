package controllers

import (
	"net/http"
	"time"

	"bookstark/models"
	"github.com/gin-gonic/gin"
)

// WorldVisitSummary uses the same site-wide counts as the public plaza. The
// seven water jets show page views for the seven calendar days ending today.
func WorldVisitSummary(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	now := time.Now()
	s, err := models.GetPublicVisitSummary(now)
	if err != nil {
		apiError(c, http.StatusInternalServerError, "访问统计暂不可用")
		return
	}
	apiSuccess(c, gin.H{
		"today":          now.Format(time.DateOnly),
		"today_views":    s.TodayViews,
		"today_visitors": s.TodayVisitors,
		"total_views":    s.TotalViews,
		"total_visitors": s.TotalVisitors,
		"daily_views":    s.DailyViews,
	})
}
