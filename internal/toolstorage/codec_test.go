package toolstorage

import (
	"bytes"
	"reflect"
	"strings"
	"testing"
)

func TestValuesLossless(t *testing.T) {
	pretty := "{\n  \"code\": \"  hello  \",\n  \"items\": [\n" + strings.Repeat("    123.00,\n", 800) + "    0\n  ]\n}"
	original := map[string]string{"photocraft.preferences": pretty, "code": "\t# 中文 <b>&\r\n  a  b\n", "__proto__": "ok", "empty": ""}
	data, err := Encode(original)
	if err != nil {
		t.Fatal(err)
	}
	compressed, ok := data.([]byte)
	if !ok || len(compressed) >= len(pretty) {
		t.Fatal("expected compressed SQLite blob")
	}
	restored, logical, err := Decode(compressed)
	if err != nil || logical <= len(compressed) || !reflect.DeepEqual(original, restored) {
		t.Fatalf("roundtrip failed (%d bytes): %v", logical, err)
	}
	if _, _, err := Decode(compressed[:len(compressed)-1]); err == nil {
		t.Fatal("accepted truncated data")
	}
	compressed[len(compressed)-5] ^= 1
	if _, _, err := Decode(compressed); err == nil {
		t.Fatal("accepted corrupted data")
	}
	small, err := Encode(map[string]string{"a": "<b>"})
	if err != nil || small != `{"a":"<b>"}` {
		t.Fatalf("unexpected small encoding: %v %v", small, err)
	}
	legacy, _, err := Decode([]byte(`{ "a": "  original  " }`))
	if err != nil || legacy["a"] != "  original  " {
		t.Fatal("legacy JSON lost")
	}
}
func TestValuesQuota(t *testing.T) {
	over := strings.Repeat("x", MaxBytes+1)
	if _, err := Encode(map[string]string{"k": over}); err == nil {
		t.Fatal("compressed data bypassed quota")
	}
	compressed, err := Gzip([]byte(over))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Gunzip(bytes.NewReader(compressed), MaxBytes); err == nil {
		t.Fatal("limit ignored")
	}
}
