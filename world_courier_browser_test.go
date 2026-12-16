package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"bookstark/models"
)

// Only the OpenAI-compatible endpoint is a fixture. The actual HTTP server,
// tool calls, confirmation receipts and account data all use an isolated DB.
func TestWorldCourierBrowser(t *testing.T) {
	runIsolatedBrowser(t, "world_courier_browser_test.cjs", setupRoomStorage, func(t *testing.T) {
		for _, b := range []models.Blog{
			{MemberID: 1, BlogType: "note", BlogIdentify: "harbour", BlogTitle: "沙坡尾散步笔记", BlogContent: "厦门的落日，从避风坞看。"},
			{MemberID: 1, BlogType: "article", BlogIdentify: "bicycle", BlogTitle: "环岛路骑行", BlogContent: "厦门清晨，沿着海边骑车。"},
			{MemberID: 1, BlogType: "note", BlogIdentify: "locked", BlogTitle: "厦门加密日记", BlogContent: "不参与搜索", Password: "locked-fixture"},
		} {
			if err := b.Insert(); err != nil {
				t.Fatal(err)
			}
		}
		provider := httptest.NewServer(courierProvider(t))
		t.Cleanup(provider.Close)
		if err := models.BatchUpdateSettings(map[string]string{
			"ai_enabled": "1", "ai_provider": "openai", "ai_base_url": provider.URL,
			"ai_api_key": "local-test", "ai_model": "courier",
		}); err != nil {
			t.Fatal(err)
		}
	})
}

func courierProvider(t *testing.T) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Stream   bool
			Messages []struct {
				Role, Content string
				ToolID        string `json:"tool_call_id"`
			}
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !req.Stream || len(req.Messages) < 2 {
			t.Error("expected a streaming assistant request")
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		chunk := func(delta any, finish string) {
			data, _ := json.Marshal(map[string]any{"choices": []any{map[string]any{
				"index": 0, "delta": delta, "finish_reason": finish,
			}}})
			fmt.Fprintf(w, "data: %s\n\n", data)
			w.(http.Flusher).Flush()
		}
		write := func(content string) { chunk(map[string]string{"content": content}, "") }
		finish := "stop"
		call := func(name, args string) {
			finish = "tool_calls"
			chunk(map[string]any{"tool_calls": []any{map[string]any{
				"index": 0, "id": name, "type": "function", "function": map[string]string{"name": name, "arguments": args},
			}}}, "")
		}
		last := req.Messages[len(req.Messages)-1]
		switch {
		case last.ToolID == "search":
			if !strings.Contains(last.Content, "避风坞") || !strings.Contains(last.Content, "海边骑车") || strings.Contains(last.Content, "加密日记") {
				t.Error("search must return both available sources and exclude protected material")
			}
			write("## 厦门两日慢游\n\n### 周六 · 沙坡尾\n沿着老街散步，傍晚看落日。")
			write("\n\n### 周日 · 环岛路\n早起骑车，去海边吹吹风。")
		case last.Role == "tool":
			write("已拟好草稿，请核对后确认。")
		case last.Content == "周末去厦门，怎么安排？":
			call("search", `{"query":"厦门","kind":""}`)
		case last.Content == "哪里看落日？":
			if len(req.Messages) < 4 || !strings.Contains(req.Messages[len(req.Messages)-2].Content, "厦门两日慢游") {
				t.Error("missing previous assistant turn")
			}
			write("在 **沙坡尾避风坞** 看落日。")
		case last.Content == "先等一下":
			write("仍在等待")
			select {
			case <-r.Context().Done():
			case <-time.After(20 * time.Second):
				t.Error("stop did not cancel the upstream request")
			}
			return
		case last.Content == "模拟中断":
			write("未完成的片段")
			return // Closing without a finish reason is a provider failure.
		case strings.Contains(last.Content, "待办"):
			call("draft_task", `{"content":"周日去环岛路骑行","due_date":"2030-05-05"}`)
		case strings.Contains(last.Content, "笔记"):
			call("draft_note", `{"title":"湖畔旅行备忘","content":"早起出发，记得带水和防晒霜。"}`)
		default:
			t.Error("unexpected courier prompt")
			http.Error(w, "unexpected prompt", http.StatusBadRequest)
			return
		}
		chunk(map[string]any{}, finish)
		fmt.Fprint(w, "data: [DONE]\n\n")
	})
}
