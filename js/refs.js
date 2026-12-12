/* Scripture reference helpers. Verse links open Bible Gateway in a chosen version. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.UtmostRefs = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var VERSIONS = {
    NASB: "New American Standard Bible",
    ESV: "English Standard Version",
    KJV: "King James Version",
    NKJV: "New King James Version",
    WEB: "World English Bible"
  };
  var VERSION = "NASB";

  var BOOKS = [
    "Song of Solomon", "Song of Songs",
    "1 Chronicles", "2 Chronicles", "I Chronicles", "II Chronicles",
    "1 Corinthians", "2 Corinthians", "I Corinthians", "II Corinthians",
    "1 Thessalonians", "2 Thessalonians", "I Thessalonians", "II Thessalonians",
    "1 Timothy", "2 Timothy", "I Timothy", "II Timothy",
    "1 Samuel", "2 Samuel", "I Samuel", "II Samuel",
    "1 Kings", "2 Kings", "I Kings", "II Kings",
    "1 Peter", "2 Peter", "I Peter", "II Peter",
    "1 John", "2 John", "3 John", "I John", "II John", "III John",
    "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy",
    "Joshua", "Judges", "Ruth", "Ezra", "Nehemiah", "Esther",
    "Job", "Psalms", "Psalm", "Proverbs", "Ecclesiastes",
    "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel",
    "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah", "Nahum",
    "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
    "Matthew", "Mark", "Luke", "John", "Acts", "Romans",
    "Galatians", "Ephesians", "Philippians", "Colossians",
    "Titus", "Philemon", "Hebrews", "James", "Jude", "Revelation"
  ].sort(function (a, b) { return b.length - a.length; });

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  }

  var BOOK_PATTERN = BOOKS.map(escapeRegExp).join("|");
  var TAIL = "(?::\\d{1,3}(?:\\s*[\\u2013\\u2014-]\\s*\\d{1,3})?|\\s*[\\u2013\\u2014-]\\s*\\d{1,3}(?::\\d{1,3})?)";
  var REF_PATTERN = new RegExp("\\b((?:" + BOOK_PATTERN + ")\\s+\\d{1,3}" + TAIL + ")", "gi");

  function cleanRef(reference) {
    return String(reference || "")
      .replace(/\u00a0/g, " ")
      .replace(/[\u2013\u2014\u2212]/g, "-")
      .replace(/\s*\((?:rv|kjv|nkjv|niv|rsv|esv|nasb)\)/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function splitReading(reading) {
    return String(reading || "")
      .split(";")
      .map(cleanRef)
      .filter(Boolean);
  }

  function gatewayUrl(reference, version) {
    var clean = cleanRef(reference);
    var chosen = Object.prototype.hasOwnProperty.call(VERSIONS, version) ? version : VERSION;
    var params = new URLSearchParams();
    params.set("search", clean);
    params.set("version", chosen);
    return "https://www.biblegateway.com/passage/?" + params.toString();
  }

  function referenceFromGatewayUrl(href) {
    try {
      var url = new URL(href, "https://www.biblegateway.com");
      if (!/biblegateway\.com$/i.test(url.hostname.replace(/^www\./, ""))) return "";
      return cleanRef(url.searchParams.get("search") || "");
    } catch (error) {
      return "";
    }
  }

  function findRefs(text) {
    var found = [];
    var source = String(text || "");
    REF_PATTERN.lastIndex = 0;
    var match;
    while ((match = REF_PATTERN.exec(source))) {
      found.push({
        index: match.index,
        length: match[0].length,
        text: match[0],
        ref: cleanRef(match[1])
      });
      if (match.index === REF_PATTERN.lastIndex) REF_PATTERN.lastIndex += 1;
    }
    return found;
  }

  return {
    VERSION: VERSION,
    VERSIONS: VERSIONS,
    cleanRef: cleanRef,
    splitReading: splitReading,
    gatewayUrl: gatewayUrl,
    referenceFromGatewayUrl: referenceFromGatewayUrl,
    findRefs: findRefs
  };
});
