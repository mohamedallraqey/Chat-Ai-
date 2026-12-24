import React, { useEffect, useMemo, useRef } from 'react';
import {
  Captions,
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ASPECT_RATIO_CONFIG, VideoProject } from '../types/video';
import { StudioAudioEngine } from '../utils/audioEngine';
import {
  findSceneAtTime,
  getTotalDuration,
  renderProjectFrame,
} from '../utils/canvasRenderer';
import { formatTimecode } from '../utils/videoExporter';

interface VideoStageProps {
  project: VideoProject;
  imageCache: Map<string, HTMLImageElement>;
  imageCacheVersion: number;
  audioEngine: StudioAudioEngine;
  currentTime: number;
  onTimeChange: (t: number) => void;
  isPlaying: boolean;
  onPlayingChange: (playing: boolean) => void;
  activeSceneId: string | null;
  onSelectScene: (id: string) => void;
  muted: boolean;
  onToggleMute: () => void;
  onToggleSubtitles: () => void;
  onOpenExport: () => void;
}

export const VideoStage: React.FC<VideoStageProps> = ({
  project,
  imageCache,
  imageCacheVersion,
  audioEngine,
  currentTime,
  onTimeChange,
  isPlaying,
  onPlayingChange,
  activeSceneId,
  onSelectScene,
  muted,
  onToggleMute,
  onToggleSubtitles,
  onOpenExport,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const timeRef = useRef<number>(currentTime);
  const lastFrameRef = useRef<number>(0);
  const lastVoiceSceneRef = useRef<string | null>(null);

  const totalDuration = useMemo(() => getTotalDuration(project), [project]);
  const dims = ASPECT_RATIO_CONFIG[project.aspectRatio];

  useEffect(() => {
    timeRef.current = currentTime;
  }, [currentTime]);

  // Draw frame whenever static state changes (paused scrubbing, edits, font load, image load)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderProjectFrame(ctx, { project, timeSec: currentTime, imageCache });
  }, [project, currentTime, imageCache, imageCacheVersion]);

  // Re-render once Google Arabic fonts finish loading
  useEffect(() => {
    let active = true;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!active || !canvasRef.current) return;
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          renderProjectFrame(ctx, { project, timeSec: timeRef.current, imageCache });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [project, imageCache]);

  // Audio volume sync
  useEffect(() => {
    audioEngine.setVolume(muted ? 0 : 0.85);
  }, [muted, audioEngine]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioEngine.stopAll();
      lastVoiceSceneRef.current = null;
      return;
    }

    audioEngine.ensureContext();
    if (!muted && project.audioMood !== 'none') {
      audioEngine.startAmbient(project.audioMood, 0.16);
    }

    lastFrameRef.current = performance.now();
    lastVoiceSceneRef.current = null;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      let nextTime = timeRef.current + dt;
      if (nextTime >= totalDuration) {
        nextTime = totalDuration;
        timeRef.current = nextTime;
        onTimeChange(nextTime);
        onPlayingChange(false);
        return;
      }

      timeRef.current = nextTime;
      onTimeChange(nextTime);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderProjectFrame(ctx, { project, timeSec: nextTime, imageCache });
        }
      }

      if (project.scenes.length > 0) {
        const { scene, localTime } = findSceneAtTime(project, nextTime);
        if (scene.id !== activeSceneId) {
          onSelectScene(scene.id);
        }
        if (scene.id !== lastVoiceSceneRef.current) {
          lastVoiceSceneRef.current = scene.id;
          if (!muted && scene.audioDataUrl) {
            audioEngine.playSceneVoice(scene.id, scene.audioDataUrl, localTime);
          } else {
            audioEngine.stopVoice();
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    isPlaying,
    totalDuration,
    project,
    imageCache,
    audioEngine,
    muted,
    activeSceneId,
    onSelectScene,
    onTimeChange,
    onPlayingChange,
  ]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      onPlayingChange(false);
      return;
    }
    if (currentTime >= totalDuration - 0.05) {
      timeRef.current = 0;
      onTimeChange(0);
    }
    onPlayingChange(true);
  };

  const handleRestart = () => {
    audioEngine.stopAll();
    lastVoiceSceneRef.current = null;
    timeRef.current = 0;
    onTimeChange(0);
    if (project.scenes[0]) {
      onSelectScene(project.scenes[0].id);
    }
    onPlayingChange(true);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    timeRef.current = val;
    onTimeChange(val);
    lastVoiceSceneRef.current = null;
    if (isPlaying) {
      audioEngine.stopVoice();
    }
    if (project.scenes.length > 0) {
      const { scene } = findSceneAtTime(project, val);
      onSelectScene(scene.id);
    }
  };

  const sceneOffsets = useMemo(() => {
    const offsets: { id: string; startRatio: number; widthRatio: number; index: number }[] = [];
    let acc = 0;
    project.scenes.forEach((s, idx) => {
      const dur = Math.max(1, s.durationSec);
      offsets.push({
        id: s.id,
        startRatio: totalDuration > 0 ? acc / totalDuration : 0,
        widthRatio: totalDuration > 0 ? dur / totalDuration : 1,
        index: idx,
      });
      acc += dur;
    });
    return offsets;
  }, [project.scenes, totalDuration]);

  const readyVoiceCount = project.scenes.filter((s) => s.audioDataUrl).length;
  const maxStageHeight =
    project.aspectRatio === '9:16' ? 'max-h-[540px]' : project.aspectRatio === '1:1' ? 'max-h-[480px]' : 'max-h-[500px]';

  return (
    <div className="flex flex-col gap-4">
      {/* Canvas viewport container */}
      <div className="relative flex w-full items-center justify-center rounded-xl border border-white/10 bg-[#080A0D] p-4 sm:p-6 min-h-[320px] sm:min-h-[440px]">
        <div
          className={`relative w-full overflow-hidden rounded-lg border border-white/10 shadow-2xl shadow-black/60 ${maxStageHeight}`}
          style={{
            aspectRatio: `${dims.width} / ${dims.height}`,
            maxWidth:
              project.aspectRatio === '9:16'
                ? '305px'
                : project.aspectRatio === '1:1'
                  ? '480px'
                  : '100%',
          }}
        >
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            onClick={handleTogglePlay}
            className="block h-full w-full cursor-pointer object-contain"
            aria-label="معاينة الفيديو"
          />

          {/* Subtle center play button overlay only when paused at frame 0 or idle */}
          {!isPlaying && (
            <button
              type="button"
              onClick={handleTogglePlay}
              className="group absolute inset-0 flex items-center justify-center bg-black/15 transition-colors hover:bg-black/25 focus-visible:outline-none"
              aria-label="تشغيل المعاينة"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/25 bg-[#0B0D10]/75 text-white backdrop-blur-sm transition-transform duration-150 group-hover:scale-105">
                <Play className="h-6 w-6 translate-x-[-1px] fill-current" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Transport & Timeline Controls */}
      <div className="rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
        {/* Visual scene segments bar */}
        <div className="relative mb-2 flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]" dir="rtl">
          {sceneOffsets.map((seg) => (
            <div
              key={seg.id}
              style={{ width: `${seg.widthRatio * 100}%` }}
              className={`h-full border-l border-[#0B0D10] last:border-l-0 transition-colors ${
                seg.id === activeSceneId ? 'bg-[#E89B3C]/35' : 'bg-white/[0.04]'
              }`}
            />
          ))}
          <div
            className="pointer-events-none absolute top-0 bottom-0 right-0 bg-[#E89B3C] transition-[width] duration-75"
            style={{ width: `${totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0}%` }}
          />
        </div>

        {/* Native interactive range scrubber */}
        <input
          type="range"
          min={0}
          max={totalDuration || 1}
          step={0.05}
          value={currentTime}
          onChange={handleScrub}
          className="mb-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-transparent"
          aria-label="شريط تقديم الفيديو"
        />

        {/* Control Bar Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="flex h-10 items-center gap-2 rounded-lg bg-white/[0.08] px-4 text-sm font-medium text-white transition-colors hover:bg-white/[0.14] whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              <span>{isPlaying ? 'إيقاف' : 'تشغيل'}</span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-white shrink-0"
              title="إعادة من البداية"
              aria-label="إعادة من البداية"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <div className="mr-2 flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums" dir="ltr">
              <span className="font-mono text-zinc-200">{formatTimecode(currentTime)}</span>
              <span aria-hidden="true">/</span>
              <span className="font-mono">{formatTimecode(totalDuration)}</span>
            </div>
          </div>

          {/* Quiet metadata + utility toggles */}
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-zinc-400 lg:inline whitespace-nowrap">
              {project.scenes.length} مشاهد
              <span className="mx-1.5" aria-hidden="true">·</span>
              {dims.width}×{dims.height}
              {readyVoiceCount > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  صوت جاهز ({readyVoiceCount}/{project.scenes.length})
                </>
              )}
            </span>

            <button
              type="button"
              onClick={onToggleSubtitles}
              className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors shrink-0 ${
                project.showSubtitles
                  ? 'border-[#E89B3C]/40 bg-[#E89B3C]/12 text-[#F3B96A]'
                  : 'border-white/[0.08] text-zinc-400 hover:text-white'
              }`}
              title={project.showSubtitles ? 'إخفاء النصوص الفرعية' : 'إظهار النصوص الفرعية'}
              aria-label="تبديل النصوص الفرعية"
            >
              <Captions className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors shrink-0 ${
                muted
                  ? 'border-white/[0.08] text-zinc-500 hover:text-white'
                  : 'border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
              title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenExport}
              className="flex h-10 items-center gap-2 rounded-lg bg-[#E89B3C] px-4 text-sm font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>تنزيل الفيديو</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
