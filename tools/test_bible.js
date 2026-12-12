const fs = require("fs");
const path = require("path");
const bible = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/web.json"), "utf8"));
const passages = require("../data/passages.json");
const { cleanRef, splitReading } = require("../js/refs.js");
const { versesFor } = require("../js/bible.js");

let failed = 0;

function expect(reference, check) {
  const verses = versesFor(bible, cleanRef(reference));
  if (!check(verses)) {
    failed += 1;
    console.error("FAIL", reference, verses.slice(0, 2), "count", verses.length);
  }
}

expect("John 3:16", (verses) => verses.length === 1 && /loved the world/.test(verses[0].text) && verses[0].verse === 16);
expect("John 16:13-14", (verses) => verses.length === 2 && verses[0].verse === 13 && verses[1].verse === 14);
expect("Ezekiel 35-36", (verses) => verses[0].chapter === 35 && verses[verses.length - 1].chapter === 36 && verses.length > 20);
expect("Phil 4", (verses) => verses[0].book === "Philippians" && verses[0].chapter === 4 && verses.length > 10);
expect("2 Peter 1", (verses) => verses[0].book === "2 Peter" && verses.length > 10);
expect("Jude", (verses) => verses[0].book === "Jude" && verses.length > 10);
expect("2 John", (verses) => verses.length > 5 && verses[0].book === "2 John");
expect("3 John", (verses) => verses[0].book === "3 John");
expect("Philemon", (verses) => verses[0].book === "Philemon");
expect("Obadiah", (verses) => verses[0].book === "Obadiah" && verses.length > 10);
expect("Psalm 37:8", (verses) => verses.length === 1 && verses[0].book === "Psalms" && verses[0].chapter === 37);
expect("Matthew 5:27-48", (verses) => verses[0].verse === 27 && verses[verses.length - 1].verse === 48);
expect("Acts 13:1-25", (verses) => verses.length === 25);
expect("I John 4:8", (verses) => verses[0].book === "1 John" && verses[0].chapter === 4 && verses[0].verse === 8);
expect("Song of Solomon 2:1-2", (verses) => verses.length === 2 && verses[0].book === "Song of Solomon");
expect("Luke 17:36", (verses) => verses.length === 0);
expect("John 3:19-38", (verses) => verses[0].verse === 19 && verses[verses.length - 1].verse === 36);
expect("Romans 8:34,27", (verses) => verses.map((row) => row.verse).join(",") === "34,27");
expect("2 Peter 1:5, 7", (verses) => verses.map((row) => row.verse).join(",") === "5,7");
expect("Romans 14:7.", (verses) => verses.length === 1 && verses[0].verse === 7);
expect("3 John 7", (verses) => verses.length === 1 && verses[0].verse === 7 && verses[0].chapter === 1);
expect("Jude 20", (verses) => verses.length === 1 && verses[0].book === "Jude" && verses[0].verse === 20);

Object.keys(passages).forEach((day) => {
  const item = passages[day];
  [item.verse].concat(splitReading(item.reading)).forEach((reference) => {
    if (!reference) return;
    const verses = versesFor(bible, cleanRef(reference));
    if (!verses.length) {
      failed += 1;
      console.error("FAIL passage", day, reference);
    }
  });
});

if (bible.books.length !== 66) {
  failed += 1;
  console.error("FAIL book count", bible.books.length);
}

if (failed) {
  console.error(failed, "failed");
  process.exit(1);
}
console.log("ok", Object.keys(passages).length, "days");
