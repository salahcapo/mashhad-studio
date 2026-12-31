/* Mashhad Studio — Cloud AI Video Generation API Client */

(function () {
  "use strict";

  const STORAGE_KEY = "mashhad_api_config_v1";

  const PROXY_SNIPPET = `# server.py — FastAPI Proxy لإخفاء مفتاح Gemini/Veo API بأمان
# تشغيل: pip install fastapi uvicorn httpx && uvicorn server:app --port 8000
import os, asyncio, httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "")
BASE = "https://generativelanguage.googleapis.com/v1beta"

class VideoReq(BaseModel):
    prompt: str
    aspect_ratio: str = "16:9"
    model: str = "veo-2.0-generate-001"

@app.post("/generate-video")
async def generate_video(req: VideoReq):
    if not GEMINI_KEY:
        raise HTTPException(500, "Missing GEMINI_API_KEY env var")
    async with httpx.AsyncClient(timeout=180) as client:
        start = await client.post(
            f"{BASE}/models/{req.model}:predictLongRunning?key={GEMINI_KEY}",
            json={
                "instances": [{"prompt": req.prompt}],
                "parameters": {"aspectRatio": req.aspect_ratio, "sampleCount": 1},
            },
        )
        start.raise_for_status()
        op_name = start.json()["name"]
        for _ in range(40):
            await asyncio.sleep(5)
            poll = await client.get(f"{BASE}/{op_name}?key={GEMINI_KEY}")
            poll.raise_for_status()
            data = poll.json()
            if data.get("done"):
                samples = data.get("response", {}).get("generateVideoResponse", {}).get("generatedSamples", [])
                if not samples:
                    raise HTTPException(502, "No video returned from model")
                return {"videoUrl": samples[0]["video"]["uri"]}
    raise HTTPException(504, "Generation timed out")`;

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          provider: "veo",
          veoApiKey: "",
          veoModel: "veo-2.0-generate-001",
          customEndpoint: "",
          customAuthToken: "",
        };
      }
      return { provider: "veo", veoModel: "veo-2.0-generate-001", ...JSON.parse(raw) };
    } catch (_) {
      return { provider: "veo", veoApiKey: "", veoModel: "veo-2.0-generate-001", customEndpoint: "", customAuthToken: "" };
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  }

  function clearConfig() {
    localStorage.removeItem(STORAGE_KEY);
  }

  async function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function generateViaVeo({ apiKey, model, prompt, aspectRatio, onStatus }) {
    if (!apiKey) throw new Error("أدخل مفتاح Gemini API Key أولاً في إعدادات التوليد السحابي.");
    const m = (model || "veo-2.0-generate-001").trim();
    const base = "https://generativelanguage.googleapis.com/v1beta";

    onStatus("جاري إرسال طلب التوليد إلى Google Veo...");
    const startRes = await fetch(`${base}/models/${encodeURIComponent(m)}:predictLongRunning?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: {
          aspectRatio: aspectRatio === "9:16" ? "9:16" : "16:9",
          sampleCount: 1,
        },
      }),
    });

    if (!startRes.ok) {
      const errText = await startRes.text().catch(() => "");
      throw new Error(`فشل طلب Veo (${startRes.status}): ${errText.slice(0, 180) || "تحقق من المفتاح أو صلاحية الموديل."}`);
    }

    const op = await startRes.json();
    const opName = op.name;
    if (!opName) throw new Error("لم يرجع الخادم معرف عملية التوليد.");

    for (let attempt = 1; attempt <= 45; attempt++) {
      onStatus(`جاري توليد الفيديو سحابياً... (فحص ${attempt}/45)`);
      await sleep(5000);
      const pollRes = await fetch(`${base}/${opName}?key=${encodeURIComponent(apiKey)}`);
      if (!pollRes.ok) continue;
      const pollData = await pollRes.json();
      if (pollData.error) {
        throw new Error(pollData.error.message || "خطأ من نموذج الفيديو.");
      }
      if (pollData.done) {
        const samples = pollData.response?.generateVideoResponse?.generatedSamples || [];
        const uri = samples[0]?.video?.uri;
        if (!uri) throw new Error("انتهت العملية ولكن لم يُرجع الموديل رابط فيديو.");

        onStatus("جاري تحميل المقطع الناتج إلى المتصفح...");
        const sep = uri.includes("?") ? "&" : "?";
        const vidRes = await fetch(`${uri}${sep}key=${encodeURIComponent(apiKey)}`);
        if (vidRes.ok) {
          const blob = await vidRes.blob();
          return URL.createObjectURL(blob);
        }
        return `${uri}${sep}key=${encodeURIComponent(apiKey)}`;
      }
    }
    throw new Error("انتهت مهلة الانتظار أثناء توليد الفيديو.");
  }

  async function generateViaCustom({ endpoint, token, prompt, aspectRatio, onStatus }) {
    if (!endpoint) throw new Error("أدخل رابط نقطة النهاية (POST Endpoint) أولاً.");
    onStatus("جاري إرسال الطلب إلى الخادم المخصص...");
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ prompt, aspect_ratio: aspectRatio }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`فشل الاتصال بالخادم (${res.status}): ${txt.slice(0, 160)}`);
    }

    const ct = res.headers.get("content-type") || "";
    if (ct.startsWith("video/")) {
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    }

    const data = await res.json();
    const url = data.videoUrl || data.video_url || data.url || data.output?.[0];
    if (!url) throw new Error("لم يتضمن رد الخادم حقل videoUrl أو url.");
    return url;
  }

  async function generateVideo(cfg, prompt, aspectRatio, onStatus) {
    const cleanPrompt = (prompt || "").trim();
    if (!cleanPrompt) throw new Error("اكتب وصف اللقطة (Prompt) أولاً.");
    if (cfg.provider === "custom") {
      return generateViaCustom({
        endpoint: cfg.customEndpoint,
        token: cfg.customAuthToken,
        prompt: cleanPrompt,
        aspectRatio,
        onStatus,
      });
    }
    return generateViaVeo({
      apiKey: cfg.veoApiKey,
      model: cfg.veoModel,
      prompt: cleanPrompt,
      aspectRatio,
      onStatus,
    });
  }

  window.MashhadAPI = {
    PROXY_SNIPPET,
    loadConfig,
    saveConfig,
    clearConfig,
    generateVideo,
  };
})();
