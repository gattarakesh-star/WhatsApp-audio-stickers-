/* WhatsApp Audio Sticker Studio — UI orchestration.
 * All media processing is delegated to window.WAAS (vendor/waas-convert.js). */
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
    visualPreview: $("visual-preview"),
    gradientBtn: $("gradient-btn"),
    cropField: $("crop-field"),
    cropEditor: $("crop-editor"),
    cropImage: $("crop-image"),
    cropBox: $("crop-box"),
    cropFull: $("crop-full"),
    cropSquare: $("crop-square"),
    cropReadout: $("crop-readout"),
    videoTrimField: $("video-trim-field"),
    vtVideo: $("vt-video"),
    vtWave: $("vt-wave"),
    vtTrack: $("vt-track"),
    vtDimLeft: $("vt-dim-left"),
    vtDimRight: $("vt-dim-right"),
    vtSelection: $("vt-selection"),
    vtHandleStart: $("vt-handle-start"),
    vtHandleEnd: $("vt-handle-end"),
    vtPlayhead: $("vt-playhead"),
    vtTip: $("vt-tip"),
    vtPlay: $("vt-play"),
    vtFull: $("vt-full"),
    vtLoop: $("vt-loop"),
    vtReadout: $("vt-readout"),
    audioInput: $("audio-input"),
    audioDrop: $("audio-drop"),
    audioName: $("audio-name"),
    audioMeta: $("audio-meta"),
    audioPreview: $("audio-preview"),
    trimStart: $("trim-start"),
    trimLength: $("trim-length"),
    trimStartOut: $("trim-start-out"),
    trimLengthOut: $("trim-length-out"),
    trimNote: $("trim-note"),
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
    fastMode: $("fast-mode"),
    useNow: $("use-now"),
    createBtn: $("create-btn"),
    status: $("status"),
    progressWrap: $("progress-wrap"),
    progressBar: $("progress-bar"),
    result: $("result"),
    resultSummary: $("result-summary"),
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
  };

  const state = {
    visualFile: null,
    visualKind: null,
    visualDuration: 0,
    visualUrl: null,
    audioFile: null,
    audioInfo: null,
    audioUrl: null,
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
  }

  function progress(label, frac) {
    el.progressWrap.hidden = false;
    el.progressBar.style.width = `${clamp(frac || 0, 0, 1) * 100}%`;
    if (label) setStatus(label);
  }

  function hideProgress() {
    el.progressWrap.hidden = true;
    el.progressBar.style.width = "0%";
  }

  const TABS = {
    "video-sound": {
      title: "Select Video",
      subtitle: "Clip any video with its built-in audio into an animated WhatsApp audio sticker.",
      accept: "video/*,.mp4,.webm,.mov,.mkv,.m4v,.avi,.ogv,.3gp,.flv,.wmv,.mpeg,.mpg,.mts,.ts",
      drop: "Drop a video here, or click to browse",
      hint: "Any video format — MKV, HEVC, AV1, AVI, MOV and more are converted in your browser if needed. Image/GIF auto-switches tabs.",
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
    el.cropField.hidden = !(ready && (state.visualKind === "image" || state.visualKind === "gif"));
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
    state.audioFile = null;
    state.audioInfo = null;
    state.audioFromVideo = false;
    revoke(state.visualUrl);
    revoke(state.audioUrl);
    revoke(state.videoUrl);
    state.visualUrl = null;
    state.audioUrl = null;
    el.visualPreview.hidden = true;
    el.audioPreview.hidden = true;
    el.vtVideo.pause();
    el.vtVideo.removeAttribute("src");
    el.vtVideo.load();
    state.videoUrl = null;
    state.videoDuration = 0;
    setDrop(el.visualDrop, null, null, "");
    setDrop(el.audioDrop, null, null, "");
    state.statusKind = "";
    setStatus("Add a picture or video to get started.");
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
    if (name != null) name.textContent = name;
    if (meta != null) meta.textContent = meta;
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

  function setVisualPreview(file, dataUrl) {
    revoke(state.visualUrl);
    state.visualUrl = dataUrl ? null : URL.createObjectURL(file);
    el.visualPreview.src = dataUrl || state.visualUrl;
    el.visualPreview.hidden = false;
  }

  function videoThumbnail(file) {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      const url = URL.createObjectURL(file);
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        revoke(url);
        video.removeAttribute("src");
        video.load();
        resolve(value);
      };
      const timer = setTimeout(() => finish(null), 8000);
      video.onloadeddata = () => {
        try {
          video.currentTime = Math.min(0.12, Math.max(0, (video.duration || 1) / 3));
        } catch (err) {
          clearTimeout(timer);
          finish(null);
        }
      };
      video.onseeked = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, 512 / Math.max(video.videoWidth || 1, video.videoHeight || 1));
          canvas.width = Math.max(1, Math.round((video.videoWidth || 512) * scale));
          canvas.height = Math.max(1, Math.round((video.videoHeight || 512) * scale));
          canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
          finish(canvas.toDataURL("image/webp", 0.7));
        } catch (err) {
          finish(null);
        }
      };
      video.onerror = () => {
        clearTimeout(timer);
        finish(null);
      };
      video.src = url;
    });
  }

  function renderCrop() {
    const c = state.crop || { x: 0, y: 0, w: 1, h: 1 };
    el.cropBox.style.left = `${c.x * 100}%`;
    el.cropBox.style.top = `${c.y * 100}%`;
    el.cropBox.style.width = `${c.w * 100}%`;
    el.cropBox.style.height = `${c.h * 100}%`;
    el.cropReadout.textContent = state.crop ? `Crop ${Math.round(c.w * 100)}% × ${Math.round(c.h * 100)}%` : "Full frame";
  }

  function showCrop(src, width, height) {
    state.crop = null;
    state.mediaW = width || 1;
    state.mediaH = height || 1;
    el.cropImage.src = src;
    el.cropField.hidden = false;
    renderCrop();
  }

  let cropDrag = null;
  el.cropBox.addEventListener("pointerdown", (event) => {
    if (!state.visualFile) return;
    const handle = event.target.classList.contains("ch") ? event.target.dataset.h : null;
    cropDrag = {
      mode: handle ? "resize" : "move",
      handle,
      startX: event.clientX,
      startY: event.clientY,
      init: { ...(state.crop || { x: 0, y: 0, w: 1, h: 1 }) },
      rect: el.cropEditor.getBoundingClientRect(),
    };
    el.cropBox.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  el.cropBox.addEventListener("pointermove", (event) => {
    if (!cropDrag) return;
    const dx = (event.clientX - cropDrag.startX) / cropDrag.rect.width;
    const dy = (event.clientY - cropDrag.startY) / cropDrag.rect.height;
    const init = cropDrag.init;
    const MIN = 0.08;
    let crop;

    if (cropDrag.mode === "move") {
      crop = {
        x: clamp(init.x + dx, 0, 1 - init.w),
        y: clamp(init.y + dy, 0, 1 - init.h),
        w: init.w,
        h: init.h,
      };
    } else {
      let { x, y, w, h } = init;
      if (cropDrag.handle === "nw") { x = init.x + dx; y = init.y + dy; w = init.w - dx; h = init.h - dy; }
      if (cropDrag.handle === "ne") { y = init.y + dy; w = init.w + dx; h = init.h - dy; }
      if (cropDrag.handle === "sw") { x = init.x + dx; w = init.w - dx; h = init.h + dy; }
      if (cropDrag.handle === "se") { w = init.w + dx; h = init.h + dy; }
      w = clamp(w, MIN, 1 - x);
      h = clamp(h, MIN, 1 - y);
      x = clamp(x, 0, 1 - w);
      y = clamp(y, 0, 1 - h);
      crop = { x, y, w, h };
    }
    state.crop = crop;
    renderCrop();
  });

  const endCrop = () => { cropDrag = null; };
  el.cropBox.addEventListener("pointerup", endCrop);
  el.cropBox.addEventListener("pointercancel", endCrop);

  el.cropFull.addEventListener("click", () => {
    state.crop = null;
    renderCrop();
  });

  el.cropSquare.addEventListener("click", () => {
    const aspect = state.mediaW / state.mediaH;
    const w = Math.min(1, 1 / aspect);
    const h = Math.min(1, aspect);
    state.crop = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
    renderCrop();
  });

  function renderVideoTrim(syncAudio = true) {
    const duration = Math.max(0.05, state.videoDuration || 1);
    const trim = state.videoTrim;
    const startPct = (trim.start / duration) * 100;
    const endPct = ((trim.start + trim.dur) / duration) * 100;
    el.vtDimLeft.style.width = `${startPct}%`;
    el.vtDimRight.style.width = `${Math.max(0, 100 - endPct)}%`;
    el.vtSelection.style.left = `${startPct}%`;
    el.vtSelection.style.width = `${(trim.dur / duration) * 100}%`;
    el.vtHandleStart.style.left = `${startPct}%`;
    el.vtHandleEnd.style.left = `${endPct}%`;
    el.vtPlayhead.style.left = `${clamp((el.vtVideo.currentTime || 0) / duration, 0, 1) * 100}%`;
    el.vtReadout.textContent = `${fmtTime(trim.start)} → ${fmtTime(trim.start + trim.dur)} · ${fmtTime(trim.dur)} selected`;
    if (syncAudio && state.audioFromVideo && state.audioInfo) {
      const audioLength = state.audioInfo.duration || duration;
      el.trimStart.value = String(clamp(trim.start, 0, Math.max(0, audioLength - 0.1)));
      el.trimLength.value = String(clamp(trim.dur, 0.4, Math.min(10, audioLength)));
      syncTrim();
    }
  }

  function drawVideoWave(peaks) {
    const track = el.vtTrack;
    const canvas = el.vtWave;
    const width = track.clientWidth;
    const height = track.clientHeight;
    if (!width || !height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0c171d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(31, 224, 176, .55)";
    if (!peaks || !peaks.length) {
      ctx.fillRect(0, canvas.height / 2 - 1, canvas.width, 2);
      return;
    }
    let peakMax = 0;
    for (let i = 0; i < peaks.length; i++) if (peaks[i] > peakMax) peakMax = peaks[i];
    const norm = 1 / (peakMax || 1);
    const n = peaks.length;
    const mid = canvas.height / 2;
    const step = Math.max(1, Math.round(dpr * 2));
    for (let x = 0; x < canvas.width; x += step) {
      const a = Math.floor((x / canvas.width) * n);
      const b = Math.max(a + 1, Math.floor(((x + step) / canvas.width) * n));
      let value = 0;
      for (let i = a; i < b && i < n; i++) if (peaks[i] > value) value = peaks[i];
      const bar = Math.max(2, value * norm * (canvas.height - 8));
      ctx.fillRect(x, mid - bar / 2, Math.max(1, step - 1), bar);
    }
  }

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => drawVideoWave(state.audioInfo && state.audioInfo.peaks)).observe(el.vtTrack);
  }

  async function showVideoTrim(file, duration) {
    revoke(state.videoUrl);
    state.videoUrl = URL.createObjectURL(file);
    state.videoDuration = duration || 0;
    state.videoTrim = { start: 0, dur: Math.min(10, duration || 4) };
    el.vtVideo.src = state.videoUrl;
    el.vtVideo.muted = false;
    el.vtVideo.volume = 1;
    el.vtVideo.pause();
    el.videoTrimField.hidden = false;
    renderVideoTrim();
    drawVideoWave(null);
    try {
      const info = await withTimeout(engine.probeAudio(file), 6000, null);
      drawVideoWave(info && info.peaks ? info.peaks : null);
    } catch (err) {
      drawVideoWave(null);
    }
  }

  let vtDrag = null;
  let vtSlideOffset = 0;
  let vtSlideLength = 0;
  const pointerTime = (event) => {
    const rect = el.vtTrack.getBoundingClientRect();
    return clamp((event.clientX - rect.left) / rect.width, 0, 1) * state.videoDuration;
  };
  const stopVideoPreview = () => {
    if (!el.vtVideo.paused) el.vtVideo.pause();
    el.vtPlay.textContent = "▶ Preview";
  };

  function applyVideoDrag(time) {
    const trim = state.videoTrim;
    if (vtDrag.mode === "resize") {
      if (vtDrag.side === "start") {
        const start = clamp(time, 0, Math.max(0.1, trim.start + trim.dur - 0.1));
        state.videoTrim = { start, dur: trim.start + trim.dur - start };
      } else {
        const end = clamp(time, Math.min(state.videoDuration, trim.start + 0.1), state.videoDuration);
        state.videoTrim = { start: trim.start, dur: end - trim.start };
      }
    } else if (vtDrag.mode === "slide") {
      const start = clamp(time - vtSlideOffset, 0, Math.max(0, state.videoDuration - vtSlideLength));
      state.videoTrim = { start, dur: vtSlideLength };
    } else {
      el.vtVideo.currentTime = time;
    }
    renderVideoTrim(vtDrag.mode !== "scrub");
  }

  el.vtTrack.addEventListener("pointerdown", (event) => {
    if (!state.videoDuration) return;
    const target = event.target;
    const handle = target.classList.contains("vt-handle") ? target.dataset.side : null;
    const time = pointerTime(event);
    if (handle) {
      vtDrag = { mode: "resize", side: handle };
    } else if (target === el.vtSelection) {
      vtDrag = { mode: "slide" };
      vtSlideOffset = time - state.videoTrim.start;
      vtSlideLength = state.videoTrim.dur;
    } else {
      vtDrag = { mode: "scrub" };
    }
    el.vtTrack.setPointerCapture(event.pointerId);
    stopVideoPreview();
    applyVideoDrag(time);
    event.preventDefault();
  });

  el.vtTrack.addEventListener("pointermove", (event) => {
    if (state.videoDuration) {
      const rect = el.vtTrack.getBoundingClientRect();
      const frac = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      el.vtTip.style.display = "block";
      el.vtTip.style.left = `${frac * 100}%`;
      el.vtTip.textContent = fmtTime(frac * state.videoDuration);
    }
    if (vtDrag) applyVideoDrag(pointerTime(event));
  });
  el.vtTrack.addEventListener("pointerleave", () => { if (!vtDrag) el.vtTip.style.display = "none"; });
  const endVideoTrim = () => {
    vtDrag = null;
    el.vtTip.style.display = "none";
  };
  el.vtTrack.addEventListener("pointerup", endVideoTrim);
  el.vtTrack.addEventListener("pointercancel", endVideoTrim);

  el.vtVideo.addEventListener("timeupdate", () => {
    if (!state.videoDuration) return;
    el.vtPlayhead.style.left = `${clamp(el.vtVideo.currentTime / state.videoDuration, 0, 1) * 100}%`;
    if (el.vtVideo.currentTime >= state.videoTrim.start + state.videoTrim.dur - 0.03) {
      if (el.vtLoop.checked) el.vtVideo.currentTime = state.videoTrim.start;
      else stopVideoPreview();
    }
  });
  el.vtVideo.addEventListener("pause", () => { el.vtPlay.textContent = "▶ Preview"; });

  el.vtPlay.addEventListener("click", () => {
    if (!state.videoUrl) return;
    if (!el.vtVideo.paused) {
      stopVideoPreview();
      return;
    }
    el.vtVideo.muted = false;
    el.vtVideo.volume = 1;
    el.vtVideo.currentTime = state.videoTrim.start;
    el.vtVideo.play().then(() => { el.vtPlay.textContent = "⏸ Pause"; }).catch((err) => {
      setStatus("Could not play preview with sound: " + (err && err.message ? err.message : err), "error");
    });
  });

  const applyVideoPreset = (length) => {
    if (!state.videoDuration) return;
    state.videoTrim = { start: 0, dur: Math.min(length, state.videoDuration) };
    stopVideoPreview();
    el.vtVideo.currentTime = state.videoTrim.start;
    renderVideoTrim();
  };
  document.querySelectorAll("[data-vlen]").forEach((button) => {
    button.addEventListener("click", () => applyVideoPreset(Number(button.dataset.vlen)));
  });
  el.vtFull.addEventListener("click", () => applyVideoPreset(state.videoDuration || 4));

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
      showCrop(state.visualUrl || dataUrl, mediaW, mediaH);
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
          if (state.audioInfo && state.audioInfo.peaks) drawVideoWave(state.audioInfo.peaks);
          renderVideoTrim();
        } catch (err) {
          state.audioFromVideo = false;
          setStatus("Video sound unavailable — a silent track will be used if you create a sticker.", "error");
        }
      }
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      // If the browser cannot play the video, try to keep its audio and use a gradient cover.
      if (state.visualKind === "video" && /could not decode|format error|unsupported|could not convert|still could not be played/i.test(message)) {
        try {
          const buffer = await withTimeout(engine.decodeAudioFile(originalFile), 8000, null);
          if (buffer && buffer.length) {
            const wav = audioBufferToWavFile(buffer);
            const cover = await makeGradientCover();
            state.visualFile = cover.file;
            state.visualKind = "image";
            state.visualDuration = 0;
            setVisualPreview(cover.file, cover.dataUrl);
            showCrop(cover.dataUrl, 512, 512);
            setDrop(el.visualDrop, "Gradient cover (video could not be played)", message, "loaded");
            await withTimeout(handleAudioFile(wav, { label: "Audio from video", fromVideo: true }), 10000, null);
            setStatus("Video could not be played — used its audio with a gradient cover.", "ok");
            return;
          }
        } catch (e) {
          // No usable audio track either — fall through to a clear error.
        }
      }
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
    ctx.globalAlpha = 0.95;
    ctx.font = "220px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((el.emoji.value.trim() || "🔊").slice(0, 8), 256, 262);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Could not create a cover image.");
    return { file: new File([blob], "gradient-cover.png", { type: "image/png" }), dataUrl: canvas.toDataURL("image/png") };
  }

  el.gradientBtn.addEventListener("click", async () => {
    clearResult();
    el.videoTrimField.hidden = true;
    revoke(state.videoUrl);
    state.videoUrl = null;
    state.videoDuration = 0;
    state.audioFile = null;
    state.audioInfo = null;
    el.audioPreview.hidden = true;
    try {
      const cover = await makeGradientCover();
      state.visualFile = cover.file;
      state.visualKind = "image";
      state.visualDuration = 0;
      if (state.tab === "video-sound") applyTab("image-audio", false);
      setVisualPreview(cover.file, cover.dataUrl);
      showCrop(cover.dataUrl, 512, 512);
      setDrop(el.visualDrop, "Gradient cover", "Generated locally · no upload needed", "loaded");
      updateCreateButton();
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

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
      revoke(state.audioUrl);
      state.audioUrl = URL.createObjectURL(file);
      el.audioPreview.src = state.audioUrl;
      el.audioPreview.hidden = false;
      const maxStart = Math.floor((info.duration || 0) * 10) / 10;
      const maxLen = Math.min(10, maxStart);
      el.trimStart.max = String(Math.max(0, maxStart));
      el.trimLength.max = String(Math.max(0.4, maxLen));
      el.trimStart.value = "0";
      el.trimLength.value = String(clamp(4, 0.4, maxLen));
      el.trimStart.disabled = el.trimLength.disabled = maxStart <= 0;
      syncTrim();
      const bits = [
        `${fmtTime(info.duration)}`,
        info.channels === 1 ? "Mono" : "Stereo",
        fmtBytes(file.size),
        info.hasAudio === false ? "appears silent" : null,
      ].filter(Boolean);
      setDrop(el.audioDrop, options.label || file.name, bits.join(" · "), "loaded");
      el.trimNote.textContent = `Start anywhere in ${fmtTime(info.duration)}, clip up to ${fmtTime(maxLen)}. Drag the handles to pick the best moment.`;
      if (!state.visualFile) {
        try {
          const cover = await makeGradientCover();
          state.visualFile = cover.file;
          state.visualKind = "image";
          state.visualDuration = 0;
          setVisualPreview(cover.file, cover.dataUrl);
          showCrop(cover.dataUrl, 512, 512);
          setDrop(el.visualDrop, "Gradient cover", "Generated locally · no upload needed", "loaded");
        } catch (err) {
          // Audio-only still works if the browser cannot build a cover.
        }
      }
      updateCreateButton();
    } catch (err) {
      setDrop(el.audioDrop, "Could not decode that sound", err.message, "error");
      setStatus(err.message, "error");
    }
  }

  function syncTrim() {
    el.trimStartOut.value = fmtTime(el.trimStart.value);
    el.trimLengthOut.value = fmtTime(el.trimLength.value);
    el.trimStartOut.textContent = fmtTime(el.trimStart.value);
    el.trimLengthOut.textContent = fmtTime(el.trimLength.value);
  }

  el.trimStart.addEventListener("input", () => {
    const maxLen = Math.max(0.4, Number(el.trimStart.max) - Number(el.trimStart.value));
    el.trimLength.max = String(maxLen);
    if (Number(el.trimLength.value) > maxLen) el.trimLength.value = String(maxLen);
    syncTrim();
  });
  el.trimLength.addEventListener("input", () => {
    const maxStart = Math.max(0, Number(el.trimStart.max) - Number(el.trimLength.value));
    el.trimStart.max = String(Math.max(0.4, Number(el.trimStart.max)));
    if (Number(el.trimStart.value) > maxStart) el.trimStart.value = String(maxStart);
    syncTrim();
  });
  document.querySelectorAll("[data-len]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!state.audioInfo) return;
      const max = Math.min(10, state.audioInfo.duration || 10);
      el.trimStart.value = "0";
      el.trimLength.value = String(Math.min(Number(button.dataset.len), max));
      syncTrim();
    });
  });

  el.useNow.addEventListener("click", () => {
    if (!state.audioInfo) return;
    const max = Math.min(10, state.audioInfo.duration || 10);
    const len = Math.min(Number(el.trimLength.value) || 4, max);
    el.trimStart.value = String(clamp(el.audioPreview.currentTime || 0, 0, Math.max(0, max - len)));
    syncTrim();
  });

  document.querySelectorAll("[data-emoji]").forEach((button) => {
    button.addEventListener("click", () => { el.emoji.value = button.dataset.emoji; });
  });

  el.gain.addEventListener("input", () => {
    el.gainOut.value = `${el.gain.value}%`;
    el.gainOut.textContent = `${el.gain.value}%`;
  });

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

  function audioBufferToWavFile(buffer) {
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

  async function extractAudioFromVideo(file, duration, start = 0) {
    let buffer;
    try {
      // Fast path: most MP4/M4A/WebM files decode directly, no realtime capture needed.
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

  async function buildParams(forceSilent = false) {
    const hasAudioFile = !!state.audioFile;
    const audioDuration = hasAudioFile && state.audioInfo && state.audioInfo.duration
      ? state.audioInfo.duration
      : !hasAudioFile && state.videoDuration
        ? state.videoTrim.dur || state.videoDuration
        : 10;
    let dur;
    if (hasAudioFile) dur = Math.min(audioDuration, clamp(Number(el.trimLength.value) || 4, 0.1, 10));
    else if (state.videoDuration) dur = clamp(state.videoTrim.dur || 4, 0.4, 10);
    else dur = clamp(Number(el.trimLength.value) || 4, 0.4, 10);
    let audioFile = state.audioFile;
    let start = clamp(Number(el.trimStart.value) || 0, 0, Math.max(0, audioDuration - dur));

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
        visualFile = await dataUrlToFile(frame, "still-frame.webp", "image/webp");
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
      fast: el.fastMode.checked,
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

  async function buildWhatsAppVideo() {
    if (!window.WAAS_TRANSCODE || typeof window.WAAS_TRANSCODE.buildVideo !== "function") {
      throw new Error("The video mixer did not load. Reload the page and try again.");
    }
    const audioDuration = (state.audioInfo && state.audioInfo.duration) || 0;
    const dur = clamp(
      state.visualKind === "video"
        ? state.videoTrim.dur || state.videoDuration || 4
        : audioDuration
          ? Math.min(audioDuration, Number(el.trimLength.value) || 4)
          : Number(el.trimLength.value) || 4,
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
      : clamp(Number(el.trimStart.value) || 0, 0, Math.max(0, audioDuration - dur));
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

  el.resetBtn.addEventListener("click", () => {
    resetMedia();
    document.getElementById("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  window.addEventListener("beforeunload", () => {
    revoke(state.visualUrl);
    revoke(state.audioUrl);
    for (const url of state.resultUrls) revoke(url);
  });

  // Extension-style panel controls
  document.querySelectorAll(".wa-tab").forEach((button) => {
    button.addEventListener("click", () => applyTab(button.dataset.tab));
  });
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
  el.themeToggle.addEventListener("click", () => {
    const light = document.body.classList.toggle("light");
    el.themeToggle.textContent = light ? "☾" : "☀";
  });
  el.closePanel.addEventListener("click", () => {
    el.panel.hidden = true;
    el.panel.style.display = "none";
  });
  if (engine && typeof engine === "object") {
    engine.log = (level, event, data) => {
      const line = `${new Date().toLocaleTimeString()} ${level.toUpperCase()} ${event}${data ? " " + JSON.stringify(data) : ""}`;
      const log = el.diagnosticsLog;
      log.textContent = (log.textContent === "Ready." ? "" : log.textContent + "\n") + line;
      log.scrollTop = log.scrollHeight;
    };
  }

  applyTab(state.tab, false);
  syncTrim();
  checkCapabilities();
})();
