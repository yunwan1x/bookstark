#!/usr/bin/env python3
"""Build the offline BookStark tool from its editorial catalogue and templates."""
import argparse
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
WEB = HERE / "web"
DOMAINS = {"work", "family", "habit", "relationship", "mind"}
LAYOUTS = {"compare", "flow", "loop", "iceberg"}
VERIFICATION_STATUS = {"mapped", "new", "excluded", "unread"}
EDITABLE_CARD_FIELDS = {
    "title", "short", "model", "tags", "keywords", "layout", "diagramTitle", "nodes",
    "action", "source", "kind", "evidence", "limit", "url", "reading", "relatedBooks", "relatedMethods",
}


def read_catalog(content_dir):
    catalog = {"books": [], "cards": [], "coverage": [], "scenes": [], "verification": [], "records": []}
    corrections = []
    for name in (
        "starter", "work-family", "habit-relationship", "mind",
        "work-family-expanded", "habit-relationship-expanded", "mind-expanded", "scene-links",
        "verification-work-family", "verification-habit-relationship", "verification-mind",
        "verification-citation-corrections", "fulltext-work-family", "fulltext-habit-relationship", "fulltext-mind",
    ):
        payload = json.loads((content_dir / (name + ".json")).read_text(encoding="utf-8"))
        for key in catalog:
            catalog[key].extend(payload.get(key, []))
        phase = "public-text" if name.startswith("fulltext-") else "chapter-verification"
        corrections.extend((phase, item) for item in payload.get("corrections", []))
    cards = {card["id"]: card for card in catalog["cards"]}
    changed = set()
    for phase, correction in corrections:
        card = cards[correction["card"]]
        for key, value in correction["changes"].items():
            change = (phase, card["id"], key)
            if key not in EDITABLE_CARD_FIELDS or change in changed:
                raise ValueError(f"Unexpected or repeated card correction: {change}")
            card[key] = value
            changed.add(change)
    return catalog


def check_text(value):
    if isinstance(value, str):
        if "<" in value or ">" in value:
            raise ValueError("Use plain text and fullwidth comparison symbols: " + value)
    elif isinstance(value, list):
        for item in value:
            check_text(item)
    elif isinstance(value, dict):
        for item in value.values():
            check_text(item)


def check_entry(item, required):
    for key in required:
        if not str(item.get(key, "")).strip():
            raise ValueError(f"{item.get('id')}: missing {key}")
    if not re.fullmatch(r"[a-z0-9-]+", item["id"]) or item["domain"] not in DOMAINS:
        raise ValueError(f"Invalid id or domain: {item['id']}")
    for key in ("url", "contentsUrl"):
        if key in item:
            check_url(item[key])
    check_text(item)


def check_url(address):
    url = urlsplit(address)
    if url.scheme != "https" or not url.hostname or url.username or url.password or '"' in address:
        raise ValueError(f"Invalid citation URL: {address}")


def validate(catalog):
    books = {book["id"]: book for book in catalog["books"]}
    if len(books) != len(catalog["books"]) or len(books) != 20:
        raise ValueError("20 distinct indexed books are required")
    if Counter(book["domain"] for book in books.values()) != {domain: 4 for domain in DOMAINS}:
        raise ValueError("Each domain needs four books")
    for book in books.values():
        check_entry(book, ("title", "original", "author", "topics", "catalogStatus", "url"))
        if not book["topics"]:
            raise ValueError(f"Empty topics: {book['id']}")

    ids, titles, mapped = set(), set(), Counter()
    for card in catalog["cards"]:
        check_entry(card, ("title", "short", "keywords", "diagramTitle", "action", "source", "kind", "evidence", "limit", "url"))
        if card["id"] in ids or card["title"] in titles:
            raise ValueError(f"Duplicate card: {card['id']} {card['title']}")
        ids.add(card["id"])
        titles.add(card["title"])
        if card["layout"] not in LAYOUTS or not 2 <= len(card["nodes"]) <= 4:
            raise ValueError(f"Invalid diagram: {card['id']}")
        if any(len(node) != 2 or not all(node) for node in card["nodes"]):
            raise ValueError(f"Invalid diagram node: {card['id']}")
        if card.get("book"):
            book = books[card["book"]]
            if card["domain"] != book["domain"] or not card.get("model"):
                raise ValueError(f"Invalid primary book mapping: {card['id']}")
            mapped[card["book"]] += 1
        links = list(card.get("relatedBooks", []))
        for relation in card.get("relatedMethods", []):
            if not relation["use"].strip():
                raise ValueError(f"Empty mapping explanation: {card['id']}")
            links.append(relation["book"])
        if any(book not in books or book == card.get("book") for book in links):
            raise ValueError(f"Invalid related book mapping: {card['id']}")
        card["relatedBooks"] = list(dict.fromkeys(links))
    if any(mapped[book] <= 5 for book in books):
        raise ValueError(f"Each book must expand beyond its initial five primary cards: {mapped}")

    coverage = {entry["book"]: entry for entry in catalog["coverage"]}
    if set(coverage) != set(books) or len(coverage) != len(catalog["coverage"]):
        raise ValueError("Each book needs one coverage record")
    for entry in coverage.values():
        if not entry["basis"].strip() or not entry["covered"] or not entry["excluded"]:
            raise ValueError(f"Incomplete coverage: {entry['book']}")
        for link in entry.get("links", []):
            check_url(link["url"])
        check_text(entry)

    verification = {entry["book"]: entry for entry in catalog["verification"]}
    if set(verification) != set(books) or len(verification) != len(catalog["verification"]):
        raise ValueError("Each book needs one source verification record")
    for entry in verification.values():
        if not (entry["edition"].strip() and entry["basis"].strip() and entry["sections"] and entry["links"]):
            raise ValueError(f"Incomplete verification: {entry['book']}")
        labels = set()
        for section in entry["sections"]:
            label = section["label"].strip()
            if not label or label in labels or not section["note"].strip() or section["status"] not in VERIFICATION_STATUS:
                raise ValueError(f"Invalid source section: {entry['book']} {label}")
            labels.add(label)
            for card_id in section.get("cards", []):
                if card_id not in ids:
                    raise ValueError(f"Unknown card in source verification: {card_id}")
        for link in entry["links"]:
            if not link["label"].strip():
                raise ValueError(f"Missing verification link label: {entry['book']}")
            check_url(link["url"])
        check_text(entry)

    fulltext = {record["book"]: record for record in catalog["records"]}
    if set(fulltext) != set(books) or len(fulltext) != len(catalog["records"]):
        raise ValueError("Each book needs one public text audit record")
    for record in fulltext.values():
        if not record["access"] or not record["remaining"]:
            raise ValueError(f"Missing public text access or limits: {record['book']}")
        for source in record["access"]:
            if not source["label"].strip() or not source["note"].strip():
                raise ValueError(f"Incomplete public text reference: {record['book']}")
            check_url(source["url"])
        for item in record["checked"]:
            if not item["section"] or not item["scope"] or not item["findings"]:
                raise ValueError(f"Incomplete public text finding: {record['book']}")
            if item.get("url"):
                check_url(item["url"])
            linked = item.get("cards", [])
            if not isinstance(linked, list) or not set(linked).issubset(ids):
                raise ValueError(f"Unknown card in public text finding: {record['book']}")
        check_text(record)

    seen_scenes = set()
    for scene in catalog["scenes"]:
        members = [entry["card"] for entry in scene["methods"]]
        if scene["id"] in seen_scenes or not scene["title"].strip():
            raise ValueError(f"Invalid scene: {scene['id']}")
        if len(set(members)) != len(members) or len(members) < 2 or not set(members).issubset(ids):
            raise ValueError(f"Invalid related cards: {scene['id']}")
        if any(not entry["when"].strip() for entry in scene["methods"]):
            raise ValueError(f"Missing method description: {scene['id']}")
        check_text(scene)
        seen_scenes.add(scene["id"])


def build(output, content_dir):
    catalog = read_catalog(content_dir)
    validate(catalog)
    manifest = (WEB / "tool.json").read_text(encoding="utf-8")
    html = (WEB / "index.html").read_text(encoding="utf-8")
    data = json.dumps(catalog, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    html = html.replace('{"books":[],"cards":[]}', data)
    css = (WEB / "app.css").read_text(encoding="utf-8")
    html = html.replace('<link rel="stylesheet" href="./app.css">', "<style>\n" + css + "\n</style>")
    for name in ("export.js", "app.js"):
        script = (WEB / name).read_text(encoding="utf-8")
        html = html.replace(f'<script src="./{name}"></script>', "<script>\n" + script + "\n</script>")
    if len(html.encode("utf-8")) > 20 * 1024 * 1024:
        raise ValueError("BookStark tool entry exceeds 20 MiB")
    output.mkdir(parents=True, exist_ok=True)
    (output / "psychology-cards.html").write_text(html, encoding="utf-8")
    version = json.loads(manifest)["version"]
    archive = output / f"bookstark-psychology-cards-{version}.zip"
    with ZipFile(archive, "w", ZIP_DEFLATED) as package:
        package.writestr("index.html", html)
        package.writestr("tool.json", manifest)
    print(f"{archive} · {len(catalog['books'])} books · {len(catalog['cards'])} cards")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=HERE.parents[2] / "artifacts/psychology-cards")
    parser.add_argument("--content", type=Path, default=HERE / "content")
    args = parser.parse_args()
    build(args.output, args.content)
