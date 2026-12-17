// Package toolstorage implements the lossless encoding shared by tool KV
// persistence and HTTP. Clients always see the original localStorage strings.
package toolstorage

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"io"
)

const MaxBytes = 5 << 20
const MinBytes = 1024

// Gzip returns nil when the original representation is smaller.
func Gzip(src []byte) ([]byte, error) {
	if len(src) < MinBytes {
		return nil, nil
	}
	var b bytes.Buffer
	w := gzip.NewWriter(&b)
	if _, err := w.Write(src); err != nil {
		return nil, err
	}
	if err := w.Close(); err != nil {
		return nil, err
	}
	if b.Len() >= len(src) {
		return nil, nil
	}
	return b.Bytes(), nil
}

// Gunzip reads through EOF to verify the gzip checksum. The output limit also
// applies to concatenated members, independently of the HTTP request limit.
func Gunzip(r io.Reader, limit int64) ([]byte, error) {
	z, err := gzip.NewReader(r)
	if err != nil {
		return nil, err
	}
	defer z.Close()
	b, err := io.ReadAll(io.LimitReader(z, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(b)) > limit {
		return nil, errors.New("tool data exceeds decompression limit")
	}
	return b, nil
}

// SQLite accepts binary gzip in the existing TEXT-affinity column. Old JSON
// rows remain readable. A gzip header cannot start a valid JSON object.
func Decode(raw []byte) (map[string]string, int, error) {
	if bytes.HasPrefix(raw, []byte{0x1f, 0x8b}) {
		var err error
		raw, err = Gunzip(bytes.NewReader(raw), MaxBytes)
		if err != nil {
			return nil, 0, err
		}
	}
	var values map[string]string
	if err := json.Unmarshal(raw, &values); err != nil {
		return nil, 0, err
	}
	if values == nil {
		return nil, 0, errors.New("invalid tool storage object")
	}
	return values, len(raw), nil
}

// Compact the envelope only. Whitespace inside individual values (including
// formatted JSON, source code and Markdown) belongs to the tool.
func Encode(values map[string]string) (any, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(values); err != nil {
		return nil, err
	}
	data := bytes.TrimSuffix(buf.Bytes(), []byte{'\n'})
	if len(data) > MaxBytes {
		return nil, errors.New("tool data quota exceeded")
	}
	zipped, err := Gzip(data)
	if err != nil {
		return nil, err
	}
	if zipped != nil {
		return zipped, nil
	}
	return string(data), nil
}
