/* On-demand browser-side conversion for video formats Chrome cannot play
 * (MKV, HEVC/H.265, AV1, AVI, MOV with unsupported codecs).
 * Loads ffmpeg.wasm only when needed — nothing is downloaded for normal MP4/WebM files. */
(function () {
  "use strict";

  const FFMPEG_JS = "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.11.6/dist/ffmpeg.min.js";
  const CORE_JS = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js";

  let ffmpeg = null;
  let loading = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) return resolve();
      const script = document.createElement("script");
      script.src = src;
      script.crossOrigin = "anonymous";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Could not download the video converter."));
      document.head.appendChild(script);
    });
  }

  async function getFFmpeg(onStatus) {
    if (ffmpeg && ffmpeg.isLoaded()) return ffmpeg;
    if (!loading) {
      loading = (async () => {
        onStatus("Downloading video converter (one time)…");
        await loadScript(FFMPEG_JS);
        if (!window.FFmpeg || !window.FFmpeg.createFFmpeg) {
          throw new Error("The video converter did not load.");
        }
        ffmpeg = window.FFmpeg.createFFmpeg({
          corePath: CORE_JS,
          logger: () => {},
          progress: ({ ratio }) => {
            if (ratio > 0 && ratio < 1) onStatus(`Converting video… ${Math.round(ratio * 100)}%`);
          },
        });
        await ffmpeg.load();
        return ffmpeg;
      })().catch((err) => {
        loading = null;
        throw err;
      });
    }
    return loading;
  }

  function extensionOf(file) {
    const name = (file.name || "").toLowerCase();
    const match = name.match(/\.([a-z0-9]{2,5})$/);
    if (match) return match[1];
    const type = file.type || "";
    if (type.includes("webm")) return "webm";
    if (type.includes("quicktime")) return "mov";
    if (type.includes("mpeg")) return "mp4";
    return "bin";
  }

  async function convert(file, onStatus) {
    const report = onStatus || (() => {});
    const instance = await getFFmpeg(report);
    const input = "source." + extensionOf(file);
    const output = "playable.mp4";

    report("Reading video file…");
    instance.FS("writeFile", input, await window.FFmpeg.fetchFile(file));
    report("Converting video… 0%");

    const common = [
      "-y",
      "-i", input,
      "-map", "0:v:0",
      "-map", "0:a?",
      "-t", "11",
      "-r", "24",
      "-pix_fmt", "yuv420p",
    ];
    let done = false;
    try {
      await instance.run(
        ...common,
        "-vf", "scale=512:-2",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28",
        "-c:a", "aac", "-b:a", "96k",
        "-movflags", "+faststart", output
      );
      done = true;
    } catch (err) {
      report("Retrying with a simpler encoder…");
      try {
        instance.FS("unlink", output);
      } catch (e) {
        /* nothing to clean up */
      }
    }
    if (!done) {
      await instance.run(
        ...common,
        "-vf", "scale=512:-2",
        "-c:v", "mpeg4", "-q:v", "5",
        "-c:a", "mp3", "-b:a", "96k", output
      );
    }

    const bytes = instance.FS("readFile", output);
    try {
      instance.FS("unlink", input);
      instance.FS("unlink", output);
    } catch (e) {
      /* cleanup is best effort */
    }
    report("Conversion complete.");
    return new File([bytes], "converted-video.mp4", { type: "video/mp4" });
  }

  // Build a single MP4 that can be sent directly in WhatsApp: picture/video + audio mixed in.
  async function buildVideo({ visualFile, visualKind, audioFile, start = 0, audioStart = 0, dur = 4, onStatus }) {
    const report = onStatus || (() => {});
    if (!visualFile || !audioFile) throw new Error("A visual and an audio file are required.");
    const instance = await getFFmpeg(report);
    const stamp = Date.now().toString(36);
    const visualName = `v${stamp}.${extensionOf(visualFile)}`;
    const audioName = `a${stamp}.${extensionOf(audioFile)}`;
    const output = `out${stamp}.mp4`;
    const length = Math.max(0.4, Math.min(10, Number(dur) || 4));

    report("Preparing video with sound…");
    instance.FS("writeFile", visualName, await window.FFmpeg.fetchFile(visualFile));
    instance.FS("writeFile", audioName, await window.FFmpeg.fetchFile(audioFile));

    let videoInput;
    if (visualKind === "image") videoInput = ["-loop", "1", "-i", visualName];
    else if (visualKind === "gif") videoInput = ["-ignore_loop", "0", "-i", visualName];
    else videoInput = ["-ss", String(Math.max(0, start)), "-i", visualName];

    const common = [
      "-y",
      ...videoInput,
      "-ss", String(Math.max(0, audioStart)),
      "-i", audioName,
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-t", String(length),
      "-vf", "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black,fps=24",
    ];
    const tailAac = ["-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", output];
    const tailMp3 = ["-c:a", "mp3", "-b:a", "96k", "-shortest", "-movflags", "+faststart", output];

    report("Encoding video with sound…");
    let bytes;
    try {
      try {
        await instance.run(
          ...common,
          "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-pix_fmt", "yuv420p",
          ...tailAac
        );
      } catch (err) {
        report("Retrying with a simpler encoder…");
        await instance.run(
          ...common,
          "-c:v", "mpeg4", "-q:v", "5", "-pix_fmt", "yuv420p",
          ...tailMp3
        );
      }
      bytes = instance.FS("readFile", output);
    } finally {
      for (const name of [visualName, audioName, output]) {
        try {
          instance.FS("unlink", name);
        } catch (e) {
          /* best effort cleanup */
        }
      }
    }
    report("Video ready.");
    return new File([bytes], "whatsapp-video-with-audio.mp4", { type: "video/mp4" });
  }

  window.WAAS_TRANSCODE = { convert, buildVideo };
})();
