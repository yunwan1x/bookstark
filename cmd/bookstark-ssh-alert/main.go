package main

import (
	"bufio"
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html"
	"io"
	"log"
	"net/netip"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"bookstark/models"
	"bookstark/services"
)

const passwordSuccess = "Accepted password for root from "

var chinaTime = time.FixedZone("UTC+8", 8*60*60)

type checkpoint struct {
	SinceMicros int64  `json:"since_micros"`
	Cursor      string `json:"cursor"`
}

type journalEntry struct {
	Cursor    string          `json:"__CURSOR"`
	Timestamp string          `json:"__REALTIME_TIMESTAMP"`
	Message   json.RawMessage `json:"MESSAGE"`
}

type login struct {
	At   time.Time
	From netip.AddrPort
}

func rootPasswordLogin(entry journalEntry) (login, bool) {
	var message string
	if err := json.Unmarshal(entry.Message, &message); err != nil {
		return login{}, false
	}
	source, match := strings.CutPrefix(message, passwordSuccess)
	if !match {
		return login{}, false
	}
	fields := strings.Fields(source)
	if len(fields) < 3 || fields[1] != "port" {
		return login{}, false
	}
	address, addrErr := netip.ParseAddr(fields[0])
	port, portErr := strconv.ParseUint(fields[2], 10, 16)
	micros, timeErr := strconv.ParseInt(entry.Timestamp, 10, 64)
	if addrErr != nil || portErr != nil || port == 0 || timeErr != nil || micros <= 0 {
		return login{}, false
	}
	return login{At: time.UnixMicro(micros), From: netip.AddrPortFrom(address, uint16(port))}, true
}

func scanJournal(reader io.Reader, state checkpoint) ([]login, checkpoint, error) {
	var events []login
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 8192), 1024*1024)
	for scanner.Scan() {
		var entry journalEntry
		if err := json.Unmarshal(scanner.Bytes(), &entry); err != nil {
			return nil, state, fmt.Errorf("decode SSH journal entry: %w", err)
		}
		event, matched := rootPasswordLogin(entry)
		if matched {
			events = append(events, event)
		}
		if entry.Cursor != "" {
			state.Cursor = entry.Cursor
		}
	}
	return events, state, scanner.Err()
}

func readJournal(ctx context.Context, state checkpoint) ([]login, checkpoint, error) {
	args := []string{"--quiet", "--no-pager", "-u", "ssh.service", "-u", "sshd.service",
		"--output=json", "--output-fields=MESSAGE"}
	if state.Cursor != "" {
		args = append(args, "--after-cursor="+state.Cursor)
	} else {
		timestamp := time.UnixMicro(state.SinceMicros).UTC().Format("2006-01-02 15:04:05.000000 UTC")
		args = append(args, "--since="+timestamp)
	}
	output, err := exec.CommandContext(ctx, "/usr/bin/journalctl", args...).Output()
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
			return nil, state, fmt.Errorf("read SSH journal: %w: %s", err, strings.TrimSpace(string(exitErr.Stderr)))
		}
		return nil, state, fmt.Errorf("read SSH journal: %w", err)
	}
	return scanJournal(bytes.NewReader(output), state)
}

func writeCheckpoint(path string, state checkpoint) error {
	data, err := json.Marshal(state)
	if err != nil {
		return err
	}
	staged, err := os.CreateTemp(filepath.Dir(path), ".ssh-alert-state-")
	if err != nil {
		return err
	}
	defer os.Remove(staged.Name())
	if _, err := staged.Write(data); err != nil {
		staged.Close()
		return err
	}
	if err := staged.Close(); err != nil {
		return err
	}
	return os.Rename(staged.Name(), path)
}

func readCheckpoint(path string) (checkpoint, error) {
	var state checkpoint
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		// Start monitoring from the first activation and leave historic events to an audit.
		state = checkpoint{SinceMicros: time.Now().UnixMicro()}
		return state, writeCheckpoint(path, state)
	}
	if err != nil {
		return state, err
	}
	if err := json.Unmarshal(data, &state); err != nil {
		return state, fmt.Errorf("decode previous SSH journal checkpoint: %w", err)
	}
	if state.SinceMicros <= 0 {
		return state, errors.New("SSH journal checkpoint is missing its start time")
	}
	return state, nil
}

func send(ctx context.Context, path, subject, body string) error {
	db, err := sql.Open("sqlite", "file:"+path+"?mode=ro&_pragma=busy_timeout(5000)")
	if err != nil {
		return err
	}
	defer db.Close()

	// Use the active BookStark administrator and the application's existing SMTP configuration.
	var recipient string
	err = db.QueryRowContext(ctx, `SELECT email FROM md_members
		WHERE account = 'admin' AND role = 0 AND status = 1 AND TRIM(email) <> ''`).Scan(&recipient)
	if err != nil {
		return fmt.Errorf("read active BookStark admin email: %w", err)
	}
	models.DB = db
	return services.SendConfiguredMail(ctx, services.MailMessage{
		To: recipient, Subject: subject, TextBody: body,
		HTMLBody: "<pre style=\"font:inherit;white-space:pre-wrap\">" + html.EscapeString(body) + "</pre>",
	})
}

func monitor(ctx context.Context, path, database, host string) error {
	state, err := readCheckpoint(path)
	if err != nil {
		return fmt.Errorf("read checkpoint: %w", err)
	}
	events, next, err := readJournal(ctx, state)
	if err != nil {
		return err
	}
	if len(events) > 0 {
		var body strings.Builder
		fmt.Fprintf(&body, "%s 的 SSH 记录到 %d 次 root 密码认证成功。\n\n", host, len(events))
		for _, event := range events {
			fmt.Fprintf(&body, "%s  来源 %v\n", event.At.In(chinaTime).Format("2006-01-02 15:04:05 MST"), event.From)
		}
		body.WriteString("\n若其中有你不认识的登录，请核对服务器记录，并从可信设备处理管理凭据。\n")
		if err := send(ctx, database, "[BookStark] root SSH 密码登录告警", body.String()); err != nil {
			return err
		}
		log.Printf("mail accepted for %d root SSH login event(s)", len(events))
	}
	// Keep the old checkpoint if SMTP fails so the timer can retry the pending events.
	if next.Cursor != state.Cursor {
		return writeCheckpoint(path, next)
	}
	return nil
}

func main() {
	database := flag.String("db", "/root/bookstark/bookstark.db", "BookStark SQLite database path")
	state := flag.String("state", "/var/lib/bookstark-ssh-alert/state.json", "journal checkpoint path")
	host := flag.String("host", "cloud.vs2010wy.top", "server name shown in email")
	testEmail := flag.Bool("test-email", false, "send a labeled test email without advancing the checkpoint")
	flag.Parse()

	ctx, cancel := context.WithTimeout(context.Background(), 40*time.Second)
	defer cancel()
	if *testEmail {
		body := *host + " 的 root SSH 密码登录邮件告警通道测试。此邮件由部署验证触发。"
		if err := send(ctx, *database, "[BookStark 测试] root SSH 登录告警", body); err != nil {
			log.Fatal(err)
		}
		log.Print("test mail accepted by SMTP")
		return
	}
	if err := monitor(ctx, *state, *database, *host); err != nil {
		log.Fatal(err)
	}
}
