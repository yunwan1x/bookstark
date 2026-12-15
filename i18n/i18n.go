package i18n

import (
	"encoding/json"
	"html/template"

	"github.com/gin-gonic/gin"
)

// SupportedLangs is the list of supported language codes.
var SupportedLangs = []string{"zh", "en"}

// DefaultLang is the fallback language.
const DefaultLang = "zh"

var messages = map[string]map[string]string{
	"zh": zhMessages,
	"en": enMessages,
}

// The two dictionaries are built into the binary and never edited at runtime.
// json.Marshal escapes script delimiters before the resulting JSON is embedded.
var templateBundles = func() map[string]template.JS {
	bundles := make(map[string]template.JS, len(messages))
	for lang, dictionary := range messages {
		data, err := json.Marshal(dictionary)
		if err != nil {
			panic(err) // map[string]string can never contain an unsupported JSON type.
		}
		bundles[lang] = template.JS(data)
	}
	return bundles
}()

// TemplateBundle returns the same JSON previously marshaled on every render.
func TemplateBundle(lang string) template.JS {
	if bundle, ok := templateBundles[lang]; ok {
		return bundle
	}
	return templateBundles[DefaultLang]
}

// MakeT returns a translator function for the given language.
// Missing keys fall back to the key string itself.
func MakeT(lang string) func(string) string {
	m, ok := messages[lang]
	if !ok {
		m = messages[DefaultLang]
	}
	return func(key string) string {
		if v, ok := m[key]; ok {
			return v
		}
		if lang != DefaultLang {
			if v, ok := messages[DefaultLang][key]; ok {
				return v
			}
		}
		return key
	}
}

// T translates a key directly for the given language.
func T(lang, key string) string {
	return MakeT(lang)(key)
}

// JSBundle returns the full translation map for client-side injection.
func JSBundle(lang string) map[string]string {
	if m, ok := messages[lang]; ok {
		return m
	}
	return messages[DefaultLang]
}

// GetLang reads the lang cookie from the request and validates it.
func GetLang(c *gin.Context) string {
	lang, err := c.Cookie("lang")
	if err != nil || !isSupported(lang) {
		return DefaultLang
	}
	return lang
}

func isSupported(lang string) bool {
	for _, l := range SupportedLangs {
		if l == lang {
			return true
		}
	}
	return false
}
