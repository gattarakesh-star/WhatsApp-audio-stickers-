/* WhatsApp Audio Sticker Studio — UI orchestration.
 * All media processing is delegated to window.WAAS (vendor/waas-convert.js).
 * Unsupported video containers are converted in-browser via window.WAAS_TRANSCODE (vendor/waas-transcode.js).
 * Primary deliverable: a single MP4 with audio mixed in, ready to attach in WhatsApp. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const engine = window.WAAS;

  const el = {
    capability: $("capability"),
    capabilityText: $("capability-text"),
    visualInput: $("visual-input"),
    visualDrop: $("visual-drop"),
    visualName: $("visual-name"),
    visualMeta: $("visual-meta"),
    btnReplace: $("btn-replace"),
    btnClear: $("btn-clear"),
    vtVideo: $("vt-video"),
    vtWave: $("vt-wave"),
    vtDimLeft: $("vt-dim-left"),
    vtDimRight: $("vt-dim-right"),
    vtSelection: $("vt-selection"),
    vtHandleStart: $("vt-handle-start"),
    vtHandleEnd: $("vt-handle-end"),
    vtPlayhead: $("vt-playhead"),
    vtTip: $("vt-tip"),
    vtPlay: $("vt-play"),
    vtFull: $("vt-full"),
    vtFromCursor: $("vt-from-cursor"),
    vtLast2s: $("vt-last-2s"),
    vtLoop: $("vt-loop"),
    vtLoopText: $("vt-loop-text"),
    vtLenButtons: Array.from(document.querySelectorAll("[data-vlen]")),
    vtFull: $("vt-full"),
    trimStart: $("trim-start"),
    trimEnd: $("trim-end"),
    btnStartDec: $("btn-start-dec"),
    btnStartInc: $("btn-start-inc"),
    btnSetIn: $("btn-set-in"),
    btnEndDec: $("btn-end-dec"),
    btnEndInc: $("btn-end-inc"),
    btnSetOut: $("btn-set-out"),
    vtReadout: $("vt-readout"),
    audioInput: $("audio-input"),
    audioDrop: $("audio-drop"),
    audioName: $("audio-name"),
    audioMeta: $("audio-meta"),
    audioPreview: $("audio-preview"),
    trimStartAlt: $("trim-start-alt"),
    trimLengthAlt: $("trim-length-alt"),
    trimStartOut: $("trim-start-out"),
    trimLengthOut: $("trim-length-out"),
    trimNote: $("trim-note"),
    useNow: $("use-now"),
    fitMode: $("fit-mode"),
    corner: $("corner"),
    packName: $("pack-name"),
    author: $("author"),
    emoji: $("emoji"),
    gain: $("gain"),
    gainOut: $("gain-out"),
    bitrate: $("bitrate"),
    normalize: $("normalize"),
    fade: $("fade"),
    still: $("still"),
    resultVideo: $("result-video"),
    resultImage: $("result-image"),
    resultAudio: $("result-audio"),
    downloadMp4: $("download-mp4"),
    downloadWebp: $("download-webp"),
    downloadOgg: $("download-ogg"),
    resetBtn: $("reset-btn"),
    panel: $("wa-panel"),
    themeToggle: $("theme-toggle"),
    closePanel: $("close-panel"),
    tabSubtitle: $("tab-subtitle"),
    step1: $("step-1"),
    step2: $("step-2"),
    step3: $("step-3"),
    step4: $("step-4"),
    step1Title: $("step1-title"),
    audioSection: $("audio-section"),
    styleSection: $("style-section"),
    createSection: $("create-section"),
    fitChips: $("fit-chips"),
    cornerChips: $("corner-chips"),
    normalizeChip: $("normalize-chip"),
    fadeChip: $("fade-chip"),
    analyzeBtn: $("analyze-btn"),
    diagnosticsLog: $("diagnostics-log"),
    createBtn: $("create-btn"),
    status: $("status"),
    progressWrap: $("progress-wrap"),
    progressBar: $("progress-bar"),
    result: $("result"),
    resultSummary: $("result-summary"),
    videoTrimField: $("video-trim-field"),
  };

  const state = {
    visualFile: null,
    visualKind: null,
    visualDuration: 0,
    visualUrl: null,
    audioFile: null,
    audioUrl: null,
    audioInfo: null,
    audioFromVideo: false,
    crop: null,
    mediaW: 1,
    mediaH: 1,
    videoTrim: { start: 0, dur: 4 },
    videoDuration: 0,
    videoUrl: null,
    resultUrls: [],
    busy: false,
    capable: false,
    statusKind: "",
    tab: "video-sound",
    loop: true,
  };

  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const fmtTime = (s) => `${(Number(s) || 0).toFixed(1)}s`;
  const fmtBytes = (n) => (n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1000).toFixed(0)} KB` : `${(n / 1e6).toFixed(1)} MB`);

  // Never let a single slow decode leave the UI stuck on "Reading…".
  function withTimeout(promise, ms, fallback) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
    ]);
  }

  function setStatus(msg, kind = "") {
    el.status.textContent = msg;
    state.statusKind = kind;
    el.status.style.color = kind === "error" ? "#ff9b9b" : kind === "ok" ? "#63e6be" : "";
    if (engine && typeof engine.log === "function") {
      engine.log("info", "status", { msg, kind });
    }
  }

  function progress(label, frac) {
    const pct = Math.round(clamp(frac, 0, 1) * 100);
    el.progressBar.style.width = `${pct}%`;
    setStatus(label);
  }

  function hideProgress() {
    el.progressWrap.hidden = true;
    el.progressBar.style.width = "0%";
  }

  function revoke(url) {
    if (url) URL.revokeObjectURL(url);
  }

  function clearResult() {
    for (const url of state.resultUrls) revoke(url);
    state.resultUrls = [];
    el.result.hidden = true;
    el.resultVideo.pause();
    el.resultVideo.hidden = true;
    el.resultVideo.removeAttribute("src");
    el.resultImage.hidden = true;
    el.resultImage.removeAttribute("src");
    el.resultAudio.hidden = true;
    el.resultAudio.removeAttribute("src");
    el.downloadMp4.removeAttribute("href");
    el.downloadWebp.removeAttribute("href");
    el.downloadOgg.removeAttribute("href");
  }

  function setDrop(drop, name, meta, kind) {
    drop.classList.toggle("loaded", kind === "loaded");
    drop.classList.toggle("error", kind === "error");
    if (name != null) el.visualName.textContent = name;
    if (meta != null) el.visualMeta.textContent = meta;
    el.btnReplace.hidden = kind !== "loaded";
    el.btnClear.hidden = kind !== "loaded";
  }

  const TABS = {
    "video-sound": {
      title: "Select Video",
      subtitle: "Clip any video with its built-in audio into an animated WhatsApp audio sticker.",
      accept: "video/*,.mp4,.webm,.mov,.mkv,.m4v,.avi,.ogv,.3gp,.flv,.wmv,.mpeg,.mpg,.mts,.ts",
      drop: "Drop a video here, or click to browse",
      hint: "Any video format — MKV, HEVC, AV1, AVI, MOV and more are converted in your browser if needed.",
      icon: "🎬",
      video: true,
      audio: false,
    },
    "image-audio": {
      title: "Select Image",
      subtitle: "Pair a picture or GIF with your own audio clip.",
      accept: "image/*,.gif,.webp,.png,.jpg,.jpeg",
      drop: "Drop an image or GIF here, or click to browse",
      hint: "GIF, WebP, JPG, PNG — we'll ask for a sound in Step 2",
      icon: "🖼️",
      video: false,
      audio: true,
    },
    "video-gif-audio": {
      title: "Select Video / GIF",
      subtitle: "Clip a video or GIF and pair it with a separate sound track.",
      accept: "video/*,image/*,.gif,.webp,.mp4,.webm,.mov",
      drop: "Drop a video or GIF here, or click to browse",
      hint: "MP4, WebM, MOV, GIF — then add your audio in Step 2",
      icon: "🎞️",
      video: true,
      audio: true,
    },
  };

  function updateSteps() {
    const ready = !!state.visualFile && !!state.visualKind;
    for (const step of [el.step2, el.step3, el.step4]) step.classList.toggle("unlocked", ready);
    const cfg = TABS[state.tab];
    el.styleSection.hidden = !ready;
    el.createSection.hidden = !ready;
    el.videoTrimField.hidden = !(ready && cfg.video && state.visualKind === "video");
    el.audioSection.hidden = !(ready && cfg.audio);
  }

  function applyTab(tab, clearMedia = true) {
    const cfg = TABS[tab];
    if (!cfg) return;
    state.tab = tab;
    document.querySelectorAll(".wa-tab").forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    el.tabSubtitle.textContent = cfg.subtitle;
    el.step1Title.textContent = cfg.title;
    el.visualInput.accept = cfg.accept;
    el.visualName.textContent = cfg.drop;
    el.visualMeta.textContent = cfg.hint;
    const icon = el.visualDrop.querySelector(".dz-icon");
    if (icon) icon.textContent = cfg.icon;
    if (clearMedia) resetMedia();
    updateSteps();
    el.createBtn.disabled = true;
  }

  function resetMedia() {
    clearResult();
    state.visualFile = null;
    state.visualKind = null;
    state.visualDuration = 0;
    state.visualUrl = null;
    state.audioFile = null;
    state.audioInfo = null;
    state.audioFromVideo = false;
    revoke(state.visualUrl);
    revoke(state.audioUrl);
    revoke(state.videoUrl);
    state.visualUrl = null;
    state.audioUrl = null;
    el.visualInput.value = "";
    el.audioInput.value = "";
    el.vtVideo.pause();
    el.vtVideo.removeAttribute("src");
    el.vtVideo.load();
    state.videoUrl = null;
    state.videoDuration = 0;
    setDrop(el.visualDrop, null, null, "");
    setDrop(el.audioDrop, null, null, "");
    state.statusKind = "";
    setStatus("Add a picture or video to get started.");
    el.videoTrimField.hidden = true;
    el.audioSection.hidden = true;
    el.styleSection.hidden = true;
    el.createSection.hidden = true;
  }

  function guessKind(file) {
    if (engine.isAnimationFile && engine.isAnimationFile(file)) return "gif";
    if (engine.isVideoFile && engine.isVideoFile(file)) return "video";
    if (engine.isImageFile && engine.isImageFile(file)) return "image";
    return null;
  }

  function isVideoDecodeError(err) {
    const message = err && err.message ? err.message : String(err);
    return /could not decode|format error|unsupported|decode|timed out|could not read this video/i.test(message);
  }

  function updateCreateButton() {
    updateSteps();
    const ready = !!state.visualFile && !!state.visualKind && state.capable && !state.busy;
    el.createBtn.disabled = !ready;
    if (state.busy || state.statusKind === "ok" || state.statusKind === "error") return;
    if (!state.capable) setStatus("This browser is missing the codecs needed to create stickers.");
    else if (!state.visualFile) setStatus("Add a picture, video, or generate a gradient cover.");
    else if (!state.audioFile) setStatus("No sound added — video audio or a silent track will be used.");
    else setStatus("Ready to create.");
  }

  async function checkCapabilities() {
    if (!engine || typeof engine.capabilities !== "function") {
      state.capable = false;
      el.capability.hidden = false;
      el.capabilityText.textContent = "The encoding engine did not load. Try reloading the page.";
      return;
    }
    let caps = {};
    try {
      caps = await engine.capabilities();
    } catch (err) {
      caps = { error: err.message };
    }
    const ok = caps.webCodecsAudio === true && caps.opus === true && caps.webpEncode === "image/webp";
    state.capable = !!ok;
    if (!ok) {
      el.capability.hidden = false;
      el.capabilityText.textContent =
        "Opus/WebP encoding is not available here. Use a recent Chrome, Edge or Brave browser on desktop. " +
        (caps.error ? `Details: ${caps.error}` : "");
    }
    updateCreateButton();
  }

  // ---------------------------------------------------------------- video thumbnail
  function videoThumbnail(file) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      const url = URL.createObjectURL(file);
      let settled = false;
      const finish = (canvas) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        v.removeAttribute("src");
        v.load();
        resolve(canvas);
      };
      const timer = setTimeout(() => finish(null), 12000);
      v.onloadedmetadata = () => {
        try { v.currentTime = Math.min(0.5, Math.max(0, v.duration - 0.1)); } catch (e) {}
      };
      v.onseeked = () => {
        const c = new OffscreenCanvas(Math.min(v.videoWidth || 512, 512), Math.min(v.videoHeight || 512, 512));
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(v, 0, 0, c.width, c.height);
        finish(c);
      };
      v.onerror = () => finish(null);
      v.src = url;
    });
  }

  // ---------------------------------------------------------------- audio extraction
  async function extractAudioFromVideo(file, duration, start = 0) {
    let buffer;
    try {
      buffer = await withTimeout(engine.decodeAudioFile(file), 6000, null);
      if (!buffer) throw new Error("Direct decode timed out.");
    } catch (err) {
      if (!engine.captureVideoAudioFallback) throw new Error("Video audio extraction is unavailable.");
      const length = Math.min(10, Math.max(0.5, duration || 10));
      buffer = await withTimeout(engine.captureVideoAudioFallback(file, start, length), 14000, null);
    }
    if (!buffer || !buffer.length) throw new Error("No audio track was detected in this video.");
    return audioBufferToWavFile(buffer);
  }

  async function audioBufferToWavFile(buffer) {
    const channels = Math.min(2, buffer.numberOfChannels);
    const samples = buffer.length;
    const dataSize = samples * channels * 2;
    const array = new ArrayBuffer(44 + dataSize);
    const view = new DataView(array);
    const write = (offset, text) => {
      for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };
    write(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    write(8, "WAVE");
    write(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, buffer.sampleRate, true);
    view.setUint32(28, buffer.sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    write(36, "data");
    view.setUint32(40, dataSize, true);
    const tracks = [];
    for (let c = 0; c < channels; c++) tracks.push(buffer.getChannelData(c));
    let offset = 44;
    for (let i = 0; i < samples; i++) {
      for (let c = 0; c < channels; c++) {
        const value = Math.max(-1, Math.min(1, tracks[c][i]));
        view.setInt16(offset, value < 0 ? value * 0x8000 : value * 0x7fff, true);
        offset += 2;
      }
    }
    return new File([array], "video-audio.wav", { type: "audio/wav" });
  }

  async function makeSilentWav(seconds) {
    const rate = 48000;
    const duration = clamp(Number(seconds) || 4, 0.4, 10);
    const samples = Math.max(1, Math.round(duration * rate));
    const buffer = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buffer);
    const write = (offset, text) => {
      for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };
    write(0, "RIFF");
    view.setUint32(4, 36 + samples * 2, true);
    write(8, "WAVE");
    write(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    write(36, "data");
    view.setUint32(40, samples * 2, true);
    return new File([buffer], "silence.wav", { type: "audio/wav" });
  }

  async function dataUrlToFile(dataUrl, name, type) {
    const blob = await (await fetch(dataUrl)).blob();
    return new File([blob], name, { type });
  }

  // ---------------------------------------------------------------- step 2 trimmer
  function renderVideoTrim() {
    const dur = state.videoDuration || 0;
    const wrap = el.vtVideo.parentElement;
    if (!dur) {
      el.vtSelection.style.width = "0%";
      el.vtHandleStart.style.left = "0%";
      el.vtHandleEnd.style.right = "0%";
      el.vtPlayhead.style.left = "0%";
      el.vtDimLeft.style.width = "0%";
      el.vtDimRight.style.width = "0%";
      el.trimStart.value = 0;
      el.trimEnd.value = 0;
      el.vtReadout.textContent = `Selected: 0.0 s`;
      return;
    }
    const startPct = (state.videoTrim.start / dur) * 100;
    const endPct = ((state.videoTrim.start + state.videoTrim.dur) / dur) * 100;
    const selW = Math.max(0, endPct - startPct);
    el.vtSelection.style.left = `${startPct}%`;
    el.vtSelection.style.width = `${selW}%`;
    el.vtHandleStart.style.left = `${startPct}%`;
    el.vtHandleEnd.style.right = `${100 - endPct}%`;
    el.trimStart.value = state.videoTrim.start.toFixed(1);
    el.trimEnd.value = (state.videoTrim.start + state.videoTrim.dur).toFixed(1);
    el.vtReadout.textContent = `Selected: ${fmtTime(state.videoTrim.dur)}`;
    // playhead position = start of selection
    el.vtPlayhead.style.left = `${startPct}%`;
    el.vtDimLeft.style.width = `${startPct}%`;
    el.vtDimRight.style.width = `${100 - endPct}%`;
  }

  function applyVideoPreset(length) {
    if (!state.videoDuration) return;
    state.videoTrim = { start: 0, dur: Math.min(length, state.videoDuration) };
    stopVideoPreview();
    el.vtVideo.currentTime = state.videoTrim.start;
    renderVideoTrim();
  }

  let videoPreviewRaf = null;
  let videoPreviewPlaying = false;
  function stopVideoPreview() {
    videoPreviewPlaying = false;
    if (videoPreviewRaf) cancelAnimationFrame(videoPreviewRaf);
    videoPreviewRaf = null;
    el.vtVideo.pause();
  }

  function startVideoPreview() {
    if (!state.videoDuration || videoPreviewPlaying) return;
    videoPreviewPlaying = true;
    const start = state.videoTrim.start;
    const end = start + state.videoTrim.dur;
    const loop = state.loop;
    el.vtVideo.currentTime = start;
    el.vtVideo.play().catch(() => {});
    const tick = () => {
      if (!videoPreviewPlaying) return;
      const t = el.vtVideo.currentTime;
      const pct = (t / state.videoDuration) * 100;
      el.vtPlayhead.style.left = `${pct}%`;
      if (t >= end) {
        if (loop) { el.vtVideo.currentTime = start; }
        else { videoPreviewPlaying = false; el.vtVideo.pause(); return; }
      }
      videoPreviewRaf = requestAnimationFrame(tick);
    };
    videoPreviewRaf = requestAnimationFrame(tick);
  }

  function updateVideoPreviewTime() {
    if (!state.videoDuration) return;
    const pct = (el.vtVideo.currentTime / state.videoDuration) * 100;
    el.vtPlayhead.style.left = `${pct}%`;
    if (el.vtTip) el.vtTip.textContent = fmtTime(el.vtVideo.currentTime);
  }

  // ---------------------------------------------------------------- showVideoTrim
  async function showVideoTrim(file, duration) {
    const url = URL.createObjectURL(file);
    revoke(state.videoUrl);
    state.videoUrl = url;
    el.vtVideo.src = url;
    el.vtVideo.load();
    state.videoDuration = duration;
    state.videoTrim = { start: 0, dur: Math.min(4, duration) };
    el.videoTrimField.hidden = false;
    renderVideoTrim();
    el.vtVideo.onseeked = updateVideoPreviewTime;
    el.vtVideo.ontimeupdate = updateVideoPreviewTime;
  }

  async function setVisualPreview(file, dataUrl) {
    // no-op: no separate preview image in this layout
  }

  async function makeGradientCover() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 512, 512);
    gradient.addColorStop(0, "#00a884");
    gradient.addColorStop(0.55, "#076c5c");
    gradient.addColorStop(1, "#063d33");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#ffffff";
    for (const [x, y, r] of [[90, 110, 150], [430, 400, 190], [380, 70, 70]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const dataUrl = canvas.toDataURL("image/webp", 0.8);
    const blob = await (await fetch(dataUrl)).blob();
    return { file: new File([blob], "gradient-cover.webp", { type: "image/webp" }), dataUrl };
  }

  // ---------------------------------------------------------------- handleVisualFile
  async function handleVisualFile(file) {
    if (!file) return;
    const originalFile = file;
    let convertedInBrowser = false;
    clearResult();
    el.videoTrimField.hidden = true;
    revoke(state.videoUrl);
    state.videoUrl = null;
    state.videoDuration = 0;

    // Be forgiving: a sound dropped into the visual box is routed to the audio box.
    if (engine.isAudioFile(file)) {
      await handleAudioFile(file);
      return;
    }

    // Unlock steps 2–4 immediately. Slow probing must never leave Step 2 greyed out.
    const guessed = guessKind(file);
    if (guessed) {
      state.visualFile = file;
      state.visualKind = guessed;
      updateCreateButton();
    }

    setStatus("Reading your media…");
    try {
      let kind = null;
      let meta = `${fmtBytes(file.size)}`;
      let dataUrl = null;
      let duration = 0;
      let mediaW = 1;
      let mediaH = 1;

      if (engine.isAnimationFile(file)) {
        const probe = await engine.probeAnimation(file);
        mediaW = probe.width || 1;
        mediaH = probe.height || 1;
        if (probe.animated) {
          kind = "gif";
          duration = probe.duration || 0;
          meta = `Animated · ${duration ? fmtTime(duration) + " · " : ""}${fmtBytes(file.size)}`;
        } else {
          kind = "image";
        }
      } else if (engine.isImageFile(file) || (file.type || "").startsWith("image/")) {
        kind = "image";
        const probe = await engine.probeImage(file);
        mediaW = probe.width || 1;
        mediaH = probe.height || 1;
      } else if (engine.isVideoFile(file) || (file.type || "").startsWith("video/")) {
        setStatus("Reading video…");
        let probe = null;
        let probeError = null;
        try {
          probe = await withTimeout(engine.probeVideo(file), 8000, null);
        } catch (err) {
          probeError = err;
          if (!isVideoDecodeError(err)) throw err;
        }

        // If the browser cannot play this container/codec, convert it locally with ffmpeg.wasm.
        if (!probe) {
          if (!window.WAAS_TRANSCODE || typeof window.WAAS_TRANSCODE.convert !== "function") {
            throw probeError || new Error("The video converter did not load. Reload the page and try again.");
          }
          if (probeError && !isVideoDecodeError(probeError)) throw probeError;
          setStatus("This video needs conversion for your browser…");
          try {
            const converted = await window.WAAS_TRANSCODE.convert(file, (msg) => setStatus(msg));
            if (!converted) throw new Error("The converter did not return a video.");
            file = converted;
            convertedInBrowser = true;
            setStatus("Checking the converted video…");
            probe = await withTimeout(engine.probeVideo(file), 12000, null);
            if (!probe) throw new Error("The converted video still could not be played.");
          } catch (convErr) {
            const message = convErr && convErr.message ? convErr.message : String(convErr);
            throw new Error(`Could not convert this video: ${message}`);
          }
        }

        kind = "video";
        duration = probe.duration || 0;
        mediaW = probe.width || 1;
        mediaH = probe.height || 1;
        setStatus("Preparing video preview…");
        dataUrl = await withTimeout(videoThumbnail(file), 8000, null);
        meta = `Video · ${fmtTime(duration)} · ${fmtBytes(file.size)}${convertedInBrowser ? " · converted in browser" : ""}`;
        setStatus("Building the trimmer…");
        await withTimeout(showVideoTrim(file, duration), 8000, null);
      }

      if (!kind) throw new Error("Unsupported file. Use an image, GIF, or video.");

      state.visualFile = file;
      state.visualKind = kind;
      state.visualDuration = duration;
      // Switch tabs automatically like the reference extension when the file type changes.
      if (kind === "video" && state.tab === "image-audio") applyTab("video-sound", false);
      if ((kind === "image" || kind === "gif") && state.tab === "video-sound") applyTab("image-audio", false);
      setVisualPreview(file, dataUrl);
      setDrop(
        el.visualDrop,
        convertedInBrowser ? `${originalFile.name} (converted in browser)` : file.name,
        meta,
        "loaded"
      );
      updateCreateButton();

      if (kind === "video") {
        try {
          setStatus("Getting sound from the video…");
          const extracted = await withTimeout(extractAudioFromVideo(file, duration, 0), 16000, null);
          if (!extracted) throw new Error("Video audio took too long to extract.");
          await withTimeout(handleAudioFile(extracted, { label: "Audio from video", fromVideo: true }), 10000, null);
          renderVideoTrim();
        } catch (err) {
          state.audioFromVideo = false;
          setStatus("Video sound unavailable — a silent track will be used if you create a sticker.", "error");
        }
      }
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      // NEVER clear the selection here. Even if preview/conversion fails,
      // Steps 2–4 must stay open for the user to continue.
      state.visualFile = originalFile;
      state.visualKind = guessKind(originalFile) || "video";
      el.videoTrimField.hidden = false;
      el.vtReadout.textContent = "Preview unavailable for this file — you can still continue.";
      setDrop(
        el.visualDrop,
        originalFile.name || "Selected video",
        `${message} — Steps 2–4 are open.`,
        "error"
      );
      setStatus(`${message} Steps 2–4 are open; preview may be unavailable.`, "error");
    } finally {
      // Always refresh the step states, even when probing failed.
      updateCreateButton();
    }
  }

  // ---------------------------------------------------------------- handleAudioFile
  async function handleAudioFile(file, options = {}) {
    if (!file) return;
    clearResult();
    state.audioFromVideo = !!options.fromVideo;
    setStatus("Decoding sound…");
    try {
      const info = await withTimeout(engine.probeAudio(file), 8000, null);
      if (!info) throw new Error("Could not decode this sound in time. Try an MP3 or WAV file.");
      state.audioFile = file;
      state.audioInfo = info;
      state.audioDuration = info.duration || 0;
      const url = URL.createObjectURL(file);
      revoke(state.audioUrl);
      state.audioUrl = url;
      el.audioPreview.src = url;
      el.audioPreview.hidden = false;
      el.audioPreview.controls = true;
      const label = options.label || file.name;
      const dur = info.duration || 0;
      el.audioName.textContent = label;
      el.audioMeta.textContent = `${fmtTime(dur)} · ${fmtBytes(file.size)} · ${info.channels || 1}ch ${Math.round(info.sampleRate || 0 / 1000)}kHz`;
      el.trimNote.hidden = true;
      updateCreateButton();
      return info;
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      el.audioFile = null;
      el.audioInfo = null;
      setDrop(el.audioDrop, "Could not read that sound", message, "error");
      setStatus(message, "error");
      updateCreateButton();
    }
  }

  // ---------------------------------------------------------------- buildParams (sticker files)
  async function buildParams(forceSilent = false) {
    const hasAudioFile = !!state.audioFile;
    const audioDuration = hasAudioFile && state.audioInfo && state.audioInfo.duration
      ? state.audioInfo.duration
      : !hasAudioFile && state.videoDuration
        ? state.videoTrim.dur || state.videoDuration
        : 10;
    let dur;
    if (hasAudioFile) dur = Math.min(audioDuration, clamp(Number(el.trimLengthAlt.value) || 4, 0.1, 10));
    else if (state.videoDuration) dur = clamp(state.videoTrim.dur || 4, 0.4, 10);
    else dur = clamp(Number(el.trimLengthAlt.value) || 4, 0.4, 10);
    let audioFile = state.audioFile;
    let start = clamp(Number(el.trimStartAlt.value) || 0, 0, Math.max(0, audioDuration - dur));

    // No sound uploaded: use the video's own audio when possible, otherwise silence.
    if (!audioFile && !forceSilent && state.visualKind === "video" && state.videoTrim.dur > 0) {
      audioFile = state.visualFile;
      start = state.videoTrim.start;
    }
    if (!audioFile) {
      audioFile = await makeSilentWav(dur);
      start = 0;
    }
    const audio = { file: audioFile, start, dur };
    let visualFile = state.visualFile;
    let visualKind = state.visualKind;

    // The engine's "still" mode applies to image sources, so freeze a video's first frame first.
    if (el.still.checked && visualKind === "video") {
      const frame = await videoThumbnail(visualFile);
      if (frame) {
        visualFile = await dataUrlToFile(frame.toDataURL ? frame.toDataURL() : await (await fetch(frame)).blob(), "still-frame.webp", "image/webp");
        visualKind = "image";
      }
    }

    let visual;
    if (visualKind === "image") {
      visual = { kind: "image", file: visualFile };
    } else if (visualKind === "gif") {
      visual = { kind: "gif", file: visualFile, start: 0, dur: audio.dur };
    } else {
      visual = {
        kind: "video",
        file: visualFile,
        start: state.videoTrim.start,
        dur: state.videoTrim.dur,
      };
    }
    return {
      visual,
      audio,
      fit: "loop",
      mode: el.fitMode.value,
      corner: el.corner.value,
      crop: state.crop,
      fast: true,
      still: visualKind === "image",
      packName: el.packName.value.trim(),
      publisher: el.author.value.trim(),
      emojis: engine.parseEmojis ? engine.parseEmojis(el.emoji.value) : [el.emoji.value.trim() || "🔊"],
      audioOpts: {
        gain: Number(el.gain.value) / 100,
        normalize: el.normalize.checked,
        fadeMs: el.fade.checked ? 8 : 0,
        targetKbps: Number(el.bitrate.value) || 0,
      },
      onProgress: (label, frac) => progress(label, frac),
    };
  }

  // ---------------------------------------------------------------- buildWhatsAppVideo (single MP4)
  async function buildWhatsAppVideo() {
    if (!window.WAAS_TRANSCODE || typeof window.WAAS_TRANSCODE.buildVideo !== "function") {
      throw new Error("The video mixer did not load. Reload the page and try again.");
    }
    const audioDuration = (state.audioInfo && state.audioInfo.duration) || 0;
    const dur = clamp(
      state.visualKind === "video"
        ? state.videoTrim.dur || state.videoDuration || 4
        : audioDuration
          ? Math.min(audioDuration, Number(el.trimLengthAlt.value) || 4)
          : Number(el.trimLengthAlt.value) || 4,
      0.4,
      10
    );
    const start = clamp(
      state.videoTrim.start || 0,
      0,
      Math.max(0, (state.videoDuration || 0) - dur)
    );
    const audioFile = state.audioFile || (await makeSilentWav(dur));
    const audioStart = state.audioFromVideo
      ? start
      : clamp(Number(el.trimStartAlt.value) || 0, 0, Math.max(0, audioDuration - dur));
    return window.WAAS_TRANSCODE.buildVideo({
      visualFile: state.visualFile,
      visualKind: state.visualKind,
      audioFile,
      start,
      audioStart,
      dur,
      onStatus: (msg) => setStatus(msg),
    });
  }

  // ---------------------------------------------------------------- create button
  el.createBtn.addEventListener("click", async () => {
    if (state.busy || !state.capable || !state.visualFile) return;
    state.busy = true;
    el.createBtn.disabled = true;
    clearResult();
    state.statusKind = "";
    progress("Building your video and sticker…", 0.02);
    const usedVideoAudio = !state.audioFile && state.visualKind === "video";
    const baseName = (el.packName.value.trim() || "whatsapp-audio-sticker")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sticker";
    const watchdog = setInterval(() => {
      if (state.busy && state.statusKind !== "error" && state.statusKind !== "ok") {
        setStatus("Still building your video — this can take a few seconds…");
      }
    }, 6000);

    let result = null;
    let stickerError = null;
    let mp4File = null;
    let mp4Error = null;
    try {
      // 1. Sticker files (WebP + paired Opus) — keep these even if the MP4 step has problems.
      try {
        result = await withTimeout(engine.convert(await buildParams(false)), 120000, null);
        if (!result) throw new Error("Encoding took too long. Try a shorter clip.");
      } catch (err) {
        if (!usedVideoAudio) {
          stickerError = err;
        } else {
          setStatus("Video had no usable sound — retrying with a silent track…");
          progress("Using silent track…", 0.05);
          try {
            result = await withTimeout(engine.convert(await buildParams(true)), 120000, null);
            if (!result) throw new Error("Encoding took too long. Try a shorter clip.");
          } catch (err2) {
            stickerError = err2;
          }
        }
      }

      // 2. The main deliverable: one MP4 with the whole clip and audio mixed in.
      try {
        setStatus("Building video with sound for WhatsApp…");
        mp4File = await withTimeout(buildWhatsAppVideo(), 180000, null);
        if (!mp4File) throw new Error("Video encoding took too long.");
      } catch (err) {
        mp4Error = err;
      }

      if (!result && !mp4File) throw stickerError || mp4Error || new Error("Could not create your sticker.");

      if (result) {
        const webpUrl = URL.createObjectURL(result.webp);
        const oggUrl = URL.createObjectURL(result.ogg);
        state.resultUrls.push(webpUrl, oggUrl);
        el.resultImage.src = webpUrl;
        el.resultImage.hidden = false;
        el.resultAudio.src = oggUrl;
        el.resultAudio.hidden = false;
        el.downloadWebp.href = webpUrl;
        el.downloadWebp.download = `${baseName}.webp`;
        el.downloadOgg.href = oggUrl;
        el.downloadOgg.download = `${baseName}.ogg`;
      }

      if (mp4File) {
        const mp4Url = URL.createObjectURL(mp4File);
        state.resultUrls.push(mp4Url);
        el.resultVideo.src = mp4Url;
        el.resultVideo.hidden = false;
        el.downloadMp4.href = mp4Url;
        el.downloadMp4.download = `${baseName}.mp4`;
      }

      const parts = [];
      if (mp4File) parts.push(`MP4 ${fmtBytes(mp4File.size)}`);
      if (result) {
        const info = result.info || {};
        parts.push(
          `${info.isAnimated ? "Animated" : "Still"} ${info.side || 512}×${info.side || 512} sticker WebP ` +
            `${fmtBytes(info.webpBytes || 0)} · ${fmtBytes(info.oggBytes || 0)} Opus sound`
        );
      }
      el.resultSummary.textContent = parts.join(" · ");
      el.result.hidden = false;

      if (mp4File) setStatus("Video with sound ready — send the .mp4 directly in WhatsApp.", "ok");
      else if (result) {
        setStatus(
          `Sticker files ready, but MP4 video failed: ${mp4Error && mp4Error.message ? mp4Error.message : "unknown error"}`,
          "error"
        );
      }
      el.result.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      console.error(err);
      setStatus(err && err.message ? err.message : "Something went wrong while encoding.", "error");
    } finally {
      clearInterval(watchdog);
      state.busy = false;
      hideProgress();
      updateCreateButton();
    }
  });

  // ---------------------------------------------------------------- wiring
  function wireDrop(input, drop, handler) {
    input.addEventListener("change", () => {
      handler(input.files && input.files[0]);
      input.value = "";
    });
    for (const type of ["dragenter", "dragover"]) {
      drop.addEventListener(type, (ev) => {
        ev.preventDefault();
        drop.classList.add("drag");
      });
    }
    for (const type of ["dragleave", "drop"]) {
      drop.addEventListener(type, (ev) => {
        ev.preventDefault();
        drop.classList.remove("drag");
      });
    }
    drop.addEventListener("drop", (ev) => handler(ev.dataTransfer && ev.dataTransfer.files[0]));
  }

  wireDrop(el.visualInput, el.visualDrop, handleVisualFile);
  wireDrop(el.audioInput, el.audioDrop, handleAudioFile);

  el.btnReplace.addEventListener("click", () => el.visualInput.click());
  el.btnClear.addEventListener("click", () => {
    resetMedia();
    document.getElementById("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Step 2 trimmer controls
  el.vtPlay.addEventListener("click", () => {
    if (videoPreviewPlaying) { stopVideoPreview(); el.vtPlay.textContent = "▶ Play Clip"; }
    else { startVideoPreview(); el.vtPlay.textContent = "⏸ Pause"; }
  });
  el.vtFromCursor.addEventListener("click", () => {
    if (!state.videoDuration) return;
    state.videoTrim.start = el.vtVideo.currentTime;
    state.videoTrim.dur = Math.max(0.4, Math.min(state.videoDuration - state.videoTrim.start, state.videoTrim.dur || 4));
    renderVideoTrim();
  });
  el.vtLast2s.addEventListener("click", () => {
    if (!state.videoDuration) return;
    const d = Math.min(2, state.videoDuration);
    state.videoTrim = { start: Math.max(0, state.videoDuration - d), dur: d };
    renderVideoTrim();
  });
  el.vtLoop.addEventListener("change", () => { state.loop = el.vtLoop.checked; el.vtLoopText.textContent = state.loop ? "On" : "Off"; });

  document.querySelectorAll("[data-vlen]").forEach((button) => {
    button.addEventListener("click", () => applyVideoPreset(Number(button.dataset.vlen)));
  });
  el.vtFull.addEventListener("click", () => applyVideoPreset(state.videoDuration || 4));

  // Time input controls
  const clampTime = (v, max) => clamp(Number(v) || 0, 0, max);
  el.btnStartDec.addEventListener("click", () => {
    if (!state.videoDuration) return;
    const v = clampTime(el.trimStart.value, state.videoDuration) - 0.1;
    el.trimStart.value = v.toFixed(1);
    state.videoTrim.start = v;
    renderVideoTrim();
  });
  el.btnStartInc.addEventListener("click", () => {
    if (!state.videoDuration) return;
    const v = clampTime(el.trimStart.value, state.videoDuration) + 0.1;
    el.trimStart.value = v.toFixed(1);
    state.videoTrim.start = v;
    renderVideoTrim();
  });
  el.btnSetIn.addEventListener("click", () => {
    if (!state.videoDuration) return;
    const v = clampTime(el.trimStart.value, state.videoDuration);
    el.trimStart.value = v.toFixed(1);
    state.videoTrim.start = v;
    if (state.videoTrim.start + state.videoTrim.dur > state.videoDuration) {
      state.videoTrim.dur = state.videoDuration - state.videoTrim.start;
    }
    renderVideoTrim();
  });
  el.btnEndDec.addEventListener("click", () => {
    if (!state.videoDuration) return;
    const end = clampTime(el.trimEnd.value, state.videoDuration) - 0.1;
    el.trimEnd.value = end.toFixed(1);
    state.videoTrim.dur = Math.max(0.4, end - state.videoTrim.start);
    renderVideoTrim();
  });
  el.btnEndInc.addEventListener("click", () => {
    if (!state.videoDuration) return;
    const end = clampTime(el.trimEnd.value, state.videoDuration) + 0.1;
    el.trimEnd.value = end.toFixed(1);
    state.videoTrim.dur = Math.max(0.4, end - state.videoTrim.start);
    renderVideoTrim();
  });
  el.btnSetOut.addEventListener("click", () => {
    if (!state.videoDuration) return;
    const end = clampTime(el.trimEnd.value, state.videoDuration);
    el.trimEnd.value = end.toFixed(1);
    state.videoTrim.dur = Math.max(0.4, end - state.videoTrim.start);
    renderVideoTrim();
  });
  el.trimStart.addEventListener("change", () => {
    if (!state.videoDuration) return;
    const v = clampTime(el.trimStart.value, state.videoDuration);
    el.trimStart.value = v.toFixed(1);
    state.videoTrim.start = v;
    if (state.videoTrim.start + state.videoTrim.dur > state.videoDuration) {
      state.videoTrim.dur = state.videoDuration - state.videoTrim.start;
    }
    renderVideoTrim();
  });
  el.trimEnd.addEventListener("change", () => {
    if (!state.videoDuration) return;
    const end = clampTime(el.trimEnd.value, state.videoDuration);
    el.trimEnd.value = end.toFixed(1);
    state.videoTrim.dur = Math.max(0.4, end - state.videoTrim.start);
    renderVideoTrim();
  });

  // Click-to-scrub on video
  el.vtVideo.addEventListener("click", () => {
    if (videoPreviewPlaying) { stopVideoPreview(); el.vtPlay.textContent = "▶ Play Clip"; }
    else { el.vtVideo.play().catch(() => {}); }
  });

  // Trimfield click to scrub (on the wrapper)
  el.vtVideo.parentElement.addEventListener("click", (ev) => {
    if (ev.target === el.vtVideo || ev.target === el.vtWave) return;
    const rect = el.vtVideo.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const pct = clamp(x / rect.width, 0, 1);
    const t = pct * state.videoDuration;
    el.vtVideo.currentTime = t;
    updateVideoPreviewTime();
  });

  // Handle drag
  let drag = null;
  const startDrag = (side, clientX) => {
    drag = { side, startX: clientX, trimStart: state.videoTrim.start, trimDur: state.videoTrim.dur };
    el.vtVideo.pause();
    videoPreviewPlaying = false;
    el.vtPlay.textContent = "▶ Play Clip";
  };
  const doDrag = (clientX) => {
    if (!drag || !state.videoDuration) return;
    const rect = el.vtVideo.getBoundingClientRect();
    const dx = (clientX - drag.startX) / rect.width;
    const dur = state.videoDuration;
    if (drag.side === "start") {
      let s = clamp(drag.trimStart + dx * dur, 0, dur - 0.4);
      let d = Math.max(0.4, drag.trimStart + drag.trimDur - s);
      if (s + d > dur) { d = dur - s; }
      state.videoTrim = { start: s, dur: d };
    } else {
      let d = clamp(drag.trimDur + dx * dur, 0.4, dur - drag.trimStart);
      state.videoTrim = { start: drag.trimStart, dur: d };
    }
    renderVideoTrim();
  };
  const endDrag = () => { drag = null; };

  for (const h of [el.vtHandleStart, el.vtHandleEnd]) {
    h.addEventListener("pointerdown", (ev) => startDrag(ev.currentTarget.dataset.side, ev.clientX));
  }
  window.addEventListener("pointermove", (ev) => { if (drag) doDrag(ev.clientX); });
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  // Audio range controls (for image/audio tab)
  el.trimStartAlt.addEventListener("input", () => { el.trimStartOut.textContent = `${el.trimStartAlt.value}s`; });
  el.trimLengthAlt.addEventListener("input", () => { el.trimLengthOut.textContent = `${el.trimLengthAlt.value}s`; });
  document.querySelectorAll("[data-len]").forEach((button) => {
    button.addEventListener("click", () => {
      el.trimLengthAlt.value = button.dataset.len;
      el.trimLengthOut.textContent = `${button.dataset.len}s`;
    });
  });
  el.useNow.addEventListener("click", () => {
    if (!state.audioFile) return;
    el.trimStartAlt.value = el.vtVideo.currentTime.toFixed(1);
    el.trimStartOut.textContent = `${el.trimStartAlt.value}s`;
  });

  // Step 3 chips
  el.fitChips.querySelectorAll("[data-fit]").forEach((button) => {
    button.addEventListener("click", () => {
      el.fitMode.value = button.dataset.fit;
      el.fitChips.querySelectorAll("[data-fit]").forEach((b) => b.classList.toggle("active", b === button));
    });
  });
  el.cornerChips.querySelectorAll("[data-corner]").forEach((button) => {
    button.addEventListener("click", () => {
      el.corner.value = button.dataset.corner;
      el.cornerChips.querySelectorAll("[data-corner]").forEach((b) => b.classList.toggle("active", b === button));
    });
  });
  el.normalizeChip.addEventListener("click", () => {
    el.normalize.checked = !el.normalize.checked;
    el.normalizeChip.classList.toggle("active", el.normalize.checked);
  });
  el.fadeChip.addEventListener("click", () => {
    el.fade.checked = !el.fade.checked;
    el.fadeChip.classList.toggle("active", el.fade.checked);
  });
  el.analyzeBtn.addEventListener("click", () => {
    const advanced = el.analyzeBtn.closest(".wa-step-body").querySelector(".advanced");
    if (advanced) advanced.open = true;
    setStatus("Quality presets are picked automatically — click Create Sticker (Auto).");
  });
  el.gain.addEventListener("input", () => { el.gainOut.textContent = `${el.gain.value}%`; });

  // Emoji chips
  document.querySelectorAll("[data-emoji]").forEach((button) => {
    button.addEventListener("click", () => {
      el.emoji.value = button.dataset.emoji;
    });
  });

  // Theme toggle
  el.themeToggle.addEventListener("click", () => {
    const light = document.body.classList.toggle("light");
    el.themeToggle.textContent = light ? "☾" : "☀";
  });
  el.closePanel.addEventListener("click", () => {
    el.panel.hidden = true;
    el.panel.style.display = "none";
  });

  // Tabs
  document.querySelectorAll(".wa-tab").forEach((button) => {
    button.addEventListener("click", () => applyTab(button.dataset.tab));
  });

  // Diagnostics logger
  if (engine && typeof engine === "object") {
    engine.log = (level, event, data) => {
      const line = `${new Date().toLocaleTimeString()} ${level.toUpperCase()} ${event}${data ? " " + JSON.stringify(data) : ""}`;
      const log = el.diagnosticsLog;
      log.textContent = (log.textContent === "Ready." ? "" : log.textContent + "\n") + line;
      log.scrollTop = log.scrollHeight;
    };
  }

  el.resetBtn.addEventListener("click", () => {
    resetMedia();
    document.getElementById("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  window.addEventListener("beforeunload", () => {
    revoke(state.visualUrl);
    revoke(state.audioUrl);
    for (const url of state.resultUrls) revoke(url);
  });

  applyTab(state.tab, false);
  checkCapabilities();
})();
