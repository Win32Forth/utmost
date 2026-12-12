(function () {
  var refs = window.UtmostRefs;
  var EDITIONS = {
    "modern-classic": "Modern Classic",
    updated: "Updated",
    classic: "Classic"
  };
  var MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  var ALLOWED = {
    P: 1, BR: 1, EM: 1, I: 1, STRONG: 1, B: 1, A: 1,
    BLOCKQUOTE: 1, UL: 1, OL: 1, LI: 1, SPAN: 1, SUP: 1, SUB: 1
  };

  var state = {
    edition: "modern-classic",
    bible: refs.VERSION,
    month: 1,
    day: 1,
    viewMonth: 1,
    passages: {},
    passageUrl: "",
    requestId: 0,
    searchTimer: 0,
    webPlace: null,
    webBrowse: false
  };

  var reading = document.getElementById("reading");
  var statusEl = document.getElementById("status");
  var weekdayEl = document.getElementById("weekday");
  var titleEl = document.getElementById("title");
  var bylineEl = document.getElementById("byline");
  var keyVerseEl = document.getElementById("key-verse");
  var bodyEl = document.getElementById("body");
  var planEl = document.getElementById("reading-plan");
  var readingOtEl = document.getElementById("reading-ot");
  var readingNtEl = document.getElementById("reading-nt");
  var sourceEl = document.getElementById("source");
  var sourceLink = document.getElementById("source-link");
  var dateLabel = document.getElementById("date-label");
  var passageEl = document.getElementById("passage");
  var passageTitle = document.getElementById("passage-title");
  var passageFrame = document.getElementById("passage-frame");
  var passageText = document.getElementById("passage-text");
  var passageWait = document.getElementById("passage-wait");
  var passageExternal = document.getElementById("passage-external");
  var passageNav = document.getElementById("passage-nav");
  var chapterPrev = document.getElementById("chapter-prev");
  var chapterNext = document.getElementById("chapter-next");
  var chapterChoose = document.getElementById("chapter-choose");
  var chapterPicker = document.getElementById("chapter-picker");
  var chapterBook = document.getElementById("chapter-book");
  var chapterGrid = document.getElementById("chapter-grid");
  var webBible = null;
  var webBibleLoad = fetch("data/web.json").then(function (response) {
    if (!response.ok) throw new Error("bible");
    return response.json();
  }).then(function (data) {
    webBible = data;
    return data;
  });
  var calendar = document.getElementById("calendar");
  var daysEl = document.getElementById("days");
  var monthLabel = document.getElementById("month-label");
  var searchInput = document.getElementById("search");
  var searchResults = document.getElementById("search-results");

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dayKey(month, day) {
    return pad(month) + "-" + pad(day);
  }

  function storageGet(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (error) { /* private mode */ }
  }

  function todayParts() {
    var now = new Date();
    return { month: now.getMonth() + 1, day: now.getDate() };
  }

  function isLeapYear(year) {
    return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
  }

  function shiftDay(month, day, delta) {
    var year = new Date().getFullYear();
    var date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + delta);
    return { month: date.getMonth() + 1, day: date.getDate() };
  }

  function weekdayName(month, day) {
    var year = new Date().getFullYear();
    var date = new Date(year, month - 1, day);
    if (date.getMonth() !== month - 1 || date.getDate() !== day) return "February 29";
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(date);
  }

  function monthDayName(month, day) {
    var date = new Date(Date.UTC(2024, month - 1, day));
    return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" }).format(date);
  }

  function apiDate(month, day) {
    var year = month === 2 && day === 29 ? 2024 : 2023;
    return year + "-" + dayKey(month, day);
  }

  function parseHash() {
    var match = /^#\/(modern-classic|updated|classic)\/(\d{2})-(\d{2})$/.exec(location.hash);
    if (!match) return null;
    var month = Number(match[2]);
    var day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    var probe = new Date(Date.UTC(2024, month - 1, day));
    if (probe.getUTCMonth() !== month - 1) return null;
    return { edition: match[1], month: month, day: day };
  }

  function writeHash(mode) {
    var hash = "#/" + state.edition + "/" + dayKey(state.month, state.day);
    var url = location.pathname + location.search + hash;
    if (location.pathname + location.search + location.hash === url) return;
    if (mode === "push") history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }

  function setStatus(message, isError) {
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-error", Boolean(isError));
  }

  function cacheKey(edition, month, day) {
    return edition + ":" + dayKey(month, day);
  }

  function readCache(edition, month, day) {
    try {
      var all = JSON.parse(localStorage.getItem("utmost.cache") || "{}");
      return all[cacheKey(edition, month, day)] || null;
    } catch (error) {
      return null;
    }
  }

  var AHEAD_DAYS = 30;
  var HISTORY_LIMIT = 60;
  var aheadToken = 0;
  var aheadEdition = "";

  function aheadDates() {
    var dates = [];
    var cursor = todayParts();
    var i;
    for (i = 0; i < AHEAD_DAYS; i += 1) {
      cursor = shiftDay(cursor.month, cursor.day, 1);
      dates.push(cursor);
    }
    return dates;
  }

  function aheadSavedCount(edition) {
    return aheadDates().filter(function (item) {
      return readCache(edition, item.month, item.day);
    }).length;
  }

  function writeCache(edition, month, day, entry) {
    try {
      var all = JSON.parse(localStorage.getItem("utmost.cache") || "{}");
      all[cacheKey(edition, month, day)] = entry;
      var protectedKeys = {};
      aheadDates().forEach(function (item) {
        Object.keys(EDITIONS).forEach(function (name) {
          protectedKeys[cacheKey(name, item.month, item.day)] = true;
        });
      });
      var extras = Object.keys(all).filter(function (key) { return !protectedKeys[key]; });
      extras.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); });
      extras.slice(0, Math.max(0, extras.length - HISTORY_LIMIT)).forEach(function (key) {
        delete all[key];
      });
      localStorage.setItem("utmost.cache", JSON.stringify(all));
    } catch (error) { /* ignore quota */ }
  }

  function prefetchAhead(edition) {
    var token = ++aheadToken;
    var pending = aheadDates().filter(function (item) {
      return !readCache(edition, item.month, item.day);
    });
    if (!pending.length) return;
    var nextIndex = 0;
    var finished = 0;
    var saved = 0;
    function report() {
      if (token !== aheadToken || statusEl.classList.contains("is-error")) return;
      var total = aheadSavedCount(edition);
      if (total === AHEAD_DAYS) setStatus("The next 30 days are saved on this device.");
      else if (saved > 0) setStatus(total + " of the next 30 days are saved on this device.");
    }
    function pump() {
      if (token !== aheadToken || nextIndex >= pending.length) return;
      var item = pending[nextIndex];
      nextIndex += 1;
      loadReading(edition, item.month, item.day).then(function (entry) {
        if (token !== aheadToken) return;
        entry.at = Date.now();
        writeCache(edition, item.month, item.day, entry);
        saved += 1;
        finished += 1;
        if (finished === pending.length) report();
        else pump();
      }).catch(function () {
        if (token !== aheadToken) return;
        finished += 1;
        if (finished === pending.length) report();
        else pump();
      });
    }
    var workers = Math.min(3, pending.length);
    var w;
    for (w = 0; w < workers; w += 1) pump();
  }

  function fetchJson(url) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 15000);
    return fetch(url, { signal: controller.signal }).finally(function () {
      clearTimeout(timer);
    }).then(function (response) {
      if (!response.ok) throw new Error("Could not load the reading (" + response.status + ").");
      return response.json();
    });
  }

  function loadReading(edition, month, day) {
    var date = apiDate(month, day);
    var url = "https://utmost.org/wp-json/wp/v2/" + edition +
      "?after=" + date + "T00:00:00&before=" + date + "T23:59:59" +
      "&per_page=5&_fields=date,slug,link,title,content";
    return fetchJson(url).then(function (posts) {
      var post = (posts || []).find(function (item) {
        return item.slug !== "today" && String(item.date || "").indexOf(date) === 0;
      }) || (posts || []).find(function (item) { return item.slug !== "today"; });
      if (!post) throw new Error("No reading was published for this day.");
      return {
        title: decodeTitle(post.title && post.title.rendered),
        html: (post.content && post.content.rendered) || "",
        link: post.link
      };
    });
  }

  function decodeTitle(value) {
    var box = document.createElement("textarea");
    box.innerHTML = value || "";
    return box.value;
  }

  function markVerseLink(anchor, reference) {
    var ref = refs.cleanRef(reference);
    if (!ref) return;
    anchor.classList.add("verse");
    anchor.dataset.ref = ref;
    anchor.href = refs.gatewayUrl(ref, state.bible);
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
  }

  function prepareBody(html) {
    var doc = new DOMParser().parseFromString("<div id=\"root\">" + html + "</div>", "text/html");
    var root = doc.getElementById("root");
    Array.from(root.querySelectorAll("*")).forEach(function (el) {
      if (!el.parentNode) return;
      if (el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.tagName === "IFRAME" || el.tagName === "OBJECT") {
        el.remove();
        return;
      }
      if (!ALLOWED[el.tagName]) {
        while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el);
        el.remove();
        return;
      }
      Array.from(el.attributes).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        if (el.tagName === "A" && (name === "href" || name === "title")) return;
        el.removeAttribute(attr.name);
      });
      if (el.tagName === "A") {
        var href = el.getAttribute("href") || "";
        var fromGateway = refs.referenceFromGatewayUrl(href);
        if (fromGateway) markVerseLink(el, fromGateway);
        else if (/^https?:\/\//i.test(href)) {
          el.target = "_blank";
          el.rel = "noopener noreferrer";
        } else {
          el.removeAttribute("href");
        }
      }
    });
    var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      if (!node.parentElement || node.parentElement.closest("a")) return;
      var found = refs.findRefs(node.nodeValue);
      if (!found.length) return;
      var frag = doc.createDocumentFragment();
      var cursor = 0;
      found.forEach(function (item) {
        if (item.index > cursor) frag.append(node.nodeValue.slice(cursor, item.index));
        var anchor = doc.createElement("a");
        anchor.textContent = item.text;
        markVerseLink(anchor, item.ref);
        frag.append(anchor);
        cursor = item.index + item.length;
      });
      if (cursor < node.nodeValue.length) frag.append(node.nodeValue.slice(cursor));
      node.parentNode.replaceChild(frag, node);
    });
    return root.innerHTML;
  }

  function paintPassageLinks(activeRef) {
    document.querySelectorAll("a.verse").forEach(function (el) {
      el.classList.toggle("is-open", Boolean(activeRef) && el.dataset.ref === activeRef);
    });
  }

  function showReadingLink(anchor, reference) {
    if (!reference) {
      anchor.hidden = true;
      anchor.removeAttribute("href");
      delete anchor.dataset.ref;
      return;
    }
    markVerseLink(anchor, reference);
    anchor.textContent = reference;
    anchor.hidden = false;
  }

  function revealFocus(again) {
    if (passageText.querySelector(".is-lead")) {
      passageText.scrollTop = 0;
      return;
    }
    var target = passageText.querySelector(".is-focus-start");
    if (!target) {
      passageText.scrollTop = 0;
      return;
    }
    if (!passageText.clientHeight && !again) {
      requestAnimationFrame(function () { revealFocus(true); });
      return;
    }
    var top = target.getBoundingClientRect().top - passageText.getBoundingClientRect().top;
    var offset = Math.min(120, passageText.clientHeight * 0.22);
    passageText.scrollTop = Math.max(0, passageText.scrollTop + top - offset);
  }

  function paintRows(verses) {
    passageText.textContent = "";
    passageWait.hidden = true;
    if (!verses.length) {
      var missing = document.createElement("p");
      missing.textContent = "That reference is not in the World English Bible.";
      passageText.appendChild(missing);
      return;
    }
    var book = "";
    var chapter = 0;
    verses.forEach(function (row, index) {
      if (row.book !== book || row.chapter !== chapter) {
        book = row.book;
        chapter = row.chapter;
        var heading = document.createElement("h3");
        heading.textContent = row.book + " " + row.chapter;
        passageText.appendChild(heading);
      }
      var paragraph = document.createElement("p");
      if (row.lead) paragraph.classList.add("is-lead");
      if (row.focus) {
        var prev = verses[index - 1];
        var next = verses[index + 1];
        paragraph.className = "is-focus";
        if (!prev || !prev.focus || prev.chapter !== row.chapter) paragraph.classList.add("is-focus-start");
        if (!next || !next.focus || next.chapter !== row.chapter) paragraph.classList.add("is-focus-end");
      }
      var sup = document.createElement("sup");
      sup.textContent = String(row.verse);
      paragraph.appendChild(sup);
      paragraph.appendChild(document.createTextNode("\u00a0" + row.text));
      passageText.appendChild(paragraph);
    });
    var note = document.createElement("p");
    note.className = "passage-note";
    note.textContent = "World English Bible, public domain.";
    passageText.appendChild(note);
    revealFocus(false);
  }

  function updateChapterNav() {
    var show = state.bible === "WEB" && !passageEl.hidden;
    passageNav.hidden = !show;
    if (!show) return;
    var place = state.webPlace;
    if (!place || !webBible) {
      chapterChoose.textContent = "Choose a chapter";
      chapterPrev.disabled = true;
      chapterNext.disabled = true;
      return;
    }
    chapterChoose.textContent = window.UtmostBible.chapterLabel(webBible, place);
    var previous = window.UtmostBible.stepPlace(webBible, place, -1);
    var next = window.UtmostBible.stepPlace(webBible, place, 1);
    chapterPrev.disabled = !previous;
    chapterNext.disabled = !next;
  }

  function paintWeb(data, ref) {
    state.webBrowse = false;
    state.webPlace = window.UtmostBible.placeFor(data, ref);
    updateChapterNav();
    paintRows(window.UtmostBible.chapterContext(data, ref));
  }

  function showChapter(index, chapter) {
    if (!webBible || state.bible !== "WEB") return;
    var name = webBible.books[index];
    var rows = webBible.text[index][chapter - 1];
    if (!name || !rows) return;
    var single = webBible.text[index].length === 1;
    var ref = single ? name : name + " " + chapter;
    var url = refs.gatewayUrl(ref, "WEB");
    state.webBrowse = true;
    state.webPlace = { index: index, book: name, from: chapter, to: chapter };
    state.passageUrl = url;
    document.getElementById("passage-kicker").textContent = "WEB";
    passageTitle.textContent = ref;
    passageExternal.href = url;
    passageEl.hidden = false;
    passageFrame.hidden = true;
    passageFrame.src = "about:blank";
    passageText.hidden = false;
    var verses = [];
    for (var verse = 0; verse < rows.length; verse += 1) {
      if (!rows[verse]) continue;
      verses.push({
        book: name,
        chapter: chapter,
        verse: verse + 1,
        text: rows[verse],
        focus: false
      });
    }
    updateChapterNav();
    paintRows(verses);
    paintPassageLinks(ref);
    document.body.classList.add("passage-open");
  }

  function moveChapter(delta) {
    if (!webBible || !state.webPlace) return;
    var next = window.UtmostBible.stepPlace(webBible, state.webPlace, delta);
    if (!next) return;
    showChapter(next.index, next.from);
  }

  function drawChapters(index) {
    chapterGrid.textContent = "";
    var count = webBible.text[index].length;
    var place = state.webPlace;
    for (var chapter = 1; chapter <= count; chapter += 1) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "chapter-num";
      button.textContent = String(chapter);
      var on = place && place.index === index && chapter >= place.from && chapter <= place.to;
      button.classList.toggle("is-selected", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.addEventListener("click", function () {
        var chosen = Number(this.textContent);
        var bookIndex = Number(chapterBook.value);
        chapterPicker.close();
        showChapter(bookIndex, chosen);
      });
      chapterGrid.appendChild(button);
    }
  }

  function openChapterPicker() {
    var ready = webBible ? Promise.resolve(webBible) : webBibleLoad;
    ready.then(function (data) {
      if (!chapterBook.options.length) {
        data.books.forEach(function (name, index) {
          var option = document.createElement("option");
          option.value = String(index);
          option.textContent = name;
          chapterBook.appendChild(option);
        });
      }
      var index = state.webPlace ? state.webPlace.index : 0;
      chapterBook.value = String(index);
      drawChapters(index);
      if (typeof chapterPicker.showModal === "function") chapterPicker.showModal();
      else chapterPicker.setAttribute("open", "");
      var selected = chapterGrid.querySelector(".is-selected");
      if (selected) chapterGrid.scrollTop = Math.max(0, selected.offsetTop - chapterGrid.clientHeight / 2);
    }).catch(function () {});
  }

  function showWeb(ref) {
    state.webBrowse = false;
    state.webPlace = null;
    updateChapterNav();
    passageFrame.hidden = true;
    passageFrame.src = "about:blank";
    passageText.hidden = false;
    passageWait.hidden = false;
    passageWait.textContent = "Opening the passage…";
    var ready = webBible ? Promise.resolve(webBible) : webBibleLoad;
    ready.then(function (data) {
      if (state.bible !== "WEB" || passageTitle.textContent !== ref) return;
      paintWeb(data, ref);
    }).catch(function () {
      if (state.bible !== "WEB" || passageTitle.textContent !== ref) return;
      passageWait.hidden = true;
      passageText.textContent = "";
      var missing = document.createElement("p");
      missing.textContent = "The World English Bible could not be loaded.";
      passageText.appendChild(missing);
    });
  }

  function openPassage(reference, source) {
    var ref = refs.cleanRef(reference);
    if (!ref) return;
    var url = refs.gatewayUrl(ref, state.bible);
    state.passageUrl = url;
    document.getElementById("passage-kicker").textContent = state.bible;
    passageTitle.textContent = ref;
    passageExternal.href = url;
    passageEl.hidden = false;
    if (state.bible === "WEB") {
      showWeb(ref);
    } else {
      state.webBrowse = false;
      state.webPlace = null;
      updateChapterNav();
      passageText.hidden = true;
      passageText.textContent = "";
      passageFrame.hidden = false;
      passageWait.hidden = false;
      passageWait.textContent = "Opening the passage…";
      passageFrame.src = url;
    }
    paintPassageLinks(ref);
    document.body.classList.add("passage-open");
    var close = document.getElementById("passage-close");
    if (source && source.focus) close.focus();
  }

  function closePassage() {
    passageEl.hidden = true;
    passageFrame.hidden = false;
    passageFrame.src = "about:blank";
    passageText.hidden = true;
    passageText.textContent = "";
    passageWait.hidden = true;
    state.passageUrl = "";
    state.webPlace = null;
    state.webBrowse = false;
    updateChapterNav();
    paintPassageLinks("");
    document.body.classList.remove("passage-open");
  }

  function render(entry, month, day, note) {
    var passage = state.passages[dayKey(month, day)] || {};
    dateLabel.textContent = monthDayName(month, day);
    weekdayEl.textContent = weekdayName(month, day);
    titleEl.textContent = entry.title || "My Utmost for His Highest";
    bylineEl.textContent = "Oswald Chambers · " + EDITIONS[state.edition] + " edition";
    bodyEl.innerHTML = prepareBody(entry.html || "");
    if (passage.verse) {
      markVerseLink(keyVerseEl, passage.verse);
      keyVerseEl.textContent = passage.verse;
      keyVerseEl.hidden = false;
    } else {
      keyVerseEl.hidden = true;
      keyVerseEl.removeAttribute("href");
    }
    var parts = refs.splitReading(passage.reading);
    if (parts.length) {
      planEl.hidden = false;
      showReadingLink(readingOtEl, parts[0]);
      showReadingLink(readingNtEl, parts[1]);
    } else {
      planEl.hidden = true;
      showReadingLink(readingOtEl, "");
      showReadingLink(readingNtEl, "");
    }
    if (entry.link) {
      sourceLink.href = entry.link;
      sourceEl.hidden = false;
    }
    setStatus(note || "");
    document.title = (entry.title || "My Utmost") + " · My Utmost";
    paintPassageLinks(state.passageUrl ? passageTitle.textContent : "");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, String.fromCharCode(38) + "amp;")
      .replace(/</g, String.fromCharCode(38) + "lt;")
      .replace(/>/g, String.fromCharCode(38) + "gt;")
      .replace(/"/g, String.fromCharCode(38) + "quot;")
      .replace(/'/g, String.fromCharCode(38) + "#39;");
  }

  function showRoute(edition, month, day, historyMode) {
    if (!EDITIONS[edition]) edition = "modern-classic";
    state.edition = edition;
    state.month = month;
    state.day = day;
    state.viewMonth = month;
    storageSet("utmost.edition", edition);
    document.querySelectorAll(".editions button").forEach(function (button) {
      var on = button.dataset.edition === edition;
      button.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (historyMode) writeHash(historyMode);
    if (aheadEdition !== edition) {
      aheadEdition = edition;
      prefetchAhead(edition);
    }
    var id = ++state.requestId;
    var cached = readCache(edition, month, day);
    if (cached) render(cached, month, day, "Updating from utmost.org…");
    else {
      titleEl.textContent = "Loading today’s reading";
      bodyEl.innerHTML = "";
      keyVerseEl.hidden = true;
      planEl.hidden = true;
      setStatus("Loading the " + EDITIONS[edition] + " reading…");
    }
    loadReading(edition, month, day).then(function (entry) {
      if (id !== state.requestId) return;
      entry.at = Date.now();
      writeCache(edition, month, day, entry);
      render(entry, month, day, "");
    }).catch(function (error) {
      if (id !== state.requestId) return;
      if (cached) render(cached, month, day, "Showing the saved copy. utmost.org did not respond.");
      else {
        titleEl.textContent = "Could not load this reading";
        setStatus(error.message || "Could not reach utmost.org.", true);
      }
    });
  }

  function openCalendar() {
    state.viewMonth = state.month;
    searchInput.value = "";
    searchResults.hidden = true;
    searchResults.innerHTML = "";
    drawMonth();
    if (typeof calendar.showModal === "function") calendar.showModal();
    else calendar.setAttribute("open", "");
    searchInput.focus();
  }

  function drawMonth() {
    var year = new Date().getFullYear();
    var month = state.viewMonth;
    monthLabel.textContent = MONTHS[month - 1];
    daysEl.innerHTML = "";
    var first = new Date(year, month - 1, 1).getDay();
    var count = new Date(year, month, 0).getDate();
    var today = todayParts();
    for (var i = 0; i < first; i += 1) {
      var padCell = document.createElement("div");
      padCell.className = "pad";
      daysEl.appendChild(padCell);
    }
    function addDay(day, extra) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = String(day);
      button.dataset.day = String(day);
      if (extra) button.classList.add("is-leap-extra");
      if (today.month === month && today.day === day) button.classList.add("is-today");
      if (state.month === month && state.day === day) button.classList.add("is-selected");
      button.addEventListener("click", function () {
        calendar.close();
        showRoute(state.edition, month, day, "push");
        reading.scrollTop = 0;
      });
      daysEl.appendChild(button);
    }
    for (var day = 1; day <= count; day += 1) addDay(day, false);
    if (month === 2 && !isLeapYear(year)) addDay(29, true);
  }

  function runSearch(query) {
    var q = query.trim();
    if (q.length < 2) {
      searchResults.hidden = true;
      searchResults.innerHTML = "";
      return;
    }
    var url = "https://utmost.org/wp-json/wp/v2/" + state.edition +
      "?search=" + encodeURIComponent(q) + "&per_page=15&_fields=date,slug,title";
    fetchJson(url).then(function (posts) {
      searchResults.innerHTML = "";
      var rows = (posts || []).filter(function (post) { return post.slug !== "today"; });
      if (!rows.length) {
        searchResults.hidden = false;
        var empty = document.createElement("li");
        empty.textContent = "No titles matched.";
        searchResults.appendChild(empty);
        return;
      }
      rows.forEach(function (post) {
        var stamp = String(post.date || "");
        var month = Number(stamp.slice(5, 7));
        var day = Number(stamp.slice(8, 10));
        var item = document.createElement("li");
        var button = document.createElement("button");
        button.type = "button";
        button.innerHTML = escapeHtml(decodeTitle(post.title && post.title.rendered)) +
          "<small>" + escapeHtml(monthDayName(month, day)) + "</small>";
        button.addEventListener("click", function () {
          calendar.close();
          showRoute(state.edition, month, day, "push");
          reading.scrollTop = 0;
        });
        item.appendChild(button);
        searchResults.appendChild(item);
      });
      searchResults.hidden = false;
    }).catch(function () {
      searchResults.hidden = false;
      searchResults.innerHTML = "";
      var error = document.createElement("li");
      error.textContent = "Search is unavailable right now.";
      searchResults.appendChild(error);
    });
  }

  function applyBible(version) {
    if (!refs.VERSIONS[version]) version = refs.VERSION;
    state.bible = version;
    storageSet("utmost.bible", version);
    document.querySelectorAll(".versions button").forEach(function (button) {
      var on = button.dataset.version === version;
      button.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll("a.verse").forEach(function (el) {
      if (el.dataset.ref) el.href = refs.gatewayUrl(el.dataset.ref, version);
    });
    if (!passageEl.hidden && passageTitle.textContent) openPassage(passageTitle.textContent);
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    storageSet("utmost.theme", theme);
    var button = document.getElementById("theme");
    button.textContent = theme === "dark" ? "Dark" : theme === "light" ? "Light" : "Auto";
  }

  function applySize(size) {
    size = Math.max(0, Math.min(5, Number(size) || 2));
    document.documentElement.dataset.size = String(size);
    storageSet("utmost.size", String(size));
  }

  function installNote() {
    var el = document.getElementById("install");
    if (!el) return;
    var standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone) return;
    el.hidden = false;
    el.textContent = "On iPhone or iPad: open in Safari, tap Share, then Add to Home Screen. On Mac: File → Add to Dock, or install from the address bar in Chrome or Edge.";
  }

  document.getElementById("prev").addEventListener("click", function () {
    var next = shiftDay(state.month, state.day, -1);
    showRoute(state.edition, next.month, next.day, "push");
    reading.scrollTop = 0;
  });
  document.getElementById("next").addEventListener("click", function () {
    var next = shiftDay(state.month, state.day, 1);
    showRoute(state.edition, next.month, next.day, "push");
    reading.scrollTop = 0;
  });
  document.getElementById("today").addEventListener("click", function () {
    var today = todayParts();
    showRoute(state.edition, today.month, today.day, "push");
    reading.scrollTop = 0;
  });
  document.getElementById("date-button").addEventListener("click", openCalendar);
  document.getElementById("month-prev").addEventListener("click", function () {
    state.viewMonth = state.viewMonth === 1 ? 12 : state.viewMonth - 1;
    drawMonth();
  });
  document.getElementById("month-next").addEventListener("click", function () {
    state.viewMonth = state.viewMonth === 12 ? 1 : state.viewMonth + 1;
    drawMonth();
  });
  document.querySelectorAll(".editions button").forEach(function (button) {
    button.addEventListener("click", function () {
      showRoute(button.dataset.edition, state.month, state.day, "push");
    });
  });
  document.querySelectorAll(".versions button").forEach(function (button) {
    button.addEventListener("click", function () {
      applyBible(button.dataset.version);
    });
  });
  document.getElementById("smaller").addEventListener("click", function () {
    applySize(Number(document.documentElement.dataset.size || 2) - 1);
  });
  document.getElementById("larger").addEventListener("click", function () {
    applySize(Number(document.documentElement.dataset.size || 2) + 1);
  });
  document.getElementById("theme").addEventListener("click", function () {
    var order = ["auto", "light", "dark"];
    var current = document.documentElement.dataset.theme || "auto";
    applyTheme(order[(order.indexOf(current) + 1) % order.length]);
  });
  document.getElementById("passage-close").addEventListener("click", closePassage);
  document.getElementById("passage-reset").addEventListener("click", function () {
    if (state.bible === "WEB" && state.webBrowse && state.webPlace) {
      showChapter(state.webPlace.index, state.webPlace.from);
      return;
    }
    if (passageTitle.textContent) openPassage(passageTitle.textContent);
  });
  chapterPrev.addEventListener("click", function () { moveChapter(-1); });
  chapterNext.addEventListener("click", function () { moveChapter(1); });
  chapterChoose.addEventListener("click", openChapterPicker);
  chapterBook.addEventListener("change", function () {
    if (!webBible) return;
    drawChapters(Number(chapterBook.value));
  });
  passageFrame.addEventListener("load", function () {
    if (state.bible === "WEB") return;
    passageWait.hidden = true;
  });
  document.addEventListener("click", function (event) {
    var link = event.target.closest("a.verse");
    if (!link || !link.dataset.ref) return;
    event.preventDefault();
    openPassage(link.dataset.ref, link);
  });
  searchInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") event.preventDefault();
  });
  searchInput.addEventListener("input", function () {
    clearTimeout(state.searchTimer);
    var value = searchInput.value;
    state.searchTimer = setTimeout(function () { runSearch(value); }, 280);
  });
  function onRouteChange() {
    var route = parseHash();
    if (!route) return;
    if (route.edition === state.edition && route.month === state.month && route.day === state.day) return;
    showRoute(route.edition, route.month, route.day, false);
  }
  window.addEventListener("popstate", onRouteChange);
  window.addEventListener("hashchange", onRouteChange);
  window.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      if (chapterPicker.open || calendar.open) return;
      if (!passageEl.hidden) closePassage();
      return;
    }
    if (chapterPicker.open || calendar.open) return;
    var tag = (event.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (event.key === "ArrowLeft") document.getElementById("prev").click();
    if (event.key === "ArrowRight") document.getElementById("next").click();
  }, true);

  applyBible(storageGet("utmost.bible", refs.VERSION));
  applyTheme(storageGet("utmost.theme", "auto"));
  applySize(Number(storageGet("utmost.size", "2")));
  installNote();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(function () {});
  }

  fetch("data/passages.json").then(function (response) {
    if (!response.ok) throw new Error("passages");
    return response.json();
  }).then(function (data) {
    state.passages = data || {};
  }).catch(function () {
    state.passages = {};
  }).finally(function () {
    var savedEdition = storageGet("utmost.edition", "modern-classic");
    var route = parseHash();
    var today = todayParts();
    if (route) showRoute(route.edition, route.month, route.day, "replace");
    else showRoute(EDITIONS[savedEdition] ? savedEdition : "modern-classic", today.month, today.day, "replace");
  });

  function shareReading() {
    var title = (titleEl.textContent || "My Utmost for His Highest") + " · My Utmost";
    var text = "Today's reading from My Utmost for His Highest: " + (titleEl.textContent || "");
    var url = location.href;
    var shareData = { title: title, text: text, url: url };

    if (navigator.share) {
      navigator.share(shareData).catch(function (err) {
        if (err.name !== "AbortError") {
          copyLink(url);
        }
      });
    } else {
      copyLink(url);
    }
  }

  function copyLink(url) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        setStatus("Link copied to clipboard. Share it with others!");
        setTimeout(function () { setStatus(""); }, 4000);
      }).catch(function () {
        setStatus("Could not copy the link. Copy it from the address bar.", true);
      });
    } else {
      var temp = document.createElement("textarea");
      temp.value = url;
      document.body.appendChild(temp);
      temp.select();
      try {
        document.execCommand("copy");
        setStatus("Link copied to clipboard. Share it with others!");
        setTimeout(function () { setStatus(""); }, 4000);
      } catch (e) {
        setStatus("Copy this link: " + url, true);
      }
      document.body.removeChild(temp);
    }
  }

  var shareBtn = document.getElementById("share");
  if (shareBtn) {
    shareBtn.addEventListener("click", shareReading);
  }

})();
