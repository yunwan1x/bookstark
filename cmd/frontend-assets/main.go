// The release build runs this command on its staged copy of static/.
package main

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/evanw/esbuild/pkg/api"
)

func main() {
	log.SetFlags(0)
	if len(os.Args) != 2 {
		log.Fatal("usage: frontend-assets static-directory")
	}
	count, before, after, err := minifyAssets(os.Args[1])
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("  minified %d JS/CSS assets: %d -> %d bytes\n", count, before, after)
}

func minifyAssets(root string) (count, before, after int, err error) {
	for _, kind := range []struct {
		dir    string
		loader api.Loader
	}{{"js", api.LoaderJS}, {"css", api.LoaderCSS}} {
		dir := filepath.Join(root, kind.dir)
		files, err := os.ReadDir(dir)
		if err != nil {
			return count, before, after, err
		}
		for _, file := range files {
			name := file.Name()
			if file.IsDir() || strings.HasPrefix(name, ".") || !strings.HasSuffix(name, "."+kind.dir) ||
				strings.HasSuffix(name, ".min."+kind.dir) || name == "modern-normalize.css" ||
				name == "cherry-markdown.js" || name == "cherry-markdown.css" {
				continue
			}
			filename := filepath.Join(dir, name)
			source, err := os.ReadFile(filename)
			if err != nil {
				return count, before, after, err
			}
			result := api.Transform(string(source), api.TransformOptions{
				Loader:           kind.loader,
				Sourcefile:       filename,
				Charset:          api.CharsetUTF8,
				MinifyWhitespace: true,
				MinifySyntax:     true,
				LegalComments:    api.LegalCommentsInline,
			})
			if len(result.Errors) > 0 {
				return count, before, after, fmt.Errorf("%s", strings.Join(api.FormatMessages(result.Errors, api.FormatMessagesOptions{
					Kind: api.ErrorMessage,
				}), ""))
			}
			if err := os.WriteFile(filename, result.Code, 0644); err != nil {
				return count, before, after, err
			}
			count++
			before += len(source)
			after += len(result.Code)
		}
	}
	return count, before, after, nil
}
