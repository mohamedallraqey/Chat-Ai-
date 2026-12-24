import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  FileText,
  Film,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GeneratedAiAsset,
  downloadDataUrlFile,
  downloadTextFile,
} from '../utils/aiAssetsStorage';

export type ChatAiMode = 'video' | 'text' | 'code' | 'audio';

export interface GeneratedVideoItem {
  taskId: string;
  prompt: string;
  resolution: '720p' | '1080p';
  aspectRatio: '16:9' | '9:16';
  status: 'queued' | 'pending' | 'success' | 'failed';
  videoUrl?: string;
  previewImageUrl?: string;
  error?: string;
  queuePosition?: number;
  queueTotal?: number;
  estimatedWaitSec?: number;
  createdAt: string;
}

export interface QueueSnapshot {
  active: number;
  waiting: number;
  total: number;
  maxConcurrent: number;
  queuePosition?: number;
  estimatedWaitSec?: number;
}

export interface VideoQuota {
  configured: boolean;
  provider: 'json2video';
  date: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  durationSec: number;
  watermark: string;
  secondsToday: number;
  remainingCredits: number | null;
  queue: QueueSnapshot;
}

export interface ChatDraft {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  resolution: '720p' | '1080p';
  mode?: ChatAiMode;
  nonce: number;
}

const VOICE_OPTIONS: { id: string; label: string }[] = [
  { id: 'Kore', label: 'كوري — هادئ' },
  { id: 'Puck', label: 'باك — حيوي' },
  { id: 'Charon', label: 'شارون — عميق' },
  { id: 'Fenrir', label: 'فنرير — قوي' },
  { id: 'Zephyr', label: 'زيفير — ناعم' },
];

const MODE_META: {
  id: ChatAiMode;
  label: string;
  placeholder: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'video',
    label: 'فيديو',
    placeholder: 'اكتب وصف الفيديو أو مشاهدك المطلوبة…',
    Icon: Film,
  },
  {
    id: 'text',
    label: 'نص',
    placeholder: 'اكتب ما تريد من الذكاء كتابته (مقال، سيناريو، تلخيص…)…',
    Icon: FileText,
  },
  {
    id: 'code',
    label: 'كود',
    placeholder: 'اكتب الكود أو الدالة أو الصفحة التي تريد توليدها…',
    Icon: Code2,
  },
  {
    id: 'audio',
    label: 'صوت',
    placeholder: 'اكتب النص الذي تريد تحويله إلى ملف صوتي…',
    Icon: AudioLines,
  },
];

type ThreadEntry =
  | { kind: 'video'; id: string; createdAt: string; video: GeneratedVideoItem }
  | { kind: 'asset'; id: string; createdAt: string; asset: GeneratedAiAsset };

interface ChatVideoPageProps {
  videos: GeneratedVideoItem[];
  assets: GeneratedAiAsset[];
  quota: VideoQuota | null;
  loadingQuota: boolean;
  onRefreshQuota: () => void;
  onGenerateVideo: (payload: {
    prompt: string;
    resolution: '720p' | '1080p';
    aspectRatio: '16:9' | '9:16';
    enableVoice: boolean;
  }) => Promise<void>;
  onGenerateAsset: (payload: {
    mode: 'text' | 'code' | 'audio';
    prompt: string;
    voice?: string;
  }) => Promise<void>;
  onDeleteVideo: (taskId: string) => void;
  onDeleteAsset: (id: string) => void;
  onClearChat: () => void;
  onDownload: (item: GeneratedVideoItem) => Promise<void>;
  downloadingId: string | null;
  submitting: boolean;
  errorMsg: string | null;
  onClearError: () => void;
  defaultAspectRatio: '16:9' | '9:16';
  defaultResolution: '720p' | '1080p';
  pendingDraft: ChatDraft | null;
  onDraftConsumed: () => void;
  isSignedIn: boolean;
}

export const ChatVideoPage: React.FC<ChatVideoPageProps> = ({
  videos,
  assets,
  quota,
  loadingQuota,
  onRefreshQuota,
  onGenerateVideo,
  onGenerateAsset,
  onDeleteVideo,
  onDeleteAsset,
  onClearChat,
  onDownload,
  downloadingId,
  submitting,
  errorMsg,
  onClearError,
  defaultAspectRatio,
  defaultResolution,
  pendingDraft,
  onDraftConsumed,
  isSignedIn,
}) => {
  const [mode, setMode] = useState<ChatAiMode>('video');
  const [prompt, setPrompt] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>(defaultAspectRatio);
  const [resolution, setResolution] = useState<'720p' | '1080p'>(defaultResolution);
  const [enableVoice, setEnableVoice] = useState<boolean>(true);
  const [selectedVoice, setSelectedVoice] = useState<string>('Kore');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setAspectRatio(defaultAspectRatio);
  }, [defaultAspectRatio]);

  useEffect(() => {
    setResolution(defaultResolution);
  }, [defaultResolution]);

  useEffect(() => {
    if (pendingDraft) {
      setPrompt(pendingDraft.prompt);
      setAspectRatio(pendingDraft.aspectRatio);
      setResolution(pendingDraft.resolution);
      if (pendingDraft.mode) setMode(pendingDraft.mode);
      onDraftConsumed();
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
    }
  }, [pendingDraft, onDraftConsumed]);

  const orderedEntries = useMemo<ThreadEntry[]>(() => {
    const merged: ThreadEntry[] = [
      ...videos.map((video) => ({
        kind: 'video' as const,
        id: video.taskId,
        createdAt: video.createdAt,
        video,
      })),
      ...assets.map((asset) => ({
        kind: 'asset' as const,
        id: asset.id,
        createdAt: asset.createdAt,
        asset,
      })),
    ];
    return merged.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [videos, assets]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [orderedEntries.length]);

  const dailyLimit = quota?.dailyLimit ?? 2;
  const remainingToday = quota?.remainingToday ?? dailyLimit;
  const queueTotal = quota?.queue?.total ?? 0;
  const currentModeMeta = MODE_META.find((m) => m.id === mode) ?? MODE_META[0];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || submitting) return;
    setLocalError(null);
    onClearError();

    if (mode === 'video') {
      if (quota && !quota.configured) {
        setLocalError(
          'أضف مفتاح JSON2VIDEO_API_KEY في Settings > Secrets لتفعيل إنشاء الفيديوهات.'
        );
        return;
      }
      if (quota && remainingToday <= 0) {
        setLocalError(
          `وصلت للحد اليومي للفيديو (${dailyLimit} يومياً). يمكنك توليد نصوص وأكواد وأصوات أو الانتظار للغد.`
        );
        return;
      }
      try {
        await onGenerateVideo({ prompt: trimmed, resolution, aspectRatio, enableVoice });
        setPrompt('');
      } catch {
        // Surfaced via errorMsg prop
      }
      return;
    }

    try {
      await onGenerateAsset({
        mode,
        prompt: trimmed,
        voice: mode === 'audio' ? selectedVoice : undefined,
      });
      setPrompt('');
    } catch {
      // Surfaced via errorMsg prop
    }
  };

  const activeError = localError || errorMsg;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const renderCodeContent = (asset: GeneratedAiAsset) => {
    const codeText = asset.code || asset.content || '';
    const explanation = (asset.content || '')
      .replace(/```[A-Za-z0-9_+-]*\n[\s\S]*?```/, '')
      .trim();

    return (
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <Code2 className="h-4 w-4 text-[#E89B3C]" />
            <span className="font-mono uppercase" dir="ltr">
              {asset.language || 'code'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleCopy(asset.id, codeText)}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 text-[11px] text-zinc-200 transition-colors hover:bg-white/[0.1]"
            >
              {copiedId === asset.id ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedId === asset.id ? 'نُسخ' : 'نسخ'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(asset.filename || 'itar-code.txt', codeText)
              }
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#E89B3C] px-2.5 text-[11px] font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>تنزيل</span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteAsset(asset.id)}
              aria-label="حذف الكود"
              title="حذف الكود"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <pre
          dir="ltr"
          className="max-h-96 overflow-x-auto overflow-y-auto bg-[#090B0E] p-4 font-mono text-xs leading-relaxed text-zinc-100"
        >
          <code>{codeText}</code>
        </pre>

        {explanation && (
          <div className="border-t border-white/[0.07] px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap text-zinc-300">
            {explanation}
          </div>
        )}
      </div>
    );
  };

  const renderTextContent = (asset: GeneratedAiAsset) => {
    const text = asset.content || '';
    return (
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <FileText className="h-4 w-4 text-[#E89B3C]" />
            <span>نص مولّد</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleCopy(asset.id, text)}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 text-[11px] text-zinc-200 transition-colors hover:bg-white/[0.1]"
            >
              {copiedId === asset.id ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedId === asset.id ? 'نُسخ' : 'نسخ'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  asset.filename || `itar-text-${asset.id.slice(-5)}.txt`,
                  text
                )
              }
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#E89B3C] px-2.5 text-[11px] font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>TXT</span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteAsset(asset.id)}
              aria-label="حذف النص"
              title="حذف النص"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="px-4 py-3.5 text-sm leading-relaxed whitespace-pre-wrap text-zinc-100">
          {text}
        </div>
      </div>
    );
  };

  const renderAudioContent = (asset: GeneratedAiAsset) => (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-zinc-300">
          <AudioLines className="h-4 w-4 text-[#E89B3C]" />
          <span>صوت مولّد</span>
          {asset.voice && (
            <span className="font-mono text-[11px] text-zinc-400" dir="ltr">
              ({asset.voice})
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {asset.audioDataUrl && (
            <button
              type="button"
              onClick={() =>
                downloadDataUrlFile(
                  asset.filename || `itar-audio-${asset.id.slice(-5)}.wav`,
                  asset.audioDataUrl!
                )
              }
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#E89B3C] px-2.5 text-[11px] font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{asset.mimeType?.includes('mpeg') ? 'MP3' : 'WAV'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteAsset(asset.id)}
            aria-label="حذف الصوت"
            title="حذف الصوت"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4">
        {asset.audioDataUrl ? (
          <audio controls src={asset.audioDataUrl} className="w-full" />
        ) : (
          <p className="text-xs text-zinc-400">ملف الصوت غير متوفر.</p>
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pt-4 pb-64 sm:px-6 sm:pb-60">
      {/* Compact quota, duration, queue & clear-all bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#12161D]/90 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-300 tabular-nums">
          <span>
            رصيد الفيديو:{' '}
            <strong
              className={`font-mono font-semibold ${
                remainingToday > 0 ? 'text-[#E89B3C]' : 'text-red-300'
              }`}
            >
              {remainingToday} / {dailyLimit}
            </strong>
          </span>
          <span className="text-zinc-600" aria-hidden="true">
            ·
          </span>
          <span>
            المدة: <strong className="font-mono text-white">{quota?.durationSec ?? 10}ث</strong>
          </span>
          <span className="text-zinc-600" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-zinc-400" />
            <span>
              الازدحام:{' '}
              <strong className="font-mono text-white">{queueTotal}</strong>
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {orderedEntries.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearChat();
                    setConfirmClear(false);
                  }}
                  className="flex h-9 items-center rounded-xl bg-red-500/90 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-500"
                >
                  تأكيد المسح
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="flex h-9 items-center rounded-xl border border-white/[0.1] px-2.5 text-xs text-zinc-300 hover:bg-white/[0.06]"
                >
                  إلغاء
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label="مسح الملفات والمحادثة"
                className="flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-xs text-zinc-300 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>مسح الكل</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onRefreshQuota}
            disabled={loadingQuota}
            aria-label="تحديث الحالة"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-4 w-4 ${loadingQuota ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Chat Thread */}
      <div className="flex flex-1 flex-col gap-5">
        {orderedEntries.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.09] bg-[#12161D]">
              <currentModeMeta.Icon className="h-7 w-7 text-[#E89B3C]" />
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              أنشئ فيديو أو نصاً أو كوداً أو صوتاً
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
              اختر نوع التوليد من الأسفل: فيديو 10 ثوانٍ بترجمة سفلية، نصوص جاهزة، أكواد قابلة للتنزيل، أو تعليق صوتي WAV.
            </p>
          </div>
        ) : (
          orderedEntries.map((entry) => {
            if (entry.kind === 'asset') {
              const { asset } = entry;
              return (
                <div key={entry.id} className="flex flex-col gap-3">
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-[#E89B3C]/25 bg-[#E89B3C]/12 px-4 py-3 text-right sm:max-w-[75%]">
                      <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#FDF8F1]">
                        {asset.prompt}
                      </p>
                      <div className="mt-1.5 text-[11px] text-[#E89B3C]/90">
                        {asset.mode === 'code'
                          ? 'طلب كود'
                          : asset.mode === 'audio'
                            ? 'طلب صوت'
                            : 'طلب نص'}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <div className="w-full max-w-[96%] overflow-hidden rounded-2xl rounded-tl-sm border border-white/[0.09] bg-[#12161D] sm:max-w-[88%]">
                      {asset.mode === 'code'
                        ? renderCodeContent(asset)
                        : asset.mode === 'audio'
                          ? renderAudioContent(asset)
                          : renderTextContent(asset)}
                    </div>
                  </div>
                </div>
              );
            }

            const item = entry.video;
            return (
              <div key={item.taskId} className="flex flex-col gap-3">
                {/* User message bubble */}
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-[#E89B3C]/25 bg-[#E89B3C]/12 px-4 py-3 text-right sm:max-w-[75%]">
                    <p className="text-sm leading-relaxed text-[#FDF8F1]">{item.prompt}</p>
                    <div
                      className="mt-2 flex items-center gap-2 font-mono text-[11px] text-[#E89B3C]/90 tabular-nums"
                      dir="ltr"
                    >
                      <span>10s</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.aspectRatio}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.resolution}</span>
                    </div>
                  </div>
                </div>

                {/* Assistant video response card */}
                <div className="flex justify-end">
                  <div className="w-full max-w-[92%] overflow-hidden rounded-2xl rounded-tl-sm border border-white/[0.09] bg-[#12161D] sm:max-w-[82%]">
                    {item.status === 'queued' ? (
                      <div className="flex items-center gap-3.5 p-5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-[#E89B3C]">
                          <Users className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-sm font-bold text-white">
                            في قائمة الازدحام — دورك #{item.queuePosition ?? 1}
                            {item.queueTotal ? ` من ${item.queueTotal}` : ''}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                            <Clock className="h-3.5 w-3.5" />
                            <span>
                              انتظار متوقع: ~{item.estimatedWaitSec ?? 35} ثانية
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteVideo(item.taskId)}
                          aria-label="حذف"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] text-zinc-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : item.status === 'pending' ? (
                      <div className="relative overflow-hidden">
                        {item.previewImageUrl && (
                          <>
                            <img
                              src={item.previewImageUrl}
                              alt=""
                              aria-hidden="true"
                              className="absolute inset-0 h-full w-full object-cover opacity-35"
                            />
                            <div
                              className="absolute inset-0 bg-gradient-to-t from-[#12161D] via-[#12161D]/75 to-[#12161D]/45"
                              aria-hidden="true"
                            />
                          </>
                        )}
                        <div className="relative flex items-center gap-3.5 p-5">
                          {item.previewImageUrl ? (
                            <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black/50">
                              <img
                                src={item.previewImageUrl}
                                alt="معاينة الصورة المولّدة"
                                className="h-full w-full object-cover"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                                <Loader2 className="h-4 w-4 animate-spin text-[#E89B3C]" />
                              </div>
                            </div>
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E89B3C]/12">
                              <Loader2 className="h-5 w-5 animate-spin text-[#E89B3C]" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-sm font-bold text-white">
                              {item.previewImageUrl
                                ? 'جارٍ دمج الصورة والترجمة السفلية…'
                                : 'جارٍ توليد الصورة وإنشاء الفيديو (10 ثوانٍ)…'}
                            </p>
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-300">
                              <Clock className="h-3.5 w-3.5 shrink-0 text-[#E89B3C]" />
                              <span>
                                يتم دمج الصورة والترجمة السفلية مع علامة mohamed younes 2010
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteVideo(item.taskId)}
                            aria-label="حذف"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-black/30 text-zinc-300 hover:border-red-500/30 hover:bg-red-500/15 hover:text-red-200"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ) : item.status === 'failed' ? (
                      <div className="flex items-start gap-3 p-4">
                        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-sm font-bold text-red-300">
                            تعذّر إنشاء الفيديو
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                            {item.error || 'حدث خطأ أثناء المعالجة.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteVideo(item.taskId)}
                          aria-label="حذف"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col">
                        <div className="bg-black">
                          <video
                            key={item.videoUrl}
                            src={item.videoUrl}
                            poster={item.previewImageUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className={`mx-auto w-full object-contain ${
                              item.aspectRatio === '9:16' ? 'max-h-[420px]' : 'max-h-[360px]'
                            }`}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] px-4 py-3">
                          <div className="flex items-center gap-2 text-xs text-emerald-400">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>جاهز بترجمة سفلية وعلامة mohamed younes 2010</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onDownload(item)}
                              disabled={downloadingId === item.taskId}
                              className="flex h-9 items-center gap-1.5 rounded-xl bg-[#E89B3C] px-3.5 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] disabled:opacity-50"
                            >
                              {downloadingId === item.taskId ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isSignedIn ? (
                                <Download className="h-3.5 w-3.5" />
                              ) : (
                                <Lock className="h-3.5 w-3.5" />
                              )}
                              <span>{isSignedIn ? 'تنزيل MP4' : 'سجّل للتنزيل'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteVideo(item.taskId)}
                              aria-label="حذف الفيديو"
                              title="حذف الفيديو"
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Sticky Multi-Mode Chat Composer positioned cleanly above bottom nav */}
      <div
        className="pointer-events-none fixed right-0 left-0 z-30 px-3 sm:px-6"
        style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom, 0px) + 0.5rem)' }}
      >
        <div className="pointer-events-auto mx-auto max-w-4xl rounded-2xl border border-white/[0.12] bg-[#12161D]/95 p-3 shadow-2xl shadow-black/50 backdrop-blur-xl">
          {/* 4-Mode Switcher */}
          <div className="mb-2.5 grid grid-cols-4 gap-1 rounded-xl bg-[#090B0E] p-1">
            {MODE_META.map(({ id, label, Icon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    setLocalError(null);
                    onClearError();
                  }}
                  className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#E89B3C] text-[#111317]'
                      : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {activeError && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              <span className="leading-relaxed">{activeError}</span>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  onClearError();
                }}
                className="shrink-0 text-red-300 hover:text-white"
              >
                إغلاق
              </button>
            </div>
          )}

          <div className="flex items-end gap-2.5">
            <textarea
              ref={textareaRef}
              rows={2}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (localError) setLocalError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder={currentModeMeta.placeholder}
              enterKeyHint="send"
              autoComplete="off"
              disabled={submitting}
              className="max-h-32 min-h-[52px] flex-1 resize-none bg-transparent px-2 py-1.5 text-right text-sm leading-relaxed text-white placeholder:text-zinc-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!prompt.trim() || submitting}
              aria-label="إرسال"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E89B3C] text-[#111317] transition-colors hover:bg-[#F0AC54] disabled:bg-white/[0.08] disabled:text-zinc-500"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ArrowUp className="h-5 w-5" />
              )}
            </button>
          </div>

          {/* Mode-specific controls */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5">
            {mode === 'video' ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded-lg bg-[#090B0E] p-0.5">
                    {(['16:9', '9:16'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setAspectRatio(r)}
                        dir="ltr"
                        className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                          aspectRatio === r
                            ? 'bg-white/[0.14] text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center rounded-lg bg-[#090B0E] p-0.5">
                    {(['720p', '1080p'] as const).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setResolution(res)}
                        dir="ltr"
                        className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                          resolution === res
                            ? 'bg-white/[0.14] text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setEnableVoice((v) => !v)}
                    className={`flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                      enableVoice
                        ? 'border-[#E89B3C]/50 bg-[#E89B3C]/12 text-[#F5C07B]'
                        : 'border-white/[0.08] bg-[#090B0E] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {enableVoice ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    <span>صوت عربي</span>
                  </button>
                </div>

                <span className="font-mono text-[11px] text-zinc-500" dir="ltr">
                  10s · mohamed younes 2010
                </span>
              </>
            ) : mode === 'audio' ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-zinc-400">
                    <span>الصوت:</span>
                    <select
                      value={selectedVoice}
                      onChange={(e) => setSelectedVoice(e.target.value)}
                      className="h-8 rounded-lg border border-white/[0.1] bg-[#090B0E] px-2.5 text-xs text-white focus:border-[#E89B3C] focus:outline-none"
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <span className="font-mono text-[11px] text-zinc-500" dir="ltr">
                  MP3 / WAV
                </span>
              </>
            ) : (
              <>
                <span className="text-xs text-zinc-400">
                  {mode === 'code'
                    ? 'يولّد كوداً جاهزاً للنسخ والتنزيل مع شرح مختصر'
                    : 'يولّد نصوصاً ومقالات وسيناريوهات جاهزة للنسخ والتنزيل'}
                </span>
                <span className="text-[11px] text-zinc-500">
                  {submitting ? 'جارٍ التوليد…' : 'جاهز'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
