package controllers

import (
	"net/http"

	"bookstark/i18n"
	"github.com/gin-gonic/gin"
)

// This public layout is intentionally independent of the request. Do not use
// commonData: it contains the authenticated member, CSRF, background and links.
// The same templates and page controllers run under the original navigation URL.
func offlineShellData(nav string) gin.H {
	const lang = "zh"
	return gin.H{
		"Lang": lang, "T": i18n.MakeT(lang), "JSBundle": i18n.TemplateBundle(lang),
		"Nav": nav, "OfflineShell": true, "Account": "个人", "MemberID": 0,
		"CSRFToken": "", "DefaultTheme": "light", "IsAdmin": false, "AIEnabled": false,
		"Page": 1, "PageSize": 20, "Total": 0,
	}
}

func OfflineNotesShell(c *gin.Context) {
	data := offlineShellData("notes")
	data["ActiveKnowledgeTab"] = "notes"
	data["CalYear"], data["CalMonth"] = 0, 0
	data["DailyCounts"], data["TaskDailyCounts"] = []int{}, []int{}
	data["NoteLabels"], data["ArticleLabels"] = []string{}, []string{}
	data["AIActionsNote"], data["AIActionsTask"] = "", ""
	data["BlogType"] = ""
	c.Header("Cache-Control", "public, max-age=0, must-revalidate")
	c.Header("X-BookStark-Shell", "notes-v1")
	c.HTML(http.StatusOK, "notes.html", data)
}
