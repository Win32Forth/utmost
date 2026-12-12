#!/usr/bin/env python3
"""Build data/web.json from the public-domain World English Bible.

Source: eBible.org engwebp verse-per-line text (Protestant canon).
The verse text is copied unchanged. "World English Bible" is a trademark of eBible.org.
"""
import json
import sys
import urllib.request
import zipfile
from io import BytesIO
from pathlib import Path

ZIP_URL = "https://eBible.org/Scriptures/engwebp_vpl.zip"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "web.json"

BOOKS = [
    ("GEN", "Genesis"), ("EXO", "Exodus"), ("LEV", "Leviticus"), ("NUM", "Numbers"),
    ("DEU", "Deuteronomy"), ("JOS", "Joshua"), ("JDG", "Judges"), ("RUT", "Ruth"),
    ("1SA", "1 Samuel"), ("2SA", "2 Samuel"), ("1KI", "1 Kings"), ("2KI", "2 Kings"),
    ("1CH", "1 Chronicles"), ("2CH", "2 Chronicles"), ("EZR", "Ezra"), ("NEH", "Nehemiah"),
    ("EST", "Esther"), ("JOB", "Job"), ("PSA", "Psalms"), ("PRO", "Proverbs"),
    ("ECC", "Ecclesiastes"), ("SOL", "Song of Solomon"), ("ISA", "Isaiah"),
    ("JER", "Jeremiah"), ("LAM", "Lamentations"), ("EZE", "Ezekiel"), ("DAN", "Daniel"),
    ("HOS", "Hosea"), ("JOE", "Joel"), ("AMO", "Amos"), ("OBA", "Obadiah"),
    ("JON", "Jonah"), ("MIC", "Micah"), ("NAH", "Nahum"), ("HAB", "Habakkuk"),
    ("ZEP", "Zephaniah"), ("HAG", "Haggai"), ("ZEC", "Zechariah"), ("MAL", "Malachi"),
    ("MAT", "Matthew"), ("MAR", "Mark"), ("LUK", "Luke"), ("JOH", "John"),
    ("ACT", "Acts"), ("ROM", "Romans"), ("1CO", "1 Corinthians"), ("2CO", "2 Corinthians"),
    ("GAL", "Galatians"), ("EPH", "Ephesians"), ("PHI", "Philippians"), ("COL", "Colossians"),
    ("1TH", "1 Thessalonians"), ("2TH", "2 Thessalonians"), ("1TI", "1 Timothy"),
    ("2TI", "2 Timothy"), ("TIT", "Titus"), ("PHM", "Philemon"), ("HEB", "Hebrews"),
    ("JAM", "James"), ("1PE", "1 Peter"), ("2PE", "2 Peter"), ("1JO", "1 John"),
    ("2JO", "2 John"), ("3JO", "3 John"), ("JUD", "Jude"), ("REV", "Revelation"),
]


def load_text():
    if len(sys.argv) > 1:
        return Path(sys.argv[1]).read_text(encoding="utf-8")
    request = urllib.request.Request(ZIP_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=90) as response:
        payload = response.read()
    with zipfile.ZipFile(BytesIO(payload)) as archive:
        return archive.read("engwebp_vpl.txt").decode("utf-8")


def main():
    names = {code: name for code, name in BOOKS}
    order = [code for code, _name in BOOKS]
    chapters = {code: [] for code in order}
    count = 0
    for raw in load_text().splitlines():
        line = raw.strip()
        if not line:
            continue
        code, rest = line.split(" ", 1)
        if " " in rest:
            ref, text = rest.split(" ", 1)
        else:
            ref, text = rest, ""
        chapter_s, verse_s = ref.split(":")
        chapter = int(chapter_s)
        verse = int(verse_s)
        if code not in chapters:
            raise SystemExit("unknown book " + code)
        book = chapters[code]
        while len(book) < chapter:
            book.append([])
        verses = book[chapter - 1]
        while len(verses) < verse:
            verses.append("")
        if verses[verse - 1] and text and verses[verse - 1] != text:
            raise SystemExit("duplicate %s %s" % (code, ref))
        if text:
            verses[verse - 1] = text
            count += 1
    for code in order:
        for index, verses in enumerate(chapters[code], start=1):
            if not verses:
                raise SystemExit("gap in %s %s" % (code, index))
    payload = {
        "id": "WEB",
        "name": "World English Bible",
        "notice": "Public domain. World English Bible is a trademark of eBible.org.",
        "source": "https://eBible.org/engwebp/",
        "books": [names[code] for code in order],
        "text": [chapters[code] for code in order],
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("verses", count, "books", len(order), "bytes", OUT.stat().st_size)


if __name__ == "__main__":
    main()
