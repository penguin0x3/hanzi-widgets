# Add a video to Chinese Shadowing

The app plays video files from **My videos**. It does not play YouTube links. Every video goes
through the Mac first: the tools here make the subtitles, cut long videos and send the files to
the iPhone. The videos stay in your own folders and never go into this repo.

Needs a Mac with ffmpeg (`brew install ffmpeg`). Subtitles from the picture use Apple Vision,
which is built into macOS.

## Folders

- On the Mac: OneDrive > Personal > projects > shadow > **videos** (set `SHADOW_DIR` to use another folder).
  - `long/`: long videos to cut. `long/done/`: the ones already cut.
  - `videos.tsv`: the title of each video. `.sent-to-iphone`: what was sent.
- On the iPhone: iCloud Drive > Scriptable > **Chinese Shadowing**. Every video there is in My videos.

## Which route

| You have | Route |
|---|---|
| A short video you saved (for example from Red Note) | A |
| A long video file (a talk, a podcast) | B |
| A YouTube link | C |

### A. Short video

1. Put the video in the **Chinese Shadowing** folder.
2. Run `tools/make_srt.sh`. It reads the subtitles printed on the picture, writes `<video>.srt`
   next to it and copies both files to the iPhone folder.

### B. Long video

1. Put the .mp4 in `long/` (480p is enough). If you have its Chinese subtitles as .srt, put them
   next to it with the same name (`talk.mp4`, `talk.srt`). Without an .srt the tool reads the
   picture: slow, and it works only if the video shows subtitles.
2. Run `tools/long_video.sh` (12-minute parts; `tools/long_video.sh 8` for 8 minutes). It cuts at
   gaps between lines, names the parts "talk (1/9)", "talk (2/9)" and so on, moves the original to
   `long/done/` and sends the parts.

### C. YouTube link

`tools/yt_get.sh "https://www.youtube.com/watch?v=..."` downloads the video at 480p with
YouTube's Chinese captions, then does route B. It needs `yt-dlp` (`brew install yt-dlp`). If
YouTube asks you to sign in, see the header of `tools/yt_get.sh`. Or save the video yourself and
use route B.

## While it runs

- Run one tool at a time.
- If a part comes out broken (a file of a few bytes), delete that part and run the same command
  again: finished parts are skipped.

## Check before you open the app

1. Each new video or part has its .mp4 and .srt in both folders.
2. `ffprobe <file>.mp4` reads each new video.
3. Each .srt has lines.
4. Each title in `videos.tsv` reads well. Change a title there and run `tools/make_srt.sh` again.

Then on the iPhone: run Chinese Shadowing, open My videos, tap the new video.

## After a video is in

- Rename: edit `videos.tsv`, run `tools/make_srt.sh`.
- Send again a video you deleted on the iPhone: remove its line from `.sent-to-iphone`, run
  `tools/make_srt.sh`.
- Fix a wrong subtitle: edit the .srt in the Mac folder and run `tools/make_srt.sh`. A changed
  file is sent again by itself while the video is still on the iPhone.

For your own study only: each video belongs to its maker.
