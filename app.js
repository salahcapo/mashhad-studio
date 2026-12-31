/* Mashhad Studio — Main Application Controller */

(function () {
  "use strict";

  const Engine = window.MashhadEngine;
  const Storyboard = window.MashhadStoryboard;
  const API = window.MashhadAPI;

  const PROJECT_STORAGE_KEY = "mashhad_project_v1";

  function createDefaultProject() {
    return {
      title: "رحلة في سحر مصر",
      aspect: "16:9",
      audioPreset: "desert",
      audioVolume: 0.45,
      scenes: [
        {
          id: "sc_1",
          title: "سكون الصحراء",
          subtitle: "حين يلتقي صمت الكثبان الذهبية بدفء اللحظات الأخيرة من الغروب.",
          prompt: "Sweeping aerial cinema shot over golden Sahara sand dunes at sunset, long crisp shadows, warm amber light, 35mm film grain.",
          sourceType: "gallery",
          galleryId: "desert",
          moodId: "golden-mist",
          mediaUrl: "",
          duration: 5,
          motion: "zoom-in",
          transition: "fade",
          filter: "warm",
          vignette: 35,
          textLayout: "center",
          fontFamily: "cairo",
          fontSize: 105,
          textColor: "#f7f3eb",
        },
        {
          id: "sc_2",
          title: "القاهرة ليلاً",
          subtitle: "أضواء المدينة تنساب بهدوء على صفحة النيل بينما تعبر الفلوكة المساء.",
          prompt: "Cinematic aerial twilight view over the calm Nile river in Cairo, golden city lights reflecting on smooth water, felucca sailboat gliding peacefully.",
          sourceType: "gallery",
          galleryId: "cairo",
          moodId: "nile-twilight",
          mediaUrl: "",
          duration: 5,
          motion: "pan-right",
          transition: "zoom",
          filter: "noir",
          vignette: 42,
          textLayout: "lower",
          fontFamily: "ibm",
          fontSize: 95,
          textColor: "#f7f3eb",
        },
        {
          id: "sc_3",
          title: "فجر جديد",
          subtitle: "على إيقاع الموج الهادئ تبدأ الفكرة الأولى بيوم صافٍ ومُلهم.",
          prompt: "Serene minimalist seascape at calm dawn, gentle turquoise waves rolling smoothly toward wet sand, warm coral sunlight peeking through mist.",
          sourceType: "gallery",
          galleryId: "ocean",
          moodId: "coastal-dawn",
          mediaUrl: "",
          duration: 5,
          motion: "zoom-out",
          transition: "wipe",
          filter: "natural",
          vignette: 25,
          textLayout: "editorial",
          fontFamily: "cairo",
          fontSize: 95,
          textColor: "#f7f3eb",
        },
        {
          id: "sc_4",
          title: "تفاصيل تصنع الأثر",
          subtitle: "مَشْهَد ستوديو — اصنع قصتك البصرية بدقة سينمائية في دقائق.",
          prompt: "Cinematic macro shot of specialty coffee poured smoothly into a minimalist ceramic cup, delicate steam backlit by warm sunlight.",
          sourceType: "gallery",
          galleryId: "coffee",
          moodId: "warm-ember",
          mediaUrl: "",
          duration: 5,
          motion: "drift-up",
          transition: "fade",
          filter: "warm",
          vignette: 40,
          textLayout: "center",
          fontFamily: "amiri",
          fontSize: 110,
          textColor: "#f0c47a",
        },
      ],
    };
  }

  function loadProject() {
    try {
      const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
      if (!raw) return createDefaultProject();
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length) {
        return parsed;
      }
    } catch (_) {}
    return createDefaultProject();
  }

  /* State */
  let project = loadProject();
  let selectedIndex = 0;
  let currentTime = 0;
  let isPlaying = false;
  let loopEnabled = true;
  let rafId = null;
  let lastTick = 0;
  let activeSourceTab = "gallery";
  let lastStoryboard = null;
  let lastApiVideoUrl = "";
  let exportAbort = null;
  let exportBlobUrl = "";

  const audioEngine = new Engine.SoundtrackEngine();
  audioEngine.setPreset(project.audioPreset || "desert");
  audioEngine.setVolume(project.audioVolume ?? 0.45);

  /* Helpers */
  const $ = (id) => document.getElementById(id);
  const previewCanvas = $("previewCanvas");
  const previewCtx = previewCanvas.getContext("2d");

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(mins).padStart(2, "0")}:${rem.toFixed(1).padStart(4, "0")}`;
  }

  function toast(msg, type = "") {
    const wrap = $("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 220ms ease";
      setTimeout(() => el.remove(), 240);
    }, 3000);
  }

  function saveProject() {
    try {
      // Avoid storing huge object URLs in localStorage
      const safeScenes = project.scenes.map((s) => ({
        ...s,
        mediaUrl: s.mediaUrl && s.mediaUrl.startsWith("blob:") ? "" : s.mediaUrl,
      }));
      localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify({ ...project, scenes: safeScenes }));
    } catch (_) {}
  }

  function getSelectedScene() {
    if (!project.scenes.length) return null;
    selectedIndex = Math.max(0, Math.min(selectedIndex, project.scenes.length - 1));
    return project.scenes[selectedIndex];
  }

  function getSceneStartTime(idx) {
    let t = 0;
    for (let i = 0; i < idx && i < project.scenes.length; i++) {
      t += Math.max(1, Number(project.scenes[i].duration) || 5);
    }
    return t;
  }

  /* Rendering */
  function drawFrame() {
    const total = Engine.getTotalDuration(project.scenes);
    if (currentTime > total) currentTime = total;
    const hit = Engine.renderTimelineFrame(previewCtx, project.scenes, currentTime, project.aspect, 720, isPlaying);

    const [w, h] = Engine.getDimensions(project.aspect, 720);
    $("stageAspectMeta").textContent = project.aspect;
    $("stageResMeta").textContent = `${w}×${h}`;
    $("currentTimeText").textContent = fmtTime(currentTime);
    $("totalTimeText").textContent = fmtTime(total);
    const pct = total > 0 ? Math.min(100, (currentTime / total) * 100) : 0;
    $("scrubFill").style.width = `${pct}%`;
    $("scrubBar").setAttribute("aria-valuenow", String(Math.round(pct)));

    if (hit) {
      $("stageSceneLabel").textContent = `المشهد ${hit.index + 1} من ${project.scenes.length} — ${hit.scene.title || "بدون عنوان"}`;
      document.querySelectorAll(".scene-card").forEach((card, idx) => {
        card.classList.toggle("playing", isPlaying && idx === hit.index);
      });
    }
  }

  function loop(now) {
    if (!isPlaying) return;
    const dt = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;
    const total = Engine.getTotalDuration(project.scenes);
    currentTime += dt;
    if (currentTime >= total) {
      if (loopEnabled) {
        currentTime = 0;
      } else {
        currentTime = total;
        stopPlayback();
        drawFrame();
        return;
      }
    }
    drawFrame();
    rafId = requestAnimationFrame(loop);
  }

  function startPlayback() {
    if (!project.scenes.length) return;
    const total = Engine.getTotalDuration(project.scenes);
    if (currentTime >= total - 0.05) currentTime = 0;
    isPlaying = true;
    lastTick = performance.now();
    $("playIcon").style.display = "none";
    $("pauseIcon").style.display = "block";
    $("playPauseBtn").setAttribute("aria-label", "إيقاف مؤقت");
    audioEngine.start(currentTime);
    rafId = requestAnimationFrame(loop);
  }

  function stopPlayback() {
    isPlaying = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    $("playIcon").style.display = "block";
    $("pauseIcon").style.display = "none";
    $("playPauseBtn").setAttribute("aria-label", "تشغيل");
    audioEngine.stop();
    // Pause any active video textures
    drawFrame();
  }

  function togglePlayback() {
    if (isPlaying) stopPlayback();
    else startPlayback();
  }

  /* Timeline Rendering */
  function renderFilmstrip() {
    const strip = $("filmstrip");
    strip.innerHTML = "";
    const total = Engine.getTotalDuration(project.scenes);
    $("timelineStats").textContent = `${project.scenes.length} scenes • ${total.toFixed(1)}s`;

    project.scenes.forEach((scene, idx) => {
      const card = document.createElement("div");
      card.className = "scene-card" + (idx === selectedIndex ? " selected" : "");
      card.dataset.index = String(idx);

      const thumb = document.createElement("div");
      thumb.className = "scene-card-thumb";

      if (scene.sourceType === "gallery") {
        const img = document.createElement("img");
        img.src = (window.SAMPLE_SCENES_DATA && window.SAMPLE_SCENES_DATA[scene.galleryId || "desert"]) || "";
        img.alt = scene.title || "";
        thumb.appendChild(img);
      } else if (scene.sourceType === "upload-image" && scene.mediaUrl) {
        const img = document.createElement("img");
        img.src = scene.mediaUrl;
        img.alt = scene.title || "";
        thumb.appendChild(img);
      } else {
        const mood = Engine.MOOD_PRESETS.find((m) => m.id === scene.moodId) || Engine.MOOD_PRESETS[0];
        const div = document.createElement("div");
        div.style.cssText = `width:100%;height:100%;background:${mood.css};display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff;`;
        div.textContent = scene.sourceType === "upload-video" ? "مقطع فيديو" : mood.label;
        thumb.appendChild(div);
      }

      const idxBadge = document.createElement("span");
      idxBadge.className = "scene-card-idx";
      idxBadge.textContent = `#${idx + 1}`;
      thumb.appendChild(idxBadge);

      const durBadge = document.createElement("span");
      durBadge.className = "scene-card-dur";
      durBadge.textContent = `${Number(scene.duration || 5).toFixed(1)}s`;
      thumb.appendChild(durBadge);

      const info = document.createElement("div");
      info.className = "scene-card-info";

      const title = document.createElement("span");
      title.className = "scene-card-title";
      title.textContent = scene.title || `مشهد ${idx + 1}`;

      const ctrls = document.createElement("div");
      ctrls.className = "scene-card-controls";

      const movePrev = document.createElement("button");
      movePrev.className = "mini-btn";
      movePrev.title = "تقديم المشهد";
      movePrev.textContent = "→";
      movePrev.disabled = idx === 0;
      movePrev.addEventListener("click", (e) => {
        e.stopPropagation();
        if (idx === 0) return;
        const tmp = project.scenes[idx - 1];
        project.scenes[idx - 1] = project.scenes[idx];
        project.scenes[idx] = tmp;
        selectedIndex = idx - 1;
        currentTime = getSceneStartTime(selectedIndex) + 0.6;
        saveProject();
        renderFilmstrip();
        syncInspector();
        drawFrame();
      });

      const delBtn = document.createElement("button");
      delBtn.className = "mini-btn danger";
      delBtn.title = "حذف المشهد";
      delBtn.textContent = "×";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (project.scenes.length <= 1) {
          toast("لا يمكن حذف آخر مشهد في المشروع.", "error");
          return;
        }
        project.scenes.splice(idx, 1);
        selectedIndex = Math.max(0, Math.min(selectedIndex, project.scenes.length - 1));
        currentTime = getSceneStartTime(selectedIndex) + 0.4;
        saveProject();
        renderFilmstrip();
        syncInspector();
        drawFrame();
      });

      ctrls.append(movePrev, delBtn);
      info.append(title, ctrls);
      card.append(thumb, info);

      card.addEventListener("click", () => {
        selectedIndex = idx;
        currentTime = getSceneStartTime(idx) + 0.6;
        renderFilmstrip();
        syncInspector();
        drawFrame();
      });

      strip.appendChild(card);
    });

    const addCard = document.createElement("button");
    addCard.type = "button";
    addCard.className = "add-scene-card";
    addCard.innerHTML = `<span style="font-size:20px;line-height:1;">+</span><span>مشهد جديد</span>`;
    addCard.addEventListener("click", addNewScene);
    strip.appendChild(addCard);
  }

  /* Inspector Gallery & Mood Grids */
  function buildMediaPickers() {
    const gWrap = $("sourceGalleryWrap");
    gWrap.innerHTML = "";
    Engine.GALLERY_SCENES.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "thumb-choice";
      btn.dataset.galleryId = item.id;
      const src = (window.SAMPLE_SCENES_DATA && window.SAMPLE_SCENES_DATA[item.id]) || "";
      btn.innerHTML = `<img src="${src}" alt="${item.label}" /><span class="thumb-label">${item.label}</span>`;
      btn.addEventListener("click", () => {
        const s = getSelectedScene();
        if (!s) return;
        s.sourceType = "gallery";
        s.galleryId = item.id;
        saveProject();
        syncInspector();
        renderFilmstrip();
        drawFrame();
      });
      gWrap.appendChild(btn);
    });

    const mWrap = $("sourceMoodWrap");
    mWrap.innerHTML = "";
    Engine.MOOD_PRESETS.forEach((mood) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "thumb-choice";
      btn.dataset.moodId = mood.id;
      btn.innerHTML = `<div class="thumb-choice-mood" style="background:${mood.css}">${mood.label}</div>`;
      btn.addEventListener("click", () => {
        const s = getSelectedScene();
        if (!s) return;
        s.sourceType = "mood";
        s.moodId = mood.id;
        saveProject();
        syncInspector();
        renderFilmstrip();
        drawFrame();
      });
      mWrap.appendChild(btn);
    });
  }

  function setSourceTab(tab) {
    activeSourceTab = tab;
    document.querySelectorAll(".source-pill").forEach((el) => {
      el.classList.toggle("active", el.dataset.source === tab);
    });
    $("sourceGalleryWrap").style.display = tab === "gallery" ? "grid" : "none";
    $("sourceMoodWrap").style.display = tab === "mood" ? "grid" : "none";
    $("sourceUploadWrap").style.display = tab === "upload" ? "block" : "none";
  }

  function syncInspector() {
    const s = getSelectedScene();
    if (!s) return;
    $("selectedSceneBadge").textContent = `#${selectedIndex + 1}`;
    $("scenePromptInput").value = s.prompt || "";
    $("sceneTitleInput").value = s.title || "";
    $("sceneSubtitleInput").value = s.subtitle || "";
    $("sceneTextLayout").value = s.textLayout || "lower";
    $("sceneFontFamily").value = s.fontFamily || "cairo";
    $("sceneFontSize").value = String(s.fontSize || 100);
    $("fontSizeVal").textContent = `${s.fontSize || 100}%`;
    $("sceneDuration").value = String(s.duration || 5);
    $("durationVal").textContent = `${Number(s.duration || 5).toFixed(1)}s`;
    $("sceneMotion").value = s.motion || "zoom-in";
    $("sceneTransition").value = s.transition || "fade";
    $("sceneFilter").value = s.filter || "natural";
    $("sceneVignette").value = String(s.vignette ?? 35);
    $("vignetteVal").textContent = `${s.vignette ?? 35}%`;

    document.querySelectorAll("#textColorSwatches .swatch").forEach((sw) => {
      sw.classList.toggle("selected", sw.dataset.color === (s.textColor || "#f7f3eb"));
    });
    document.querySelectorAll("#sourceGalleryWrap .thumb-choice").forEach((el) => {
      el.classList.toggle("selected", s.sourceType === "gallery" && el.dataset.galleryId === s.galleryId);
    });
    document.querySelectorAll("#sourceMoodWrap .thumb-choice").forEach((el) => {
      el.classList.toggle("selected", s.sourceType === "mood" && el.dataset.moodId === s.moodId);
    });

    if (s.sourceType === "mood") setSourceTab("mood");
    else if (s.sourceType === "upload-image" || s.sourceType === "upload-video") setSourceTab("upload");
    else setSourceTab("gallery");
  }

  function addNewScene() {
    const nextIdx = project.scenes.length;
    const gal = Engine.GALLERY_SCENES[nextIdx % Engine.GALLERY_SCENES.length];
    project.scenes.push({
      id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      title: `مشهد جديد ${nextIdx + 1}`,
      subtitle: "اكتب هنا الوصف أو التعليق الذي سيظهر على الشاشة.",
      prompt: `Cinematic atmospheric scene featuring ${gal.label}, golden light, slow smooth camera movement.`,
      sourceType: "gallery",
      galleryId: gal.id,
      moodId: "golden-mist",
      mediaUrl: "",
      duration: 4.5,
      motion: "zoom-in",
      transition: "fade",
      filter: "warm",
      vignette: 32,
      textLayout: "lower",
      fontFamily: "cairo",
      fontSize: 95,
      textColor: "#f7f3eb",
    });
    selectedIndex = project.scenes.length - 1;
    currentTime = getSceneStartTime(selectedIndex) + 0.6;
    saveProject();
    renderFilmstrip();
    syncInspector();
    drawFrame();
    toast("تمت إضافة مشهد جديد.", "success");
  }

  function duplicateSelectedScene() {
    const s = getSelectedScene();
    if (!s) return;
    const copy = { ...s, id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` };
    project.scenes.splice(selectedIndex + 1, 0, copy);
    selectedIndex += 1;
    currentTime = getSceneStartTime(selectedIndex) + 0.6;
    saveProject();
    renderFilmstrip();
    syncInspector();
    drawFrame();
    toast("تم تكرار المشهد.", "success");
  }

  /* View Navigation */
  function switchView(viewName) {
    if (viewName !== "studio" && isPlaying) stopPlayback();
    document.querySelectorAll(".nav-tab").forEach((t) => {
      const active = t.dataset.view === viewName;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".view-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `view-${viewName}`);
    });
    if (viewName === "studio") drawFrame();
  }

  /* Aspect Ratio */
  function setAspect(aspect) {
    project.aspect = aspect;
    document.querySelectorAll(".aspect-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.aspect === aspect);
    });
    saveProject();
    drawFrame();
  }

  /* Voiceover Test (Web Speech API) */
  function speakSelectedScene() {
    const s = getSelectedScene();
    if (!s) return;
    const text = [s.title, s.subtitle].filter(Boolean).join(". ");
    if (!text) return toast("أضف نصاً للمشهد أولاً.", "error");
    if (!("speechSynthesis" in window)) {
      return toast("المتصفح الحالي لا يدعم قراءة النصوص.", "error");
    }
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    const hasArabic = /[\u0600-\u06FF]/.test(text);
    utt.lang = hasArabic ? "ar-EG" : "en-US";
    utt.rate = 0.96;
    window.speechSynthesis.speak(utt);
    toast("جاري تشغيل معاينة التعليق الصوتي...");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* Storyboard Rendering */
  function renderStoryboardOutput(plan) {
    const out = $("storyboardOutput");
    out.innerHTML = "";
    plan.scenes.forEach((sc, idx) => {
      const card = document.createElement("div");
      card.className = "sb-card";
      card.innerHTML = `
        <div class="sb-card-head">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="sb-card-num">#${idx + 1}</span>
            <strong style="font-size:14px;">${escapeHtml(sc.title)}</strong>
          </div>
          <span class="sb-card-meta">${escapeHtml(sc.duration)}s • ${escapeHtml(sc.motion)}</span>
        </div>
        <div style="font-size:13px;color:var(--text-secondary);line-height:1.55;">${escapeHtml(sc.subtitle)}</div>
        <div class="sb-prompt-box">${escapeHtml(sc.prompt)}</div>
        <div class="sb-copy-row">
          <span style="font-size:11.5px;color:var(--text-muted);">Prompt جاهز لـ Veo / Sora / Runway</span>
          <button type="button" class="btn btn-secondary btn-sm copy-sb-btn">نسخ الـ Prompt</button>
        </div>
      `;
      card.querySelector(".copy-sb-btn").addEventListener("click", () => {
        navigator.clipboard?.writeText(sc.prompt).then(() => toast("تم نسخ الـ Prompt!", "success"));
      });
      out.appendChild(card);
    });
  }

  /* API Config UI */
  function initApiView() {
    $("proxyCodeSnippet").textContent = API.PROXY_SNIPPET;
    const cfg = API.loadConfig();
    $("veoApiKey").value = cfg.veoApiKey || "";
    $("veoModel").value = cfg.veoModel || "veo-2.0-generate-001";
    $("customEndpoint").value = cfg.customEndpoint || "";
    $("customAuthToken").value = cfg.customAuthToken || "";

    function selectProvider(p) {
      document.querySelectorAll(".provider-card").forEach((c) => {
        c.classList.toggle("selected", c.dataset.provider === p);
      });
      $("veoFields").style.display = p === "veo" ? "grid" : "none";
      $("customFields").style.display = p === "custom" ? "grid" : "none";
      cfg.provider = p;
    }
    selectProvider(cfg.provider || "veo");

    document.querySelectorAll(".provider-card").forEach((c) => {
      c.addEventListener("click", () => selectProvider(c.dataset.provider));
    });

    $("saveApiConfigBtn").addEventListener("click", () => {
      cfg.veoApiKey = $("veoApiKey").value.trim();
      cfg.veoModel = $("veoModel").value.trim() || "veo-2.0-generate-001";
      cfg.customEndpoint = $("customEndpoint").value.trim();
      cfg.customAuthToken = $("customAuthToken").value.trim();
      API.saveConfig(cfg);
      toast("تم حفظ إعدادات الـ API داخل متصفحك.", "success");
    });

    $("clearApiConfigBtn").addEventListener("click", () => {
      API.clearConfig();
      $("veoApiKey").value = "";
      $("customEndpoint").value = "";
      $("customAuthToken").value = "";
      toast("تم مسح المفتاح المحلي.");
    });

    $("fillFromSceneBtn").addEventListener("click", () => {
      const s = getSelectedScene();
      if (s) $("apiPromptInput").value = s.prompt || "";
    });

    $("copyProxyCodeBtn").addEventListener("click", () => {
      navigator.clipboard?.writeText(API.PROXY_SNIPPET).then(() => toast("تم نسخ كود FastAPI Proxy!", "success"));
    });

    $("runApiGenerateBtn").addEventListener("click", async () => {
      const dot = $("apiStatusDot");
      const txt = $("apiStatusText");
      const btn = $("runApiGenerateBtn");
      const resWrap = $("apiResultWrap");

      const currentCfg = {
        provider: document.querySelector(".provider-card.selected")?.dataset.provider || "veo",
        veoApiKey: $("veoApiKey").value.trim(),
        veoModel: $("veoModel").value.trim() || "veo-2.0-generate-001",
        customEndpoint: $("customEndpoint").value.trim(),
        customAuthToken: $("customAuthToken").value.trim(),
      };
      API.saveConfig(currentCfg);

      btn.disabled = true;
      resWrap.style.display = "none";
      dot.className = "status-dot busy";
      try {
        const videoUrl = await API.generateVideo(
          currentCfg,
          $("apiPromptInput").value,
          project.aspect,
          (msg) => { txt.textContent = msg; }
        );
        lastApiVideoUrl = videoUrl;
        dot.className = "status-dot ok";
        txt.textContent = "تم توليد الفيديو بنجاح! يمكنك معاينته أو إضافته مباشرة للمشهد المحدد.";
        $("apiResultVideo").src = videoUrl;
        $("downloadApiVideoLink").href = videoUrl;
        resWrap.style.display = "flex";
        toast("تم توليد مقطع الفيديو بنجاح!", "success");
      } catch (err) {
        dot.className = "status-dot err";
        txt.textContent = err.message || "حدث خطأ غير متوقع أثناء الاتصال بالـ API.";
        toast("تعذر إتمام طلب التوليد.", "error");
      } finally {
        btn.disabled = false;
      }
    });

    $("applyApiVideoBtn").addEventListener("click", () => {
      if (!lastApiVideoUrl) return;
      const s = getSelectedScene();
      if (!s) return;
      s.sourceType = "upload-video";
      s.mediaUrl = lastApiVideoUrl;
      switchView("studio");
      renderFilmstrip();
      syncInspector();
      drawFrame();
      toast("تم إدراج مقطع الفيديو المولّد داخل المشهد!", "success");
    });
  }

  /* Export Modal */
  function initExportModal() {
    const modal = $("exportModal");

    function resetModal() {
      $("exportSettingsWrap").style.display = "flex";
      $("exportProgressWrap").style.display = "none";
      $("exportDoneWrap").style.display = "none";
      $("startExportBtn").style.display = "inline-flex";
      $("downloadExportLink").style.display = "none";
      $("exportProgressBar").style.width = "0%";
      $("exportProgressPct").textContent = "0%";
    }

    const picked = Engine.pickExportMimeType();
    if (picked) {
      $("exportFormatNote").textContent = picked.ext === "mp4"
        ? "متصفحك يدعم التصدير المباشر بصيغة MP4 مع دمج الحركة والنصوص والموسيقى الخلفية. يُفضَّل إبقاء التبويب مفتوحاً أثناء التصدير."
        : "سيُصدَّر الفيديو مباشرة بصيغة WebM عالية الجودة (مدعومة في YouTube وجميع المتصفحات الحديثة) مع دمج الصوت والمؤثرات.";
    }

    $("openExportBtn").addEventListener("click", () => {
      if (isPlaying) stopPlayback();
      resetModal();
      modal.classList.add("open");
    });

    function closeModal() {
      if (exportAbort) {
        exportAbort.abort();
        exportAbort = null;
      }
      modal.classList.remove("open");
    }
    $("closeExportBtn").addEventListener("click", closeModal);
    $("cancelExportBtn").addEventListener("click", closeModal);

    $("startExportBtn").addEventListener("click", async () => {
      const quality = Number($("exportQuality").value) || 720;
      const fps = Number($("exportFps").value) || 30;
      exportAbort = new AbortController();

      $("exportSettingsWrap").style.display = "none";
      $("exportProgressWrap").style.display = "flex";
      $("startExportBtn").style.display = "none";

      try {
        const result = await Engine.exportTimelineVideo({
          scenes: project.scenes,
          aspect: project.aspect,
          quality,
          fps,
          audioEngine,
          signal: exportAbort.signal,
          onProgress: ({ pct, sceneIndex, sceneCount, elapsed, total }) => {
            $("exportProgressBar").style.width = `${pct.toFixed(1)}%`;
            $("exportProgressPct").textContent = `${Math.round(pct)}%`;
            $("exportProgressLabel").textContent = `جاري تسجيل المشهد ${sceneIndex + 1} من ${sceneCount} (${fmtTime(elapsed)} / ${fmtTime(total)})`;
          },
        });

        if (exportBlobUrl) URL.revokeObjectURL(exportBlobUrl);
        exportBlobUrl = result.url;
        const sizeMB = (result.sizeBytes / (1024 * 1024)).toFixed(2);
        const safeName = (project.title || "mashhad-video").replace(/[^\w\u0600-\u06FF-]+/g, "-");

        $("exportProgressWrap").style.display = "none";
        $("exportDoneWrap").style.display = "flex";
        $("exportPreviewVideo").src = result.url;
        $("exportDoneMeta").textContent = `تم التصدير بنجاح • ${result.ext.toUpperCase()} • ${sizeMB} MB • ${result.duration.toFixed(1)} ثانية`;
        const dl = $("downloadExportLink");
        dl.href = result.url;
        dl.download = `${safeName}.${result.ext}`;
        dl.style.display = "inline-flex";
        toast("الفيديو جاهز للتحميل!", "success");
      } catch (err) {
        if (err.message !== "ABORTED") {
          toast(err.message || "فشل تصدير الفيديو.", "error");
        }
        resetModal();
      } finally {
        exportAbort = null;
      }
    });
  }

  /* Bind Events */
  function bindEvents() {
    $("projectTitle").value = project.title || "مشروع جديد";
    $("projectTitle").addEventListener("input", (e) => {
      project.title = e.target.value;
      saveProject();
    });

    $("brandHome").addEventListener("click", (e) => {
      e.preventDefault();
      switchView("studio");
    });

    document.querySelectorAll(".nav-tab").forEach((t) => {
      t.addEventListener("click", () => switchView(t.dataset.view));
    });

    document.querySelectorAll(".insp-tab").forEach((t) => {
      t.addEventListener("click", () => {
        document.querySelectorAll(".insp-tab").forEach((x) => x.classList.remove("active"));
        document.querySelectorAll(".insp-pane").forEach((x) => x.classList.remove("active"));
        t.classList.add("active");
        $(`insp-${t.dataset.insp}`).classList.add("active");
      });
    });

    document.querySelectorAll(".source-pill").forEach((p) => {
      p.addEventListener("click", () => setSourceTab(p.dataset.source));
    });

    document.querySelectorAll(".aspect-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.aspect === project.aspect);
      b.addEventListener("click", () => setAspect(b.dataset.aspect));
    });

    // Media upload (image or video)
    $("sceneMediaUpload").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const s = getSelectedScene();
      if (!s) return;
      if (file.type.startsWith("video/")) {
        s.sourceType = "upload-video";
        s.mediaUrl = URL.createObjectURL(file);
        toast("تم رفع مقطع الفيديو للمشهد!", "success");
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          s.sourceType = "upload-image";
          s.mediaUrl = String(reader.result || "");
          saveProject();
          renderFilmstrip();
          drawFrame();
          toast("تم رفع الصورة للمشهد!", "success");
        };
        reader.readAsDataURL(file);
      }
      renderFilmstrip();
      drawFrame();
      e.target.value = "";
    });

    // Inspector live bindings
    function bindSceneField(id, key, transform = (v) => v, after = () => {}) {
      $(id).addEventListener("input", (e) => {
        const s = getSelectedScene();
        if (!s) return;
        s[key] = transform(e.target.value);
        after(s[key]);
        saveProject();
        renderFilmstrip();
        drawFrame();
      });
    }

    bindSceneField("scenePromptInput", "prompt");
    bindSceneField("sceneTitleInput", "title");
    bindSceneField("sceneSubtitleInput", "subtitle");
    bindSceneField("sceneTextLayout", "textLayout");
    bindSceneField("sceneFontFamily", "fontFamily");
    bindSceneField("sceneFontSize", "fontSize", Number, (v) => { $("fontSizeVal").textContent = `${v}%`; });
    bindSceneField("sceneDuration", "duration", Number, (v) => { $("durationVal").textContent = `${v.toFixed(1)}s`; });
    bindSceneField("sceneMotion", "motion");
    bindSceneField("sceneTransition", "transition");
    bindSceneField("sceneFilter", "filter");
    bindSceneField("sceneVignette", "vignette", Number, (v) => { $("vignetteVal").textContent = `${v}%`; });

    document.querySelectorAll("#textColorSwatches .swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        const s = getSelectedScene();
        if (!s) return;
        s.textColor = sw.dataset.color;
        document.querySelectorAll("#textColorSwatches .swatch").forEach((x) => x.classList.remove("selected"));
        sw.classList.add("selected");
        saveProject();
        drawFrame();
      });
    });

    $("copyPromptBtn").addEventListener("click", () => {
      const val = $("scenePromptInput").value;
      if (val) navigator.clipboard?.writeText(val).then(() => toast("تم نسخ الـ Prompt!", "success"));
    });

    $("generateClipQuickBtn").addEventListener("click", () => {
      const s = getSelectedScene();
      if (s && s.prompt) $("apiPromptInput").value = s.prompt;
      switchView("api");
    });

    $("speakSceneBtn").addEventListener("click", speakSelectedScene);
    $("addSceneBtn").addEventListener("click", addNewScene);
    $("duplicateSceneBtn").addEventListener("click", duplicateSelectedScene);

    // Transport
    $("playPauseBtn").addEventListener("click", togglePlayback);
    $("prevSceneBtn").addEventListener("click", () => {
      selectedIndex = Math.max(0, selectedIndex - 1);
      currentTime = getSceneStartTime(selectedIndex) + 0.5;
      renderFilmstrip();
      syncInspector();
      drawFrame();
    });
    $("nextSceneBtn").addEventListener("click", () => {
      selectedIndex = Math.min(project.scenes.length - 1, selectedIndex + 1);
      currentTime = getSceneStartTime(selectedIndex) + 0.5;
      renderFilmstrip();
      syncInspector();
      drawFrame();
    });
    $("loopBtn").addEventListener("click", () => {
      loopEnabled = !loopEnabled;
      $("loopBtn").classList.toggle("active", loopEnabled);
    });
    $("muteBtn").addEventListener("click", () => {
      const next = !audioEngine.muted;
      audioEngine.setMuted(next);
      $("volOnIcon").style.display = next ? "none" : "block";
      $("volOffIcon").style.display = next ? "block" : "none";
    });

    // Scrubbing
    let scrubbing = false;
    function scrubToEvent(e) {
      const rect = $("scrubBar").getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const total = Engine.getTotalDuration(project.scenes);
      currentTime = ratio * total;
      const hit = Engine.findSceneAtTime(project.scenes, currentTime);
      if (hit && hit.index !== selectedIndex) {
        selectedIndex = hit.index;
        renderFilmstrip();
        syncInspector();
      }
      drawFrame();
    }
    $("scrubBar").addEventListener("pointerdown", (e) => {
      scrubbing = true;
      $("scrubBar").setPointerCapture(e.pointerId);
      scrubToEvent(e);
    });
    $("scrubBar").addEventListener("pointermove", (e) => { if (scrubbing) scrubToEvent(e); });
    $("scrubBar").addEventListener("pointerup", () => { scrubbing = false; });

    // Snapshot PNG
    $("snapshotBtn").addEventListener("click", () => {
      drawFrame();
      const link = document.createElement("a");
      link.download = `mashhad-frame-${selectedIndex + 1}.png`;
      link.href = previewCanvas.toDataURL("image/png");
      link.click();
      toast("تم حفظ لقطة PNG بنجاح!", "success");
    });

    // Audio controls
    $("audioPresetSelect").value = project.audioPreset || "desert";
    $("audioVolume").value = String(project.audioVolume ?? 0.45);
    $("audioPresetSelect").addEventListener("change", (e) => {
      project.audioPreset = e.target.value;
      audioEngine.setPreset(project.audioPreset);
      $("audioFileName").textContent = project.audioPreset === "none"
        ? "تم كتم الموسيقى الخلفية"
        : project.audioPreset === "custom"
          ? (audioEngine.customBuffer ? "ملف صوتي مرفوع جاهز" : "ارفع ملف MP3 أو WAV")
          : "موسيقى مولّدة مدمجة بالمتصفح";
      saveProject();
    });
    $("audioVolume").addEventListener("input", (e) => {
      project.audioVolume = Number(e.target.value);
      audioEngine.setVolume(project.audioVolume);
      saveProject();
    });
    $("audioUploadInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await audioEngine.loadCustomFile(file);
        project.audioPreset = "custom";
        $("audioPresetSelect").value = "custom";
        $("audioFileName").textContent = file.name;
        toast("تم تحميل الملف الصوتي بنجاح!", "success");
      } catch (_) {
        toast("تعذر قراءة الملف الصوتي.", "error");
      }
      e.target.value = "";
    });

    // Save / Import project JSON
    $("saveProjectBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(project.title || "mashhad-project").replace(/[^\w\u0600-\u06FF-]+/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast("تم حفظ ملف المشروع (JSON).", "success");
    });

    $("loadProjectInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed.scenes?.length) throw new Error("invalid");
          project = parsed;
          selectedIndex = 0;
          currentTime = 0.6;
          $("projectTitle").value = project.title || "مشروع مستورد";
          setAspect(project.aspect || "16:9");
          saveProject();
          renderFilmstrip();
          syncInspector();
          drawFrame();
          toast("تم استيراد المشروع بنجاح!", "success");
        } catch (_) {
          toast("ملف المشروع غير صالح.", "error");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    // Storyboard
    document.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("ideaInput").value = Storyboard.SAMPLE_IDEAS[chip.dataset.idea] || "";
      });
    });

    $("buildStoryboardBtn").addEventListener("click", () => {
      lastStoryboard = Storyboard.buildStoryboard({
        idea: $("ideaInput").value,
        platform: $("sbPlatform").value,
        style: $("sbStyle").value,
        sceneCount: $("sbSceneCount").value,
        pace: $("sbPace").value,
      });
      renderStoryboardOutput(lastStoryboard);
      $("applyStoryboardBtn").disabled = false;
      toast(`تم توليد ${lastStoryboard.scenes.length} مشاهد جاهزة!`, "success");
    });

    $("applyStoryboardBtn").addEventListener("click", () => {
      if (!lastStoryboard) return;
      project.scenes = lastStoryboard.scenes;
      project.aspect = lastStoryboard.aspect;
      project.audioPreset = lastStoryboard.musicPreset;
      audioEngine.setPreset(project.audioPreset);
      $("audioPresetSelect").value = project.audioPreset;
      selectedIndex = 0;
      currentTime = 0.6;
      setAspect(project.aspect);
      saveProject();
      renderFilmstrip();
      syncInspector();
      switchView("studio");
      toast("تم إرسال كل المشاهد إلى الاستوديو!", "success");
    });

    // Keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.code === "Space" && $("view-studio").classList.contains("active")) {
        e.preventDefault();
        togglePlayback();
      }
    });
  }

  /* Init */
  Engine.preloadGallery();
  buildMediaPickers();
  bindEvents();
  initApiView();
  initExportModal();
  renderFilmstrip();
  syncInspector();
  currentTime = 0.8; // Show visible settled opening title
  drawFrame();

  // Redraw once gallery images finish loading
  setTimeout(drawFrame, 120);
  setTimeout(drawFrame, 450);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(drawFrame);
  }
})();
