import React, { useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  ImagePlus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CAMERA_LABELS,
  CameraMotion,
  MOTIF_LABELS,
  TRANSITION_LABELS,
  TransitionType,
  VideoScene,
  VisualMotif,
} from '../types/video';

interface SceneEditorProps {
  scene: VideoScene;
  totalScenes: number;
  onUpdate: (patch: Partial<VideoScene>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove: (dir: -1 | 1) => void;
  onUploadImage: (file: File) => void;
  onRemoveImage: () => void;
}

export const SceneEditor: React.FC<SceneEditorProps> = ({
  scene,
  totalScenes,
  onUpdate,
  onDelete,
  onDuplicate,
  onMove,
  onUploadImage,
  onRemoveImage,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadImage(file);
    }
    e.target.value = '';
  };

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
      {/* Header row */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
        <div className="flex items-center gap-3">
          <h3 className="font-display text-base font-bold text-white">
            تحرير المشهد {String(scene.index + 1).padStart(2, '0')}
          </h3>
          <span className="text-xs text-zinc-400 tabular-nums">
            {scene.durationSec} ثوانٍ
            <span className="mx-1.5" aria-hidden="true">·</span>
            {MOTIF_LABELS[scene.visualMotif]}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={scene.index === 0}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-300 transition-colors hover:bg-white/[0.07] disabled:opacity-30"
            title="تقديم المشهد"
            aria-label="تقديم المشهد"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={scene.index >= totalScenes - 1}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-300 transition-colors hover:bg-white/[0.07] disabled:opacity-30"
            title="تأخير المشهد"
            aria-label="تأخير المشهد"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-300 transition-colors hover:bg-white/[0.07]"
            title="تكرار المشهد"
            aria-label="تكرار المشهد"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={totalScenes <= 1}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-30"
            title="حذف المشهد"
            aria-label="حذف المشهد"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Form grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Text inputs */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-400">عنوان تمهيدي قصير</span>
              <input
                type="text"
                value={scene.kicker}
                onChange={(e) => onUpdate({ kicker: e.target.value })}
                placeholder="مثال: البداية"
                className="h-10 rounded-lg border border-white/[0.09] bg-[#0B0D10] px-3 text-sm text-white placeholder:text-zinc-600 focus:border-[#E89B3C] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-zinc-400">العنوان الرئيسي على الشاشة</span>
              <input
                type="text"
                value={scene.headline}
                onChange={(e) => onUpdate({ headline: e.target.value })}
                placeholder="اكتب العنوان البارز للمشهد"
                className="h-10 rounded-lg border border-white/[0.09] bg-[#0B0D10] px-3 text-sm font-medium text-white placeholder:text-zinc-600 focus:border-[#E89B3C] focus:outline-none"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-400">النص التوضيحي أسفل العنوان</span>
            <textarea
              rows={3}
              value={scene.caption}
              onChange={(e) => onUpdate({ caption: e.target.value })}
              placeholder="جملة قصيرة توضح الفكرة وتظهر على الشاشة"
              className="resize-none rounded-lg border border-white/[0.09] bg-[#0B0D10] px-3 py-2.5 text-sm leading-relaxed text-white placeholder:text-zinc-600 focus:border-[#E89B3C] focus:outline-none"
            />
          </label>
        </div>

        {/* Visual direction & media controls */}
        <div className="flex flex-col gap-4 border-t border-white/[0.07] pt-4 lg:col-span-5 lg:border-t-0 lg:border-r lg:pr-5 lg:pt-0">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-400">الخلفية المتحركة</span>
              <select
                value={scene.visualMotif}
                onChange={(e) => onUpdate({ visualMotif: e.target.value as VisualMotif })}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#0B0D10] px-2.5 text-sm text-white focus:border-[#E89B3C] focus:outline-none"
              >
                {Object.entries(MOTIF_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-400">انتقال المشهد</span>
              <select
                value={scene.transition}
                onChange={(e) => onUpdate({ transition: e.target.value as TransitionType })}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#0B0D10] px-2.5 text-sm text-white focus:border-[#E89B3C] focus:outline-none"
              >
                {Object.entries(TRANSITION_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-400">حركة الكاميرا</span>
              <select
                value={scene.cameraMotion}
                onChange={(e) => onUpdate({ cameraMotion: e.target.value as CameraMotion })}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#0B0D10] px-2.5 text-sm text-white focus:border-[#E89B3C] focus:outline-none"
              >
                {Object.entries(CAMERA_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="flex items-center justify-between text-xs font-medium text-zinc-400">
                <span>مدة المشهد</span>
                <span className="font-mono text-zinc-200 tabular-nums">{scene.durationSec} ث</span>
              </span>
              <div className="flex h-10 items-center rounded-lg border border-white/[0.09] bg-[#0B0D10] px-3">
                <input
                  type="range"
                  min={3}
                  max={15}
                  step={1}
                  value={scene.durationSec}
                  onChange={(e) => onUpdate({ durationSec: Number(e.target.value) })}
                  className="w-full cursor-pointer"
                />
              </div>
            </label>
          </div>

          {/* Optional uploaded image background */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-zinc-400">صورة خلفية مخصصة (اختياري)</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {scene.imageUrl ? (
              <div className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-white/[0.1] bg-[#0B0D10] p-2">
                <img
                  src={scene.imageUrl}
                  alt="صورة خلفية المشهد"
                  className="h-12 w-20 rounded object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-zinc-200">صورة مرفوعة</p>
                  <p className="text-[11px] text-zinc-500">تتحرك تلقائياً بحركة الكاميرا</p>
                </div>
                <button
                  type="button"
                  onClick={onRemoveImage}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
                  title="إزالة الصورة"
                  aria-label="إزالة الصورة"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.16] bg-[#0B0D10] text-xs font-medium text-zinc-300 transition-colors hover:border-[#E89B3C]/50 hover:text-white"
              >
                <ImagePlus className="h-4 w-4 text-zinc-400" />
                <span>ارفع صورة من جهازك لهذا المشهد</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
