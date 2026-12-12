const { findRefs, gatewayUrl, cleanRef, referenceFromGatewayUrl, splitReading } = require("../js/refs.js");
const passages = require("../data/passages.json");

const cases = [
  ["the blood of the Lamb (Revelation 12:11).", ["Revelation 12:11"]],
  ["…He will glorify Me… (John 16:13-14).", ["John 16:13-14"]],
  ["he will glorify me (John 16:13\u201314).", ["John 16:13-14"]],
  ["cf. Matthew 5:45 and later", ["Matthew 5:45"]],
  ["Read Ezekiel 35-36 before lunch", ["Ezekiel 35-36"]],
  ["not a reference to John the baptist", []],
  ["Love is patient (1 Corinthians 13:4-7).", ["1 Corinthians 13:4-7"]],
  ["Psalm 37:8", ["Psalm 37:8"]],
  ["Job 28-29; Acts 13:1-25", ["Job 28-29", "Acts 13:1-25"]],
  ["2 Peter 1 stands alone", []],
  ["Genesis 12:8 (RV)", ["Genesis 12:8"]],
  ["See I John 4:8 today", ["I John 4:8"]],
  ["Song of Solomon 2:1-2", ["Song of Solomon 2:1-2"]],
];

let failed = 0;
for (const [text, expected] of cases) {
  const got = findRefs(text).map((item) => item.ref);
  const same = JSON.stringify(got) === JSON.stringify(expected);
  if (!same) {
    failed += 1;
    console.error("FAIL", JSON.stringify(text), "got", got, "expected", expected);
  }
}

const parsed = new URL(gatewayUrl("John 16:14"));
if (parsed.searchParams.get("version") !== "NASB" || parsed.searchParams.get("search") !== "John 16:14") {
  failed += 1;
  console.error("FAIL gateway", parsed.toString());
}
["ESV", "KJV", "NKJV"].forEach((version) => {
  const url = new URL(gatewayUrl("Psalm 23:1", version));
  if (url.searchParams.get("version") !== version || url.searchParams.get("search") !== "Psalm 23:1") {
    failed += 1;
    console.error("FAIL version", version, url.toString());
  }
});
if (new URL(gatewayUrl("John 16:14", "WEB")).searchParams.get("version") !== "WEB") {
  failed += 1;
  console.error("FAIL web version");
}
if (new URL(gatewayUrl("John 16:14", "NIV")).searchParams.get("version") !== "NASB") {
  failed += 1;
  console.error("FAIL unknown version");
}
if (cleanRef("Genesis 12:8 (RV)") !== "Genesis 12:8") {
  failed += 1;
  console.error("FAIL clean");
}
const fromUrl = referenceFromGatewayUrl("https://www.biblegateway.com/passage/?search=John+16%3A14");
if (fromUrl !== "John 16:14") {
  failed += 1;
  console.error("FAIL from url", fromUrl);
}

const days = Object.keys(passages);
if (days.length !== 366) {
  failed += 1;
  console.error("FAIL day count", days.length);
}
days.forEach((day) => {
  const parts = splitReading(passages[day].reading);
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    failed += 1;
    console.error("FAIL split", day, passages[day].reading, parts);
  }
});
const nov29 = splitReading("Ezekiel 35-36; 2 Peter 1");
if (nov29[0] !== "Ezekiel 35-36" || nov29[1] !== "2 Peter 1") {
  failed += 1;
  console.error("FAIL sample split", nov29);
}
["Philemon", "2 John", "3 John", "Jude", "Obadiah"].forEach((book) => {
  if (splitReading("Genesis 1; " + book)[1] !== book) {
    failed += 1;
    console.error("FAIL whole book", book);
  }
});

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("refs ok");
