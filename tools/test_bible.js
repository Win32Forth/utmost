const fs = require("fs");
const path = require("path");
const bible = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/web.json"), "utf8"));
const passages = require("../data/passages.json");
const { cleanRef, splitReading } = require("../js/refs.js");
const { versesFor, chapterContext, placeFor, stepPlace, chapterLabel } = require("../js/bible.js");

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

function context(reference) {
  return chapterContext(bible, cleanRef(reference));
}

function tailOf(bookName, chapter, count) {
  const rows = bible.text[bible.books.indexOf(bookName)][chapter - 1];
  const found = [];
  for (let verse = rows.length; verse >= 1 && found.length < count; verse -= 1) {
    if (rows[verse - 1]) found.push(verse);
  }
  return found.reverse();
}

function focusOf(reference) {
  return context(reference).filter((row) => row.focus).map((row) => row.chapter + ":" + row.verse);
}

function chapterSpan(reference) {
  const rows = context(reference);
  return {
    book: rows[0] && rows[0].book,
    first: rows[0] && rows[0].chapter + ":" + rows[0].verse,
    last: rows.length ? rows[rows.length - 1].chapter + ":" + rows[rows.length - 1].verse : "",
    chapters: [...new Set(rows.map((row) => row.chapter))]
  };
}

function expectContext(reference, check) {
  const rows = context(reference);
  if (!check(rows, chapterSpan(reference), focusOf(reference))) {
    failed += 1;
    console.error("FAIL context", reference, chapterSpan(reference), focusOf(reference).slice(0, 8));
  }
}

expectContext("John 16:14", (rows, span, focus) => {
  const book = bible.text[bible.books.indexOf("John")][15];
  return span.book === "John" && span.first === "16:1" && span.chapters.join() === "16"
    && rows.length === book.filter(Boolean).length
    && focus.join() === "16:14";
});
expectContext("John 16:13-14", (rows, span, focus) => span.first === "16:1" && focus.join() === "16:13,16:14" && rows.at(-1).verse > 14);
expectContext("Psalm 37:8", (rows, span, focus) => {
  const lead = tailOf("Psalms", 36, 10);
  return span.book === "Psalms" && span.chapters.join() === "36,37"
    && lead.join() === rows.slice(0, lead.length).map((row) => row.verse).join()
    && rows.slice(0, lead.length).every((row) => row.chapter === 36 && row.lead && !row.focus)
    && focus.join() === "37:8" && rows.at(-1).verse > 8;
});
expectContext("Romans 8:34,27", (rows, span, focus) => span.chapters.join() === "8" && focus.join() === "8:27,8:34");
expectContext("Matthew 5:27-48", (rows, span, focus) => span.first === "5:1" && focus[0] === "5:27" && focus.at(-1) === "5:48" && focus.length === 22 && rows[0].verse === 1);
expectContext("John 3:19-38", (rows, span, focus) => span.chapters.join() === "3" && span.first === "3:1" && focus[0] === "3:19" && focus.at(-1) === "3:36" && !focus.includes("3:37"));
expectContext("Jude 20", (rows, span, focus) => span.book === "Jude" && span.chapters.join() === "1" && span.first === "1:1" && focus.join() === "1:20" && rows.length > 10);
expectContext("3 John 7", (rows, span, focus) => span.book === "3 John" && focus.join() === "1:7" && rows.length > 5);
expectContext("Ezekiel 35-36", (rows, span, focus) => {
  const lead = tailOf("Ezekiel", 34, 10);
  return span.chapters.join() === "34,35,36" && focus.length === 0
    && lead.join() === rows.slice(0, lead.length).map((row) => row.verse).join()
    && rows.slice(0, lead.length).every((row) => row.chapter === 34 && row.lead)
    && rows.some((row) => row.chapter === 35 && row.verse === 1 && !row.lead);
});
expectContext("Phil 4", (rows, span, focus) => {
  const lead = tailOf("Philippians", 3, 10);
  return span.book === "Philippians" && span.chapters[0] === 3 && span.chapters.includes(4)
    && focus.length === 0 && lead.length === 10
    && rows.slice(0, 10).every((row, index) => row.chapter === 3 && row.verse === lead[index] && row.lead);
});
expectContext("2 Peter 1", (rows, span, focus) => span.chapters.join() === "1" && focus.length === 0 && rows[0].verse === 1);
expectContext("Jude", (rows, span, focus) => span.book === "Jude" && focus.length === 0 && rows.length > 10);
expectContext("Luke 17:36", (rows, span, focus) => span.chapters.join() === "17" && span.first === "17:1" && focus.length === 0 && rows.length > 20);
expectContext("John 3:3", (rows, span, focus) => {
  const lead = tailOf("John", 2, 10);
  return lead.length === 10 && span.chapters.join() === "2,3"
    && rows[0].chapter === 2 && rows[0].verse === lead[0] && rows[0].lead
    && focus.join() === "3:3";
});
expectContext("John 16:10", (rows, span) => span.chapters.join() === "16" && span.first === "16:1" && rows.every((row) => !row.lead));
expectContext("John 16:9", (rows, span, focus) => span.chapters[0] === 15 && focus.join() === "16:9" && rows.filter((row) => row.lead).length === 10);
expectContext("John 1:1", (rows, span, focus) => span.book === "John" && span.chapters.join() === "1" && focus.join() === "1:1" && rows.every((row) => !row.lead));
expectContext("Genesis 1:1", (rows, span) => span.chapters.join() === "1" && rows.every((row) => !row.lead));
function expectPlace(reference, check) {
  const place = placeFor(bible, cleanRef(reference));
  const label = chapterLabel(bible, place);
  const next = stepPlace(bible, place, 1);
  const previous = stepPlace(bible, place, -1);
  if (!check(place, label, next, previous)) {
    failed += 1;
    console.error("FAIL place", reference, label, place, next, previous);
  }
}

expectPlace("John 16:14", (place, label, next, previous) => label === "John 16" && place.from === 16 && place.to === 16 && next.book === "John" && next.from === 17 && previous.book === "John" && previous.from === 15);
expectPlace("John 21:1", (place, label, next) => label === "John 21" && next.book === "Acts" && next.from === 1);
expectPlace("Acts 1:1", (place, label, next, previous) => label === "Acts 1" && previous.book === "John" && previous.from === 21);
expectPlace("Ezekiel 35-36", (place, label, next, previous) => label === "Ezekiel 35\u201336" && place.from === 35 && place.to === 36 && next.from === 37 && previous.from === 34);
expectPlace("Jude", (place, label, next, previous) => label === "Jude" && place.from === 1 && next.book === "Revelation" && next.from === 1 && previous.book === "3 John");
expectPlace("Genesis 1:1", (place, label, next, previous) => label === "Genesis 1" && previous === null && next.from === 2);
expectPlace("Revelation 22", (place, label, next, previous) => {
  const last = bible.text[bible.books.indexOf("Revelation")].length;
  return label === "Revelation " + last && place.from === last && next === null && previous.from === last - 1;
});
expectPlace("Obadiah", (place, label, next, previous) => label === "Obadiah" && next.book === "Jonah" && next.from === 1 && previous.book === "Amos");

expectContext("Psalm 118:1", (rows, span, focus) => {
  const previous = bible.text[bible.books.indexOf("Psalms")][116].filter(Boolean);
  return previous.length < 10 && span.chapters[0] === 117
    && rows.filter((row) => row.chapter === 117 && row.lead).length === previous.length
    && focus.join() === "118:1";
});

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
