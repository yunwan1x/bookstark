package main

import (
	"strings"
	"testing"
)

func TestScanJournalOnlyMatchesSuccessfulRootPasswordLogins(t *testing.T) {
	logs := `{"__CURSOR":"1","__REALTIME_TIMESTAMP":"1795950001000000","MESSAGE":"Failed password for root from 192.0.2.1 port 51000 ssh2"}
{"__CURSOR":"2","__REALTIME_TIMESTAMP":"1795950002000000","MESSAGE":"Accepted publickey for root from 192.0.2.2 port 51001 ssh2"}
{"__CURSOR":"3","__REALTIME_TIMESTAMP":"1795950003000000","MESSAGE":"Accepted password for jane from 192.0.2.3 port 51002 ssh2"}
{"__CURSOR":"4","__REALTIME_TIMESTAMP":"1795950004000000","MESSAGE":[255, 253]}
{"__CURSOR":"5","__REALTIME_TIMESTAMP":"1795950005000000","MESSAGE":"Accepted password for root from 192.0.2.5 port 51004 ssh2"}
{"__CURSOR":"6","__REALTIME_TIMESTAMP":"1795950006000000","MESSAGE":"Accepted password for root from 2001:db8::6 port 51005 ssh2"}
{"__CURSOR":"7","__REALTIME_TIMESTAMP":"1795950007000000","MESSAGE":"Accepted password for root from bad-address port 51006 ssh2"}`
	start := checkpoint{SinceMicros: 1795950000000000, Cursor: "0"}
	events, next, err := scanJournal(strings.NewReader(logs), start)
	if err != nil {
		t.Fatal(err)
	}
	if len(events) != 2 || events[0].From.String() != "192.0.2.5:51004" || events[1].From.String() != "[2001:db8::6]:51005" {
		t.Fatalf("unexpected events: %+v", events)
	}
	if next.Cursor != "7" || next.SinceMicros != start.SinceMicros {
		t.Fatalf("unexpected checkpoint: %+v", next)
	}
}

func TestCheckpointRoundTrip(t *testing.T) {
	path := t.TempDir() + "/state.json"
	start, err := readCheckpoint(path)
	if err != nil || start.SinceMicros <= 0 || start.Cursor != "" {
		t.Fatalf("initialize checkpoint: %+v, %v", start, err)
	}
	start.Cursor = "previous-journal-entry"
	if err := writeCheckpoint(path, start); err != nil {
		t.Fatal(err)
	}
	loaded, err := readCheckpoint(path)
	if err != nil || loaded != start {
		t.Fatalf("load checkpoint: %+v, %v", loaded, err)
	}
}
