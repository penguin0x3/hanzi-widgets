# Setup guide

Learn Chinese without opening an app. New words and radicals show up on your iPhone by themselves.

- **Lock Screen:** one word at a time (hanzi, pinyin, English meaning). Tap it to see more.
- **Home Screen:** one of 50 common radicals, with 3 example characters. A new one about every 10 minutes.
- **Levels:** HSK 1-2, HSK 3, HSK 4 and HSK 5. Pick one or more.

Setup takes about 3 minutes.

## Step 1. Install Scriptable

Get **Scriptable** (free) from the App Store and open it once.

## Step 2. Add the Install script

1. On the iPhone, open this link: [Install.js (raw)](https://raw.githubusercontent.com/penguin0x3/hanzi-widgets/main/scriptable/Install.js). Press and hold the text, tap **Select All**, then **Copy**.
2. In Scriptable, tap **+** (top right), paste the code, and tap the title at the top to rename it to `Install`.
3. Tap **Done**, then tap `Install` to run it, then tap **Install**.

You now have 5 scripts: `Hourly Words`, `Radicals`, `Add Word`, `Write` and `Write 2`. Run `Install` again any time to get the newest version. It also updates itself and adds new scripts when there are any. Your settings and words are kept.

## Step 3. Choose your levels

1. Tap `Hourly Words`. A menu opens.
2. Tap **Choose levels**, tick the levels you want (for example HSK 3), then tap **Done**.
3. The lists download by themselves and are saved on the phone, so the widget also works offline.

## Step 4. Add the Lock Screen widget (words)

1. Press and hold the Lock Screen, tap **Customize**, then **Lock Screen**.
2. Tap the widget area under the clock, choose **Scriptable**, and pick the **rectangle** widget.
3. Tap the new widget. Under **Script**, choose `Hourly Words`.

Tap the widget at any time to open the detail page: all meanings, measure word, an example sentence, **Listen** for the sound, and **Write** to practise writing this word. Tap **Mark known** for words you already know: they show up much less often. Tap **Next word** to keep going.

A word you tap on the Lock Screen comes back the next day for a quick review. Tap it again when it comes back and it returns after 3 days, then after 7 days. If you do not tap it, it goes back to the normal mix.

## Step 5. Add the Home Screen widget (radicals)

1. Press and hold the Home Screen, tap **Edit**, then **Add Widget**.
2. Find **Scriptable**, pick the **medium** size, and add it.
3. Press and hold the widget, tap **Edit Widget**. Under **Script**, choose `Radicals`.

Tap the widget to open the radical page: each example character with a common word and an example sentence. Next to the radical and each character, **Listen** plays the sound and **Write** opens it in Write. Tap **Next radical** to see another one.

## Practice writing characters

Run `Write` in Scriptable. It mixes 20 radicals and about 30 of the simplest words (我, 你好, 谢谢, 没有...) in a random order. Each radical has a **Radical** tag at the top and always comes with 3 simple characters that have it (for example 亻, then 你, 他, 们). After that come 1 or 2 other words, then the next radical. When you finish everything, a new random order starts. It remembers where you stopped. `Write 2` works the same way but picks random words from your HSK levels.

1. **Rounds 1 and 2:** trace each stroke over the faint characters, in the right order.
2. **Round 3:** write the word from memory on the empty grid.

All characters of a word sit side by side, and each round you write the whole word, so you see it as one piece. Words with 3 or more characters get smaller boxes: turn your phone sideways to make them bigger.

A wrong stroke turns red. After 3 misses, the right stroke is shown. **Hint** shows the faint character for 3 seconds in round 3 (you can keep writing), **Show strokes** plays the stroke order of the whole word, and **Next word** skips to another word. Tap any other box to see the stroke order of that character. In `Write 2`, words you have not written yet come first.

The **Write** button on the word and radical pages opens Write on just that character or word. Tap **Next word** after it to go back to your place in the list; that one word does not move your place.

Write needs internet the first time it shows a character. After that, the characters you wrote also work offline. It does not change your widgets, settings or progress.

## Chinese Shadowing

Run **Chinese Shadowing**. It opens on **My videos**, the list of your videos. (Until 2026-12-10 it also played YouTube links; that was slow, so a YouTube video is now saved on the Mac first: see "A long video as files" below.)

**My videos: your own saved videos, offline (for example from Red Note)**
1. Save a video from Red Note and put it in OneDrive > **Chinese Shadowing** (on the Mac).
2. On the Mac, run `tools/make_srt.sh`. It reads the subtitles printed on the video and writes an .srt with the same name next to it. Then it copies the video and the .srt to iCloud Drive > Scriptable > **Chinese Shadowing**.
3. On the iPhone, run Chinese Shadowing. Every video in that iCloud folder is in the list. A row shows the **short title**, and under it in small letters the day, the length and the line you are on, for example `10/12 · 4:37 · 10/133`. The script makes these names (the title comes from the same AI call that makes the Vietnamese) and keeps them in `videos.tsv` in the OneDrive folder; change a title there and run the script again to rename. Tap one: it opens. No file picker. (Why iCloud: on the iPhone a script can only read Scriptable's own folder. Files of OneDrive or Google Drive need the file picker, and that did not work.)
4. **Vietnamese under each line:** the script also asks an AI model (Kimi first, then Codex) for the Vietnamese meaning of every line, one call a video, and saves it as `<video>.vi.srt`. On the practice page the **Việt** button shows or hides it. You can fix a translation in that file and run the script again.
5. The first time, the video is copied to Scriptable's folder on the iPhone, so it plays offline and opens at the line where you stopped. **Delete a video** removes the lesson, that copy and the iCloud files (each video is about 10 to 15 MB). The one in OneDrive stays, and `make_srt.sh` does not send it again.

**Practice**
- The video is on top, the lines are below with pinyin. The line being spoken moves up right under the video. Tap a line (anywhere on it, also on its words) to jump there: while the video plays it goes on from that line; when it is stopped it plays just that line. **Repeat** plays it again; hold **Repeat** to loop it.
- To move in the video, as in YouTube: double-tap the left or right side of the video to go back or forward 10 seconds (tap again on that side for 10 more). One tap shows back 10 / play / forward 10 in the middle; they hide after 3 seconds. You can also drag the bar at the bottom of the video, tap a line, or use **Prev** / **Next**. A playing video plays on from there; a stopped one stays stopped and shows the new picture. The time shows in its lower left corner.
- Turn on **Shadow**: after each line the video waits (the line length plus 1 second) so you can say it, then plays the next line.
- **0.5× / 0.75× / 1×** change the speed. **pīnyīn** and **汉字** hide a row.
- In the line being played, tap a word for its meaning, **Listen** and **Save** (it goes to your words, like Add Word). Hold a word to change its pinyin.
- A lesson opens again at the line where you stopped.

**A long video as files (fast, no waiting when you jump to a line)**
For a long video (for example a YouTube talk), save it yourself and put it in My videos:
1. Save the video as .mp4 in OneDrive > **Chinese Shadowing** > **long** (480p is enough). If you can also get its Chinese subtitles as .srt, save them there with the same name (`talk.mp4`, `talk.srt`).
2. On the Mac, run `tools/long_video.sh`. It downloads nothing. It cuts the video into parts of 12 minutes and sends them to the iPhone. In My videos the parts read "talk (1/9)", "talk (2/9)" and so on.
3. Without an .srt it reads the subtitles printed on the picture (slow for a long video, and only when the video shows them).
4. The parts have no Vietnamese line (a long video is many AI calls). To translate one part, remove its line from `.vi-skip` in the Chinese Shadowing folder and run `tools/make_srt.sh`.

`tools/yt_get.sh "https://www.youtube.com/watch?v=..."` does steps 1 and 2 for a YouTube video (needs `brew install yt-dlp`). If YouTube asks to sign in, name one browser profile kept for this: `YT_BROWSER="chrome:Profile 7" tools/yt_get.sh "https://..."`. Press Allow (not Always Allow) when macOS asks for the Keychain password.

For your own study only: the video belongs to its maker.

## Add your own words

- **From any app:** select a Chinese word (in Pleco, Safari, WeChat...), tap **Share**, then **Run Script** (Scriptable), then **Add Word**. Pinyin and meaning are filled in. Tap **Save**.
- **By typing:** run `Add Word` in Scriptable and type the word.

If Scriptable is not in the share menu, scroll to the end of the app row, tap **More**, and turn on **Scriptable**.

Your words are saved in `mywords.txt` and show up in the widget with your levels. Updates never remove them.

## Optional: different levels per widget

In a widget's settings, type a level in **Parameter**, for example `hsk4` or `hsk3,hsk4`. That widget then uses those levels; the others follow the menu.

## Common questions

**How often does the word change?** iOS decides when widgets refresh, usually every 5 to 30 minutes.

**The widget says "No words yet".** Open Scriptable, run `Hourly Words` once with internet, then wait for the next refresh.

**Write button does nothing.** It opens the script called `Write`. Keep that name, and run `Install` once if you do not have `Write` yet.

**Listen has no sound.** Listen uses the Chinese voice of the iPhone and also works in silent mode. Turn up the volume. If it is still quiet, download a Chinese voice: Settings > Accessibility > Spoken Content > Voices > Chinese.

**How do I see my progress?** Run `Hourly Words` and tap **Progress**. It shows how many words you have seen and marked known in each level.

**Where do the meanings come from?** Meanings and pinyin from CC-CEDICT, example sentences from Tatoeba. Both are free, open projects.

**Is there a Mac version?** Yes, but you build it yourself in Terminal. See "Mac setup" in [README.md](README.md).
