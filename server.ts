import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

let cachedAiClient: GoogleGenAI | null = null;
let cachedAudioAiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';
let geminiBlockedUntil = 0;

function isGeminiTemporarilyBlocked(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim() || '';
  if (!key) return true;
  if (cachedGeminiKey !== key) {
    geminiBlockedUntil = 0;
    return false;
  }
  return Date.now() < geminiBlockedUntil;
}

function isBillingOrFreeTierError(err: unknown): boolean {
  const rawMsg = err instanceof Error ? err.message : String(err);
  return /free tier is not available|billing/i.test(rawMsg);
}

function getGeminiClients(): { ai: GoogleGenAI; audioAi: GoogleGenAI } | null {
  const key = process.env.GEMINI_API_KEY?.trim() || '';
  if (!key) return null;
  if (!cachedAiClient || !cachedAudioAiClient || cachedGeminiKey !== key) {
    cachedGeminiKey = key;
    geminiBlockedUntil = 0;
    cachedAiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    // TTS models require v1beta on @google/genai 3.x+
    cachedAudioAiClient = new GoogleGenAI({
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return { ai: cachedAiClient, audioAi: cachedAudioAiClient };
}

async function generateWithPollinations(
  prompt: string,
  systemInstruction: string
): Promise<{ text: string; provider: 'pollinations' }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const polKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (polKey) {
    headers.Authorization = `Bearer ${polKey}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 28_000);
  try {
    const resp = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: 'openai',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (resp.status === 402 || resp.status === 429) {
      const errBody = await resp.json().catch(() => ({})) as {
        error?: { message?: string };
      };
      const upstreamMsg = String(errBody?.error?.message || '');
      const retryMatch = upstreamMsg.match(/(\d+)\s*s/i);
      const waitSec = retryMatch ? Number(retryMatch[1]) : 45;
      const err = new Error(
        `الخدمة المجانية مشغولة حالياً. انتظر ${waitSec} ثانية وحاول مرة أخرى.`
      ) as Error & { status?: number };
      err.status = 429;
      throw err;
    }

    if (!resp.ok) {
      const err = new Error(`تعذّر الوصول لمزود الذكاء المجاني (HTTP ${resp.status}).`) as Error & {
        status?: number;
      };
      err.status = 502;
      throw err;
    }

    const data = (await resp.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = String(data?.choices?.[0]?.message?.content ?? '').trim();
    if (!text) {
      const err = new Error('لم يرجع النموذج إجابة. حاول إعادة صياغة الطلب.') as Error & {
        status?: number;
      };
      err.status = 502;
      throw err;
    }
    return { text, provider: 'pollinations' };
  } finally {
    clearTimeout(timeout);
  }
}

function splitTextForTts(text: string, maxLen = 175): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const parts: string[] = [];
  let remaining = normalized;
  while (remaining.length > maxLen) {
    const slice = remaining.slice(0, maxLen);
    let cut = Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('، '),
      slice.lastIndexOf('؟ '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('؛ '),
      slice.lastIndexOf(' ')
    );
    if (cut < Math.floor(maxLen * 0.4)) cut = maxLen;
    parts.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) parts.push(remaining);
  return parts.slice(0, 12);
}

async function synthesizeWithFreeTts(text: string): Promise<{ base64: string; mimeType: string }> {
  const hasArabic = /[\u0600-\u06FF]/.test(text);
  const lang = hasArabic ? 'ar' : 'en';
  const chunks = splitTextForTts(text);
  if (chunks.length === 0) {
    throw new Error('النص فارغ.');
  }

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(
      chunk
    )}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const resp = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
      });
      if (!resp.ok) {
        throw new Error(`تعذّر توليد الصوت (HTTP ${resp.status}).`);
      }
      const arr = await resp.arrayBuffer();
      if (arr.byteLength > 0) {
        buffers.push(Buffer.from(arr));
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  if (buffers.length === 0) {
    throw new Error('لم يتم إرجاع بيانات صوتية.');
  }

  return {
    base64: Buffer.concat(buffers).toString('base64'),
    mimeType: 'audio/mpeg',
  };
}

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const CODE_LANG_EXTENSIONS: Record<string, string> = {
  ts: 'ts',
  typescript: 'ts',
  tsx: 'tsx',
  js: 'js',
  javascript: 'js',
  jsx: 'jsx',
  py: 'py',
  python: 'py',
  html: 'html',
  css: 'css',
  json: 'json',
  sql: 'sql',
  sh: 'sh',
  bash: 'sh',
  cpp: 'cpp',
  c: 'c',
  java: 'java',
  go: 'go',
  rust: 'rs',
  php: 'php',
};

function extractPrimaryCodeBlock(markdown: string): { code: string; language: string } {
  const match = markdown.match(/```([A-Za-z0-9_+-]*)\n([\s\S]*?)```/);
  if (!match) {
    return { code: markdown.trim(), language: 'txt' };
  }
  return {
    language: (match[1] || 'txt').toLowerCase(),
    code: match[2].trim(),
  };
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const statusMatch =
    (err as { status?: number })?.status ||
    (rawMsg.includes('429') ? 429 : rawMsg.includes('403') ? 403 : rawMsg.includes('401') ? 401 : rawMsg.includes('404') ? 404 : 500);

  if (/free tier is not available|billing/i.test(rawMsg)) {
    return {
      status: 403,
      message:
        'الباقة المجانية لـ Gemini API غير متاحة لهذا المشروع حالياً. فعّل الفوترة أو اختر مفتاحاً مفعّلاً من لوحة Settings > Secrets لتوليد النصوص والأكواد والأصوات.',
    };
  }
  if (statusMatch === 401 || statusMatch === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
    return {
      status: statusMatch,
      message: 'تعذّر التحقق من مفتاح GEMINI_API_KEY. تحقق من المفتاح في لوحة Settings > Secrets.',
    };
  }
  if (statusMatch === 429 && rawMsg.includes('الخدمة المجانية مشغولة')) {
    return {
      status: 429,
      message: rawMsg,
    };
  }
  if (statusMatch === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
    return {
      status: 429,
      message: 'تم الوصول إلى حد الاستخدام المؤقت للذكاء الاصطناعي. حاول بعد قليل أو راجع باقة المفتاح.',
    };
  }
  return {
    status: statusMatch >= 400 && statusMatch < 600 ? statusMatch : 500,
    message: rawMsg.slice(0, 300) || 'حدث خطأ أثناء معالجة طلب الذكاء الاصطناعي.',
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const JSON2VIDEO_API_BASE = 'https://api.json2video.com/v2/movies';
const JOB_ID_REGEX = /^[A-Za-z0-9_-]{4,128}$/;

const FIXED_VIDEO_DURATION_SEC = 10;
const DAILY_USER_LIMIT = 2;
const WATERMARK_TEXT = 'mohamed younes 2010';
const MAX_CONCURRENT_RENDERS = 1;
const ESTIMATED_RENDER_SEC = 35;

// Load public Firebase Web API key from firebase-applet-config.json for server-side ID token verification
function loadFirebaseApiKey(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
    return typeof raw.apiKey === 'string' && raw.apiKey.trim() ? raw.apiKey.trim() : null;
  } catch {
    return null;
  }
}

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<VerifiedAuthUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  const apiKey = loadFirebaseApiKey();
  if (!apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => ({}))) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const u = data.users?.[0];
    if (!u?.localId || !u?.email) return null;
    return {
      uid: u.localId,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

interface UserDailyUsage {
  date: string;
  count: number;
}

const userUsageMap = new Map<string, UserDailyUsage>();
let lastRemainingCredits: number | null = null;
let totalSecondsToday = { date: new Date().toISOString().slice(0, 10), seconds: 0 };

function getTodayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getUserUsedToday(userKey: string): number {
  const today = getTodayDate();
  const entry = userUsageMap.get(userKey);
  if (!entry || entry.date !== today) return 0;
  return entry.count;
}

function incrementUserUsage(userKey: string): number {
  const today = getTodayDate();
  const current = getUserUsedToday(userKey);
  const next = current + 1;
  userUsageMap.set(userKey, { date: today, count: next });

  if (totalSecondsToday.date !== today) {
    totalSecondsToday = { date: today, seconds: 0 };
  }
  totalSecondsToday.seconds += FIXED_VIDEO_DURATION_SEC;
  return next;
}

function resolveGuestKey(req: express.Request): string {
  const rawGuest = String(req.headers['x-guest-id'] ?? '').replace(/[^A-Za-z0-9_-]/g, '');
  if (rawGuest.length >= 6 && rawGuest.length <= 64) {
    return `guest:${rawGuest}`;
  }
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const ip = forwarded || req.socket.remoteAddress || 'unknown';
  const hash = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
  return `guest:${hash}`;
}

interface QueueJob {
  jobId: string;
  ownerKey: string;
  prompt: string;
  resolution: '720p' | '1080p';
  aspectRatio: '16:9' | '9:16';
  enableVoice: boolean;
  status: 'queued' | 'pending' | 'success' | 'failed';
  projectId?: string;
  videoUrl?: string;
  previewImageUrl?: string;
  error?: string;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
}

const jobsMap = new Map<string, QueueJob>();
const waitingQueue: string[] = [];
const activeJobs = new Set<string>();

function getQueueSnapshot(forJobId?: string) {
  const activeCount = activeJobs.size;
  const waitingCount = waitingQueue.length;
  const totalCount = activeCount + waitingCount;
  let queuePosition: number | undefined;
  let estimatedWaitSec = 0;

  if (forJobId) {
    const idx = waitingQueue.indexOf(forJobId);
    if (idx !== -1) {
      queuePosition = activeCount + idx + 1;
      estimatedWaitSec = (activeCount + idx + 1) * ESTIMATED_RENDER_SEC;
    } else if (activeJobs.has(forJobId)) {
      queuePosition = 0;
      estimatedWaitSec = ESTIMATED_RENDER_SEC;
    }
  }

  return {
    active: activeCount,
    waiting: waitingCount,
    total: totalCount,
    maxConcurrent: MAX_CONCURRENT_RENDERS,
    queuePosition,
    estimatedWaitSec,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeExternalHttpsUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractRemainingCredits(payload: Record<string, unknown> | undefined): number | null {
  if (!payload) return null;
  const quotaObj = payload.remaining_quota as Record<string, unknown> | undefined;
  const candidate =
    quotaObj?.time ??
    quotaObj?.credits ??
    payload.remaining_credits ??
    payload.credits;
  if (candidate === undefined || candidate === null) return null;
  const num = Number(candidate);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : null;
}

function getCanvasDimensions(resolution: '720p' | '1080p', aspectRatio: '16:9' | '9:16') {
  if (aspectRatio === '9:16') {
    if (resolution === '1080p') {
      return { apiResolution: 'instagram-story', width: 1080, height: 1920 };
    }
    return { apiResolution: 'custom', width: 720, height: 1280 };
  }
  if (resolution === '1080p') {
    return { apiResolution: 'full-hd', width: 1920, height: 1080 };
  }
  return { apiResolution: 'hd', width: 1280, height: 720 };
}

function splitPromptIntoScenes(prompt: string): string[] {
  const cleaned = prompt.trim().replace(/\s+/g, ' ');
  const parts = cleaned
    .split(/[.!؟\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  if (parts.length >= 2) {
    return parts.slice(0, 3);
  }
  if (cleaned.length <= 130) {
    return [cleaned];
  }
  const words = cleaned.split(' ');
  const chunks: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > 105 && current) {
      chunks.push(current.trim());
      current = word;
      if (chunks.length >= 2) break;
    } else {
      current = (current + ' ' + word).trim();
    }
  }
  if (current && chunks.length < 3) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [cleaned.slice(0, 140)];
}

/**
 * Always produces exact durations summing to FIXED_VIDEO_DURATION_SEC (10s).
 */
function distributeDurationsToTenSeconds(sceneCount: number): number[] {
  if (sceneCount <= 1) return [10];
  if (sceneCount === 2) return [5, 5];
  return [4, 3, 3];
}

const SCENE_THEMES = [
  { bg: 'radial-gradient(circle at 75% 25%, #2b1d0f 0%, #101319 52%, #07090c 100%)', accent: '#E89B3C' },
  { bg: 'radial-gradient(circle at 25% 30%, #122638 0%, #0d121a 55%, #07090c 100%)', accent: '#56B1CF' },
  { bg: 'radial-gradient(circle at 60% 70%, #2a1815 0%, #121012 56%, #07090c 100%)', accent: '#E07F52' },
];

const ARABIC_VISUAL_KEYWORDS: [RegExp, string][] = [
  [/صحراء|رمال|كثبان/i, 'golden desert sand dunes'],
  [/شروق|فجر/i, 'dramatic golden sunrise horizon'],
  [/غروب|مساء/i, 'warm sunset sky glowing'],
  [/بحر|محيط|موج|أمواج|ساحل|شاطئ/i, 'deep blue ocean waves rocky coastline'],
  [/قهوة|فنجان|إسبريسو|مقهى/i, 'specialty pour over coffee steam warm cafe lighting'],
  [/عطر|زجاجة/i, 'luxury dark glass perfume bottle black marble golden rim light'],
  [/مدينة|أبراج|مباني|شوارع/i, 'modern futuristic city skyline dusk ambient lights'],
  [/مستقبل|تقنية|ذكاء|تكنولوجيا|روبوت/i, 'sleek futuristic technology luminous dark aesthetic'],
  [/ساعة|منتج|هاتف|سماعة/i, 'luxury studio product photography metallic reflections'],
  [/جبل|جبال|قمة/i, 'majestic misty mountain peaks atmospheric lighting'],
  [/غابة|شجر|أشجار|طبيعة|حديقة/i, 'lush emerald forest sunbeams through mist'],
  [/مطر|عاصفة|شتاء|غيوم/i, 'moody rain drops cinematic street reflections'],
  [/ثلج|جليد/i, 'serene snowy landscape winter sunlight'],
  [/ليل|نجوم|قمر|سماء/i, 'starry night sky deep indigo moonlight'],
  [/فضاء|كوكب|مجرة/i, 'outer space nebula glowing planets'],
  [/سيارة|قيادة|طريق/i, 'sleek sports car wet road neon reflections'],
  [/فخار|حرفة|يدوية|ورشة|تراث/i, 'artisan hands crafting pottery warm workshop sunlight'],
  [/طعام|مطعم|أكل|طبخ/i, 'gourmet culinary dish dramatic dark food photography'],
  [/كتاب|قراءة|مكتب|تركيز/i, 'calm wooden desk warm lamp notebook minimalist'],
  [/سفر|طائرة|مطار|رحلة/i, 'cinematic travel aerial view golden hour clouds'],
  [/رياضة|جري|تمرين/i, 'dynamic athlete training dramatic rim lighting'],
  [/مسجد|مئذنة|إسلامي/i, 'majestic mosque architecture golden sunlight shadows'],
  [/ورد|زهرة|زهور/i, 'delicate flowers morning dew soft bokeh'],
];

function buildVisualImagePrompt(arabicPrompt: string): string {
  const matched: string[] = [];
  for (const [pattern, englishDesc] of ARABIC_VISUAL_KEYWORDS) {
    if (pattern.test(arabicPrompt)) {
      matched.push(englishDesc);
      if (matched.length >= 3) break;
    }
  }
  const core =
    matched.length > 0
      ? matched.join(', ')
      : arabicPrompt.slice(0, 120).replace(/[^\p{L}\p{N}\s,.-]/gu, '');
  return `${core}, cinematic photography, dramatic atmospheric lighting, shallow depth of field, ultra detailed, 8k, no text, no watermark`;
}

async function generateSceneImageUrl(
  prompt: string,
  width: number,
  height: number,
  seed: number
): Promise<string | null> {
  const visualPrompt = buildVisualImagePrompt(prompt);
  const w = width > height ? 1024 : 720;
  const h = width > height ? 576 : 1280;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(visualPrompt)}?width=${w}&height=${h}&seed=${seed}&nologo=true`;

  const headers: Record<string, string> = {};
  const polKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (polKey) {
    headers.Authorization = `Bearer ${polKey}`;
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(15_000),
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.startsWith('image/')) {
      return url;
    }
    return null;
  } catch {
    return null;
  }
}

function buildSceneOverlayHtml(
  text: string,
  index: number,
  total: number,
  width: number,
  height: number,
  hasBackgroundImage: boolean
): string {
  const theme = SCENE_THEMES[index % SCENE_THEMES.length];
  const isVertical = height > width;
  const subFontSize = isVertical
    ? Math.max(24, Math.round(text.length > 85 ? width * 0.044 : width * 0.052))
    : Math.max(24, Math.round(text.length > 90 ? height * 0.044 : height * 0.052));
  const wmFontSize = Math.max(16, Math.round(Math.min(width, height) * 0.023));
  const padX = Math.round(width * 0.055);
  const bottomOffset = isVertical ? Math.round(height * 0.095) : Math.round(height * 0.068);
  const kicker = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  const safeText = escapeHtml(text);
  const safeWatermark = escapeHtml(WATERMARK_TEXT);

  const bgCss = hasBackgroundImage ? 'transparent' : theme.bg;
  const scrimCss = hasBackgroundImage
    ? 'linear-gradient(to top, rgba(5, 7, 10, 0.9) 0%, rgba(5, 7, 10, 0.5) 36%, rgba(5, 7, 10, 0.14) 68%, rgba(5, 7, 10, 0.5) 100%)'
    : 'none';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: ${bgCss};
    color: #FFFFFF;
    font-family: 'Cairo', sans-serif;
    direction: rtl;
  }
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
    background: ${scrimCss};
  }
  .brand {
    position: absolute;
    top: ${Math.round(height * 0.045)}px;
    right: ${padX}px;
    font-size: ${Math.round(Math.min(width, height) * 0.03)}px;
    font-weight: 800;
    color: rgba(255, 255, 255, 0.92);
    text-shadow: 0 2px 14px rgba(0, 0, 0, 0.85);
  }
  .watermark {
    position: absolute;
    top: ${Math.round(height * 0.045)}px;
    left: ${padX}px;
    z-index: 10;
    font-size: ${wmFontSize}px;
    font-weight: 700;
    letter-spacing: 0.8px;
    direction: ltr;
    color: rgba(255, 255, 255, 0.78);
    background: rgba(0, 0, 0, 0.44);
    border: 1px solid rgba(255, 255, 255, 0.18);
    padding: 5px 14px;
    border-radius: 999px;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.75);
  }
  .subtitle-wrap {
    position: absolute;
    right: ${padX}px;
    left: ${padX}px;
    bottom: ${bottomOffset}px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }
  .scene-tag {
    font-size: ${Math.max(14, Math.round(wmFontSize * 0.82))}px;
    font-weight: 700;
    letter-spacing: 1.5px;
    color: ${theme.accent};
    direction: ltr;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.9);
  }
  .subtitle-box {
    max-width: 94%;
    background: rgba(8, 10, 14, 0.76);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-bottom: 3px solid ${theme.accent};
    border-radius: 16px;
    padding: ${Math.round(subFontSize * 0.36)}px ${Math.round(subFontSize * 0.75)}px;
    text-align: center;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
  }
  .subtitle-text {
    font-size: ${subFontSize}px;
    font-weight: 700;
    line-height: 1.5;
    color: #FFFFFF;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.7);
  }
  .progress {
    position: absolute;
    right: 0;
    bottom: 0;
    height: 6px;
    width: ${Math.round(((index + 1) / total) * 100)}%;
    background: ${theme.accent};
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="brand">إطار</div>
    <div class="watermark">${safeWatermark}</div>
    <div class="subtitle-wrap">
      <div class="scene-tag">${kicker}</div>
      <div class="subtitle-box">
        <div class="subtitle-text">${safeText}</div>
      </div>
    </div>
    <div class="progress"></div>
  </div>
</body>
</html>`;
}

const PAN_DIRECTIONS = ['left', 'right', 'top', 'bottom'] as const;

async function buildJson2VideoPayload(
  prompt: string,
  resolution: '720p' | '1080p',
  aspectRatio: '16:9' | '9:16',
  enableVoice: boolean
): Promise<{ payload: Record<string, unknown>; previewImageUrl: string | null }> {
  const { apiResolution, width, height } = getCanvasDimensions(resolution, aspectRatio);
  const scenesText = splitPromptIntoScenes(prompt);
  const durations = distributeDurationsToTenSeconds(scenesText.length);
  const total = scenesText.length;

  // Generate 1 AI background image (reused smoothly across scenes with different pan motion)
  // to stay well within free-tier image generation rate limits and avoid broken renders.
  const seed = Math.floor(1000 + Math.random() * 89999);
  const aiImageUrl = await generateSceneImageUrl(prompt, width, height, seed);

  const scenes = scenesText.map((text, index) => {
    const duration = durations[index];
    const elements: Record<string, unknown>[] = [];

    if (aiImageUrl) {
      elements.push({
        type: 'image',
        src: aiImageUrl,
        resize: 'cover',
        position: 'center-center',
        pan: PAN_DIRECTIONS[index % PAN_DIRECTIONS.length],
        duration,
      });
    }

    elements.push({
      type: 'html',
      html: buildSceneOverlayHtml(text, index, total, width, height, Boolean(aiImageUrl)),
      width,
      height,
      x: 0,
      y: 0,
      duration,
    });

    if (enableVoice) {
      elements.push({
        type: 'voice',
        model: 'azure',
        voice: 'ar-SA-HamedNeural',
        text: text.slice(0, 320),
      });
    }

    return {
      duration,
      transition: index > 0 ? { style: 'fade', duration: 0.4 } : undefined,
      elements,
    };
  });

  const payload: Record<string, unknown> = {
    resolution: apiResolution,
    quality: 'high',
    scenes,
  };

  if (apiResolution === 'custom') {
    payload.width = width;
    payload.height = height;
  }

  return { payload, previewImageUrl: aiImageUrl };
}

async function fetchJson2VideoStatus(projectId: string, apiKey: string) {
  const upstream = await fetch(
    `${JSON2VIDEO_API_BASE}?project=${encodeURIComponent(projectId)}`,
    {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
      },
    }
  );
  const json = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
  return { upstream, json };
}

async function submitJobToJson2Video(job: QueueJob) {
  const apiKey = process.env.JSON2VIDEO_API_KEY?.trim();
  if (!apiKey) {
    job.status = 'failed';
    job.error = 'مفتاح JSON2VIDEO_API_KEY غير مُضاف في Settings > Secrets.';
    job.finishedAt = Date.now();
    activeJobs.delete(job.jobId);
    pumpQueue();
    return;
  }

  try {
    const { payload, previewImageUrl } = await buildJson2VideoPayload(
      job.prompt,
      job.resolution,
      job.aspectRatio,
      job.enableVoice
    );
    if (previewImageUrl) {
      job.previewImageUrl = previewImageUrl;
    }

    const upstream = await fetch(JSON2VIDEO_API_BASE, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const body = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    const reportedCredits = extractRemainingCredits(body);
    if (reportedCredits !== null) {
      lastRemainingCredits = reportedCredits;
    }

    if (!upstream.ok || body.success === false) {
      const message = String(body.message || body.error || '');
      job.status = 'failed';
      job.error =
        upstream.status === 401
          ? 'مفتاح JSON2VIDEO_API_KEY غير صالح أو منتهي الصلاحية.'
          : message || 'تعذّر بدء إنشاء الفيديو عبر JSON2Video.';
      job.finishedAt = Date.now();
      activeJobs.delete(job.jobId);
      pumpQueue();
      return;
    }

    const projectId = String(body.project ?? '').trim();
    if (!projectId || !JOB_ID_REGEX.test(projectId)) {
      job.status = 'failed';
      job.error = 'لم يتم استلام معرف مشروع صالح من JSON2Video.';
      job.finishedAt = Date.now();
      activeJobs.delete(job.jobId);
      pumpQueue();
      return;
    }

    job.projectId = projectId;
    job.status = 'pending';
    job.startedAt = Date.now();
  } catch (err) {
    console.error('[queue/submit] Error:', err instanceof Error ? err.message : err);
    job.status = 'failed';
    job.error = 'تعذّر الاتصال بخدمة JSON2Video حالياً.';
    job.finishedAt = Date.now();
    activeJobs.delete(job.jobId);
    pumpQueue();
  }
}

function pumpQueue() {
  // Evict stale active jobs (> 4 min) so queue never deadlocks
  const now = Date.now();
  for (const activeId of Array.from(activeJobs)) {
    const j = jobsMap.get(activeId);
    if (!j || (j.startedAt && now - j.startedAt > 240_000) || j.status === 'success' || j.status === 'failed') {
      activeJobs.delete(activeId);
    }
  }

  while (activeJobs.size < MAX_CONCURRENT_RENDERS && waitingQueue.length > 0) {
    const nextId = waitingQueue.shift();
    if (!nextId) break;
    const job = jobsMap.get(nextId);
    if (!job || job.status !== 'queued') continue;
    activeJobs.add(job.jobId);
    job.status = 'pending';
    job.startedAt = Date.now();
    void submitJobToJson2Video(job);
  }
}

function buildUserQuotaPayload(userKey: string, configured: boolean) {
  const usedToday = getUserUsedToday(userKey);
  const remainingToday = Math.max(0, DAILY_USER_LIMIT - usedToday);
  const today = getTodayDate();
  return {
    configured,
    provider: 'json2video' as const,
    date: today,
    dailyLimit: DAILY_USER_LIMIT,
    usedToday,
    remainingToday,
    durationSec: FIXED_VIDEO_DURATION_SEC,
    watermark: WATERMARK_TEXT,
    secondsToday: totalSecondsToday.date === today ? totalSecondsToday.seconds : 0,
    remainingCredits: lastRemainingCredits,
    queue: getQueueSnapshot(),
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/ai/config', (_req, res) => {
    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      videoConfigured: Boolean(process.env.JSON2VIDEO_API_KEY?.trim()),
      voices: Array.from(ALLOWED_TTS_VOICES),
    });
  });

  // Generate text (articles, scripts, summaries, stories)
  app.post('/api/ai/text', async (req, res) => {
    try {
      const rawPrompt = String(req.body?.prompt ?? '').trim();
      if (rawPrompt.length < 2 || rawPrompt.length > 4000) {
        res.status(400).json({ error: 'اكتب طلباً واضحاً بين حرفين و4000 حرف.' });
        return;
      }

      const systemInstruction =
        'أنت كاتب ومساعد عربي محترف داخل تطبيق "إطار". اكتب نصوصاً واضحة ومرتبة ومباشرة بنفس لغة المستخدم (العربية افتراضياً) بدون مقدمات زائدة.';

      let content = '';
      if (!isGeminiTemporarilyBlocked()) {
        try {
          const clients = getGeminiClients();
          if (clients) {
            const interaction = await clients.ai.interactions.create({
              model: 'gemini-helium',
              input: rawPrompt,
              system_instruction: systemInstruction,
              store: false,
            });
            content = (interaction.output_text ?? '').trim();
          }
        } catch (geminiErr) {
          if (isBillingOrFreeTierError(geminiErr)) {
            geminiBlockedUntil = Date.now() + 10 * 60 * 1000;
          } else {
            throw geminiErr;
          }
        }
      }

      if (!content) {
        const fallback = await generateWithPollinations(rawPrompt, systemInstruction);
        content = fallback.text;
      }

      res.json({
        id: `txt_${crypto.randomBytes(6).toString('hex')}`,
        mode: 'text',
        prompt: rawPrompt,
        content,
        filename: `itar-text-${Date.now().toString().slice(-5)}.txt`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      console.error('[ai/text] Error:', formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate code with clean explanation and downloadable primary snippet
  app.post('/api/ai/code', async (req, res) => {
    try {
      const rawPrompt = String(req.body?.prompt ?? '').trim();
      if (rawPrompt.length < 2 || rawPrompt.length > 4000) {
        res.status(400).json({ error: 'اكتب وصف الكود المطلوب بين حرفين و4000 حرف.' });
        return;
      }

      const systemInstruction =
        'أنت مهندس برمجيات خبير داخل تطبيق "إطار". قدّم كوداً نظيفاً وقابلاً للتشغيل داخل كتلة كود واحدة واضحة باستخدام ``` مع تحديد لغة البرمجة، ثم شرحاً عربياً موجزاً في نقاط قصيرة بعد الكود.';

      let content = '';
      if (!isGeminiTemporarilyBlocked()) {
        try {
          const clients = getGeminiClients();
          if (clients) {
            const interaction = await clients.ai.interactions.create({
              model: 'gemini-helium',
              input: rawPrompt,
              system_instruction: systemInstruction,
              store: false,
            });
            content = (interaction.output_text ?? '').trim();
          }
        } catch (geminiErr) {
          if (isBillingOrFreeTierError(geminiErr)) {
            geminiBlockedUntil = Date.now() + 10 * 60 * 1000;
          } else {
            throw geminiErr;
          }
        }
      }

      if (!content) {
        const fallback = await generateWithPollinations(rawPrompt, systemInstruction);
        content = fallback.text;
      }

      const { code, language } = extractPrimaryCodeBlock(content);
      const ext = CODE_LANG_EXTENSIONS[language] || 'txt';

      res.json({
        id: `code_${crypto.randomBytes(6).toString('hex')}`,
        mode: 'code',
        prompt: rawPrompt,
        content,
        code,
        language,
        filename: `itar-code-${Date.now().toString().slice(-5)}.${ext}`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      console.error('[ai/code] Error:', formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate playable speech audio (WAV via Gemini TTS when billed, MP3 via free Arabic TTS otherwise)
  app.post('/api/ai/audio', async (req, res) => {
    try {
      const rawPrompt = String(req.body?.prompt ?? '').trim();
      if (rawPrompt.length < 2 || rawPrompt.length > 2500) {
        res.status(400).json({ error: 'اكتب النص المطلوب تحويله إلى صوت (حتى 2500 حرف).' });
        return;
      }

      const requestedVoice = String(req.body?.voice ?? 'Kore').trim();
      const voice = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

      let audioBase64 = '';
      let mimeType = 'audio/wav';
      let ext = 'wav';

      if (!isGeminiTemporarilyBlocked()) {
        try {
          const clients = getGeminiClients();
          if (clients) {
            const interaction = await clients.audioAi.interactions.create({
              model: 'gemini-3.8-flash-lite-tts',
              input: [
                {
                  type: 'text',
                  text: rawPrompt,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: 'Clear, natural, warm narrator',
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [{ voice }],
              },
              store: false,
            });
            if (interaction.output_audio?.data) {
              audioBase64 = interaction.output_audio.data;
              mimeType = interaction.output_audio.mime_type || 'audio/wav';
              ext = mimeType.includes('mpeg') ? 'mp3' : 'wav';
            }
          }
        } catch (geminiErr) {
          if (isBillingOrFreeTierError(geminiErr)) {
            geminiBlockedUntil = Date.now() + 10 * 60 * 1000;
          } else {
            throw geminiErr;
          }
        }
      }

      if (!audioBase64) {
        const freeTts = await synthesizeWithFreeTts(rawPrompt);
        audioBase64 = freeTts.base64;
        mimeType = freeTts.mimeType;
        ext = 'mp3';
      }

      res.json({
        id: `aud_${crypto.randomBytes(6).toString('hex')}`,
        mode: 'audio',
        prompt: rawPrompt,
        voice: ext === 'mp3' ? 'Arabic HD' : voice,
        mimeType,
        audioDataUrl: `data:${mimeType};base64,${audioBase64}`,
        filename: `itar-audio-${Date.now().toString().slice(-5)}.${ext}`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      console.error('[ai/audio] Error:', formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.get('/api/video/config', async (req, res) => {
    const configured = Boolean(process.env.JSON2VIDEO_API_KEY?.trim());
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    const userKey = authUser ? `user:${authUser.uid}` : resolveGuestKey(req);
    pumpQueue();
    res.json(buildUserQuotaPayload(userKey, configured));
  });

  // Non-destructive live key health check (does NOT create a movie or spend credits)
  app.get('/api/video/check-key', async (_req, res) => {
    const apiKey = process.env.JSON2VIDEO_API_KEY?.trim();
    if (!apiKey) {
      res.json({ configured: false, keyValid: false, remainingCredits: null });
      return;
    }
    try {
      const { upstream, json } = await fetchJson2VideoStatus('__key_probe__', apiKey);
      const reported = extractRemainingCredits(json);
      if (reported !== null) lastRemainingCredits = reported;
      const keyValid = upstream.status !== 401 && upstream.status !== 403;
      res.json({
        configured: true,
        keyValid,
        remainingCredits: lastRemainingCredits,
        httpStatus: upstream.status,
      });
    } catch {
      res.status(502).json({
        configured: true,
        keyValid: false,
        remainingCredits: lastRemainingCredits,
      });
    }
  });

  app.get('/api/video/queue', (_req, res) => {
    pumpQueue();
    res.json(getQueueSnapshot());
  });

  app.post('/api/video/generate', async (req, res) => {
    try {
      const apiKey = process.env.JSON2VIDEO_API_KEY?.trim();
      const authUser = await verifyFirebaseIdToken(req.headers.authorization);
      const userKey = authUser ? `user:${authUser.uid}` : resolveGuestKey(req);

      if (!apiKey) {
        res.status(400).json({
          code: 'MISSING_JSON2VIDEO_KEY',
          error: 'أضف مفتاح JSON2VIDEO_API_KEY في Settings > Secrets ثم أعد المحاولة.',
          quota: buildUserQuotaPayload(userKey, false),
        });
        return;
      }

      const usedToday = getUserUsedToday(userKey);
      if (usedToday >= DAILY_USER_LIMIT) {
        res.status(429).json({
          code: 'DAILY_LIMIT_REACHED',
          error: `وصلت للحد اليومي (${DAILY_USER_LIMIT} فيديو يومياً). يتجدد رصيدك غداً.`,
          quota: buildUserQuotaPayload(userKey, true),
        });
        return;
      }

      const {
        prompt,
        resolution = '720p',
        aspectRatio = '16:9',
        enableVoice = true,
      } = req.body ?? {};

      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'اكتب وصف الفيديو أولاً.' });
        return;
      }

      const safeResolution = resolution === '1080p' ? '1080p' : '720p';
      const safeAspect = aspectRatio === '9:16' ? '9:16' : '16:9';
      const trimmedPrompt = prompt.trim().slice(0, 1500);

      // Trim map if oversized
      if (jobsMap.size > 200) {
        const firstKey = jobsMap.keys().next().value;
        if (firstKey && !activeJobs.has(firstKey)) jobsMap.delete(firstKey);
      }

      const jobId = `job_${crypto.randomBytes(8).toString('hex')}`;
      const job: QueueJob = {
        jobId,
        ownerKey: userKey,
        prompt: trimmedPrompt,
        resolution: safeResolution,
        aspectRatio: safeAspect,
        enableVoice: Boolean(enableVoice),
        status: 'queued',
        createdAt: Date.now(),
      };

      jobsMap.set(jobId, job);
      waitingQueue.push(jobId);
      incrementUserUsage(userKey);

      pumpQueue();

      const snap = getQueueSnapshot(jobId);
      res.json({
        taskId: jobId,
        provider: 'json2video',
        status: job.status,
        durationSec: FIXED_VIDEO_DURATION_SEC,
        watermark: WATERMARK_TEXT,
        resolution: safeResolution,
        aspectRatio: safeAspect,
        queuePosition: snap.queuePosition,
        queueTotal: snap.total,
        estimatedWaitSec: snap.estimatedWaitSec,
        quota: buildUserQuotaPayload(userKey, true),
      });
    } catch (err) {
      console.error('[video/generate] Error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'تعذّر إضافة الطلب لقائمة الإنشاء.' });
    }
  });

  app.get('/api/video/status/:taskId', async (req, res) => {
    try {
      const apiKey = process.env.JSON2VIDEO_API_KEY?.trim();
      const taskId = req.params.taskId;
      if (!JOB_ID_REGEX.test(taskId)) {
        res.status(400).json({ error: 'معرف المشروع غير صالح.' });
        return;
      }

      pumpQueue();

      const job = jobsMap.get(taskId);
      if (job) {
        if (job.status === 'queued') {
          const snap = getQueueSnapshot(taskId);
          res.json({
            status: 'queued',
            queuePosition: snap.queuePosition,
            queueTotal: snap.total,
            estimatedWaitSec: snap.estimatedWaitSec,
            queue: snap,
          });
          return;
        }

        if (job.status === 'success' && job.videoUrl) {
          res.json({
            status: 'success',
            videoUrl: job.videoUrl,
            duration: FIXED_VIDEO_DURATION_SEC,
            watermark: WATERMARK_TEXT,
            queue: getQueueSnapshot(),
          });
          return;
        }

        if (job.status === 'failed') {
          res.json({
            status: 'failed',
            error: job.error || 'تعذّر إكمال تصيير الفيديو.',
            queue: getQueueSnapshot(),
          });
          return;
        }

        if (!job.projectId) {
          res.json({
            status: 'pending',
            state: 'generating_image',
            previewImageUrl: job.previewImageUrl,
            queue: getQueueSnapshot(taskId),
          });
          return;
        }
      }

      const targetProjectId = job?.projectId || taskId;
      if (!apiKey) {
        res.status(400).json({ error: 'أضف مفتاح JSON2VIDEO_API_KEY في Settings > Secrets.' });
        return;
      }

      const { upstream, json } = await fetchJson2VideoStatus(targetProjectId, apiKey);
      if (!upstream.ok || json.success === false) {
        res.status(upstream.status >= 400 ? upstream.status : 502).json({
          error: String(json.message || json.error || 'تعذّر جلب حالة الفيديو من JSON2Video.'),
        });
        return;
      }

      const reportedCredits = extractRemainingCredits(json);
      if (reportedCredits !== null) {
        lastRemainingCredits = reportedCredits;
      }

      const movie = (json.movie ?? {}) as Record<string, unknown>;
      const statusText = String(movie.status ?? '').toLowerCase();

      if (statusText === 'done') {
        const rawUrl = typeof movie.url === 'string' ? movie.url : '';
        const safeUrl = rawUrl ? isSafeExternalHttpsUrl(rawUrl) : null;
        if (safeUrl) {
          if (job) {
            job.status = 'success';
            job.videoUrl = safeUrl.toString();
            job.finishedAt = Date.now();
            activeJobs.delete(job.jobId);
            pumpQueue();
          }
          res.json({
            status: 'success',
            videoUrl: safeUrl.toString(),
            previewImageUrl: job?.previewImageUrl,
            duration: typeof movie.duration === 'number' ? movie.duration : FIXED_VIDEO_DURATION_SEC,
            watermark: WATERMARK_TEXT,
            queue: getQueueSnapshot(),
          });
          return;
        }
        if (job) {
          job.status = 'failed';
          job.error = 'لم يتم العثور على رابط الفيديو في استجابة JSON2Video.';
          job.finishedAt = Date.now();
          activeJobs.delete(job.jobId);
          pumpQueue();
        }
        res.json({ status: 'failed', error: 'لم يتم العثور على رابط الفيديو في الاستجابة.' });
        return;
      }

      if (statusText === 'error' || statusText === 'timeout') {
        const msg = String(movie.message || 'تعذّر إكمال تصيير الفيديو.');
        if (job) {
          job.status = 'failed';
          job.error = msg;
          job.finishedAt = Date.now();
          activeJobs.delete(job.jobId);
          pumpQueue();
        }
        res.json({
          status: 'failed',
          error: msg,
          queue: getQueueSnapshot(),
        });
        return;
      }

      res.json({
        status: 'pending',
        state: statusText || 'rendering',
        previewImageUrl: job?.previewImageUrl,
        queue: getQueueSnapshot(taskId),
      });
    } catch (err) {
      console.error('[video/status] Error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'تعذّر التحقق من حالة الفيديو.' });
    }
  });

  // Protected download route: REQUIRES verified signed-in email/Google account!
  app.get('/api/video/download/:taskId', async (req, res) => {
    try {
      const authUser = await verifyFirebaseIdToken(req.headers.authorization);
      if (!authUser || !authUser.email) {
        res.status(401).json({
          code: 'AUTH_REQUIRED_TO_DOWNLOAD',
          error: 'يجب تسجيل الدخول ببريدك الإلكتروني (عبر Google) لتنزيل الفيديو.',
        });
        return;
      }

      const apiKey = process.env.JSON2VIDEO_API_KEY?.trim();
      const taskId = req.params.taskId;
      if (!JOB_ID_REGEX.test(taskId)) {
        res.status(400).json({ error: 'معرف المشروع غير صالح.' });
        return;
      }

      const job = jobsMap.get(taskId);
      let rawVideoUrl = job?.videoUrl ?? null;
      const targetProjectId = job?.projectId || taskId;

      if (!rawVideoUrl && apiKey && !taskId.startsWith('job_')) {
        const { json } = await fetchJson2VideoStatus(targetProjectId, apiKey);
        const movie = (json.movie ?? {}) as Record<string, unknown>;
        if (typeof movie.url === 'string') {
          rawVideoUrl = movie.url;
        }
      }

      if (!rawVideoUrl) {
        res.status(404).json({ error: 'رابط الفيديو غير متاح حالياً.' });
        return;
      }

      const safeUrl = isSafeExternalHttpsUrl(rawVideoUrl);
      if (!safeUrl) {
        res.status(400).json({ error: 'رابط الفيديو غير مدعوم للتنزيل.' });
        return;
      }

      const videoRes = await fetch(safeUrl);
      if (!videoRes.ok) {
        res.status(502).json({ error: 'تعذّر تحميل ملف الفيديو من الخادم المصدر.' });
        return;
      }

      const buffer = Buffer.from(await videoRes.arrayBuffer());
      const contentType = videoRes.headers.get('content-type') || 'video/mp4';
      const safeFileSuffix = taskId.slice(-8).replace(/[^A-Za-z0-9_-]/g, '');

      res.setHeader('Content-Type', contentType.startsWith('video/') ? contentType : 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="itar-my2010-${safeFileSuffix || 'video'}.mp4"`
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      console.error('[video/download] Error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'فشل تنزيل ملف الفيديو.' });
    }
  });

  // Mount Vite middleware in dev, serve dist in production
  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
