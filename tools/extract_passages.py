#!/usr/bin/env python3
"""Pull key-verse and daily-reading references from utmost.org.

The devotional essays stay on utmost.org and are loaded by the browser.
This file records only the Bible references each day already publishes,
so the reader can open them in the NASB on Bible Gateway.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from html import unescape
from pathlib import Path
from urllib.parse import parse_qs

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "passages.json"
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
)
API = "https://utmost.org/wp-json/wp/v2/classic"


def curl_text(url: str) -> str:
    last_error = "unknown error"
    for attempt in range(4):
        result = subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "2",
                "--retry-delay",
                "1",
                "--max-time",
                "45",
                "-A",
                UA,
                url,
            ],
            capture_output=True,
            text=True,
        )
        if result.returncode == 0 and result.stdout:
            return result.stdout
        last_error = (result.stderr or result.stdout or "curl failed").strip()
        time.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f"{url}: {last_error}")


def catalog() -> list[dict]:
    posts = []
    page = 1
    while True:
        url = (
            f"{API}?per_page=100&page={page}&orderby=date&order=asc"
            "&_fields=date,slug,link,title"
        )
        batch = json.loads(curl_text(url))
        if not batch:
            break
        posts.extend(batch)
        if len(batch) < 100:
            break
        page += 1
    days = {}
    for post in posts:
        if post.get("slug") == "today":
            continue
        key = post["date"][5:10]
        days[key] = post["link"]
    return [{"day": key, "link": days[key]} for key in sorted(days)]


def clean_reference(value: str) -> str:
    label = unescape(value).replace("\xa0", " ").replace("\u00a0", " ")
    label = label.replace("\u2013", "-").replace("\u2014", "-")
    label = re.sub(r"\s+", " ", label).strip()
    label = re.sub(r"\s*\((?:[A-Za-z]\.){1,6}\)\s*$", "", label)
    label = re.sub(
        r"\s*\((?:rv|kjv|nkjv|niv|rsv|esv|nasb)\)\s*$",
        "",
        label,
        flags=re.I,
    )
    return label.strip(" -–—(")


def grab(html: str, class_name: str) -> str:
    marker = re.compile(rf'class="[^"]*\b{class_name}\b[^"]*"')
    link = re.compile(r'https://www\.biblegateway\.com/passage/\?([^"\s<]+)')
    for match in marker.finditer(html):
        style_open = html.rfind("<style", 0, match.start())
        style_close = html.rfind("</style>", 0, match.start())
        if style_open > style_close:
            continue
        chunk = html[match.end():match.end() + 1800]
        found = link.search(chunk)
        if not found:
            continue
        query = unescape(found.group(1)).replace("&amp;", "&")
        if query.startswith("amp;"):
            query = query[4:]
        parsed = parse_qs(query, keep_blank_values=True)
        search = parsed.get("search", [""])[0]
        if search:
            return clean_reference(search)
    return ""


def one(item: dict) -> tuple[str, dict]:
    html = curl_text(item["link"])
    return item["day"], {
        "verse": grab(html, "devotional-verse"),
        "reading": grab(html, "bible-in-a-year"),
    }


def main() -> int:
    items = catalog()
    print(f"catalog {len(items)} days", flush=True)
    found = {}
    failures = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = {pool.submit(one, item): item for item in items}
        done = 0
        for future in as_completed(futures):
            item = futures[future]
            done += 1
            try:
                day, refs = future.result()
                found[day] = refs
                if not refs["verse"] or not refs["reading"]:
                    failures.append(f"{day} incomplete {refs}")
            except Exception as error:  # noqa: BLE001 — keep going and report
                failures.append(f"{item['day']} {error}")
            if done % 25 == 0 or done == len(items):
                print(f"fetched {done}/{len(items)}", flush=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dict(sorted(found.items())), indent=2) + "\n")
    missing = [line for line in failures if line]
    print(f"wrote {OUT} ({len(found)} days)")
    if missing:
        print(f"{len(missing)} problems")
        print("\n".join(missing[:30]))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
