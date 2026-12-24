import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileCode2, Film, Loader2, X } from 'lucide-react';
import { ASPECT_RATIO_CONFIG, VideoProject } from '../types/video';
import {
  ExportProgress,
  ExportResult,
  formatBytes,
  formatTimecode,
  isVideoExportSupported,
  triggerDownload,
} from '../utils/videoExporter';
import { getTotalDuration } from '../utils/canvasRenderer';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  project: VideoProject;
  isExporting: boolean;
  progress: ExportProgress | null;
  result: ExportResult | null;
  error: string | null;
  onStartExport: (includeAudio: boolean) => void;
  onCancelExport: () => void;
  onDownloadResult: () => void;
  isSignedIn: boolean;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  project,
  isExporting,
  progress,
  result,
  error,
  onStartExport,
  onCancelExport,
  onDownloadResult,
  isSignedIn,
}) => {
  const [includeAudio, setIncludeAudio] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!result?.blob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [result]);

  if (!open) return null;

  const dims = ASPECT_RATIO_CONFIG[project.aspectRatio];
  const totalSec = getTotalDuration(project);
  const readyVoices = project.scenes.filter((s) => s.audioDataUrl).length;
  const supported = isVideoExportSupported();

  const handleDownloadJson = () => {
    const cleanProject = {
      title: project.title,
      subtitle: project.subtitle,
      aspectRatio: project.aspectRatio,
      styleId: project.styleId,
      scenes: project.scenes.map(({ imageUrl: _i, audioDataUrl: _a, ...rest }) => rest),
    };
    const blob = new Blob([JSON.stringify(cleanProject, null, 2)], {
      type: 'application/json',
    });
    triggerDownload(blob, `${project.title.replace(/\s+/g, '-') || 'script'}.json`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="تصدير وتنزيل الفيديو"
    >
      <div className="relative w-full max-w-xl rounded-2xl border border-white/[0.1] bg-[#12151A] p-6 shadow-2xl">
        {/* Header */}
        <div className="mb-5 flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <Film className="h-5 w-5 text-[#E89B3C]" />
            <h2 className="font-display text-lg font-bold text-white">تصدير وتنزيل الفيديو</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isExporting) onCancelExport();
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary metadata line */}
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums">
          <span className="text-zinc-200">{project.title}</span>
          <span aria-hidden="true">·</span>
          <span>
            {dims.width}×{dims.height}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatTimecode(totalSec)}</span>
          <span aria-hidden="true">·</span>
          <span>{project.scenes.length} مشاهد</span>
          <span aria-hidden="true">·</span>
          <span>30 إطار/ث</span>
        </div>

        {!supported && (
          <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-200">
            متصفحك الحالي لا يدعم تسجيل وتصدير الفيديو مباشرة. يرجى استخدام Chrome أو Edge أو Safari الحديث.
          </div>
        )}

        {/* Active exporting state */}
        {isExporting && progress && (
          <div className="flex flex-col gap-4 py-4">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 font-medium text-white">
                <Loader2 className="h-4 w-4 animate-spin text-[#E89B3C]" />
                <span>
                  جارٍ تسجيل المشهد {progress.sceneIndex + 1} من {progress.sceneCount}…
                </span>
              </span>
              <span className="font-mono text-sm text-[#E89B3C] tabular-nums">
                {progress.percent}%
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full bg-[#E89B3C] transition-[width] duration-150"
                style={{ width: `${progress.percent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
              <span>يرجى إبقاء هذه النافذة مفتوحة حتى يكتمل التصدير</span>
              <span className="font-mono" dir="ltr">
                {formatTimecode(progress.currentSec)} / {formatTimecode(progress.totalSec)}
              </span>
            </div>

            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={onCancelExport}
                className="h-10 rounded-lg border border-white/[0.12] px-4 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                إلغاء التصدير
              </button>
            </div>
          </div>
        )}

        {/* Completed result state */}
        {!isExporting && result && previewUrl && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>اكتمل إنشاء الفيديو وهو جاهز للتنزيل على جهازك.</span>
            </div>

            <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-black">
              <video
                src={previewUrl}
                controls
                playsInline
                className="max-h-[280px] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 tabular-nums">
              <span className="truncate font-mono text-zinc-300">{result.filename}</span>
              <span>
                صيغة {result.extension.toUpperCase()}
                <span className="mx-1.5" aria-hidden="true">·</span>
                {formatBytes(result.sizeBytes)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onDownloadResult}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#E89B3C] px-5 text-sm font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>{isSignedIn ? 'تنزيل الفيديو على الجهاز' : 'سجّل بالبريد لتنزيل الفيديو'}</span>
              </button>
              <button
                type="button"
                onClick={() => onStartExport(includeAudio)}
                className="flex h-11 items-center justify-center rounded-lg border border-white/[0.12] px-4 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.07] whitespace-nowrap"
              >
                إعادة التصدير
              </button>
            </div>
          </div>
        )}

        {/* Pre-export configuration */}
        {!isExporting && !result && (
          <div className="flex flex-col gap-5">
            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0B0D10] p-4">
              <div>
                <p className="text-sm font-medium text-white">تضمين الصوت والموسيقى الخلفية</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {readyVoices > 0
                    ? `سيتم دمج التعليق الصوتي الجاهز (${readyVoices}/${project.scenes.length} مشاهد) مع الموسيقى المختارة.`
                    : project.audioMood !== 'none'
                      ? 'سيتم تضمين الموسيقى الخلفية الهادئة. يمكنك توليد تعليق صوتي للمشاهد قبل التصدير.'
                      : 'سيتم تصدير الفيديو بدون صوت لأن الموسيقى متوقفة ولم يتم توليد تعليق صوتي.'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={includeAudio}
                onChange={(e) => setIncludeAudio(e.target.checked)}
                className="mt-1 h-4 w-4 rounded accent-[#E89B3C]"
              />
            </label>

            <p className="text-xs leading-relaxed text-zinc-500">
              يُحفظ الفيديو مباشرة على جهازك بأعلى صيغة مدعومة من متصفحك (MP4 أو WebM). تستغرق عملية التسجيل نفس مدة الفيديو تقريباً ({Math.round(totalSec)} ثانية).
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!supported}
                onClick={() => onStartExport(includeAudio)}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#E89B3C] px-5 text-sm font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] disabled:opacity-45 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>بدء التصدير والتحميل</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex h-11 items-center gap-2 rounded-lg border border-white/[0.12] px-4 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-white whitespace-nowrap"
              >
                <FileCode2 className="h-4 w-4" />
                <span>حفظ السيناريو</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
