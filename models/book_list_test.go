package models

import (
	"testing"
	"time"
)

func TestBookListChapterSearchAndNameOrder(t *testing.T) {
	initAssetTestDB(t)
	for _, b := range []Book{
		{BookName: "Bravo", Identify: "b", MemberID: 1},
		{BookName: "alpha", Identify: "a", MemberID: 1},
		{BookName: "Other", Identify: "other", MemberID: 2},
	} {
		b.CreateTime = time.Now()
		if err := b.Insert(); err != nil {
			t.Fatal(err)
		}
		for _, suffix := range []string{"1", "2"} {
			d := Document{BookID: b.BookID, MemberID: b.MemberID, Identify: b.Identify + suffix, DocumentName: "环湖路线" + suffix, CreateTime: time.Now()}
			if err := d.Insert(); err != nil {
				t.Fatal(err)
			}
		}
	}
	// A match in multiple chapters must not duplicate a book or leak another member's titles.
	for page, want := range []string{"alpha", "Bravo"} {
		books, total, err := ListBooksPaged(1, page+1, 1, "环湖路线", true, true)
		if err != nil || total != 2 || len(books) != 1 || books[0].BookName != want {
			t.Fatalf("page %d = %+v, total %d, err %v", page+1, books, total, err)
		}
	}
	if _, total, err := ListBooksPaged(1, 1, 10, "环湖路线", false, false); err != nil || total != 0 {
		t.Fatalf("default search unexpectedly matched a chapter, total %d, err %v", total, err)
	}
}
