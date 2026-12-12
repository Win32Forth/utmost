/* Local World English Bible lookup. The verse text lives in data/web.json. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.UtmostBible = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var EXTRA = {
    "Philippians": ["phil", "php"],
    "Psalms": ["psalm", "psa", "ps", "pss"],
    "Song of Solomon": ["song of songs", "canticles", "sol"],
    "1 Chronicles": ["i chronicles"],
    "2 Chronicles": ["ii chronicles"],
    "1 Corinthians": ["i corinthians"],
    "2 Corinthians": ["ii corinthians"],
    "1 Thessalonians": ["i thessalonians"],
    "2 Thessalonians": ["ii thessalonians"],
    "1 Timothy": ["i timothy"],
    "2 Timothy": ["ii timothy"],
    "1 Samuel": ["i samuel"],
    "2 Samuel": ["ii samuel"],
    "1 Kings": ["i kings"],
    "2 Kings": ["ii kings"],
    "1 Peter": ["i peter"],
    "2 Peter": ["ii peter"],
    "1 John": ["i john"],
    "2 John": ["ii john"],
    "3 John": ["iii john"]
  };

  function aliasesFor(bible) {
    var rows = [];
    bible.books.forEach(function (name, index) {
      rows.push({ alias: name.toLowerCase(), index: index });
      (EXTRA[name] || []).forEach(function (alias) {
        rows.push({ alias: alias, index: index });
      });
    });
    rows.sort(function (a, b) { return b.alias.length - a.alias.length; });
    return rows;
  }

  function matchBook(bible, text) {
    var lower = String(text || "").toLowerCase();
    var rows = bible.aliases || aliasesFor(bible);
    bible.aliases = rows;
    for (var i = 0; i < rows.length; i += 1) {
      var alias = rows[i].alias;
      if (lower.slice(0, alias.length) !== alias) continue;
      var next = lower.charAt(alias.length);
      if (next && next !== " ") continue;
      return { index: rows[i].index, length: alias.length };
    }
    return null;
  }

  function lastVerse(book, chapter) {
    var verses = book[chapter - 1];
    return verses ? verses.length : 0;
  }

  function verseParts(book, chapter, spec) {
    var last = lastVerse(book, chapter);
    if (!last || chapter < 1 || chapter > book.length) return null;
    var parts = [];
    var pieces = String(spec || "").split(",");
    for (var i = 0; i < pieces.length; i += 1) {
      var piece = pieces[i].trim();
      if (!piece) continue;
      var match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(piece);
      if (!match) return null;
      var from = Number(match[1]);
      var to = match[2] ? Number(match[2]) : from;
      if (to > last) to = last;
      if (!from || from > to) return null;
      parts.push({ c: chapter, from: from, to: to });
    }
    return parts.length ? parts : null;
  }

  function parseReference(bible, reference) {
    var text = String(reference || "").replace(/\s+/g, " ").replace(/[.,;]+$/g, "").trim();
    var found = matchBook(bible, text);
    if (!found) return null;
    var rest = text.slice(found.length).trim();
    var book = bible.text[found.index];
    var name = bible.books[found.index];
    var parts = [];
    if (!rest) {
      for (var chapter = 1; chapter <= book.length; chapter += 1) {
        parts.push({ c: chapter, from: 1, to: lastVerse(book, chapter) });
      }
    } else if (book.length === 1 && rest.indexOf(":") === -1) {
      parts = verseParts(book, 1, rest);
    } else if (rest.indexOf(":") === -1) {
      var chapters = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(rest);
      if (!chapters) return null;
      var c1 = Number(chapters[1]);
      var c2 = chapters[2] ? Number(chapters[2]) : c1;
      if (!c1 || !c2 || c1 > c2 || c2 > book.length) return null;
      for (var next = c1; next <= c2; next += 1) {
        parts.push({ c: next, from: 1, to: lastVerse(book, next) });
      }
    } else {
      var located = /^(\d+):(.+)$/.exec(rest);
      if (!located) return null;
      parts = verseParts(book, Number(located[1]), located[2]);
    }
    if (!parts || !parts.length) return null;
    return { book: name, index: found.index, parts: parts };
  }

  function markedVerses(parts, chapter) {
    var marks = {};
    parts.forEach(function (part) {
      if (part.c !== chapter) return;
      for (var verse = part.from; verse <= part.to; verse += 1) marks[verse] = true;
    });
    return marks;
  }

  function chapterIsWhole(book, chapter, marks) {
    var last = lastVerse(book, chapter);
    for (var verse = 1; verse <= last; verse += 1) {
      if (!marks[verse]) return false;
    }
    return true;
  }

  function versesFor(bible, reference) {
    var span = parseReference(bible, reference);
    if (!span) return [];
    var book = bible.text[span.index];
    var verses = [];
    span.parts.forEach(function (part) {
      for (var verse = part.from; verse <= part.to; verse += 1) {
        var text = book[part.c - 1][verse - 1];
        if (!text) continue;
        verses.push({
          book: span.book,
          chapter: part.c,
          verse: verse,
          text: text
        });
      }
    });
    return verses;
  }

  function earliestMarked(marks) {
    var earliest = 0;
    Object.keys(marks).forEach(function (key) {
      var verse = Number(key);
      if (!earliest || verse < earliest) earliest = verse;
    });
    return earliest;
  }

  /* Last count verses that have text. Short chapters return every verse. */
  function tailVerses(book, name, chapter, count) {
    var rows = book[chapter - 1];
    if (!rows) return [];
    var picked = [];
    for (var verse = rows.length; verse >= 1 && picked.length < count; verse -= 1) {
      var text = rows[verse - 1];
      if (!text) continue;
      picked.push({
        book: name,
        chapter: chapter,
        verse: verse,
        text: text,
        focus: false,
        lead: true
      });
    }
    picked.reverse();
    return picked;
  }

  /* The cited verses, shown inside every chapter they touch. focus is set
     only when the citation is narrower than that chapter. When the citation
     begins before verse 10, the last 10 verses of the previous chapter come first. */
  function chapterContext(bible, reference) {
    var span = parseReference(bible, reference);
    if (!span) return [];
    var book = bible.text[span.index];
    var chapters = [];
    span.parts.forEach(function (part) {
      if (chapters.indexOf(part.c) === -1) chapters.push(part.c);
    });
    var verses = [];
    chapters.forEach(function (chapter) {
      var marks = markedVerses(span.parts, chapter);
      var whole = chapterIsWhole(book, chapter, marks);
      var rows = book[chapter - 1];
      for (var verse = 1; verse <= rows.length; verse += 1) {
        var text = rows[verse - 1];
        if (!text) continue;
        verses.push({
          book: span.book,
          chapter: chapter,
          verse: verse,
          text: text,
          focus: !whole && !!marks[verse]
        });
      }
    });
    var opening = chapters[0];
    var earliest = earliestMarked(markedVerses(span.parts, opening));
    if (earliest && earliest < 10 && opening > 1) {
      verses = tailVerses(book, span.book, opening - 1, 10).concat(verses);
    }
    return verses;
  }

  function placeFor(bible, reference) {
    var span = parseReference(bible, reference);
    if (!span) return null;
    var from = span.parts[0].c;
    var to = from;
    span.parts.forEach(function (part) {
      if (part.c < from) from = part.c;
      if (part.c > to) to = part.c;
    });
    return { index: span.index, book: span.book, from: from, to: to };
  }

  function stepPlace(bible, place, delta) {
    if (!place || !bible) return null;
    var index = place.index;
    var chapter = delta < 0 ? place.from : place.to;
    chapter += delta;
    if (chapter < 1) {
      index -= 1;
      if (index < 0) return null;
      chapter = bible.text[index].length;
    } else if (chapter > bible.text[index].length) {
      index += 1;
      if (index >= bible.books.length) return null;
      chapter = 1;
    }
    return { index: index, book: bible.books[index], from: chapter, to: chapter };
  }

  function chapterLabel(bible, place) {
    if (!place || !bible) return "";
    var name = bible.books[place.index];
    var count = bible.text[place.index].length;
    if (count === 1 && place.from === 1 && place.to === 1) return name;
    if (place.from === place.to) return name + " " + place.from;
    return name + " " + place.from + "\u2013" + place.to;
  }

  return {
    parseReference: parseReference,
    versesFor: versesFor,
    chapterContext: chapterContext,
    placeFor: placeFor,
    stepPlace: stepPlace,
    chapterLabel: chapterLabel
  };
});
