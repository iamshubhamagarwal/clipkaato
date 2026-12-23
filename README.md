# ClipKaato

Cut one or many clips from your own video, right in the browser. There is no backend: the video never leaves the user's device.

- **Exact cut:** MP4 that starts on the exact frame (re-encoded).
- **Quick cut:** copies the original quality in seconds. It can only start on a keyframe, so it may start a little early.
- **MP3:** sound only, 128 to 320 kbps.
- Up to 20 clips at once, as separate files (ZIP) or merged into one, with an optional fade.
- Paste a list of timestamps such as `34:33 - 36:43 Intro`.

## Run it

```bash
npm install
npm run dev      # http://localhost:5180
npm test
npm run build    # output in dist/
```

## Deploy on Vercel

Import the repo and click Deploy. No root directory, environment variables or server are needed.

## How it works

| File | What it does |
|---|---|
| `src/lib/engine.js` | Cutting, MP3, merging and ZIP |
| `src/lib/clips.js` | Clip list parsing and validation |
| `src/lib/output.js` | File names and fades |
| `src/components/` | The page |

Exact cuts use the browser's own video encoder (WebCodecs, through [Mediabunny](https://mediabunny.dev)) and fall back to [ffmpeg.wasm](https://ffmpegwasm.netlify.app), which is slower but reads more formats. The ffmpeg core is about 32 MB, loads the first time it is needed, and is licensed GPL-2.0-or-later.
