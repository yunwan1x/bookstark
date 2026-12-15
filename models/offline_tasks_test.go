package models

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
)

func TestOfflineTasksBootstrapAndParallelWrites(t *testing.T) {
	initAssetTestDB(t)
	for _, task := range []*Task{
		{MemberID: 1, Content: "existing", DueDate: "2027-01-01"},
		{MemberID: 1, Content: "topic", TopicID: 15},
		{MemberID: 1, Content: "child", ParentID: 1},
	} {
		if err := CreateTask(task); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := DB.Exec("DELETE FROM md_offline_task_changes"); err != nil {
		t.Fatal(err)
	}
	if err := initOfflineTasks(); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	page, err := PullOfflineTasks(ctx, 1, 0, 30)
	if err != nil || len(page.Tasks) != 1 || page.Tasks[0].Content != "existing" {
		t.Fatal(page, err)
	}
	if err := initOfflineTasks(); err != nil {
		t.Fatal(err)
	}
	empty, err := PullOfflineTasks(ctx, 1, page.Cursor, 30)
	if err != nil || empty.Cursor != page.Cursor || len(empty.Tasks) != 0 || len(empty.Removed) != 0 {
		t.Fatal(empty, err)
	}
	// Simulate a resumed app, background worker and several tabs.
	type result struct {
		ack *OfflineTaskAck
		err error
	}
	run := func(m OfflineTaskMutation, distinct bool) []result {
		var wg sync.WaitGroup
		results := make([]result, 8)
		start := make(chan struct{})
		for i := range results {
			wg.Add(1)
			go func(i int, op OfflineTaskMutation) {
				defer wg.Done()
				<-start
				if distinct {
					op.OpID = fmt.Sprintf("op-%d", i)
					title := fmt.Sprintf("content-%d", i)
					op.Content = &title
				}
				results[i].ack, results[i].err = PushOfflineTask(ctx, 1, op)
			}(i, m)
		}
		close(start)
		wg.Wait()
		return results
	}
	title, due := "created once", "2028-05-02"
	create := OfflineTaskMutation{MemberID: 1, Kind: "create", Content: &title, DueDate: &due, OpID: "lost-response"}
	acked := 0
	var saved OfflineTaskAck
	for _, result := range run(create, false) {
		if result.err != nil {
			t.Fatal(result.err)
		}
		if saved.TaskID != 0 && (saved.TaskID != result.ack.TaskID || saved.Version != result.ack.Version) {
			t.Fatal("inconsistent replay", saved, result.ack)
		}
		if !result.ack.Replayed {
			acked++
		}
		saved = *result.ack
	}
	if acked != 1 {
		t.Fatal("incorrect write count", acked)
	}
	write := OfflineTaskMutation{MemberID: 1, Kind: "content", TaskID: saved.TaskID, BaseVersion: saved.Version}
	winners, conflicts := 0, 0
	for _, result := range run(write, true) {
		var conflict *OfflineTaskConflict
		switch {
		case result.err == nil:
			winners++
		case errors.As(result.err, &conflict) && conflict.Current.TaskID == saved.TaskID && conflict.Current.Version > saved.Version:
			conflicts++
		default:
			t.Fatal(result.err)
		}
	}
	if winners != 1 || conflicts != 7 {
		t.Fatal("wrong race outcome", winners, conflicts)
	}
	delta, err := PullOfflineTasks(ctx, 1, page.Cursor, 30)
	if err != nil || len(delta.Tasks) != 1 || delta.Tasks[0].TaskID != saved.TaskID || delta.Tasks[0].DueDate != due || delta.Tasks[0].Version <= saved.Version {
		t.Fatal(delta, err)
	}
	// Repeating the older creation ACK must not reapply the original content.
	again, err := PushOfflineTask(ctx, 1, create)
	if err != nil || !again.Replayed || again.Version != saved.Version {
		t.Fatal(again, err)
	}
	task, err := GetTaskByID(saved.TaskID)
	if err != nil || task.Content != delta.Tasks[0].Content {
		t.Fatal(task, err)
	}
}
