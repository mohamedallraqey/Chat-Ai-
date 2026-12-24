import { ASPECT_RATIO_CONFIG, VideoProject } from '../types/video';
import { StudioAudioEngine } from './audioEngine';
import { findSceneAtTime, getTotalDuration, renderProjectFrame } from './canvasRenderer';

export interface ExportResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  filename: string;
  sizeBytes: number;
}

export interface ExportProgress {
  percent: number;
  currentSec: number;
  totalSec: number;
  sceneIndex: number;
  sceneCount: number;
}

function pickSupportedMimeType(): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates: { mimeType: string; extension: 'mp4' | 'webm' }[] = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

function sanitizeFilename(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return cleaned || 'itar-video';
}

export function isVideoExportSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype
  );
}

export async function exportProjectToVideo(options: {
  project: VideoProject;
  imageCache: Map<string, HTMLImageElement>;
  audioEngine: StudioAudioEngine;
  includeAudio: boolean;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { project, imageCache, audioEngine, includeAudio, onProgress, signal } = options;

  if (!isVideoExportSupported()) {
    throw new Error('متصفحك الحالي لا يدعم تصدير الفيديو المباشر. جرب Chrome أو Edge أو Safari الحديث.');
  }

  const dims = ASPECT_RATIO_CONFIG[project.aspectRatio];
  const offscreen = document.createElement('canvas');
  offscreen.width = dims.width;
  offscreen.height = dims.height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('تعذّر تهيئة مساحة الرسم لتصدير الفيديو.');
  }

  // Ensure fonts are loaded before recording starts so Arabic glyphs look crisp
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  // Pre-decode voiceover audio buffers so playback starts without stutter
  if (includeAudio) {
    audioEngine.ensureContext();
    await audioEngine.preloadProjectAudio(project);
  }

  const { mimeType, extension } = pickSupportedMimeType();
  const canvasStream = offscreen.captureStream(30);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  if (includeAudio) {
    const audioStream = audioEngine.getExportStream();
    combinedTracks.push(...audioStream.getAudioTracks());
  }

  const mixedStream = new MediaStream(combinedTracks);
  const recorder = new MediaRecorder(mixedStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const totalSec = getTotalDuration(project);

  // Draw initial frame immediately before starting recorder
  renderProjectFrame(ctx, { project, timeSec: 0, imageCache });

  return new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let lastSceneId: string | null = null;
    let finished = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      audioEngine.stopAll();
      audioEngine.disconnectExportStream();
      canvasStream.getTracks().forEach((t) => t.stop());
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // noop
        }
      }
      cleanup();
      reject(new DOMException('تم إلغاء التصدير.', 'AbortError'));
    };

    signal.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', onAbort);
      cleanup();
      reject(new Error('حدث خطأ أثناء تسجيل ملف الفيديو.'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', onAbort);
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size === 0) {
        reject(new Error('تم إنتاج ملف فيديو فارغ. يرجى المحاولة مرة أخرى.'));
        return;
      }
      resolve({
        blob,
        mimeType,
        extension,
        filename: `${sanitizeFilename(project.title)}.${extension}`,
        sizeBytes: blob.size,
      });
    };

    // Start recording & ambient soundtrack
    recorder.start(250);
    if (includeAudio && project.audioMood !== 'none') {
      audioEngine.startAmbient(project.audioMood, 0.16);
    }

    const startTime = performance.now();

    const tick = (now: number) => {
      if (finished || signal.aborted) return;

      const elapsedSec = (now - startTime) / 1000;
      const clampedSec = Math.min(totalSec, elapsedSec);
      renderProjectFrame(ctx, { project, timeSec: clampedSec, imageCache });

      const { scene, index } = findSceneAtTime(project, clampedSec);
      if (includeAudio && scene.id !== lastSceneId) {
        lastSceneId = scene.id;
        audioEngine.playSceneVoice(scene.id, scene.audioDataUrl, 0);
      }

      onProgress({
        percent: Math.min(99, Math.round((clampedSec / totalSec) * 100)),
        currentSec: clampedSec,
        totalSec,
        sceneIndex: index,
        sceneCount: project.scenes.length,
      });

      if (elapsedSec >= totalSec) {
        // Hold final frame slightly for clean ending before stopping recorder
        setTimeout(() => {
          if (!finished && recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 180);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} ك.ب`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}
