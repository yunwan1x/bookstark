package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"path/filepath"
	"time"

	"bookstark/conf"
	"bookstark/models"
)

var (
	buildTime string
	gitCommit string
	goVersion string
	assetHash string
)

func applyBuildMetadata() {
	assetVersion := assetHash
	if assetVersion == "" {
		assetVersion = gitCommit
	}
	if assetVersion == "" {
		assetVersion = buildTime
	}
	if assetVersion == "" {
		assetVersion = "dev"
	}
	conf.App.AssetVersion = assetVersion
	conf.App.BuildTime = buildTime
	conf.App.GitCommit = gitCommit
}

func initDatabases() error {
	if err := models.InitDB(conf.App.DBPath); err != nil {
		return fmt.Errorf("init db: %w", err)
	}
	if err := models.InitFilesDB(filepath.Join(filepath.Dir(conf.App.DBPath), "files.db")); err != nil {
		return fmt.Errorf("init files.db: %w", err)
	}
	if err := models.InitWebDAVDB(conf.App.WebDAVDBPath); err != nil {
		return fmt.Errorf("init webdav db: %w", err)
	}
	if err := models.MigrateToolContent(); err != nil {
		log.Printf("migrate tool content: %v", err)
	}
	if err := models.InitShareCommentDB(); err != nil {
		return fmt.Errorf("init share comments db: %w", err)
	}
	// Backfill the built-in AI defaults without replacing user settings.
	if err := models.BackfillAIDefaults(); err != nil {
		log.Printf("backfill ai defaults: %v", err)
	}
	go func() {
		for {
			if err := models.CollectToolImages(context.Background()); err != nil {
				log.Printf("tool image cleanup skipped: %v", err)
			}
			time.Sleep(24 * time.Hour)
		}
	}()
	return nil
}

// headMethodFallback wraps a handler so that HEAD requests are routed
// to GET handlers. Gin's router does not fall back HEAD→GET automatically,
// causing HEAD to hit NoRoute and get redirected.
func headMethodFallback(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodHead {
			r.Method = http.MethodGet
			h.ServeHTTP(&headResponseWriter{ResponseWriter: w}, r)
			return
		}
		h.ServeHTTP(w, r)
	})
}

type headResponseWriter struct {
	http.ResponseWriter
}

func (w *headResponseWriter) Write(b []byte) (int, error) {
	return len(b), nil
}
