import React, { useMemo, useState } from 'react';
import { ArrowLeft, Film, Layers } from 'lucide-react';
import {
  TEMPLATE_CATEGORIES,
  TemplateCategory,
  VIDEO_TEMPLATES,
  VideoTemplateItem,
} from '../data/templates';

interface TemplatesPageProps {
  onUseAiTemplate: (template: VideoTemplateItem) => void;
  onUseMotionTemplate: (template: VideoTemplateItem) => void;
}

const TemplateArtwork: React.FC<{ template: VideoTemplateItem }> = ({ template }) => {
  const { pattern, accentColor, visualGradient, aspectRatio } = template;
  return (
    <div
      className="relative flex h-40 w-full items-center justify-center overflow-hidden"
      style={{ background: visualGradient }}
      aria-hidden="true"
    >
      {pattern === 'rings' && (
        <>
          <div
            className="absolute h-44 w-44 rounded-full border opacity-25"
            style={{ borderColor: accentColor }}
          />
          <div
            className="absolute h-28 w-28 rounded-full border opacity-40"
            style={{ borderColor: accentColor }}
          />
          <div
            className="h-12 w-12 rounded-full opacity-25 blur-xl"
            style={{ backgroundColor: accentColor }}
          />
        </>
      )}

      {pattern === 'horizon' && (
        <>
          <div
            className="absolute right-0 bottom-0 left-0 h-16 opacity-35"
            style={{
              background: `linear-gradient(to top, ${accentColor}44, transparent)`,
            }}
          />
          <div
            className="absolute right-8 left-8 bottom-14 h-[1px] opacity-60"
            style={{ backgroundColor: accentColor }}
          />
          <div
            className="absolute bottom-14 h-20 w-20 rounded-full opacity-35 blur-2xl"
            style={{ backgroundColor: accentColor }}
          />
        </>
      )}

      {pattern === 'grid' && (
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: `linear-gradient(to right, ${accentColor} 1px, transparent 1px), linear-gradient(to bottom, ${accentColor} 1px, transparent 1px)`,
            backgroundSize: '28px 28px',
          }}
        />
      )}

      {pattern === 'waves' && (
        <svg viewBox="0 0 320 140" className="absolute inset-0 h-full w-full opacity-40">
          <path
            d="M0 95 Q 80 55, 160 90 T 320 75"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.5"
          />
          <path
            d="M0 112 Q 90 78, 175 108 T 320 96"
            fill="none"
            stroke={accentColor}
            strokeWidth="1"
            opacity="0.6"
          />
        </svg>
      )}

      {pattern === 'diagonal' && (
        <>
          <div
            className="absolute -right-8 -bottom-10 h-56 w-20 rotate-[28deg] opacity-15"
            style={{ backgroundColor: accentColor }}
          />
          <div
            className="absolute right-12 -bottom-10 h-56 w-px rotate-[28deg] opacity-45"
            style={{ backgroundColor: accentColor }}
          />
        </>
      )}

      {pattern === 'orb' && (
        <div
          className="h-28 w-28 rounded-full opacity-35 blur-2xl"
          style={{ backgroundColor: accentColor }}
        />
      )}

      {/* Subtle aspect frame */}
      <div
        className={`relative z-10 flex items-center justify-center rounded-lg border border-white/20 bg-black/35 backdrop-blur-sm ${
          aspectRatio === '9:16' ? 'h-20 w-12' : 'h-14 w-24'
        }`}
      >
        <span className="font-mono text-[10px] font-medium text-white/90 tabular-nums" dir="ltr">
          {aspectRatio}
        </span>
      </div>
    </div>
  );
};

export const TemplatesPage: React.FC<TemplatesPageProps> = ({
  onUseAiTemplate,
  onUseMotionTemplate,
}) => {
  const [category, setCategory] = useState<TemplateCategory>('all');

  const filtered = useMemo(() => {
    if (category === 'all') return VIDEO_TEMPLATES;
    return VIDEO_TEMPLATES.filter((t) => t.category === category);
  }, [category]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-28 sm:px-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">القوالب الجاهزة</h1>
        <p className="text-sm text-zinc-400">
          اختر قالباً للبدء فوراً في الدردشة أو عدّل قوالب الموشن محلياً دون استهلاك رصيد.
        </p>
      </div>

      {/* Category Filter */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TEMPLATE_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`h-9 shrink-0 rounded-xl border px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#E89B3C]/60 bg-[#E89B3C]/15 text-[#F6C07A]'
                  : 'border-white/[0.08] bg-[#12161D] text-zinc-300 hover:border-white/[0.18] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Template Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((tpl) => {
          const isMotion = tpl.kind === 'motion';
          return (
            <article
              key={tpl.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12161D] transition-colors hover:border-white/[0.18]"
            >
              <TemplateArtwork template={tpl} />

              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-white">{tpl.title}</h2>
                  <span className="shrink-0 text-[11px] font-medium text-zinc-400">
                    {isMotion ? 'موشن' : 'AI'}
                  </span>
                </div>

                <p className="line-clamp-2 flex-1 text-xs leading-relaxed text-zinc-400">
                  {tpl.subtitle}
                </p>

                <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 tabular-nums" dir="ltr">
                    <span>{tpl.aspectRatio}</span>
                    {!isMotion && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{tpl.resolution}</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => (isMotion ? onUseMotionTemplate(tpl) : onUseAiTemplate(tpl))}
                    className={`flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isMotion
                        ? 'border border-white/[0.14] bg-white/[0.06] text-white hover:bg-white/[0.12]'
                        : 'bg-[#E89B3C] text-[#111317] hover:bg-[#F0AC54]'
                    }`}
                  >
                    {isMotion ? (
                      <Layers className="h-3.5 w-3.5" />
                    ) : (
                      <Film className="h-3.5 w-3.5" />
                    )}
                    <span>{isMotion ? 'افتح في الموشن' : 'استخدم في الدردشة'}</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
