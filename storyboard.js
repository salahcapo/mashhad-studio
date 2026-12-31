/* Mashhad Studio — Smart Arabic Script-to-Storyboard Planner */

(function () {
  "use strict";

  const SAMPLE_IDEAS = {
    coffee: "إعلان قصير فاخر عن القهوة المختصة يبدأ بلحظة سكب القهوة الساخنة وتصاعد البخار في ضوء الصباح، ثم يركز على جودة التحميص والمذاق الدافئ، وينتهي بدعوة هادئة للاستمتاع بكل رشفة.",
    cairo: "وثائقي شاعري قصير عن سحر القاهرة بين سكون الصحراء وقت الغروب وأضواء النيل الهادئة ليلاً، يعبر عن أصالة المدينة وتناغم الماضي والحاضر.",
    motivation: "ريلز تحفيزي هادئ عن أهمية البدايات الجديدة، يبدأ بمشهد البحر وقت الفجر كرمز للصفاء، وينتقل إلى رسالة عن الثبات والخطوات الصغيرة اليومية.",
  };

  const MOTIONS = ["zoom-in", "pan-right", "zoom-out", "pan-left", "drift-up"];
  const TRANSITIONS = ["fade", "zoom", "wipe", "slide"];

  const STYLE_MAP = {
    warm:    { filter: "warm",    mood: "golden-mist",   music: "desert",  promptSuffix: "warm amber golden-hour lighting, 35mm cinema lens, soft natural film grain, ultra detailed, photorealistic" },
    noir:    { filter: "noir",    mood: "nile-twilight", music: "cinema",  promptSuffix: "moody twilight blue-hour atmosphere, gentle reflections, cinematic shallow depth of field, photorealistic" },
    vibrant: { filter: "vibrant", mood: "coastal-dawn",  music: "horizon", promptSuffix: "crisp natural commercial lighting, vibrant balanced colors, fluid slow-motion camera glide, photorealistic" },
    vintage: { filter: "vintage", mood: "warm-ember",    music: "lofi",    promptSuffix: "classic 35mm documentary film stock aesthetic, organic shadows, nostalgic warm tones, photorealistic" },
  };

  const KEYWORD_VISUALS = [
    { keys: ["قهوة", "بن", "كافيه", "فنجان", "coffee", "espresso", "صباح", "مشروب"], sourceType: "gallery", galleryId: "coffee", promptBase: "Cinematic macro shot of specialty coffee poured smoothly into a matte ceramic cup, swirling steam backlit by soft window light" },
    { keys: ["قاهرة", "نيل", "مصر", "مدينة", "ليل", "cairo", "nile", "city", "أضواء"], sourceType: "gallery", galleryId: "cairo", promptBase: "Cinematic aerial twilight shot gliding over the calm Nile river in Cairo, golden city lights reflecting gently on dark water, felucca sailboat" },
    { keys: ["بحر", "موج", "شاطئ", "فجر", "ماء", "بداية", "ocean", "sea", "dawn", "beach", "هدوء"], sourceType: "gallery", galleryId: "ocean", promptBase: "Serene minimalist seascape at calm dawn, gentle turquoise waves rolling smoothly toward smooth sand under warm golden horizon mist" },
    { keys: ["صحراء", "رمال", "غروب", "شمس", "طبيعة", "desert", "dune", "sunset", "سكون"], sourceType: "gallery", galleryId: "desert", promptBase: "Sweeping aerial cinema shot over golden Sahara sand dunes at sunset, long crisp shadows across wind-sculpted ripples" },
  ];

  function pickVisualForText(text, idx, styleKey) {
    const lower = text.toLowerCase();
    for (const item of KEYWORD_VISUALS) {
      if (item.keys.some((k) => lower.includes(k))) {
        return {
          sourceType: item.sourceType,
          galleryId: item.galleryId,
          moodId: STYLE_MAP[styleKey].mood,
          promptBase: item.promptBase,
        };
      }
    }
    const fallbackGallery = ["desert", "cairo", "ocean", "coffee"][idx % 4];
    const fallbackMoods = ["golden-mist", "nile-twilight", "coastal-dawn", "warm-ember"];
    const useMood = idx % 2 === 1 && styleKey === "noir";
    return useMood
      ? { sourceType: "mood", galleryId: fallbackGallery, moodId: fallbackMoods[idx % fallbackMoods.length], promptBase: "Abstract atmospheric cinema background with soft drifting volumetric light, calm poetic pacing" }
      : { sourceType: "gallery", galleryId: fallbackGallery, moodId: STYLE_MAP[styleKey].mood, promptBase: `Atmospheric cinematic establishing shot depicting: ${text.slice(0, 90)}` };
  }

  function splitIntoSentences(rawText, targetCount) {
    const cleaned = (rawText || "").trim();
    if (!cleaned) return [];

    // Try splitting on Arabic/English punctuation first
    let chunks = cleaned
      .split(/[.،؛!؟\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6);

    if (chunks.length >= targetCount) {
      // Group evenly if there are more chunks than targetCount
      const grouped = [];
      const perGroup = chunks.length / targetCount;
      for (let i = 0; i < targetCount; i++) {
        const start = Math.floor(i * perGroup);
        const end = Math.floor((i + 1) * perGroup);
        grouped.push(chunks.slice(start, Math.max(start + 1, end)).join("، "));
      }
      return grouped;
    }

    // Otherwise split by words evenly
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= targetCount * 3) {
      const per = Math.ceil(words.length / targetCount);
      const out = [];
      for (let i = 0; i < words.length && out.length < targetCount; i += per) {
        out.push(words.slice(i, i + per).join(" "));
      }
      while (out.length < targetCount) out.push(cleaned);
      return out;
    }

    // Fallback story arc templates around user's idea
    const arcLabels = [
      `افتتاحية هادئة — ${cleaned.slice(0, 56)}`,
      "التفاصيل التي تصنع الفرق",
      "لحظة تركيز وتأمل عميق",
      "الإحساس يبقى طويلاً في الذاكرة",
      "خطوة جديدة تبدأ اليوم",
      "مشهد ختامي يترك أثراً",
    ];
    return arcLabels.slice(0, targetCount);
  }

  function createShortTitle(sentence, idx, total) {
    const words = sentence.split(/\s+/).filter(Boolean);
    if (idx === 0 && words.length > 4) return words.slice(0, 3).join(" ");
    if (idx === total - 1 && words.length > 4) return words.slice(0, 3).join(" ");
    return words.slice(0, 4).join(" ") || `المشهد ${idx + 1}`;
  }

  function buildStoryboard({ idea, platform = "16:9", style = "warm", sceneCount = 4, pace = "balanced" }) {
    const text = (idea || "").trim() || SAMPLE_IDEAS.cairo;
    const count = Math.max(3, Math.min(6, Number(sceneCount) || 4));
    const paceDur = pace === "calm" ? 6 : pace === "fast" ? 3 : 4.5;
    const styleCfg = STYLE_MAP[style] || STYLE_MAP.warm;
    const parts = splitIntoSentences(text, count);

    const motionLabels = {
      "zoom-in": "Slow push-in dolly shot",
      "zoom-out": "Gentle pull-back reveal",
      "pan-right": "Smooth rightward pan",
      "pan-left": "Smooth leftward pan",
      "drift-up": "Slow vertical tilt upward",
    };

    const scenes = parts.map((segment, idx) => {
      const vis = pickVisualForText(segment, idx, style);
      const motion = MOTIONS[idx % MOTIONS.length];
      const transition = idx === parts.length - 1 ? "fade" : TRANSITIONS[idx % TRANSITIONS.length];
      const layout = idx === 0 ? "center" : idx === parts.length - 1 ? "center" : idx % 2 === 0 ? "lower" : "editorial";
      const prompt = `${motionLabels[motion]}. ${vis.promptBase}, aspect ratio ${platform}, ${styleCfg.promptSuffix}. No text, no watermark.`;

      return {
        id: `sb_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        title: createShortTitle(segment, idx, parts.length),
        subtitle: segment.length > 105 ? segment.slice(0, 102) + "..." : segment,
        prompt,
        sourceType: vis.sourceType,
        galleryId: vis.galleryId,
        moodId: vis.moodId,
        mediaUrl: "",
        duration: paceDur,
        motion,
        transition,
        filter: styleCfg.filter,
        vignette: style === "noir" ? 50 : 32,
        textLayout: layout,
        fontFamily: style === "vintage" ? "amiri" : "cairo",
        fontSize: layout === "center" ? 105 : 95,
        textColor: idx === parts.length - 1 ? "#f0c47a" : "#f7f3eb",
      };
    });

    return {
      aspect: platform,
      musicPreset: styleCfg.music,
      scenes,
    };
  }

  window.MashhadStoryboard = {
    SAMPLE_IDEAS,
    buildStoryboard,
  };
})();
