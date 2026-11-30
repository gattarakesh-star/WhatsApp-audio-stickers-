# WhatsApp Audio Sticker Studio

A free, privacy-first website that turns a sound + picture, clip or GIF into a **single MP4 with audio that can be sent directly in WhatsApp**, plus optional WhatsApp sticker files. Everything runs in the browser; no file is uploaded to a server. Videos the browser cannot decode (MKV, HEVC, AV1, AVI, etc.) are converted locally with ffmpeg.wasm on demand.

Live format output:

- `sticker.webp` — 512×512 WebP with WhatsApp's `0x5741` EXIF metadata (pack name, publisher, emoji, `sound-sha256`)
- `sticker.ogg` — mono 48 kHz Opus audio, automatically bitrate-capped under WhatsApp's 1 MB limit

## Deploy to Vercel

This is a static site — no build command is required.

### Option A — GitHub integration (recommended)

1. Push this folder to a GitHub repository.
2. Go to https://vercel.com/new and **Import** that repository.
3. Framework preset: **Other** (or leave auto-detected).
4. Build command: leave empty. Output directory: `.` (root).
5. Click **Deploy**.

### Option B — Vercel CLI

```bash
npm i -g vercel
cd WhatsApp-audio-stickers-
vercel --prod
```

### Option C — Drag & drop

Visit https://vercel.com/new, choose **Drag & Drop**, and drop this folder onto the page.

## Run locally

```bash
python3 -m http.server 3000
# open http://localhost:3000
```

A Chromium-based browser (Chrome / Edge / Brave) is required because the encoder uses WebCodecs `AudioEncoder` and `OffscreenCanvas`.

## Project structure

```text
index.html              UI markup
styles.css              Theme and responsive layout
app.js                  Uploads, trimming, options, download flow
vendor/waas-convert.js   Browser-side WebP + Opus encoding engine
vendor/waas-transcode.js On-demand ffmpeg.wasm video compatibility converter
vercel.json              Vercel headers/caching config
NOTICE.md               Upstream attribution
```

## Important limitation

A website cannot directly inject a sticker into WhatsApp Web — that requires a browser extension with access to WhatsApp's internal APIs (like the referenced 4x4Tools extension). This site generates the same sticker files; users import/send them manually. Pairing-based direct sending could be added later as a separate companion service.

## License / attribution

See [NOTICE.md](./NOTICE.md). Independent tool, not affiliated with WhatsApp or Meta.
