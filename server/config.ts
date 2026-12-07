/**
 * Server-only configuration. Values come from environment variables (.env.local locally,
 * Project Settings → Environment Variables on Vercel). NEVER prefix these with VITE_ —
 * only VITE_* variables are exposed to the browser bundle.
 */
/** Unset, empty and the .env.example placeholders ("your-…-here") all count as "not configured". */
const env = (k: string) => {
  const v = typeof process !== 'undefined' ? process.env[k]?.trim() : undefined;
  return v && !/^your-.*-here$/i.test(v) ? v : undefined;
};
/** Only Gemini Flash / Flash-Lite model names are accepted (no arbitrary or paid-only "pro" models). */
const geminiModel = (v: string | undefined) => (v && /^gemini-[\w.-]*flash[\w.-]*$/i.test(v) ? v : 'gemini-3.5-flash-lite');
const num = (k: string, d: number, min: number, max: number) => {
  const v = Number(env(k));
  return Number.isFinite(v) && v >= min && v <= max ? v : d;
};

/** Voice IDs are fixed server-side; the browser can never choose one. */
const voiceId = (v: string | undefined) => (v && /^[A-Za-z0-9]{10,40}$/.test(v) ? v : undefined);

export const config = () => ({
  gemini: {
    apiKey: env('GEMINI_API_KEY'),
    /** stable, low-latency Flash-Lite model listed as free-tier eligible; quotas change — check AI Studio */
    model: geminiModel(env('GEMINI_MODEL')),
    timeoutMs: num('GEMINI_TIMEOUT_MS', 15_000, 3_000, 30_000),
  },
  elevenlabs: {
    apiKey: env('ELEVENLABS_API_KEY'),
    sttModel: env('ELEVENLABS_STT_MODEL') ?? 'scribe_v3',
    ttsModel: env('ELEVENLABS_TTS_MODEL') ?? 'eleven_flash_v2_5',
    voiceAr: voiceId(env('ELEVENLABS_VOICE_ID')),
    voiceEn: voiceId(env('ELEVENLABS_VOICE_ID_EN')) ?? voiceId(env('ELEVENLABS_VOICE_ID')),
    outputFormat: env('ELEVENLABS_OUTPUT_FORMAT') ?? 'mp3_44100_128',
    timeoutMs: num('ELEVENLABS_TIMEOUT_MS', 20_000, 3_000, 45_000),
  },
  limits: {
    /** per client IP, per server instance */
    perMinute: num('AI_RATE_PER_MINUTE', 12, 1, 120),
    perDay: num('AI_RATE_PER_DAY', 150, 1, 5000),
    /** total per server instance per day, across all clients */
    globalPerDay: num('AI_GLOBAL_PER_DAY', 600, 1, 50000),
  },
  /** optional comma-separated extra origins allowed to call the API (same-origin is always allowed) */
  allowedOrigins: (env('AI_ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
});

export const configured = () => {
  const c = config();
  return {
    ai: !!c.gemini.apiKey,
    stt: !!c.elevenlabs.apiKey,
    tts: !!c.elevenlabs.apiKey && !!c.elevenlabs.voiceAr,
  };
};
