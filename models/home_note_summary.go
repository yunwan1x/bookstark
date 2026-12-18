package models

import (
	"net/url"
	"path"
	"regexp"
	"strings"
	"unicode"
)

const DefaultImageNoteTitle = "图片笔记"

var (
	mdImagePattern          = regexp.MustCompile(`!\[([^\]]*)\]\(([^()\r\n]*(?:\([^()\r\n]*\)[^()\r\n]*)*)\)`)
	htmlImgTagPattern       = regexp.MustCompile(`(?i)<img\b[^>]*>`)
	truncatedHTMLImgPattern = regexp.MustCompile(`(?i)<img\b[^>]*$`)
	htmlImgSrcPattern       = regexp.MustCompile(`(?i)\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))`)
	htmlImgAltPattern       = regexp.MustCompile(`(?i)\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))`)
	truncatedImagePattern   = regexp.MustCompile(`!\[[^\]]*(?:\]\([^)]*)?$`)
	genericAltPattern       = regexp.MustCompile(`(?i)^(?:img|pxl|dsc|dji|wx|mmexport|screenshot|screen[_ -]?shot|photo|pic|image|paste|pasted|upload|blob|file|untitled)[_\-\s0-9a-z]*$`)
	uuidAltPattern          = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
)

// SafeNoteImageURL accepts only site upload paths or credential-free HTTP(S) URLs.
func SafeNoteImageURL(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	if strings.HasPrefix(s, "<") {
		if end := strings.IndexByte(s, '>'); end > 1 {
			s = strings.TrimSpace(s[1:end])
		} else {
			return ""
		}
	} else if fields := strings.Fields(s); len(fields) > 0 {
		// Markdown images may append an optional title: ![alt](/path.png "title").
		s = fields[0]
	}
	if s == "" || strings.ContainsAny(s, " \t\r\n\"'<>") {
		return ""
	}
	if strings.HasPrefix(s, "/upload-files/") {
		if strings.HasPrefix(s, "//") || strings.Contains(s, "..") || strings.ContainsRune(s, '\\') {
			return ""
		}
		return s
	}
	u, err := url.Parse(s)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil {
		return ""
	}
	return u.String()
}

func looksLikeImageSyntax(s string) bool {
	lower := strings.ToLower(s)
	return strings.Contains(lower, "![") || strings.Contains(lower, "<img")
}

func isMeaningfulImageAlt(alt string) bool {
	s := strings.TrimSpace(alt)
	if s == "" {
		return false
	}
	ext := strings.ToLower(path.Ext(s))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".heic", ".avif":
		return false
	}
	allDigitsOrPunct := true
	for _, r := range s {
		if !unicode.IsDigit(r) && r != '-' && r != '_' && r != '.' && r != ' ' {
			allDigitsOrPunct = false
			break
		}
	}
	if allDigitsOrPunct || uuidAltPattern.MatchString(s) || genericAltPattern.MatchString(s) {
		return false
	}
	return true
}

func truncateRunes(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

func stripImageSyntax(s string) string {
	s = mdImagePattern.ReplaceAllString(s, " ")
	s = htmlImgTagPattern.ReplaceAllString(s, " ")
	s = truncatedHTMLImgPattern.ReplaceAllString(s, " ")
	s = truncatedImagePattern.ReplaceAllString(s, " ")
	return s
}

func cleanSingleLineTitle(s string) string {
	s = stripImageSyntax(s)
	s = strings.NewReplacer("#", "", "*", "", "`", "", "\r", " ", "\n", " ").Replace(s)
	s = strings.TrimLeft(s, ">- \t")
	s = strings.Join(strings.Fields(s), " ")
	return truncateRunes(strings.TrimSpace(s), 50)
}

func firstPlainTextLine(content string) string {
	cleaned := stripImageSyntax(content)
	for _, line := range strings.Split(cleaned, "\n") {
		if title := cleanSingleLineTitle(line); title != "" {
			return title
		}
	}
	return ""
}

func extractNoteImages(content string) (thumb string, count int, alt string) {
	type found struct {
		pos int
		url string
		alt string
	}
	var imgs []found
	for _, loc := range mdImagePattern.FindAllStringSubmatchIndex(content, -1) {
		rawAlt := content[loc[2]:loc[3]]
		rawURL := content[loc[4]:loc[5]]
		if safe := SafeNoteImageURL(rawURL); safe != "" {
			imgs = append(imgs, found{pos: loc[0], url: safe, alt: rawAlt})
		}
	}
	for _, loc := range htmlImgTagPattern.FindAllStringIndex(content, -1) {
		tag := content[loc[0]:loc[1]]
		m := htmlImgSrcPattern.FindStringSubmatch(tag)
		if m == nil {
			continue
		}
		rawURL := m[1]
		if rawURL == "" {
			rawURL = m[2]
		}
		if rawURL == "" {
			rawURL = m[3]
		}
		safe := SafeNoteImageURL(rawURL)
		if safe == "" {
			continue
		}
		rawAlt := ""
		if am := htmlImgAltPattern.FindStringSubmatch(tag); am != nil {
			rawAlt = am[1]
			if rawAlt == "" {
				rawAlt = am[2]
			}
			if rawAlt == "" {
				rawAlt = am[3]
			}
		}
		imgs = append(imgs, found{pos: loc[0], url: safe, alt: rawAlt})
	}
	if len(imgs) == 0 {
		return "", 0, ""
	}
	// Preserve document order when mixing Markdown and HTML images.
	for i := 1; i < len(imgs); i++ {
		for j := i; j > 0 && imgs[j].pos < imgs[j-1].pos; j-- {
			imgs[j], imgs[j-1] = imgs[j-1], imgs[j]
		}
	}
	thumb = imgs[0].url
	count = len(imgs)
	for _, img := range imgs {
		if isMeaningfulImageAlt(img.alt) {
			alt = truncateRunes(strings.TrimSpace(img.alt), 50)
			break
		}
	}
	return thumb, count, alt
}

// ExtractNoteSummary derives a clean display title and safe thumbnail metadata
// for home/world note listings without ever exposing raw note body content.
func ExtractNoteSummary(rawTitle, rawContent string, encrypted bool) (title, thumb string, imageCount int) {
	return extractImageSummary(rawTitle, rawContent, encrypted, DefaultImageNoteTitle)
}

func extractImageSummary(rawTitle, rawContent string, encrypted bool, imageOnlyTitle string) (title, thumb string, imageCount int) {
	trimmedTitle := strings.TrimSpace(rawTitle)
	var alt string
	if !encrypted && !IsEncrypted(rawContent) && rawContent != "" {
		thumb, imageCount, alt = extractNoteImages(rawContent)
	}
	if trimmedTitle != "" && !looksLikeImageSyntax(trimmedTitle) {
		return trimmedTitle, thumb, imageCount
	}
	if cleaned := cleanSingleLineTitle(trimmedTitle); cleaned != "" {
		return cleaned, thumb, imageCount
	}
	if !encrypted && !IsEncrypted(rawContent) {
		if line := firstPlainTextLine(rawContent); line != "" {
			return line, thumb, imageCount
		}
	}
	if alt != "" {
		return alt, thumb, imageCount
	}
	if imageCount > 0 || looksLikeImageSyntax(trimmedTitle) {
		if encrypted {
			return "加密笔记", "", 0
		}
		return imageOnlyTitle, thumb, imageCount
	}
	return trimmedTitle, thumb, imageCount
}

// DeriveNoteTitle builds a clean default title when creating a note without an explicit title.
func DeriveNoteTitle(content string) string {
	if line := firstPlainTextLine(content); line != "" {
		return line
	}
	_, count, alt := extractNoteImages(content)
	if alt != "" {
		return alt
	}
	if count > 0 || looksLikeImageSyntax(content) {
		return DefaultImageNoteTitle
	}
	return ""
}
