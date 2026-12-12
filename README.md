# My Utmost

A personal daily reader for [My Utmost for His Highest](https://utmost.org/). It runs in the browser on iPhone, iPad, Mac, and any other system that can install or bookmark a web app.

The devotional text is loaded from utmost.org when you open a day. It is not stored in this project. Scripture references open beside the reading. NASB, ESV, KJV, and NKJV open on Bible Gateway. WEB is the World English Bible, public domain, stored in this app. A WEB citation shows its whole chapter, with the cited verses highlighted. When the citation begins before verse 10, the last 10 verses of the previous chapter come first. WEB also has previous chapter, next chapter, and a button to choose any book and chapter. NASB is the default, and the choice is remembered on this device.

A **Share** button in the header lets you share the current day's reading with others (using the system share sheet on mobile, or copying the link on desktop).

## Editions

- Modern Classic (2023)
- Updated (1992)
- Classic (1935)

The choice is remembered on this device. The app opens on today’s date.

## Use it

The public copy is [https://win32forth.github.io/utmost/](https://win32forth.github.io/utmost/).

On iPhone or iPad: open the page in Safari, tap Share, then Add to Home Screen.

On Mac: in Safari, choose File → Add to Dock. Chrome and Edge can install it from the address bar.

Days you have already opened stay available if utmost.org cannot be reached. While you are online, the app also saves the next 30 days of the edition you are reading.

`data/passages.json` lists only the Bible references already published for each day (the key verse and the day’s Scripture reading). Refresh that list with:

```bash
python3 tools/extract_passages.py
python3 tools/build_bible.py
node tools/test_refs.js
node tools/test_bible.js
```
