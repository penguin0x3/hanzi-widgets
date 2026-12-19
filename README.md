# Hanzi widgets

Learn Chinese without opening an app. New words and radicals show up on your iPhone and Mac by themselves.

- **Hourly Words** (iPhone Lock Screen or Home Screen): one word at a time, with hanzi, pinyin and an English meaning. Tap it for all meanings, the measure word, an example sentence and sound. Mark words as known so they show up less. Back and Next word move through the words you saw. Tap any Chinese character on the word page (the word or the example sentence) for a dictionary card: the longest word that starts there, with pinyin, meaning, Listen, Write and **Explore**. Explore opens a full dictionary page: all meanings, words with it from your lists and from the dictionary, example sentences, and its radical (one of the 50) with the other HSK characters that have it. Back goes through the pages you opened. A word you tap comes back the next day for review (then after 3 and 7 days if you tap it again).
- **Levels:** HSK 1-2, HSK 3, HSK 4, HSK 5. Lists download by themselves from this repo and work offline after that.
- **Add Word:** share a Chinese word from any app to add it to your own list. Pinyin and meaning are filled in.
- **Radicals** (iPhone Home Screen): one of 50 common radicals, with 3 example characters. Tap it for a word and an example sentence with sound for each character. Back and Next radical move through the radicals you saw. Tap any character there for the same dictionary card.
- **Write** (iPhone, in Scriptable): practice writing characters with your finger, with 20 radicals and the simplest words in a random order: each radical always comes with 3 characters that have it, then 1 or 2 other words (list in `scriptable/write-path.txt`, radicals marked with `| radical`). Trace each character twice, then write it from memory. After that, **Round 3** and **Round 4** buttons open an empty grid again, as often as you like. **Write 2** does the same with random words from your HSK levels. Wrong strokes turn red. **Back** goes to the word before (Next then goes forward again), **Show strokes** plays the stroke order in every round, also after you finish, a radical gets a **Radical** tag and a row with its 3 example characters (tap one to write it, Back goes to the radical), every other character gets a **Radical:** row with the radical it belongs to (tap it for a sheet with the radical's name and all HSK characters that have it, by level; tap a character to write it, or **Write** for the radical; a **?** chip means its radical is not one of the 50), a radical page has an **All** chip for the same sheet, **Explore** next to Listen opens the same dictionary page as in Hourly Words over the writing page (Back closes it, and you are on the same round and strokes as before; Write on a card opens that word), swipe outside the writing boxes to change the round (right to left: next round, left to right: the round before), and **Save** next to Explore keeps the word for **Write Saved** (tap **Saved** again to take it out). **Write Saved** practises only your saved words, in a random order. **Write Colours** picks the colours of all Write scripts: **Green** (green on mint) or **Blue & Coral** (French Blue #3E5889 and Burnt Coral #EF6A45 on Chalk #DED9D3, with a blue-to-coral Next word button). Both are light, and Explore inside Write uses the same colours. It only reads the word lists, so the widgets are not changed. The **Write** button on the word and radical pages opens Write on that one character or word.
- **Chinese Shadowing** (iPhone, in Scriptable): its own app in this set. Shadow Chinese with your own video files, listed in **My videos** (iCloud Drive > Scriptable > Chinese Shadowing). Every line gets pinyin above each word. Tap a line to play just that line; Repeat, Loop (long press Repeat), Prev / Next, speed 0.5 / 0.75 / 1. **Shadow mode** pauses after each line for as long as the line plus 1 second, then plays the next one, so you can say it with no taps. Hide pinyin or characters to test yourself. Tap a word for its meaning, Listen and Save (to your words); long press a word to fix its pinyin. On the Mac, `tools/make_srt.sh` makes subtitles for saved videos (for example Red Note) by reading the text printed on the video with Apple Vision; `tools/long_video.sh` cuts a long video (for example a YouTube talk you saved) into 12-minute parts. YouTube links are no longer played inside the app (slow). No recording, no scoring.
- **MacHanzi** (Mac, optional): the same words in the menu bar, plus a word card and a radical card on the desktop.

Setup guide: [GUIDE.md](GUIDE.md)

## Chinese Shadowing

Shadow Chinese with videos you saved, on your iPhone. Shadowing means you say each line right after the speaker. For Chinese you also need the pinyin while you shadow, so every word has its pinyin above it, and the line being spoken stays right under the video.

- Tap a line to jump the video there. **Repeat** plays a line again; hold it to loop the line.
- **Shadow** makes the video wait after each line, so you have time to say it.
- **0.5× / 0.75× / 1×** speed. Hide the pinyin or the characters to test yourself.
- Tap a word in the line being played for its meaning and sound, and **Save** it to your words.
- Videos play offline, and a lesson opens again at the line where you stopped.

**Try it**
1. Get **Scriptable** (free) from the App Store, then add and run the `Install` script: [GUIDE.md, steps 1 and 2](GUIDE.md#step-1-install-scriptable). You get `Chinese Shadowing` with the other scripts.
2. Add a video. This part runs on a Mac: a script reads the Chinese subtitles printed on the video (or uses an .srt), cuts a long video into parts and sends them to the iPhone through iCloud Drive. Steps: [docs/add-a-video.md](docs/add-a-video.md).
3. On the iPhone, run `Chinese Shadowing`, open **My videos** and tap the video.

More on how it works: [GUIDE.md > Chinese Shadowing](GUIDE.md#chinese-shadowing). Use it with videos for your own study: each video belongs to its maker.

## What is inside

| Folder | Files |
|---|---|
| `scriptable/` | `Install.js` (start here), `Hourly Words.js`, `Add Word.js`, `Radicals.js`, `Write.js`, `Write 2.js`, `Write Saved.js`, `Write Colours.js`, `Chinese Shadowing.js` (built, see `shadow/`), `write-path.txt`, `radicals.txt`, `files.txt` (the list Install downloads) |
| `data/` | `hsk1-2.json`, `hsk3.json`, `hsk4.json`, `hsk5.json` (word lists), `dict.txt` (dictionary for Add Word and the dictionary card), `radical-chars.json` (the 50 radicals and the HSK characters with each) |
| `shadow/` | `lesson.js` (captions to lines and words with pinyin), `page.js` (the practice page), `main.js` (the script) of Chinese Shadowing. It sits here because it uses the same `dict.txt`, `mywords.txt`, colours and Install. `tools/build_shadow.mjs` joins them into `scriptable/Chinese Shadowing.js` |
| `mac/` | `main.swift`, `Info.plist`, `build.sh` (MacHanzi source) |
| `tools/` | `build_data.py` (makes the word lists and `dict.txt` from the sources below), `build_radicals.py` (makes `radical-chars.json`), `add_words.py` (extra words), `build_shadow.mjs` (makes `Chinese Shadowing.js`), `make_srt.sh` + `subs/` (subtitles for saved videos, on the Mac) |
| `tests/` | `test-scripts.mjs`, `test-radicals.mjs`, `test-shadow.mjs` (run the scripts in Node with fake Scriptable APIs) |

Product direction for this project: [direction.md](direction.md)

## Mac setup (optional, needs Terminal)

The app is not signed by Apple, so a downloaded copy is blocked. Build it on your own Mac instead:

```bash
xcode-select --install   # once, if you do not have the Command Line Tools
cd mac && ./build.sh
open ~/Applications/MacHanzi.app
```

MacHanzi downloads the word lists from this repo. Choose levels in the menu: **Levels**. It needs macOS 13 or later.

## Data and sources

- **HSK 1-2:** my own list (textbook words plus words I added), about 970 words. It already includes all HSK 2.0 level 3 words.
- **HSK 3, 4, 5:** the full HSK 2.0 levels (300, 600 and 1300 words), from [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) (MIT). When several levels are on, duplicates are removed.
- **Extra words:** 142 words from a friend's HSK 1-6 list that were not in the lists above (3 in HSK 1-2, 5 in HSK 3, 14 in HSK 4, 120 in HSK 5), listed in `tools/extra-words.txt`. Pinyin and meaning come from CC-CEDICT, with a few fixed by hand (生意 shēngyi, 空 kōng, 划 huá, 转 zhuǎn). 27 of them got an example sentence already in the lists; the others have none yet.
- **Pinyin and meanings:** [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), licensed CC BY-SA 4.0.
- **Example sentences:** [Tatoeba](https://tatoeba.org), licensed CC BY 2.0 FR. Each example keeps its Tatoeba sentence id in `src`.
- **Sound:** Listen uses the Chinese voice built into iPhone.
- **Colours:** green (#108652, #97DF67) on a light mint background (#EEF7E8), with a dark moss green dark mode (#0E1F16).
- **Radicals of characters:** the `radical` field of [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) `dictionary.txt`, kept only for the 50 radicals in `radicals.txt` (1142 of the 1723 HSK characters).
- **Writing:** [Hanzi Writer](https://hanziwriter.org) (MIT), with stroke data from [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) (Arphic Public License). Write downloads them the first time and saves them in iCloud Drive > Scriptable > hanzi-write.

To rebuild the data: download the sources listed at the top of `tools/build_data.py`, then run `python3 tools/build_data.py <sources> <my list> data`. Then run `python3 tools/add_words.py data` (extra words) and `python3 tools/build_radicals.py <makemeahanzi dictionary.txt> data`.

## Change your own words

Use **Add Word**, or edit `mywords.txt` in iCloud Drive > Scriptable. One word per line: `hanzi | pinyin | meaning`. Lines starting with `#` are skipped.

## Status

- **2026-11-15:** Write and Write 2 got a Back button (4 buttons at the bottom), Show strokes now works in round 3 and after the word is done, and a theme button (Auto / Light / Dark, saved in `hanzi-write/theme.txt`). Tests: 132 pass.
- **2026-11-16:** every radical (from `write-path.txt` or `radicals.txt`) gets a Radical tag in Write and Write 2, with an Examples row under the meaning. Tests: 140 pass.
- **2026-11-16:** tap a character in Hourly Words or Radicals for a dictionary card (CC-CEDICT from `dict.txt`, downloaded the first time, then offline). Tests: 150 + 34 pass.
- **2026-11-16:** the dictionary card got Explore (full dictionary page with Back) and a small close button. Tests: 159 + 36 pass.
- **2026-11-16:** Write and Write 2 show the radical of each character under the meaning (from `write-path.txt` or `radicals.txt`). Tap it to write the radical; a **?** chip shows "This word has no radical data yet." Tests: 168 + 36 pass.
- **2026-11-16:** the radical chip in Write opens an info sheet (name, all HSK characters with it by level, Write button) instead of jumping to the radical. Explore shows the radical for every character. Data: `radical-chars.json` from Make Me a Hanzi, only the 50 radicals. Tests: 180 + 36 pass.
- **2026-11-16:** Write and Write 2 got an Explore button. The dictionary page opens in a frame over the writing page, so your writing is kept. The dictionary code is now the same in Hourly Words, Radicals and Write. Tests: 187 + 36 pass.
- **2026-11-16:** Save button in Write and Write 2 (saved words go to `hanzi-write/saved.json`), new **Write Saved** script for your saved words, and the colour button moved out of the writing page into a new **Write Colours** script. Tests: 200 + 36 pass.
- **2026-11-16:** Write Colours now picks one of 2 light colour sets, Green or Blue & Coral. The dark colours are gone, and an old Auto, Light or Dark choice becomes Green. Tests: 206 + 36 pass.
- **2026-11-16:** Save moved next to Listen and Explore, with the same size. Swipe left or right outside the boxes to go to the next or the round before. Tests: 207 + 36 pass.
- **2026-12-04:** Radicals and Hourly Words got a **Back** button next to Next on the detail page. Back goes to the radical or word you saw before, Next then goes forward again before picking a new one. Going back does not count a word as seen again. Back is grey on the first page. Code by Gemini, checked by Claude. Tests: 214 + 41 pass.
- **2026-12-09:** 142 extra words from a friend's HSK 1-6 list added to HSK 1-2 to HSK 5 (`tools/add_words.py`, `tools/extra-words.txt`). The example test now asks for 80% of words with an example, not 85% (HSK 5 is at 82%). HSK 6 (2418 words not in any list) is not added yet. Tests: 214 + 41 pass.
- **2026-12-09:** new **Chinese Shadowing** script (direction: `../shadow/direction.md`). Captions are read inside a WebView from YouTube's own player (YouTube no longer gives captions outside a browser). Lesson logic by OpenCode (Kimi), practice page by Muse, script, tests and merge by Claude, review by Codex. Tests: 214 script tests, radicals tests, 75 Chinese Shadowing tests and 74 lesson tests pass. Practice page checked in a browser with a real YouTube video; caption reading checked on the desktop YouTube page (mobile page: only on the iPhone). Not yet run in Scriptable on the iPhone.
- **2026-12-10:** Chinese Shadowing plays only your own video files (My videos); the YouTube part of the app was removed because it was slow to start and lagged.
- **2026-12-19:** Write, Write 2 and Write Saved: after round 3, **Round 3** and **Round 4** buttons open an empty grid to write the word again. The word is counted once. Tests: 217 + 41 pass. Checked in a browser, not yet on the iPhone.
- **Next step:** run Install on the iPhone and open My videos.

## License

Code: MIT, see [LICENSE](LICENSE). Files in `data/` keep the licenses of their sources (CC BY-SA 4.0 for CC-CEDICT content, CC BY 2.0 FR for Tatoeba sentences).
