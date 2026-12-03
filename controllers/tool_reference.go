package controllers

import (
	"bookstark/models"
	"regexp"
)

var toolDigest = regexp.MustCompile(`^[a-f0-9]{64}$`)

// The digest binds consent to the HTML, source addresses and runtime policy.
// Original resource bytes are intentionally excluded: they are downloaded at install time.
func referenceDigest(t marketTool) (string, error) {
	return models.ToolReferenceDigest(t.ToolMetadata, t.Title, t.Description, t.Content, t.ResourceBase, t.Files)
}
