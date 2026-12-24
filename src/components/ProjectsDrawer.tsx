import React from 'react';
import { FolderOpen, Plus, Trash2 } from 'lucide-react';
import { ASPECT_RATIO_CONFIG, STYLE_PRESETS, VideoProject } from '../types/video';
import { getTotalDuration } from '../utils/canvasRenderer';
import { formatTimecode } from '../utils/videoExporter';

interface ProjectsViewProps {
  projects: VideoProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onCreateNew: () => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeProjectId,
  onSelectProject,
  onDeleteProject,
  onCreateNew,
}) => {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">المشاريع المحفوظة</h1>
          <p className="mt-1 text-sm text-zinc-400">
            تُحفظ سيناريوهاتك ومشاهدك تلقائياً على هذا المتصفح للعودة إليها في أي وقت.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="flex h-10 items-center gap-2 rounded-lg bg-[#E89B3C] px-4 text-sm font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>مشروع جديد</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#12151A] py-16 text-center">
          <FolderOpen className="mb-3 h-8 w-8 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-200">لا توجد مشاريع محفوظة بعد</p>
          <p className="mt-1 text-xs text-zinc-500">ابدأ بكتابة فكرة جديدة لإنشاء أول فيديو لك.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {projects.map((p) => {
            const isActive = p.id === activeProjectId;
            const style = STYLE_PRESETS[p.styleId];
            const dims = ASPECT_RATIO_CONFIG[p.aspectRatio];
            const total = getTotalDuration(p);

            return (
              <div
                key={p.id}
                className={`group flex flex-col justify-between gap-4 rounded-xl border p-5 transition-colors ${
                  isActive
                    ? 'border-[#E89B3C]/50 bg-[#151920]'
                    : 'border-white/[0.08] bg-[#12151A] hover:border-white/[0.18]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-base font-bold text-white">
                      {p.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                      {p.prompt || p.subtitle}
                    </p>
                  </div>

                  {/* Subtle palette swatch */}
                  <div
                    className="h-8 w-12 shrink-0 rounded-md border border-white/10"
                    style={{
                      background: `linear-gradient(135deg, ${p.palette.bgStart}, ${p.palette.bgEnd} 65%, ${p.palette.accent})`,
                    }}
                    aria-hidden="true"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                    <span>{p.scenes.length} مشاهد</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatTimecode(total)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{dims.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{style?.label ?? 'سينمائي'}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectProject(p.id)}
                      className={`h-8 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#E89B3C]/15 text-[#F3B96A]'
                          : 'bg-white/[0.08] text-white hover:bg-white/[0.14]'
                      }`}
                    >
                      {isActive ? 'مفتوح الآن' : 'فتح المشروع'}
                    </button>

                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-300"
                        title="حذف المشروع"
                        aria-label="حذف المشروع"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
