import React, { useState } from 'react';
import {
  AudioLines,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  Copy,
  Download,
  FileText,
  Film,
  Layers,
  Loader2,
  MessageSquare,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { STYLE_PRESETS, VideoProject } from '../types/video';
import {
  GeneratedAiAsset,
  downloadDataUrlFile,
  downloadTextFile,
} from '../utils/aiAssetsStorage';
import { getTotalDuration } from '../utils/canvasRenderer';
import { formatTimecode } from '../utils/videoExporter';
import { GeneratedVideoItem } from './ChatVideoPage';

interface UnifiedProjectsPageProps {
  aiVideos: GeneratedVideoItem[];
  aiAssets: GeneratedAiAsset[];
  motionProjects: VideoProject[];
  activeMotionProjectId: string;
  isSignedIn: boolean;
  onDownloadAiVideo: (item: GeneratedVideoItem) => Promise<void>;
  downloadingId: string | null;
  onDeleteAiVideo: (taskId: string) => void;
  onClearAllVideos: () => void;
  onDeleteAiAsset: (id: string) => void;
  onClearAllAssets: () => void;
  onReusePromptInChat: (item: GeneratedVideoItem) => void;
  onOpenMotionProject: (id: string) => void;
  onDeleteMotionProject: (id: string) => void;
  onClearAllMotionProjects: () => void;
  onCreateMotionProject: () => void;
  onGoToChat: () => void;
}

type ProjectsSegment = 'ai' | 'files' | 'motion';

export const UnifiedProjectsPage: React.FC<UnifiedProjectsPageProps> = ({
  aiVideos,
  aiAssets,
  motionProjects,
  activeMotionProjectId,
  isSignedIn,
  onDownloadAiVideo,
  downloadingId,
  onDeleteAiVideo,
  onClearAllVideos,
  onDeleteAiAsset,
  onClearAllAssets,
  onReusePromptInChat,
  onOpenMotionProject,
  onDeleteMotionProject,
  onClearAllMotionProjects,
  onCreateMotionProject,
  onGoToChat,
}) => {
  const [segment, setSegment] = useState<ProjectsSegment>('ai');
  const [previewVideo, setPreviewVideo] = useState<GeneratedVideoItem | null>(null);
  const [confirmClearSeg, setConfirmClearSeg] = useState<ProjectsSegment | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const currentCount =
    segment === 'ai'
      ? aiVideos.length
      : segment === 'files'
        ? aiAssets.length
        : motionProjects.length;

  const handleConfirmClear = () => {
    if (segment === 'ai') onClearAllVideos();
    else if (segment === 'files') onClearAllAssets();
    else onClearAllMotionProjects();
    setConfirmClearSeg(null);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
    } catch {
      // noop
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-28 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            المشاريع والملفات
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
            {isSignedIn && <Cloud className="h-3.5 w-3.5 text-[#E89B3C]" />}
            <span>
              {isSignedIn
                ? 'يمكنك إدارة ومسح فيديوهاتك ونصوصك وأكوادك وأصواتك في أي وقت.'
                : 'جميع الملفات محفوظة محلياً ويمكنك حذف أي ملف أو مسح الكل فوراً.'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentCount > 0 &&
            (confirmClearSeg === segment ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="flex h-10 items-center rounded-xl bg-red-500/90 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-red-500"
                >
                  تأكيد مسح الكل ({currentCount})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearSeg(null)}
                  className="flex h-10 items-center rounded-xl border border-white/[0.12] px-3 text-xs text-zinc-300 hover:bg-white/[0.06]"
                >
                  إلغاء
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearSeg(segment)}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-red-500/35 hover:bg-red-500/10 hover:text-red-200 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>مسح القسم</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onCreateMotionProject}
            className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-[#E89B3C]" />
            <span>مشروع موشن جديد</span>
          </button>
        </div>
      </div>

      {/* Segmented Switcher */}
      <div className="inline-flex w-fit flex-wrap rounded-xl border border-white/[0.08] bg-[#12161D] p-1">
        <button
          type="button"
          onClick={() => {
            setSegment('ai');
            setConfirmClearSeg(null);
          }}
          className={`flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
            segment === 'ai'
              ? 'bg-[#E89B3C] text-[#111317]'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <Film className="h-3.5 w-3.5" />
          <span>الفيديوهات</span>
          <span className="font-mono text-[11px] opacity-80 tabular-nums">{aiVideos.length}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSegment('files');
            setConfirmClearSeg(null);
          }}
          className={`flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
            segment === 'files'
              ? 'bg-[#E89B3C] text-[#111317]'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>نصوص وأكواد وأصوات</span>
          <span className="font-mono text-[11px] opacity-80 tabular-nums">{aiAssets.length}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSegment('motion');
            setConfirmClearSeg(null);
          }}
          className={`flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
            segment === 'motion'
              ? 'bg-[#E89B3C] text-[#111317]'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>الموشن</span>
          <span className="font-mono text-[11px] opacity-80 tabular-nums">
            {motionProjects.length}
          </span>
        </button>
      </div>

      {/* Content */}
      {segment === 'ai' ? (
        aiVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#12161D] px-6 py-16 text-center">
            <Film className="mb-3 h-8 w-8 text-zinc-500" />
            <h2 className="font-display text-lg font-bold text-white">لا توجد فيديوهات بعد</h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              ابدأ أول فيديو من صفحة الدردشة وسيظهر هنا تلقائياً.
            </p>
            <button
              type="button"
              onClick={onGoToChat}
              className="mt-5 flex h-10 items-center gap-2 rounded-xl bg-[#E89B3C] px-5 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
            >
              <MessageSquare className="h-4 w-4" />
              <span>اذهب إلى الدردشة</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {aiVideos.map((item) => (
              <article
                key={item.taskId}
                className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12161D] transition-colors hover:border-white/[0.16]"
              >
                <div
                  className="relative flex h-44 w-full cursor-pointer items-center justify-center overflow-hidden bg-[#090B0E]"
                  onClick={() => item.status === 'success' && setPreviewVideo(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && item.status === 'success') {
                      e.preventDefault();
                      setPreviewVideo(item);
                    }
                  }}
                >
                  {item.status === 'success' && item.videoUrl ? (
                    <video
                      src={item.videoUrl}
                      poster={item.previewImageUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : item.status === 'queued' ? (
                    <div className="flex flex-col items-center gap-2 text-[#E89B3C]">
                      <Clock className="h-6 w-6" />
                      <span className="text-xs">في قائمة الازدحام #{item.queuePosition ?? 1}</span>
                    </div>
                  ) : item.status === 'pending' ? (
                    <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-200">
                      {item.previewImageUrl && (
                        <>
                          <img
                            src={item.previewImageUrl}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 h-full w-full object-cover opacity-40"
                          />
                          <div className="absolute inset-0 bg-[#090B0E]/60" aria-hidden="true" />
                        </>
                      )}
                      <Loader2 className="relative h-6 w-6 animate-spin text-[#E89B3C]" />
                      <span className="relative text-xs">
                        {item.previewImageUrl ? 'جارٍ دمج الصورة والترجمة…' : 'جارٍ التوليد…'}
                      </span>
                    </div>
                  ) : (
                    <span className="px-4 text-center text-xs text-red-300">
                      {item.error || 'فشل التوليد'}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-3 p-4">
                  <p className="line-clamp-2 flex-1 text-sm leading-relaxed text-zinc-100">
                    {item.prompt}
                  </p>

                  <div className="flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                    {item.status === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-zinc-500" />
                    )}
                    <span>
                      {item.status === 'success'
                        ? 'مكتمل'
                        : item.status === 'queued'
                          ? 'بالانتظار'
                          : item.status === 'pending'
                            ? 'قيد الإنشاء'
                            : 'فشل'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono" dir="ltr">
                      10s
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono" dir="ltr">
                      {item.aspectRatio}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 border-t border-white/[0.07] pt-3">
                    {item.status === 'success' ? (
                      <button
                        type="button"
                        onClick={() => onDownloadAiVideo(item)}
                        disabled={downloadingId === item.taskId}
                        className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E89B3C] px-3 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] disabled:opacity-50"
                      >
                        {downloadingId === item.taskId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>{isSignedIn ? 'تنزيل' : 'سجّل للتنزيل'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onReusePromptInChat(item)}
                        className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] px-3 text-xs font-medium text-white transition-colors hover:bg-white/[0.1]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>إعادة الاستخدام</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onReusePromptInChat(item)}
                      title="نسخ الوصف للدردشة"
                      aria-label="نسخ الوصف للدردشة"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white"
                    >
                      <MessageSquare className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteAiVideo(item.taskId)}
                      title="حذف الفيديو"
                      aria-label="حذف الفيديو"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : segment === 'files' ? (
        aiAssets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#12161D] px-6 py-16 text-center">
            <FileText className="mb-3 h-8 w-8 text-zinc-500" />
            <h2 className="font-display text-lg font-bold text-white">لا توجد ملفات مولّدة بعد</h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              ولّد نصاً أو كوداً أو صوتاً من صفحة الدردشة وسيظهر هنا لإدارته وتنزيله أو حذفه.
            </p>
            <button
              type="button"
              onClick={onGoToChat}
              className="mt-5 flex h-10 items-center gap-2 rounded-xl bg-[#E89B3C] px-5 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
            >
              <MessageSquare className="h-4 w-4" />
              <span>اذهب إلى الدردشة</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {aiAssets.map((asset) => {
              const copyTarget = asset.mode === 'code' ? asset.code || asset.content || '' : asset.content || '';
              return (
                <article
                  key={asset.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12161D]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      {asset.mode === 'code' ? (
                        <Code2 className="h-4 w-4 text-[#E89B3C]" />
                      ) : asset.mode === 'audio' ? (
                        <AudioLines className="h-4 w-4 text-[#E89B3C]" />
                      ) : (
                        <FileText className="h-4 w-4 text-[#E89B3C]" />
                      )}
                      <span>
                        {asset.mode === 'code'
                          ? `كود (${asset.language || 'code'})`
                          : asset.mode === 'audio'
                            ? `صوت (${asset.voice || 'WAV'})`
                            : 'نص'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteAiAsset(asset.id)}
                      aria-label="حذف الملف"
                      title="حذف الملف"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <p className="line-clamp-2 text-xs text-zinc-400">{asset.prompt}</p>

                    {asset.mode === 'audio' ? (
                      asset.audioDataUrl ? (
                        <audio controls src={asset.audioDataUrl} className="w-full" />
                      ) : (
                        <p className="text-xs text-zinc-500">لا يوجد ملف صوتي.</p>
                      )
                    ) : asset.mode === 'code' ? (
                      <pre
                        dir="ltr"
                        className="max-h-36 overflow-auto rounded-xl bg-[#090B0E] p-3 font-mono text-[11px] leading-relaxed text-zinc-200"
                      >
                        <code>{copyTarget}</code>
                      </pre>
                    ) : (
                      <p className="line-clamp-4 text-sm leading-relaxed text-zinc-100">
                        {asset.content}
                      </p>
                    )}

                    <div className="mt-auto flex items-center gap-2 border-t border-white/[0.07] pt-3">
                      {asset.mode !== 'audio' && (
                        <button
                          type="button"
                          onClick={() => handleCopy(asset.id, copyTarget)}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09]"
                        >
                          {copiedId === asset.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === asset.id ? 'نُسخ' : 'نسخ'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (asset.mode === 'audio' && asset.audioDataUrl) {
                            downloadDataUrlFile(
                              asset.filename || `itar-audio-${asset.id.slice(-5)}.wav`,
                              asset.audioDataUrl
                            );
                          } else {
                            downloadTextFile(
                              asset.filename || `itar-file-${asset.id.slice(-5)}.txt`,
                              copyTarget
                            );
                          }
                        }}
                        className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E89B3C] px-3 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>تنزيل</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {motionProjects.map((project) => {
            const style = STYLE_PRESETS[project.styleId] ?? STYLE_PRESETS.cinema_noir;
            const duration = getTotalDuration(project);
            const active = project.id === activeMotionProjectId;

            return (
              <article
                key={project.id}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-[#12161D] transition-colors ${
                  active ? 'border-[#E89B3C]/60' : 'border-white/[0.08] hover:border-white/[0.18]'
                }`}
              >
                <div
                  className="flex h-36 cursor-pointer flex-col justify-end p-4"
                  style={{
                    background: `linear-gradient(135deg, ${style.bgStart}, ${style.bgEnd})`,
                  }}
                  onClick={() => onOpenMotionProject(project.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenMotionProject(project.id);
                    }
                  }}
                >
                  <p
                    className="line-clamp-2 font-display text-lg font-bold leading-snug"
                    style={{ color: style.textPrimary }}
                  >
                    {project.title}
                  </p>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                    <span>{style.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.scenes.length} مشاهد</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatTimecode(duration)}</span>
                  </div>

                  <div className="flex items-center gap-2 border-t border-white/[0.07] pt-3">
                    <button
                      type="button"
                      onClick={() => onOpenMotionProject(project.id)}
                      className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] px-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.14]"
                    >
                      <Layers className="h-3.5 w-3.5 text-[#E89B3C]" />
                      <span>فتح في المحرر</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteMotionProject(project.id)}
                      title="حذف المشروع"
                      aria-label="حذف المشروع"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] text-zinc-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Video Preview Modal */}
      {previewVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewVideo(null)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-white/[0.12] bg-[#12161D]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <p className="line-clamp-1 font-display text-sm font-bold text-white">
                {previewVideo.prompt}
              </p>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                aria-label="إغلاق المعاينة"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-black">
              <video
                src={previewVideo.videoUrl}
                poster={previewVideo.previewImageUrl}
                controls
                autoPlay
                playsInline
                className="mx-auto max-h-[65vh] w-full object-contain"
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  onDeleteAiVideo(previewVideo.taskId);
                  setPreviewVideo(null);
                }}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/20"
              >
                <Trash2 className="h-4 w-4" />
                <span>حذف</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadAiVideo(previewVideo)}
                disabled={downloadingId === previewVideo.taskId}
                className="flex h-10 items-center gap-2 rounded-xl bg-[#E89B3C] px-5 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>{isSignedIn ? 'تنزيل MP4' : 'سجّل للتنزيل'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
