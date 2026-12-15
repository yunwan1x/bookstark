package i18n

import (
	"bytes"
	"encoding/json"
	"html/template"
	"testing"
)

func TestTemplateBundleSameJSON(t *testing.T) {
	tpl := template.Must(template.New("locale").Parse("<script>window.messages={{.}};</script>"))
	for _, lang := range []string{"zh", "en", "unknown"} {
		t.Run(lang, func(t *testing.T) {
			want, err := json.Marshal(JSBundle(lang))
			if err != nil {
				t.Fatal(err)
			}
			bundle := TemplateBundle(lang)
			if string(bundle) != string(want) {
				t.Fatal("memoized dictionary differs from escaped JSON")
			}
			var buf bytes.Buffer
			if err := tpl.Execute(&buf, bundle); err != nil {
				t.Fatal(err)
			}
			if expected := "<script>window.messages=" + string(want) + ";</script>"; buf.String() != expected {
				t.Fatal("rendered dictionary differs")
			}
		})
	}
}

var serializedBundle string

func BenchmarkTemplateBundle(b *testing.B) {
	b.Run("marshal_on_render", func(b *testing.B) {
		b.ReportAllocs()
		for range b.N {
			data, _ := json.Marshal(JSBundle("zh"))
			serializedBundle = string(data)
		}
	})
	b.Run("pre_serialized", func(b *testing.B) {
		b.ReportAllocs()
		for range b.N {
			serializedBundle = string(TemplateBundle("zh"))
		}
	})
}
