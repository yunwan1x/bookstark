package controllers_test

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"bookstark/models"
)

const offlineTaskPush = offlineAPI + "tasks/push"
const offlineTaskPull = offlineAPI + "tasks/pull?member_id=1"

func (b offlineBrowser) taskPage(cursor int64, limit int) models.OfflineTaskPage {
	b.t.Helper()
	w := b.request(fmt.Sprintf("%s&after=%d&limit=%d", offlineTaskPull, cursor, limit), nil, 200)
	var response struct{ Data models.OfflineTaskPage }
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || response.Data.MemberID != 1 || response.Data.Tasks == nil || response.Data.Removed == nil {
		b.t.Fatalf("invalid task response: %s (%v)", w.Body, err)
	}
	return response.Data
}
func (b offlineBrowser) pushTask(op map[string]any) models.OfflineTaskAck {
	b.t.Helper()
	w := b.request(offlineTaskPush, op, 200, "1")
	var resp struct{ Data models.OfflineTaskAck }
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil || resp.Data.TaskID <= 0 || resp.Data.Version <= 0 || resp.Data.MemberID != 1 || resp.Data.OpID != op["op_id"] {
		b.t.Fatalf("invalid task receipt: %s (%v)", w.Body, err)
	}
	return resp.Data
}
func TestOfflineTasksSyncUpdatesAndReplay(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	op := map[string]any{"member_id": 1, "op_id": "new", "kind": "create", "content": "   报销   ", "due_date": "2028-02-29"}
	first := a.pushTask(op)
	if replay := a.pushTask(op); !replay.Replayed || replay.TaskID != first.TaskID || replay.Version != first.Version {
		t.Fatal(replay)
	}
	op["content"] = "different"
	if w := a.request(offlineTaskPush, op, 409); !strings.Contains(w.Body.String(), "op_id_reused") {
		t.Fatal(w.Body)
	}
	page := a.taskPage(0, 30)
	if len(page.Tasks) != 1 || page.Tasks[0].Content != "报销" || page.Tasks[0].DueDate != "2028-02-29" || page.Tasks[0].Version != first.Version || page.Tasks[0].Completed != nil {
		t.Fatal(page)
	}
	write := func(name, kind, field string, value any, version int64) models.OfflineTaskAck {
		t.Helper()
		return a.pushTask(map[string]any{"member_id": 1, "op_id": name, "kind": kind, "task_id": first.TaskID, "base_version": version, field: value})
	}
	content := write("rename", "content", "content", "新标题", first.Version)
	due := write("date", "due_date", "due_date", "2028-01-25", content.Version)
	done := write("done", "set_done", "done", true, due.Version)
	applied := a.taskPage(page.Cursor, 30)
	if len(applied.Tasks) != 1 || !applied.Tasks[0].Done || applied.Tasks[0].Completed == nil || applied.Tasks[0].Content != "新标题" || applied.Tasks[0].DueDate != "2028-01-25" || applied.Tasks[0].Version != done.Version {
		t.Fatal(applied)
	}
	if replay := write("done", "set_done", "done", true, due.Version); !replay.Replayed || replay.Version != done.Version {
		t.Fatal(replay)
	}
	if same := write("again", "set_done", "done", true, done.Version); same.Version != done.Version || same.Replayed {
		t.Fatal(same)
	}
	old := applied.Tasks[0].Completed
	if after := a.taskPage(0, 30).Tasks[0]; after.Completed == nil || !after.Completed.Equal(*old) {
		t.Fatal("duplicate completion changed time")
	}
	if next := a.taskPage(applied.Cursor, 30); next.Cursor != applied.Cursor || len(next.Tasks) != 0 {
		t.Fatal(next)
	}
	reset := write("reset", "set_done", "done", false, done.Version)
	if reset.Version <= done.Version {
		t.Fatal(reset)
	}
	if after := a.taskPage(applied.Cursor, 30).Tasks[0]; after.Done || after.Completed != nil {
		t.Fatal(after)
	}
}

func TestOfflineTasksExistingRoutesAndConflicts(t *testing.T) {
	app, apiToken := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	a.request("/api/tasks", map[string]any{"content": "one", "due_date": "2027-01-06"}, 200)
	a.request("/api/tasks", map[string]any{"content": "two", "due_date": "2027-01-08"}, 200)
	one := a.taskPage(0, 1)
	if !one.HasMore || len(one.Tasks) != 1 {
		t.Fatal(one)
	}
	original := one.Tasks[0]
	second := a.taskPage(one.Cursor, 1)
	if second.HasMore || len(second.Tasks) != 1 || second.Tasks[0].TaskID == original.TaskID {
		t.Fatal(second)
	}
	target := fmt.Sprintf("/api/tasks/%d", original.TaskID)
	online := func(method string, content string, parent int64) {
		t.Helper()
		w := adminAssetRequest(app, apiToken, method, target, map[string]any{"content": content, "due_date": "2027-01-06", "parent_id": parent})
		if w.Code != http.StatusOK {
			t.Fatal(w.Body)
		}
	}
	online(http.MethodPut, "modified online", 0)
	offline := map[string]any{"member_id": 1, "task_id": original.TaskID, "op_id": "date-1", "kind": "due_date", "due_date": "2027-02-08", "base_version": original.Version}
	w := a.request(offlineTaskPush, offline, 409)
	var conflict struct {
		Reason  string
		Current models.OfflineTask
	}
	if e := json.Unmarshal(w.Body.Bytes(), &conflict); e != nil || conflict.Reason != "version_conflict" || conflict.Current.Content != "modified online" || conflict.Current.Version <= original.Version {
		t.Fatal(w.Body, e)
	}
	offline["base_version"] = conflict.Current.Version
	offline["op_id"] = "date-2"
	updated := a.pushTask(offline)
	delta := a.taskPage(second.Cursor, 30)
	if len(delta.Tasks) != 1 || delta.Tasks[0].Content != "modified online" || delta.Tasks[0].DueDate != "2027-02-08" || delta.Tasks[0].Version != updated.Version {
		t.Fatal(delta)
	}
	// Moving an item into a hierarchy revokes offline access immediately.
	online(http.MethodPut, "now a child", second.Tasks[0].TaskID)
	page := a.taskPage(delta.Cursor, 30)
	if len(page.Removed) != 1 || page.Removed[0] != original.TaskID || len(page.Tasks) != 0 {
		t.Fatal(page)
	}
	offline["op_id"] = "stale"
	a.request(offlineTaskPush, offline, 404)
	online(http.MethodPut, "again top level", 0)
	restored := a.taskPage(page.Cursor, 30)
	if len(restored.Tasks) != 1 || restored.Tasks[0].Content != "again top level" {
		t.Fatal(restored)
	}
	online(http.MethodDelete, "", 0)
	page = a.taskPage(restored.Cursor, 30)
	if len(page.Removed) != 1 || page.Removed[0] != original.TaskID || len(page.Tasks) != 0 {
		t.Fatal(page)
	}
}

func TestOfflineTasksAccessValidationAndRollback(t *testing.T) {
	app, _ := initAssetControllerTest(t)
	a := testOfflineBrowser(t, app, 1)
	guest := offlineBrowser{t: t, app: app}
	guest.request(offlineTaskPull, nil, 401)
	op := map[string]any{"kind": "create", "content": "private", "due_date": "2027-01-01", "member_id": 1, "op_id": "pending"}
	guest.request(offlineTaskPush, op, 401)
	noCSRF := a
	noCSRF.csrf = ""
	noCSRF.request(offlineTaskPush, op, 403)
	a.request(offlineTaskPull+"&after=-2", nil, 422)
	a.request(offlineTaskPush, op, 403, "2")
	other := models.Member{Account: "other-task", Email: "task-b@example.invalid", Status: 1, Role: 1, CreateTime: time.Now()}
	if err := other.Insert(); err != nil {
		t.Fatal(err)
	}
	b := testOfflineBrowser(t, app, other.MemberID)
	b.request(offlineTaskPush, op, 403)
	b.request(offlineTaskPull, nil, 403)
	for _, task := range []*models.Task{{Content: "belongs to b", MemberID: other.MemberID}, {Content: "topic", MemberID: 1, TopicID: 9}, {Content: "child", MemberID: 1, ParentID: 10}} {
		if err := models.CreateTask(task); err != nil {
			t.Fatal(err)
		}
		a.request(offlineTaskPush, map[string]any{"member_id": 1, "op_id": "no-write", "kind": "set_done", "done": true, "task_id": task.TaskID, "base_version": 1}, 404)
	}
	for _, fields := range []map[string]any{
		{"due_date": "2027-02-29"}, {"due_date": ""}, {"content": "   "}, {"content": strings.Repeat("字", 1001)},
		{"parent_id": 4}, {"topic_id": 5}, {"kind": "delete"}, {"kind": "set_done", "base_version": 1, "task_id": 2},
	} {
		bad := map[string]any{}
		for k, v := range op {
			bad[k] = v
		}
		for k, v := range fields {
			bad[k] = v
		}
		a.request(offlineTaskPush, bad, 422)
	}
	if _, err := models.DB.Exec(`CREATE TRIGGER abort_task_ack BEFORE UPDATE ON md_offline_item_receipts
        WHEN NEW.entity='task' BEGIN SELECT RAISE(ROLLBACK,'simulated receipt failure'); END`); err != nil {
		t.Fatal(err)
	}
	a.request(offlineTaskPush, op, 503)
	if page := a.taskPage(0, 30); len(page.Tasks) != 0 || len(page.Removed) != 0 {
		t.Fatal(page)
	}
	if _, err := models.DB.Exec("DROP TRIGGER abort_task_ack"); err != nil {
		t.Fatal(err)
	}
	if ack := a.pushTask(op); ack.Replayed {
		t.Fatal("claimed receipt survived rollback")
	}
	if page := a.taskPage(0, 30); len(page.Tasks) != 1 || page.Tasks[0].Content != "private" {
		t.Fatal(page)
	}
}
