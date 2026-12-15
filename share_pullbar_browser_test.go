package main

import (
	"bookstark/models"
	"strings"
	"testing"
)

// Exercise the real reader and production assets without a live workspace.
func TestSharePullbarBrowser(t *testing.T) {
	runIsolatedBrowser(t, "share_pullbar_browser_test.cjs", setupReaderShares)
}

func TestShareReaderBrowser(t *testing.T) {
	runIsolatedBrowser(t, "share_reader_browser_test.cjs", setupReaderShares, func(t *testing.T) {
		if err := models.BatchUpdateSettings(map[string]string{"share_comments_enabled": "0"}); err != nil {
			t.Fatal(err)
		}
	})
}

func setupReaderShares(t *testing.T) {
	t.Helper()
	// Leave enough content after the final heading to scroll on desktop.
	const articleStart = `# 沿着旧铁轨去看海

从小站出来，沿着那两条生锈的铁轨往前走，先闻到的是松针的味道。走过最后一排矮房子，远处的海才从树缝里露出细细的一线。

## 出站向东

小站有两道门。西门外停着一排等客的车，东门外只有一块掉了漆的木牌，箭头指向山坡下的小路。

> 看见第一座白色的桥，就能听到潮声了。

卖报的老人把路线画在报纸的空白处，顺手圈出三处值得停留的地方。

- 河口的小桥，清晨有白鹭在浅滩落脚
- 老仓库门前的长椅，正好能看见渡船转弯
- 红砖砌成的信号房，屋檐下还挂着一只钟

信号房的窗子开着。透过玻璃可以看见一张发黄的旧地图，支线顺着海岸绕了一段，又在北边的山口接回了主线。

## 海风吹过站台

一艘渡船从河口经过，海面泛起一圈圈白色的浪。船上的孩子隔着舷窗朝岸边挥手，站台上却空空荡荡。

长椅背后钉着一张时刻表，字迹已经褪成了浅蓝色。最后一班车在傍晚六点半开往山口。

我把报纸叠好，夹在随身带的书里。风从身后吹来，把书页翻到了去年的夏天。

那一页里也夹着一张车票。始发站和终点站都与今天相同，只是方向倒了过来。

远处传来两声铃响，站长提着一盏小灯，从信号房走了出来。

“今天坐车回去吗？”他问。

我摇摇头，指了指沿海的小路。

“天黑前，还能再走一段。”

`
	article := articleStart + strings.Repeat("海面泛起一圈圈白色的浪，站台上空空荡荡。\n\n", 28)
	for _, kind := range []string{"markdown", "html", "richdoc", "spreadsheet", "presentation", "drawing", "mindmap"} {
		blog := &models.Blog{
			BlogTitle: "城市手记", BlogIdentify: "reader-" + kind, BlogType: "article",
			EditorType: kind, MemberID: 1, Visibility: 1, BlogContent: article,
		}
		if err := blog.Insert(); err != nil {
			t.Fatal(err)
		}
	}
	book := &models.Book{BookName: "湖岸来信", Identify: "reader-book", MemberID: 1}
	if err := book.Insert(); err != nil {
		t.Fatal(err)
	}
	for _, chapter := range []struct{ id, title, content string }{
		{"pier", "码头的清晨", "船来的时候，码头上只有两个带着行李的人。"},
		{"light", "灯塔亮起的时候", "风停了，湖面的光慢慢连成一片。岸边的邮局已经关门，只有门口那只绿色信箱还亮着。\n\n她把明信片翻到背面，在落款旁添上了今天的日期。"},
	} {
		doc := &models.Document{
			DocumentName: chapter.title, Identify: chapter.id, BookID: book.BookID, MemberID: 1,
			DocType: "markdown", Markdown: "# " + chapter.title + "\n\n" + chapter.content,
		}
		if err := doc.Insert(); err != nil {
			t.Fatal(err)
		}
	}
	share, err := models.CreateShare("book", book.BookID, 1, "")
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("BOOKSTARK_READER_BOOK", share.ShareIdentify)
}
