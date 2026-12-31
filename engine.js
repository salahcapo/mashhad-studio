/* Mashhad Studio — Canvas Rendering, Audio Synthesis & Real Video Export Engine */

(function () {
  "use strict";

  const ASPECT_DIMS = {
    "16:9": { 720: [1280, 720], 1080: [1920, 1080] },
    "9:16": { 720: [720, 1280], 1080: [1080, 1920] },
    "1:1":  { 720: [720, 720],  1080: [1080, 1080] },
    "4:5":  { 720: [720, 900],  1080: [1080, 1350] },
  };

  const GALLERY_SCENES = [
    { id: "desert", label: "صحراء عند الغروب" },
    { id: "cairo",  label: "ليل النيل بالقاهرة" },
    { id: "ocean",  label: "فجر على البحر" },
    { id: "coffee", label: "قهوة مختصة" },
  ];

  const MOOD_PRESETS = [
    {
      id: "golden-mist",
      label: "سراب ذهبي",
      css: "linear-gradient(135deg, #2d1e12 0%, #7d4e25 48%, #d6984d 100%)",
      stops: ["#1a120b", "#5c3919", "#c8893c"],
      orbA: "rgba(255, 206, 122, 0.34)",
      orbB: "rgba(184, 96, 42, 0.25)",
      particle: "rgba(255, 232, 186, 0.55)",
    },
    {
      id: "nile-twilight",
      label: "أزرق الغسق",
      css: "linear-gradient(135deg, #0d1924 0%, #1d3c4d 55%, #467883 100%)",
      stops: ["#0b131b", "#173242", "#2f5f6b"],
      orbA: "rgba(235, 181, 95, 0.22)",
      orbB: "rgba(76, 166, 168, 0.28)",
      particle: "rgba(196, 234, 236, 0.45)",
    },
    {
      id: "warm-ember",
      label: "دفء مسائي",
      css: "linear-gradient(135deg, #1f1411 0%, #5a2720 52%, #b56143 100%)",
      stops: ["#18100d", "#4c221c", "#9e5138"],
      orbA: "rgba(242, 146, 87, 0.3)",
      orbB: "rgba(255, 210, 150, 0.16)",
      particle: "rgba(255, 200, 150, 0.5)",
    },
    {
      id: "coastal-dawn",
      label: "فجر ساحلي",
      css: "linear-gradient(135deg, #1e3238 0%, #5f8c8f 50%, #dfbaa0 100%)",
      stops: ["#1b2c32", "#4b7b80", "#cfa38a"],
      orbA: "rgba(255, 224, 188, 0.32)",
      orbB: "rgba(116, 185, 184, 0.26)",
      particle: "rgba(255, 245, 232, 0.48)",
    },
    {
      id: "noir-cinema",
      label: "سينما صامتة",
      css: "linear-gradient(135deg, #0d0d0c 0%, #262522 55%, #4f4b43 100%)",
      stops: ["#0b0b0a", "#1f1e1b", "#3c3932"],
      orbA: "rgba(222, 212, 194, 0.18)",
      orbB: "rgba(140, 130, 114, 0.16)",
      particle: "rgba(240, 235, 226, 0.32)",
    },
  ];

  const FILTER_CSS = {
    natural: "none",
    warm:    "contrast(1.06) saturate(1.14) sepia(0.16) brightness(1.02)",
    noir:    "contrast(1.18) saturate(0.72) brightness(0.95) hue-rotate(-6deg)",
    vintage: "contrast(0.96) saturate(0.84) sepia(0.28) brightness(1.03)",
    vibrant: "contrast(1.1) saturate(1.32) brightness(1.03)",
    muted:   "contrast(0.93) saturate(0.74) brightness(1.01)",
  };

  const FONT_STACKS = {
    cairo: '"Cairo", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif',
    ibm:   '"IBM Plex Sans Arabic", "Cairo", "Segoe UI", Tahoma, sans-serif',
    amiri: '"Amiri", Georgia, "Times New Roman", serif',
  };

  const TRANSITION_SEC = 0.72;

  /* Media Cache */
  const imageCache = new Map();
  const videoCache = new Map();

  function loadImage(src) {
    if (!src) return null;
    if (imageCache.has(src)) return imageCache.get(src);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    imageCache.set(src, img);
    return img;
  }

  function loadVideo(src) {
    if (!src) return null;
    if (videoCache.has(src)) return videoCache.get(src);
    const vid = document.createElement("video");
    vid.crossOrigin = "anonymous";
    vid.src = src;
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.preload = "auto";
    videoCache.set(src, vid);
    return vid;
  }

  // Preload built-in generated gallery scenes from data URLs
  function preloadGallery() {
    const data = window.SAMPLE_SCENES_DATA || {};
    Object.values(data).forEach((url) => loadImage(url));
  }

  function getDimensions(aspect, quality = 720) {
    const entry = ASPECT_DIMS[aspect] || ASPECT_DIMS["16:9"];
    return entry[quality] || entry[720];
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function computeMotionTransform(motion, progress) {
    const p = easeInOut(clamp(progress, 0, 1));
    switch (motion) {
      case "zoom-in":   return { scale: 1.0 + 0.14 * p, tx: 0, ty: 0 };
      case "zoom-out":  return { scale: 1.15 - 0.14 * p, tx: 0, ty: 0 };
      case "pan-right": return { scale: 1.12, tx: -0.045 + 0.09 * p, ty: 0 };
      case "pan-left":  return { scale: 1.12, tx: 0.045 - 0.09 * p, ty: 0 };
      case "drift-up":  return { scale: 1.12, tx: 0, ty: 0.04 - 0.08 * p };
      default:          return { scale: 1.02, tx: 0, ty: 0 };
    }
  }

  function drawCoverMedia(ctx, media, mediaW, mediaH, w, h, motion, progress) {
    if (!mediaW || !mediaH) return;
    const tr = computeMotionTransform(motion, progress);
    const canvasRatio = w / h;
    const mediaRatio = mediaW / mediaH;

    let drawW, drawH;
    if (mediaRatio > canvasRatio) {
      drawH = h * tr.scale;
      drawW = drawH * mediaRatio;
    } else {
      drawW = w * tr.scale;
      drawH = drawW / mediaRatio;
    }

    const x = (w - drawW) / 2 + tr.tx * w;
    const y = (h - drawH) / 2 + tr.ty * h;
    ctx.drawImage(media, x, y, drawW, drawH);
  }

  function drawMoodCanvas(ctx, moodId, w, h, localTime, motion, progress) {
    const mood = MOOD_PRESETS.find((m) => m.id === moodId) || MOOD_PRESETS[0];
    const grad = ctx.createLinearGradient(0, 0, w * 0.9, h);
    grad.addColorStop(0, mood.stops[0]);
    grad.addColorStop(0.52, mood.stops[1]);
    grad.addColorStop(1, mood.stops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Slow drifting cinematic light fields
    const tr = computeMotionTransform(motion, progress);
    const t = localTime * 0.45;
    const r1 = Math.max(w, h) * (0.48 * tr.scale);
    const x1 = w * (0.28 + Math.sin(t * 0.7) * 0.14 + tr.tx);
    const y1 = h * (0.38 + Math.cos(t * 0.5) * 0.12 + tr.ty);
    const g1 = ctx.createRadialGradient(x1, y1, r1 * 0.05, x1, y1, r1);
    g1.addColorStop(0, mood.orbA);
    g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const r2 = Math.max(w, h) * (0.44 * tr.scale);
    const x2 = w * (0.74 + Math.cos(t * 0.6) * 0.14 - tr.tx);
    const y2 = h * (0.68 + Math.sin(t * 0.55) * 0.1);
    const g2 = ctx.createRadialGradient(x2, y2, r2 * 0.05, x2, y2, r2);
    g2.addColorStop(0, mood.orbB);
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // Soft horizon glow band
    const hzY = h * (0.62 + Math.sin(t * 0.35) * 0.025);
    const hz = ctx.createLinearGradient(0, hzY - h * 0.16, 0, hzY + h * 0.25);
    hz.addColorStop(0, "rgba(255,255,255,0)");
    hz.addColorStop(0.5, "rgba(255,244,225,0.08)");
    hz.addColorStop(1, "rgba(0,0,0,0.28)");
    ctx.fillStyle = hz;
    ctx.fillRect(0, 0, w, h);

    // Delicate floating light motes (deterministic seeded)
    ctx.fillStyle = mood.particle;
    const count = 28;
    for (let i = 0; i < count; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const fx = seed / 233280;
      const fy = ((i * 4231 + 17213) % 233280) / 233280;
      const size = (1.2 + (i % 4) * 0.9) * (Math.min(w, h) / 720);
      const px = ((fx + Math.sin(t * 0.4 + i) * 0.04) % 1 + 1) % 1 * w;
      const py = ((fy - t * (0.015 + (i % 5) * 0.004)) % 1 + 1) % 1 * h;
      const alpha = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 2.1));
      ctx.globalAlpha = alpha * 0.55;
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function wrapRtlText(ctx, text, maxWidth) {
    if (!text) return [];
    const paragraphs = String(text).split(/\r?\n/);
    const lines = [];
    for (const para of paragraphs) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (!words.length) continue;
      let current = words[0];
      for (let i = 1; i < words.length; i++) {
        const test = current + " " + words[i];
        if (ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          lines.push(current);
          current = words[i];
        }
      }
      lines.push(current);
    }
    return lines;
  }

  function drawSceneText(ctx, scene, w, h, progress, localTime) {
    const layout = scene.textLayout || "lower";
    if (layout === "none") return;
    const title = (scene.title || "").trim();
    const subtitle = (scene.subtitle || "").trim();
    if (!title && !subtitle) return;

    // Gentle entrance & subtle exit fade
    const fadeIn = easeOutCubic(clamp(localTime / 0.55, 0, 1));
    const remaining = Math.max(0, (scene.duration || 5) - localTime);
    const fadeOut = clamp(remaining / 0.35, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    const lift = (1 - fadeIn) * (h * 0.028);

    const baseUnit = Math.min(w, h);
    const scale = (scene.fontSize || 100) / 100;
    const fontFamily = FONT_STACKS[scene.fontFamily] || FONT_STACKS.cairo;
    const textColor = scene.textColor || "#f7f3eb";

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.direction = "rtl";
    ctx.textBaseline = "top";

    const titleSize = Math.round(baseUnit * (layout === "center" ? 0.072 : 0.056) * scale);
    const subSize = Math.round(baseUnit * (layout === "center" ? 0.036 : 0.03) * scale);
    const padX = Math.round(w * 0.065);
    const maxW = layout === "editorial" ? w * 0.62 : w - padX * 2;

    ctx.font = `800 ${titleSize}px ${fontFamily}`;
    const titleLines = wrapRtlText(ctx, title, maxW).slice(0, 2);
    ctx.font = `500 ${subSize}px ${fontFamily}`;
    const subLines = wrapRtlText(ctx, subtitle, maxW).slice(0, 3);

    const titleLH = titleSize * 1.28;
    const subLH = subSize * 1.5;
    const gap = titleLines.length && subLines.length ? Math.round(subSize * 0.45) : 0;
    const blockH = titleLines.length * titleLH + gap + subLines.length * subLH;

    if (layout === "lower") {
      // Soft cinema bottom scrim
      const scrim = ctx.createLinearGradient(0, h * 0.48, 0, h);
      scrim.addColorStop(0, "rgba(0,0,0,0)");
      scrim.addColorStop(0.55, "rgba(10,9,8,0.45)");
      scrim.addColorStop(1, "rgba(10,9,8,0.82)");
      ctx.fillStyle = scrim;
      ctx.fillRect(0, h * 0.48, w, h * 0.52);

      ctx.textAlign = "right";
      let y = h - Math.round(h * 0.085) - blockH + lift;

      ctx.shadowColor = "rgba(0,0,0,0.65)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 3;

      ctx.font = `800 ${titleSize}px ${fontFamily}`;
      ctx.fillStyle = textColor;
      for (const line of titleLines) {
        ctx.fillText(line, w - padX, y);
        y += titleLH;
      }
      y += gap;
      ctx.font = `500 ${subSize}px ${fontFamily}`;
      ctx.fillStyle = "rgba(244, 239, 230, 0.9)";
      for (const line of subLines) {
        ctx.fillText(line, w - padX, y);
        y += subLH;
      }
    } else if (layout === "center") {
      // Subtle center band darkening
      const band = ctx.createRadialGradient(w / 2, h / 2, baseUnit * 0.05, w / 2, h / 2, w * 0.65);
      band.addColorStop(0, "rgba(8,7,6,0.52)");
      band.addColorStop(1, "rgba(8,7,6,0.12)");
      ctx.fillStyle = band;
      ctx.fillRect(0, 0, w, h);

      ctx.textAlign = "center";
      let y = (h - blockH) / 2 + lift;

      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 4;

      ctx.font = `800 ${titleSize}px ${fontFamily}`;
      ctx.fillStyle = textColor;
      for (const line of titleLines) {
        ctx.fillText(line, w / 2, y);
        y += titleLH;
      }
      y += gap;
      ctx.font = `500 ${subSize}px ${fontFamily}`;
      ctx.fillStyle = "rgba(245, 240, 232, 0.92)";
      for (const line of subLines) {
        ctx.fillText(line, w / 2, y);
        y += subLH;
      }
    } else if (layout === "editorial") {
      const boxPadX = Math.round(baseUnit * 0.036);
      const boxPadY = Math.round(baseUnit * 0.028);
      const boxW = Math.min(w - padX * 1.4, maxW + boxPadX * 2);
      const boxH = blockH + boxPadY * 2;
      const boxX = w - padX - boxW;
      const boxY = h - Math.round(h * 0.09) - boxH + lift;

      ctx.fillStyle = "rgba(14, 13, 11, 0.72)";
      roundRect(ctx, boxX, boxY, boxW, boxH, Math.round(baseUnit * 0.018));
      ctx.fill();

      // Subtle amber edge marker on RTL start side
      ctx.fillStyle = "#d9933c";
      ctx.fillRect(boxX + boxW - 5, boxY + boxPadY * 0.65, 4, boxH - boxPadY * 1.3);

      ctx.textAlign = "right";
      let y = boxY + boxPadY;
      ctx.font = `800 ${titleSize}px ${fontFamily}`;
      ctx.fillStyle = textColor;
      for (const line of titleLines) {
        ctx.fillText(line, boxX + boxW - boxPadX - 6, y);
        y += titleLH;
      }
      y += gap;
      ctx.font = `500 ${subSize}px ${fontFamily}`;
      ctx.fillStyle = "rgba(238, 232, 222, 0.88)";
      for (const line of subLines) {
        ctx.fillText(line, boxX + boxW - boxPadX - 6, y);
        y += subLH;
      }
    }

    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawVignette(ctx, w, h, strength) {
    if (!strength || strength <= 0) return;
    const s = clamp(strength / 100, 0, 0.9);
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${(s * 0.85).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* Renders a single scene onto ctx */
  function renderSingleScene(ctx, scene, w, h, localTime, isPlaying) {
    const dur = Math.max(1, scene.duration || 5);
    const progress = clamp(localTime / dur, 0, 1);

    ctx.save();
    ctx.fillStyle = "#0e0d0b";
    ctx.fillRect(0, 0, w, h);

    // Apply color grading filter
    ctx.filter = FILTER_CSS[scene.filter] || "none";

    if (scene.sourceType === "upload-video" && scene.mediaUrl) {
      const vid = loadVideo(scene.mediaUrl);
      if (vid) {
        if (isPlaying && vid.paused) {
          vid.play().catch(() => {});
        } else if (!isPlaying && !vid.paused) {
          vid.pause();
        }
        if (!isPlaying && vid.readyState >= 2 && Number.isFinite(vid.duration) && vid.duration > 0) {
          const targetT = localTime % vid.duration;
          if (Math.abs(vid.currentTime - targetT) > 0.25) {
            try { vid.currentTime = targetT; } catch (_) {}
          }
        }
        if (vid.readyState >= 2) {
          drawCoverMedia(ctx, vid, vid.videoWidth, vid.videoHeight, w, h, scene.motion || "static", progress);
        } else {
          drawMoodCanvas(ctx, "noir-cinema", w, h, localTime, scene.motion, progress);
        }
      }
    } else if ((scene.sourceType === "gallery" || scene.sourceType === "upload-image")) {
      const dataUrl = scene.sourceType === "gallery"
        ? (window.SAMPLE_SCENES_DATA && window.SAMPLE_SCENES_DATA[scene.galleryId || "desert"])
        : scene.mediaUrl;
      const img = loadImage(dataUrl);
      if (img && img.complete && img.naturalWidth > 0) {
        drawCoverMedia(ctx, img, img.naturalWidth, img.naturalHeight, w, h, scene.motion || "zoom-in", progress);
      } else {
        drawMoodCanvas(ctx, "golden-mist", w, h, localTime, scene.motion, progress);
      }
    } else {
      drawMoodCanvas(ctx, scene.moodId || "golden-mist", w, h, localTime, scene.motion || "zoom-in", progress);
    }

    ctx.filter = "none";

    // Subtle film tint for vintage/warm/noir character
    if (scene.filter === "warm") {
      ctx.fillStyle = "rgba(217, 145, 58, 0.08)";
      ctx.fillRect(0, 0, w, h);
    } else if (scene.filter === "noir") {
      ctx.fillStyle = "rgba(20, 56, 74, 0.14)";
      ctx.fillRect(0, 0, w, h);
    } else if (scene.filter === "vintage") {
      ctx.fillStyle = "rgba(182, 148, 102, 0.12)";
      ctx.fillRect(0, 0, w, h);
    }

    drawVignette(ctx, w, h, scene.vignette ?? 35);
    ctx.restore();

    drawSceneText(ctx, scene, w, h, progress, localTime);
  }

  function getTotalDuration(scenes) {
    return scenes.reduce((sum, s) => sum + Math.max(1, Number(s.duration) || 5), 0);
  }

  function findSceneAtTime(scenes, globalTime) {
    let acc = 0;
    for (let i = 0; i < scenes.length; i++) {
      const dur = Math.max(1, Number(scenes[i].duration) || 5);
      if (globalTime < acc + dur || i === scenes.length - 1) {
        return {
          index: i,
          scene: scenes[i],
          localTime: clamp(globalTime - acc, 0, dur),
          duration: dur,
          start: acc,
        };
      }
      acc += dur;
    }
    return null;
  }

  /* Main timeline frame renderer with transitions */
  let offscreenA = null;
  let offscreenB = null;
  function ensureOffscreen(w, h) {
    if (!offscreenA) offscreenA = document.createElement("canvas");
    if (!offscreenB) offscreenB = document.createElement("canvas");
    if (offscreenA.width !== w || offscreenA.height !== h) {
      offscreenA.width = w; offscreenA.height = h;
      offscreenB.width = w; offscreenB.height = h;
    }
  }

  function renderTimelineFrame(ctx, scenes, globalTime, aspect, quality, isPlaying) {
    const [w, h] = getDimensions(aspect, quality);
    if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
      ctx.canvas.width = w;
      ctx.canvas.height = h;
    }
    if (!scenes.length) {
      ctx.fillStyle = "#141310";
      ctx.fillRect(0, 0, w, h);
      return null;
    }

    const hit = findSceneAtTime(scenes, globalTime);
    const { index, scene, localTime, duration } = hit;
    const transitionType = scene.transition || "fade";
    const hasNext = index < scenes.length - 1;
    const tWin = Math.min(TRANSITION_SEC, duration * 0.32);
    const timeLeft = duration - localTime;

    if (hasNext && transitionType !== "cut" && timeLeft < tWin) {
      const p = clamp(1 - timeLeft / tWin, 0, 1);
      const ep = easeInOut(p);
      const nextScene = scenes[index + 1];

      ensureOffscreen(w, h);
      const ctxA = offscreenA.getContext("2d");
      const ctxB = offscreenB.getContext("2d");
      renderSingleScene(ctxA, scene, w, h, localTime, isPlaying);
      renderSingleScene(ctxB, nextScene, w, h, p * tWin, isPlaying);

      ctx.clearRect(0, 0, w, h);

      if (transitionType === "fade") {
        ctx.globalAlpha = 1 - ep;
        ctx.drawImage(offscreenA, 0, 0);
        ctx.globalAlpha = ep;
        ctx.drawImage(offscreenB, 0, 0);
        ctx.globalAlpha = 1;
      } else if (transitionType === "zoom") {
        ctx.save();
        ctx.globalAlpha = 1 - ep;
        const sA = 1 + ep * 0.14;
        ctx.translate(w / 2, h / 2);
        ctx.scale(sA, sA);
        ctx.drawImage(offscreenA, -w / 2, -h / 2);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = ep;
        const sB = 1.12 - ep * 0.12;
        ctx.translate(w / 2, h / 2);
        ctx.scale(sB, sB);
        ctx.drawImage(offscreenB, -w / 2, -h / 2);
        ctx.restore();
      } else if (transitionType === "slide") {
        ctx.drawImage(offscreenA, -w * ep, 0);
        ctx.drawImage(offscreenB, w * (1 - ep), 0);
      } else if (transitionType === "wipe") {
        ctx.drawImage(offscreenA, 0, 0);
        ctx.save();
        ctx.beginPath();
        ctx.rect(w * (1 - ep), 0, w * ep, h);
        ctx.clip();
        ctx.drawImage(offscreenB, 0, 0);
        ctx.restore();
      }
    } else {
      renderSingleScene(ctx, scene, w, h, localTime, isPlaying);
    }

    return hit;
  }

  /* Web Audio Ambient Soundtrack Engine */
  const AUDIO_PROFILES = {
    desert:  { notes: [146.83, 220.0, 261.63, 329.63], tempo: 2400, filterFreq: 540, type: "sine" },
    cinema:  { notes: [110.0, 164.81, 196.0, 246.94],  tempo: 3000, filterFreq: 420, type: "triangle" },
    lofi:    { notes: [174.61, 220.0, 261.63, 349.23], tempo: 1850, filterFreq: 680, type: "sine" },
    horizon: { notes: [196.0, 246.94, 293.66, 392.0],  tempo: 2100, filterFreq: 820, type: "triangle" },
  };

  class SoundtrackEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.streamDest = null;
      this.activePreset = "desert";
      this.volume = 0.45;
      this.muted = false;
      this.playing = false;
      this.timer = null;
      this.step = 0;
      this.customBuffer = null;
      this.customSource = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.master.connect(this.streamDest);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    setVolume(v) {
      this.volume = clamp(v, 0, 1);
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.06);
      }
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
      }
    }

    setPreset(preset) {
      this.activePreset = preset;
      if (this.playing) {
        this.stop();
        this.start();
      }
    }

    async loadCustomFile(file) {
      if (!this.ensureContext()) return false;
      const arr = await file.arrayBuffer();
      this.customBuffer = await this.ctx.decodeAudioData(arr);
      this.activePreset = "custom";
      if (this.playing) {
        this.stop();
        this.start();
      }
      return true;
    }

    playChord(profile) {
      if (!this.ctx || !this.master) return;
      const now = this.ctx.currentTime;
      const dur = profile.tempo / 1000 + 1.1;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = profile.filterFreq;
      filter.connect(this.master);

      const baseIdx = this.step % profile.notes.length;
      const chord = [profile.notes[baseIdx], profile.notes[(baseIdx + 1) % profile.notes.length], profile.notes[(baseIdx + 2) % profile.notes.length]];
      if (this.step % 2 === 0) chord.push(profile.notes[0] * 0.5);

      chord.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = i === chord.length - 1 ? "sine" : profile.type;
        osc.frequency.value = freq;
        osc.detune.value = (i - 1) * 4;

        const peak = i === 0 ? 0.14 : 0.085;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.55);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        osc.connect(gain);
        gain.connect(filter);
        osc.start(now);
        osc.stop(now + dur + 0.08);
      });
      this.step++;
    }

    start(offsetSec = 0) {
      if (this.activePreset === "none") return;
      if (!this.ensureContext()) return;
      this.stop();
      this.playing = true;

      if (this.activePreset === "custom" && this.customBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.customBuffer;
        src.loop = true;
        src.connect(this.master);
        src.start(0, offsetSec % this.customBuffer.duration);
        this.customSource = src;
        return;
      }

      const profile = AUDIO_PROFILES[this.activePreset] || AUDIO_PROFILES.desert;
      this.playChord(profile);
      this.timer = setInterval(() => {
        if (this.playing) this.playChord(profile);
      }, profile.tempo);
    }

    stop() {
      this.playing = false;
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
      if (this.customSource) {
        try { this.customSource.stop(); } catch (_) {}
        this.customSource.disconnect();
        this.customSource = null;
      }
    }

    getAudioTrack() {
      if (!this.streamDest || this.activePreset === "none") return null;
      const tracks = this.streamDest.stream.getAudioTracks();
      return tracks.length ? tracks[0] : null;
    }
  }

  /* Best supported MediaRecorder MIME type */
  function pickExportMimeType() {
    if (typeof MediaRecorder === "undefined") return null;
    const candidates = [
      { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
      { mime: "video/mp4", ext: "mp4" },
      { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
      { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
      { mime: "video/webm", ext: "webm" },
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return { mime: "", ext: "webm" };
  }

  /* Real-time Canvas + WebAudio video exporter */
  async function exportTimelineVideo({ scenes, aspect, quality, fps, audioEngine, onProgress, signal }) {
    const picked = pickExportMimeType();
    if (!picked) {
      throw new Error("المتصفح الحالي لا يدعم تسجيل الفيديو عبر MediaRecorder.");
    }

    const [w, h] = getDimensions(aspect, quality);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    const stream = canvas.captureStream(fps);
    let audioAdded = false;
    if (audioEngine && audioEngine.activePreset !== "none") {
      audioEngine.start(0);
      const track = audioEngine.getAudioTrack();
      if (track) {
        stream.addTrack(track);
        audioAdded = true;
      }
    }

    const options = { videoBitsPerSecond: quality === 1080 ? 5500000 : 3200000 };
    if (picked.mime) options.mimeType = picked.mime;

    const recorder = new MediaRecorder(stream, options);
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const total = getTotalDuration(scenes);
    const stoppedPromise = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = (e) => reject(e.error || new Error("خطأ أثناء تسجيل الفيديو"));
    });

    // Draw first frame before starting recorder
    renderTimelineFrame(ctx, scenes, 0, aspect, quality, true);
    recorder.start(250);

    const t0 = performance.now();
    await new Promise((resolve, reject) => {
      function tick() {
        if (signal && signal.aborted) {
          recorder.stop();
          if (audioAdded) audioEngine.stop();
          return reject(new Error("ABORTED"));
        }
        const elapsed = (performance.now() - t0) / 1000;
        const hit = renderTimelineFrame(ctx, scenes, Math.min(elapsed, total), aspect, quality, true);
        if (onProgress) {
          onProgress({
            pct: Math.min(100, (elapsed / total) * 100),
            elapsed: Math.min(elapsed, total),
            total,
            sceneIndex: hit ? hit.index : 0,
            sceneCount: scenes.length,
          });
        }
        if (elapsed >= total) {
          setTimeout(() => {
            recorder.stop();
            if (audioAdded) audioEngine.stop();
            resolve();
          }, 140);
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });

    await stoppedPromise;
    const blob = new Blob(chunks, { type: picked.mime || "video/webm" });
    return {
      blob,
      url: URL.createObjectURL(blob),
      ext: picked.ext,
      mime: picked.mime || "video/webm",
      sizeBytes: blob.size,
      duration: total,
    };
  }

  window.MashhadEngine = {
    GALLERY_SCENES,
    MOOD_PRESETS,
    FILTER_CSS,
    ASPECT_DIMS,
    preloadGallery,
    getDimensions,
    getTotalDuration,
    findSceneAtTime,
    renderTimelineFrame,
    renderSingleScene,
    SoundtrackEngine,
    pickExportMimeType,
    exportTimelineVideo,
  };
})();
