import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Download, Film, Lock, Plus, UserRound, X } from 'lucide-react';
import {
  ASPECT_RATIO_CONFIG,
  AUDIO_MOOD_OPTIONS,
  AspectRatio,
  AudioMood,
  MOTIF_LABELS,
  STYLE_PRESETS,
  VideoProject,
  VideoScene,
  VisualStyleId,
} from './types/video';
import { createStarterProject } from './data/presets';
import { VideoTemplateItem } from './data/templates';
import { StudioAudioEngine } from './utils/audioEngine';
import { getTotalDuration } from './utils/canvasRenderer';
import {
  ExportProgress,
  ExportResult,
  exportProjectToVideo,
  formatTimecode,
  triggerDownload,
} from './utils/videoExporter';
import { VideoStage } from './components/VideoStage';
import { SceneEditor } from './components/SceneEditor';
import { ExportModal } from './components/ExportModal';
import { BottomNav, MainTab } from './components/BottomNav';
import {
  ChatDraft,
  ChatVideoPage,
  GeneratedVideoItem,
  VideoQuota,
} from './components/ChatVideoPage';
import { TemplatesPage } from './components/TemplatesPage';
import { UnifiedProjectsPage } from './components/UnifiedProjectsPage';
import { ProfilePage } from './components/ProfilePage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import {
  createUserVideoRecord,
  deleteUserMotionProject,
  deleteUserVideoRecord,
  finalizeUserVideoFailed,
  finalizeUserVideoSuccess,
  loadUserVideos,
  upsertUserMotionProject,
} from './firebase';
import {
  GeneratedAiAsset,
  clearAllAiAssets,
  deleteAiAssetById,
  loadAllAiAssets,
  saveAiAsset,
} from './utils/aiAssetsStorage';

const PROJECTS_STORAGE_KEY = 'itar_video_projects_v1';
const ACTIVE_PROJECT_KEY = 'itar_active_project_v1';
const VIDEOS_HISTORY_KEY = 'itar_videos_v3';
const PREFS_STORAGE_KEY = 'itar_default_prefs_v1';
const GUEST_ID_KEY = 'itar_guest_id_v1';

function getOrCreateGuestId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated = `g_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    localStorage.setItem(GUEST_ID_KEY, generated);
    return generated;
  } catch {
    return 'g_fallback_session';
  }
}

function normalizeQuota(raw: Record<string, unknown> | undefined | null): VideoQuota {
  const q = (raw?.queue ?? {}) as Record<string, unknown>;
  const dailyLimit = Number(raw?.dailyLimit) || 2;
  const usedToday = Number(raw?.usedToday) || 0;
  return {
    configured: Boolean(raw?.configured),
    provider: 'json2video',
    date: String(raw?.date || new Date().toISOString().slice(0, 10)),
    dailyLimit,
    usedToday,
    remainingToday:
      typeof raw?.remainingToday === 'number'
        ? Math.max(0, raw.remainingToday)
        : Math.max(0, dailyLimit - usedToday),
    durationSec: Number(raw?.durationSec) || 10,
    watermark: String(raw?.watermark || 'mohamed younes 2010'),
    secondsToday: Number(raw?.secondsToday) || 0,
    remainingCredits:
      typeof raw?.remainingCredits === 'number' ? raw.remainingCredits : null,
    queue: {
      active: Number(q.active) || 0,
      waiting: Number(q.waiting) || 0,
      total: Number(q.total) || 0,
      maxConcurrent: Number(q.maxConcurrent) || 1,
      queuePosition: typeof q.queuePosition === 'number' ? q.queuePosition : undefined,
      estimatedWaitSec: typeof q.estimatedWaitSec === 'number' ? q.estimatedWaitSec : undefined,
    },
  };
}

interface DefaultPrefs {
  defaultAspectRatio: '16:9' | '9:16';
  defaultResolution: '720p' | '1080p';
}

function loadSavedProjects(): VideoProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [createStarterProject()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // Fallback
  }
  return [createStarterProject()];
}

function saveProjectsSafely(projects: VideoProject[]) {
  try {
    const lightweight = projects.slice(0, 15).map((p) => ({
      ...p,
      scenes: p.scenes.map((s) => ({
        ...s,
        audioDataUrl: undefined,
        audioStatus: 'idle' as const,
        audioError: undefined,
        imageUrl:
          s.imageUrl && s.imageUrl.startsWith('data:') && s.imageUrl.length < 180_000
            ? s.imageUrl
            : undefined,
      })),
    }));
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore quota errors
  }
}

function loadAiVideos(): GeneratedVideoItem[] {
  try {
    const raw = localStorage.getItem(VIDEOS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.slice(0, 30);
  } catch {
    // noop
  }
  return [];
}

function saveAiVideos(items: GeneratedVideoItem[]) {
  try {
    localStorage.setItem(VIDEOS_HISTORY_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // noop
  }
}

function loadLocalPrefs(): DefaultPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        defaultAspectRatio: parsed?.defaultAspectRatio === '9:16' ? '9:16' : '16:9',
        defaultResolution: parsed?.defaultResolution === '1080p' ? '1080p' : '720p',
      };
    }
  } catch {
    // noop
  }
  return { defaultAspectRatio: '16:9', defaultResolution: '720p' };
}

function mergeVideos(
  primary: GeneratedVideoItem[],
  secondary: GeneratedVideoItem[]
): GeneratedVideoItem[] {
  const map = new Map<string, GeneratedVideoItem>();
  for (const item of [...primary, ...secondary]) {
    const existing = map.get(item.taskId);
    if (!existing) {
      map.set(item.taskId, item);
    } else if (existing.status === 'pending' && item.status !== 'pending') {
      map.set(item.taskId, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 30);
}

const ItarAppShell: React.FC = () => {
  const { user, profile, authReady, authLoading, signInWithGoogle, savePreferences } = useAuth();

  // Main bottom navigation tab + optional Motion Studio editor sub-view
  const [activeTab, setActiveTab] = useState<MainTab>('chat');
  const [motionEditorOpen, setMotionEditorOpen] = useState<boolean>(false);
  const [editorMode, setEditorMode] = useState<'stage' | 'scenes'>('stage');
  const [pendingDraft, setPendingDraft] = useState<ChatDraft | null>(null);
  const [downloadGateOpen, setDownloadGateOpen] = useState<boolean>(false);

  // Preferences
  const [localPrefs, setLocalPrefs] = useState<DefaultPrefs>(() => loadLocalPrefs());
  const effectivePrefs: DefaultPrefs = useMemo(
    () => ({
      defaultAspectRatio: profile?.defaultAspectRatio ?? localPrefs.defaultAspectRatio,
      defaultResolution: profile?.defaultResolution ?? localPrefs.defaultResolution,
    }),
    [profile, localPrefs]
  );

  // JSON2Video AI Videos & Quota + Gemini Text/Code/Audio Assets
  const [aiVideos, setAiVideos] = useState<GeneratedVideoItem[]>(() => loadAiVideos());
  const [aiAssets, setAiAssets] = useState<GeneratedAiAsset[]>([]);
  const [quota, setQuota] = useState<VideoQuota | null>(null);
  const [loadingQuota, setLoadingQuota] = useState<boolean>(false);
  const [submittingAi, setSubmittingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const pollTimersRef = useRef<Map<string, number>>(new Map());
  const cloudSyncedIdsRef = useRef<Set<string>>(new Set());

  // Motion Studio Projects
  const [projects, setProjects] = useState<VideoProject[]>(() => loadSavedProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem(ACTIVE_PROJECT_KEY);
      if (savedId) return savedId;
    } catch {
      // noop
    }
    return projects[0]?.id ?? createStarterProject().id;
  });

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? createStarterProject();
  }, [projects, activeProjectId]);

  const [activeSceneId, setActiveSceneId] = useState<string>(
    activeProject.scenes[0]?.id ?? ''
  );

  // Motion playback & export
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [imageCacheVersion, setImageCacheVersion] = useState<number>(0);

  const audioEngine = useMemo(() => new StudioAudioEngine(), []);
  useEffect(() => () => audioEngine.dispose(), [audioEngine]);

  useEffect(() => {
    saveAiVideos(aiVideos);
  }, [aiVideos]);

  useEffect(() => {
    let active = true;
    loadAllAiAssets()
      .then((items) => {
        if (active) setAiAssets(items);
      })
      .catch(() => {
        // noop
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveProjectsSafely(projects);
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_PROJECT_KEY, activeProject.id);
    } catch {
      // noop
    }
  }, [activeProject.id]);

  useEffect(() => {
    if (!activeProject.scenes.some((s) => s.id === activeSceneId)) {
      setActiveSceneId(activeProject.scenes[0]?.id ?? '');
    }
  }, [activeProject, activeSceneId]);

  useEffect(() => {
    activeProject.scenes.forEach((scene) => {
      if (scene.imageUrl && !imageCacheRef.current.has(scene.imageUrl)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setImageCacheVersion((v) => v + 1);
        img.src = scene.imageUrl;
        imageCacheRef.current.set(scene.imageUrl, img);
      }
    });
  }, [activeProject.scenes]);

  const buildRequestHeaders = useCallback(async (extra?: Record<string, string>) => {
    const headers: Record<string, string> = {
      'X-Guest-Id': getOrCreateGuestId(),
      ...extra,
    };
    if (user) {
      try {
        const token = await user.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // Ignore token refresh errors cleanly
      }
    }
    return headers;
  }, [user]);

  // Fetch JSON2Video status, key health, queue & per-user daily allowance (2/day)
  const fetchQuota = useCallback(async () => {
    setLoadingQuota(true);
    try {
      const headers = await buildRequestHeaders();
      const [configRes, keyRes] = await Promise.all([
        fetch('/api/video/config', { headers }),
        fetch('/api/video/check-key').catch(() => null),
      ]);
      const data = (await configRes.json()) as Record<string, unknown>;
      if (keyRes && keyRes.ok) {
        const keyData = (await keyRes.json().catch(() => ({}))) as Record<string, unknown>;
        if (typeof keyData.remainingCredits === 'number') {
          data.remainingCredits = keyData.remainingCredits;
        }
        if (typeof keyData.configured === 'boolean') {
          data.configured = keyData.configured && Boolean(keyData.keyValid ?? true);
        }
      }
      setQuota(normalizeQuota(data));
    } catch {
      setQuota((prev) => prev ?? normalizeQuota(null));
    } finally {
      setLoadingQuota(false);
    }
  }, [buildRequestHeaders]);

  useEffect(() => {
    if (authReady) {
      fetchQuota();
    }
  }, [fetchQuota, authReady]);

  // Load cloud AI videos when authenticated
  useEffect(() => {
    if (!authReady || !user) {
      cloudSyncedIdsRef.current.clear();
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const remote = await loadUserVideos(user.uid);
        if (cancelled) return;
        remote.forEach((r) => cloudSyncedIdsRef.current.add(r.taskId));
        setAiVideos((local) => mergeVideos(remote, local));
      } catch (err) {
        console.error('Failed to load cloud videos:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Poll pending AI video tasks across tabs
  useEffect(() => {
    const timers = pollTimersRef.current;
    const uid = user?.uid ?? null;

    const clearTaskTimer = (taskId: string) => {
      const t = timers.get(taskId);
      if (t) {
        window.clearTimeout(t);
        timers.delete(taskId);
      }
    };

    const pollTask = async (taskId: string) => {
      try {
        const res = await fetch(`/api/video/status/${encodeURIComponent(taskId)}`);
        const data = await res.json();

        if (data?.queue) {
          setQuota((prev) =>
            prev
              ? {
                  ...prev,
                  queue: {
                    active: Number(data.queue.active) || 0,
                    waiting: Number(data.queue.waiting) || 0,
                    total: Number(data.queue.total) || 0,
                    maxConcurrent: Number(data.queue.maxConcurrent) || 1,
                  },
                }
              : prev
          );
        }

        if (!res.ok) {
          const message = data.error || 'تعذّر التحقق من حالة الفيديو.';
          setAiVideos((prev) =>
            prev.map((item) =>
              item.taskId === taskId ? { ...item, status: 'failed', error: message } : item
            )
          );
          if (uid && cloudSyncedIdsRef.current.has(taskId)) {
            finalizeUserVideoFailed(uid, taskId, message).catch((e) =>
              console.error('Cloud video finalize failed:', e)
            );
          }
          clearTaskTimer(taskId);
          return;
        }

        if (data.status === 'queued') {
          setAiVideos((prev) =>
            prev.map((item) =>
              item.taskId === taskId
                ? {
                    ...item,
                    status: 'queued',
                    queuePosition: data.queuePosition,
                    queueTotal: data.queueTotal,
                    estimatedWaitSec: data.estimatedWaitSec,
                  }
                : item
            )
          );
          const nextTimer = window.setTimeout(() => pollTask(taskId), 3500);
          timers.set(taskId, nextTimer);
          return;
        }

        if (data.status === 'success' && data.videoUrl) {
          setAiVideos((prev) =>
            prev.map((item) =>
              item.taskId === taskId
                ? {
                    ...item,
                    status: 'success',
                    videoUrl: data.videoUrl,
                    previewImageUrl: data.previewImageUrl || item.previewImageUrl,
                    error: undefined,
                    queuePosition: undefined,
                  }
                : item
            )
          );
          if (uid && cloudSyncedIdsRef.current.has(taskId)) {
            finalizeUserVideoSuccess(uid, taskId, data.videoUrl).catch((e) =>
              console.error('Cloud video finalize success:', e)
            );
          }
          clearTaskTimer(taskId);
          fetchQuota();
          return;
        }

        if (data.status === 'failed') {
          const message = data.error || 'فشل إنشاء الفيديو.';
          setAiVideos((prev) =>
            prev.map((item) =>
              item.taskId === taskId
                ? { ...item, status: 'failed', error: message, queuePosition: undefined }
                : item
            )
          );
          if (uid && cloudSyncedIdsRef.current.has(taskId)) {
            finalizeUserVideoFailed(uid, taskId, message).catch((e) =>
              console.error('Cloud video finalize failed:', e)
            );
          }
          clearTaskTimer(taskId);
          fetchQuota();
          return;
        }

        setAiVideos((prev) =>
          prev.map((item) => {
            if (item.taskId !== taskId) return item;
            const nextPreview =
              typeof data.previewImageUrl === 'string' && data.previewImageUrl
                ? data.previewImageUrl
                : item.previewImageUrl;
            if (item.status === 'queued' || nextPreview !== item.previewImageUrl) {
              return {
                ...item,
                status: 'pending',
                previewImageUrl: nextPreview,
                queuePosition: undefined,
              };
            }
            return item;
          })
        );

        const nextTimer = window.setTimeout(() => pollTask(taskId), 4500);
        timers.set(taskId, nextTimer);
      } catch {
        const nextTimer = window.setTimeout(() => pollTask(taskId), 6000);
        timers.set(taskId, nextTimer);
      }
    };

    aiVideos.forEach((item) => {
      if ((item.status === 'pending' || item.status === 'queued') && !timers.has(item.taskId)) {
        const t = window.setTimeout(() => pollTask(item.taskId), 2500);
        timers.set(item.taskId, t);
      }
    });
  }, [aiVideos, fetchQuota, user]);

  useEffect(() => {
    const timers = pollTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // Handlers: AI Chat (JSON2Video + Queue + 10s + Watermark + 2/day limit)
  const handleGenerateAiVideo = async (payload: {
    prompt: string;
    resolution: '720p' | '1080p';
    aspectRatio: '16:9' | '9:16';
    enableVoice: boolean;
  }) => {
    setAiError(null);
    setSubmittingAi(true);
    try {
      const headers = await buildRequestHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/video/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data?.quota) {
        setQuota(normalizeQuota(data.quota as Record<string, unknown>));
      }
      if (!res.ok || !data.taskId) {
        throw new Error(data.error || 'تعذّر بدء إنشاء الفيديو.');
      }

      const newItem: GeneratedVideoItem = {
        taskId: data.taskId,
        prompt: payload.prompt,
        resolution: payload.resolution,
        aspectRatio: payload.aspectRatio,
        status: data.status === 'queued' ? 'queued' : 'pending',
        queuePosition: typeof data.queuePosition === 'number' ? data.queuePosition : undefined,
        queueTotal: typeof data.queueTotal === 'number' ? data.queueTotal : undefined,
        estimatedWaitSec:
          typeof data.estimatedWaitSec === 'number' ? data.estimatedWaitSec : undefined,
        createdAt: new Date().toISOString(),
      };

      setAiVideos((prev) => [newItem, ...prev]);

      if (user) {
        createUserVideoRecord(user.uid, {
          taskId: newItem.taskId,
          prompt: newItem.prompt,
          resolution: newItem.resolution,
          aspectRatio: newItem.aspectRatio,
        })
          .then(() => {
            cloudSyncedIdsRef.current.add(newItem.taskId);
          })
          .catch((e) => console.error('Failed saving video record to Firestore:', e));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء إرسال الطلب.';
      setAiError(message);
      throw err;
    } finally {
      setSubmittingAi(false);
    }
  };

  const handleDownloadAiVideo = async (item: GeneratedVideoItem) => {
    if (!user?.email) {
      setDownloadGateOpen(true);
      return;
    }
    setDownloadingId(item.taskId);
    setAiError(null);
    try {
      const headers = await buildRequestHeaders();
      const res = await fetch(`/api/video/download/${encodeURIComponent(item.taskId)}`, {
        headers,
      });
      if (res.status === 401) {
        setDownloadGateOpen(true);
        return;
      }
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'تعذّر تنزيل ملف الفيديو.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `itar-my2010-${item.taskId.slice(-8)}.mp4`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'فشل تنزيل الفيديو على الجهاز.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleGenerateAiAsset = async (payload: {
    mode: 'text' | 'code' | 'audio';
    prompt: string;
    voice?: string;
  }) => {
    setAiError(null);
    setSubmittingAi(true);
    try {
      const endpoint =
        payload.mode === 'code'
          ? '/api/ai/code'
          : payload.mode === 'audio'
            ? '/api/ai/audio'
            : '/api/ai/text';
      const headers = await buildRequestHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: payload.prompt, voice: payload.voice }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.id) {
        throw new Error(data?.error || 'تعذّر إكمال طلب الذكاء الاصطناعي.');
      }
      const asset: GeneratedAiAsset = {
        id: String(data.id),
        mode: payload.mode,
        prompt: String(data.prompt || payload.prompt),
        content: typeof data.content === 'string' ? data.content : undefined,
        code: typeof data.code === 'string' ? data.code : undefined,
        language: typeof data.language === 'string' ? data.language : undefined,
        voice: typeof data.voice === 'string' ? data.voice : undefined,
        mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
        audioDataUrl: typeof data.audioDataUrl === 'string' ? data.audioDataUrl : undefined,
        filename: typeof data.filename === 'string' ? data.filename : undefined,
        createdAt: String(data.createdAt || new Date().toISOString()),
      };
      setAiAssets((prev) => [asset, ...prev]);
      saveAiAsset(asset).catch(() => {
        // Ignore storage write errors
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء التوليد.';
      setAiError(message);
      throw err;
    } finally {
      setSubmittingAi(false);
    }
  };

  const handleDeleteAiAsset = (id: string) => {
    setAiAssets((prev) => prev.filter((item) => item.id !== id));
    deleteAiAssetById(id).catch(() => {
      // noop
    });
  };

  const handleClearAllAssets = () => {
    setAiAssets([]);
    clearAllAiAssets().catch(() => {
      // noop
    });
  };

  const handleDeleteAiVideo = (taskId: string) => {
    const t = pollTimersRef.current.get(taskId);
    if (t) {
      window.clearTimeout(t);
      pollTimersRef.current.delete(taskId);
    }
    setAiVideos((prev) => prev.filter((item) => item.taskId !== taskId));
    if (user && cloudSyncedIdsRef.current.has(taskId)) {
      cloudSyncedIdsRef.current.delete(taskId);
      deleteUserVideoRecord(user.uid, taskId).catch((e) =>
        console.error('Failed deleting cloud video:', e)
      );
    }
  };

  const handleClearAllVideos = () => {
    pollTimersRef.current.forEach((t) => window.clearTimeout(t));
    pollTimersRef.current.clear();
    const toDelete = [...aiVideos];
    setAiVideos([]);
    try {
      localStorage.removeItem(VIDEOS_HISTORY_KEY);
    } catch {
      // noop
    }
    if (user) {
      toDelete.forEach((v) => {
        if (cloudSyncedIdsRef.current.has(v.taskId)) {
          cloudSyncedIdsRef.current.delete(v.taskId);
          deleteUserVideoRecord(user.uid, v.taskId).catch((e) =>
            console.error('Failed deleting cloud video:', e)
          );
        }
      });
    }
  };

  const handleClearAllMotionProjects = () => {
    const existing = [...projects];
    const fresh = createStarterProject();
    setProjects([fresh]);
    setActiveProjectId(fresh.id);
    setActiveSceneId(fresh.scenes[0]?.id ?? '');
    setCurrentTime(0);
    setIsPlaying(false);
    setExportResult(null);
    try {
      localStorage.removeItem(PROJECTS_STORAGE_KEY);
      localStorage.removeItem(ACTIVE_PROJECT_KEY);
    } catch {
      // noop
    }
    if (user) {
      existing.forEach((p) => {
        deleteUserMotionProject(user.uid, p.id).catch((e) =>
          console.error('Failed deleting cloud motion project:', e)
        );
      });
    }
  };

  const handleClearChat = () => {
    handleClearAllVideos();
    handleClearAllAssets();
  };

  const handleClearAllLocalFiles = () => {
    handleClearAllVideos();
    handleClearAllAssets();
    handleClearAllMotionProjects();
  };

  const handleChangeDefaults = async (prefs: DefaultPrefs) => {
    setLocalPrefs(prefs);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // noop
    }
    if (user) {
      await savePreferences(prefs);
    }
  };

  // Handlers: Templates
  const handleUseAiTemplate = (template: VideoTemplateItem) => {
    setPendingDraft({
      prompt: template.prompt,
      aspectRatio: template.aspectRatio,
      resolution: template.resolution,
      nonce: Date.now(),
    });
    setMotionEditorOpen(false);
    setActiveTab('chat');
  };

  const handleUseMotionTemplate = (template: VideoTemplateItem) => {
    if (!template.motionPreset) return;
    const preset = template.motionPreset;
    const style = STYLE_PRESETS[preset.styleId] ?? STYLE_PRESETS.cinema_noir;
    const now = new Date().toISOString();
    const projectId = `tpl-${Date.now()}`;
    const newProject: VideoProject = {
      id: projectId,
      title: preset.title,
      subtitle: preset.subtitle,
      prompt: '',
      language: 'ar',
      aspectRatio: preset.aspectRatio,
      styleId: preset.styleId,
      audioMood: 'cinematic',
      voiceId: 'Charon',
      showSubtitles: true,
      showProgressBar: true,
      palette: {
        bgStart: style.bgStart,
        bgEnd: style.bgEnd,
        accent: style.accent,
        secondary: style.secondary,
        textPrimary: style.textPrimary,
        textMuted: style.textMuted,
      },
      createdAt: now,
      updatedAt: now,
      scenes: preset.scenes.map((s, idx) => ({
        id: `scene-${Date.now()}-${idx}`,
        index: idx,
        durationSec: s.durationSec,
        kicker: s.kicker,
        headline: s.headline,
        caption: s.caption,
        narration: '',
        visualMotif: s.visualMotif,
        transition: s.transition,
        cameraMotion: s.cameraMotion,
        audioStatus: 'idle',
      })),
    };
    setProjects((prev) => [newProject, ...prev]);
    setActiveProjectId(newProject.id);
    setActiveSceneId(newProject.scenes[0]?.id ?? '');
    setCurrentTime(0);
    setIsPlaying(false);
    setExportResult(null);
    setEditorMode('stage');
    setMotionEditorOpen(true);

    if (user) {
      upsertUserMotionProject(user.uid, {
        id: newProject.id,
        title: newProject.title,
        subtitle: newProject.subtitle,
        aspectRatio: newProject.aspectRatio,
        styleId: newProject.styleId,
        audioMood: newProject.audioMood,
        sceneCount: newProject.scenes.length,
        totalDurationSec: getTotalDuration(newProject),
      }).catch((e) => console.error('Cloud motion project sync failed:', e));
    }
  };

  // Motion Studio CRUD
  const activeScene = useMemo(() => {
    return activeProject.scenes.find((s) => s.id === activeSceneId) ?? activeProject.scenes[0];
  }, [activeProject.scenes, activeSceneId]);

  const updateProject = useCallback(
    (projectId: string, updater: (p: VideoProject) => VideoProject) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...updater(p), updatedAt: new Date().toISOString() } : p
        )
      );
    },
    []
  );

  const updateActiveProject = useCallback(
    (updater: (p: VideoProject) => VideoProject) => {
      updateProject(activeProject.id, updater);
    },
    [activeProject.id, updateProject]
  );

  const updateScene = useCallback(
    (sceneId: string, patch: Partial<VideoScene>) => {
      updateActiveProject((p) => ({
        ...p,
        scenes: p.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
      }));
    },
    [updateActiveProject]
  );

  const handleStyleChange = (styleId: VisualStyleId) => {
    const style = STYLE_PRESETS[styleId];
    updateActiveProject((p) => ({
      ...p,
      styleId,
      palette: {
        bgStart: style.bgStart,
        bgEnd: style.bgEnd,
        accent: style.accent,
        secondary: style.secondary,
        textPrimary: style.textPrimary,
        textMuted: style.textMuted,
      },
    }));
  };

  const handleSelectScene = useCallback(
    (sceneId: string, seekToStart = false) => {
      setActiveSceneId(sceneId);
      if (seekToStart) {
        let acc = 0;
        for (const s of activeProject.scenes) {
          if (s.id === sceneId) {
            setCurrentTime(acc + 0.8);
            break;
          }
          acc += Math.max(1, s.durationSec);
        }
      }
    },
    [activeProject.scenes]
  );

  const handleAddScene = () => {
    const idx = activeProject.scenes.length;
    const newScene: VideoScene = {
      id: `scene-${Date.now()}`,
      index: idx,
      durationSec: 5,
      kicker: `المشهد ${idx + 1}`,
      headline: 'عنوان المشهد الجديد',
      caption: 'اكتب النص التوضيحي أو ارفع صورة خلفية خاصة بهذا المشهد.',
      narration: '',
      visualMotif: 'aurora',
      transition: 'fade',
      cameraMotion: 'zoom_in',
      audioStatus: 'idle',
    };
    updateActiveProject((p) => ({ ...p, scenes: [...p.scenes, newScene] }));
    setActiveSceneId(newScene.id);
  };

  const handleDeleteScene = (sceneId: string) => {
    if (activeProject.scenes.length <= 1) return;
    updateActiveProject((p) => ({
      ...p,
      scenes: p.scenes.filter((s) => s.id !== sceneId).map((s, i) => ({ ...s, index: i })),
    }));
  };

  const handleDuplicateScene = (scene: VideoScene) => {
    const copy: VideoScene = { ...scene, id: `scene-${Date.now()}` };
    updateActiveProject((p) => {
      const idx = p.scenes.findIndex((s) => s.id === scene.id);
      const next = [...p.scenes];
      next.splice(idx + 1, 0, copy);
      return { ...p, scenes: next.map((s, i) => ({ ...s, index: i })) };
    });
    setActiveSceneId(copy.id);
  };

  const handleMoveScene = (sceneId: string, dir: -1 | 1) => {
    updateActiveProject((p) => {
      const idx = p.scenes.findIndex((s) => s.id === sceneId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= p.scenes.length) return p;
      const next = [...p.scenes];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...p, scenes: next.map((s, i) => ({ ...s, index: i })) };
    });
  };

  const handleUploadSceneImage = (sceneId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        const img = new Image();
        img.onload = () => {
          imageCacheRef.current.set(dataUrl, img);
          setImageCacheVersion((v) => v + 1);
          updateScene(sceneId, { imageUrl: dataUrl });
        };
        img.src = dataUrl;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateMotionProject = () => {
    const starter = createStarterProject();
    starter.id = `proj-${Date.now()}`;
    starter.title = 'مشروع فيديو جديد';
    starter.createdAt = new Date().toISOString();
    starter.updatedAt = new Date().toISOString();
    setProjects((prev) => [starter, ...prev]);
    setActiveProjectId(starter.id);
    setActiveSceneId(starter.scenes[0].id);
    setCurrentTime(0);
    setExportResult(null);
    setEditorMode('stage');
    setMotionEditorOpen(true);

    if (user) {
      upsertUserMotionProject(user.uid, {
        id: starter.id,
        title: starter.title,
        subtitle: starter.subtitle,
        aspectRatio: starter.aspectRatio,
        styleId: starter.styleId,
        audioMood: starter.audioMood,
        sceneCount: starter.scenes.length,
        totalDurationSec: getTotalDuration(starter),
      }).catch((e) => console.error('Cloud motion project sync failed:', e));
    }
  };

  const handleDeleteMotionProject = (id: string) => {
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (remaining.length === 0) {
        const fresh = createStarterProject();
        setActiveProjectId(fresh.id);
        return [fresh];
      }
      if (id === activeProjectId) {
        setActiveProjectId(remaining[0].id);
      }
      return remaining;
    });
    if (user) {
      deleteUserMotionProject(user.uid, id).catch((e) =>
        console.error('Failed deleting cloud motion project:', e)
      );
    }
  };

  const handleOpenExport = () => {
    setIsPlaying(false);
    setExportError(null);
    setExportOpen(true);
  };

  const handleStartExport = async (includeAudio: boolean) => {
    setExportError(null);
    setExportResult(null);
    setIsExporting(true);
    setExportProgress({
      percent: 0,
      currentSec: 0,
      totalSec: getTotalDuration(activeProject),
      sceneIndex: 0,
      sceneCount: activeProject.scenes.length,
    });
    const controller = new AbortController();
    exportAbortRef.current = controller;
    try {
      const result = await exportProjectToVideo({
        project: activeProject,
        imageCache: imageCacheRef.current,
        audioEngine,
        includeAudio,
        onProgress: (p) => setExportProgress(p),
        signal: controller.signal,
      });
      setExportResult(result);
      if (user) {
        upsertUserMotionProject(user.uid, {
          id: activeProject.id,
          title: activeProject.title,
          subtitle: activeProject.subtitle,
          aspectRatio: activeProject.aspectRatio,
          styleId: activeProject.styleId,
          audioMood: activeProject.audioMood,
          sceneCount: activeProject.scenes.length,
          totalDurationSec: getTotalDuration(activeProject),
        }).catch((e) => console.error('Cloud motion project sync failed:', e));
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setExportError(
          err instanceof Error ? err.message : 'تعذّر تصدير الفيديو. يرجى المحاولة مرة أخرى.'
        );
      }
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  };

  const totalDuration = useMemo(() => getTotalDuration(activeProject), [activeProject]);

  return (
    <div className="flex min-h-screen flex-col bg-[#090B0E] text-[#F3F4F6]">
      {/* Sleek compact top header (h-14) respecting mobile sticky height budget */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090B0E]/92 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {motionEditorOpen ? (
            <>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setMotionEditorOpen(false);
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09]"
                >
                  <ArrowRight className="h-4 w-4" />
                  <span>رجوع</span>
                </button>
                <div className="flex items-center rounded-xl bg-[#12161D] p-0.5">
                  <button
                    type="button"
                    onClick={() => setEditorMode('stage')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      editorMode === 'stage' ? 'bg-white/[0.12] text-white' : 'text-zinc-400'
                    }`}
                  >
                    المعاينة
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('scenes')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      editorMode === 'scenes' ? 'bg-white/[0.12] text-white' : 'text-zinc-400'
                    }`}
                  >
                    المشاهد
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenExport}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-[#E89B3C] px-3.5 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تنزيل</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
              >
                إطار
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMotionEditorOpen(true)}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap"
                >
                  <Film className="h-3.5 w-3.5 text-[#E89B3C]" />
                  <span>الموشن</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  aria-label="الصفحة الشخصية"
                  className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border transition-colors ${
                    activeTab === 'profile'
                      ? 'border-[#E89B3C] bg-[#E89B3C]/15 text-[#E89B3C]'
                      : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09]'
                  }`}
                >
                  {profile?.photoURL ? (
                    <img
                      src={profile.photoURL}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserRound className="h-4 w-4" />
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Views */}
      <main className="flex flex-1 flex-col">
        {motionEditorOpen ? (
          editorMode === 'scenes' ? (
            <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 pb-20 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">
                    مشاهد {activeProject.title}
                  </h1>
                  <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                    {activeProject.scenes.length} مشاهد · {formatTimecode(totalDuration)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddScene}
                  className="flex h-10 items-center gap-2 rounded-xl bg-[#E89B3C] px-4 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة مشهد</span>
                </button>
              </div>

              <div className="flex flex-col gap-5">
                {activeProject.scenes.map((scene) => (
                  <SceneEditor
                    key={scene.id}
                    scene={scene}
                    totalScenes={activeProject.scenes.length}
                    onUpdate={(patch) => updateScene(scene.id, patch)}
                    onDelete={() => handleDeleteScene(scene.id)}
                    onDuplicate={() => handleDuplicateScene(scene)}
                    onMove={(dir) => handleMoveScene(scene.id, dir)}
                    onUploadImage={(file) => handleUploadSceneImage(scene.id, file)}
                    onRemoveImage={() => updateScene(scene.id, { imageUrl: undefined })}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 pb-20 sm:px-6">
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <aside className="flex flex-col gap-5 rounded-2xl border border-white/[0.08] bg-[#12161D] p-5 lg:col-span-4 xl:col-span-3">
                  <h1 className="font-display text-lg font-bold text-white">إعدادات الموشن</h1>

                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-zinc-300">مقاس الفيديو</span>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#090B0E] p-1">
                      {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ratio) => {
                        const active = activeProject.aspectRatio === ratio;
                        return (
                          <button
                            key={ratio}
                            type="button"
                            onClick={() => updateActiveProject((p) => ({ ...p, aspectRatio: ratio }))}
                            className={`rounded-lg py-2 text-center transition-colors ${
                              active ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <div className="font-mono text-xs font-medium tabular-nums" dir="ltr">
                              {ratio}
                            </div>
                            <div className="mt-0.5 text-[10px] text-zinc-400">
                              {ASPECT_RATIO_CONFIG[ratio].sublabel.split(' ')[0]}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-zinc-300">الأسلوب البصري</span>
                    <div className="grid grid-cols-1 gap-1.5">
                      {Object.values(STYLE_PRESETS).map((st) => {
                        const selected = activeProject.styleId === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => handleStyleChange(st.id)}
                            className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-right transition-colors ${
                              selected
                                ? 'border-[#E89B3C]/60 bg-[#E89B3C]/10 text-white'
                                : 'border-white/[0.07] bg-[#090B0E] text-zinc-300 hover:border-white/[0.16]'
                            }`}
                          >
                            <span
                              className="h-6 w-8 shrink-0 rounded border border-white/10"
                              style={{
                                background: `linear-gradient(135deg, ${st.bgStart}, ${st.bgEnd} 60%, ${st.accent})`,
                              }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 text-xs font-medium">{st.label}</span>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#E89B3C]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex flex-col gap-1.5 border-t border-white/[0.07] pt-4">
                    <span className="text-xs font-medium text-zinc-400">الموسيقى الخلفية</span>
                    <select
                      value={activeProject.audioMood}
                      onChange={(e) =>
                        updateActiveProject((p) => ({
                          ...p,
                          audioMood: e.target.value as AudioMood,
                        }))
                      }
                      className="h-10 rounded-xl border border-white/[0.09] bg-[#090B0E] px-2.5 text-sm text-white focus:border-[#E89B3C] focus:outline-none"
                    >
                      {AUDIO_MOOD_OPTIONS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={handleOpenExport}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E89B3C] px-4 text-sm font-semibold text-[#111317] transition-colors hover:bg-[#F0AC54]"
                  >
                    <Download className="h-4 w-4" />
                    <span>تصدير وتنزيل الفيديو</span>
                  </button>
                </aside>

                <section className="flex min-w-0 flex-col gap-5 lg:col-span-8 xl:col-span-9">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <input
                      type="text"
                      value={activeProject.title}
                      onChange={(e) =>
                        updateActiveProject((p) => ({ ...p, title: e.target.value }))
                      }
                      aria-label="عنوان المشروع"
                      className="min-w-0 flex-1 bg-transparent font-display text-2xl font-bold text-white focus:border-b focus:border-[#E89B3C] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums shrink-0">
                      <span>{STYLE_PRESETS[activeProject.styleId]?.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeProject.scenes.length} مشاهد</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-zinc-300">{formatTimecode(totalDuration)}</span>
                    </div>
                  </div>

                  <VideoStage
                    project={activeProject}
                    imageCache={imageCacheRef.current}
                    imageCacheVersion={imageCacheVersion}
                    audioEngine={audioEngine}
                    currentTime={currentTime}
                    onTimeChange={setCurrentTime}
                    isPlaying={isPlaying}
                    onPlayingChange={setIsPlaying}
                    activeSceneId={activeScene?.id ?? null}
                    onSelectScene={setActiveSceneId}
                    muted={muted}
                    onToggleMute={() => setMuted((m) => !m)}
                    onToggleSubtitles={() =>
                      updateActiveProject((p) => ({ ...p, showSubtitles: !p.showSubtitles }))
                    }
                    onOpenExport={handleOpenExport}
                  />

                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-sm font-bold text-zinc-200">تسلسل المشاهد</h2>
                      <button
                        type="button"
                        onClick={handleAddScene}
                        className="flex items-center gap-1.5 text-xs font-medium text-[#E89B3C] hover:text-[#F3B96A]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>إضافة مشهد</span>
                      </button>
                    </div>

                    <div className="flex gap-3 overflow-x-auto pb-2">
                      {activeProject.scenes.map((scene) => {
                        const selected = scene.id === activeScene?.id;
                        return (
                          <button
                            key={scene.id}
                            type="button"
                            onClick={() => handleSelectScene(scene.id, true)}
                            className={`flex w-48 shrink-0 flex-col overflow-hidden rounded-xl border text-right transition-colors ${
                              selected
                                ? 'border-[#E89B3C] bg-[#181C23]'
                                : 'border-white/[0.08] bg-[#12161D] hover:border-white/[0.2]'
                            }`}
                          >
                            <div
                              className="relative flex h-20 w-full items-center justify-center overflow-hidden px-3"
                              style={{
                                background: scene.imageUrl
                                  ? `linear-gradient(to top, rgba(0,0,0,0.7), rgba(0,0,0,0.3)), url(${scene.imageUrl}) center/cover`
                                  : `linear-gradient(135deg, ${activeProject.palette.bgStart}, ${activeProject.palette.bgEnd})`,
                              }}
                            >
                              <p
                                className="line-clamp-2 text-center font-display text-xs font-bold leading-snug"
                                style={{
                                  color: scene.imageUrl ? '#FFFFFF' : activeProject.palette.textPrimary,
                                }}
                              >
                                {scene.headline}
                              </p>
                              <span className="absolute top-1.5 left-2 font-mono text-[10px] text-white/60 tabular-nums">
                                {String(scene.index + 1).padStart(2, '0')}
                              </span>
                            </div>
                            <div className="flex items-center justify-between px-3 py-2 text-[11px] text-zinc-400 tabular-nums">
                              <span className="truncate">{MOTIF_LABELS[scene.visualMotif]}</span>
                              <span className="shrink-0">{scene.durationSec}ث</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activeScene && (
                    <SceneEditor
                      scene={activeScene}
                      totalScenes={activeProject.scenes.length}
                      onUpdate={(patch) => updateScene(activeScene.id, patch)}
                      onDelete={() => handleDeleteScene(activeScene.id)}
                      onDuplicate={() => handleDuplicateScene(activeScene)}
                      onMove={(dir) => handleMoveScene(activeScene.id, dir)}
                      onUploadImage={(file) => handleUploadSceneImage(activeScene.id, file)}
                      onRemoveImage={() => updateScene(activeScene.id, { imageUrl: undefined })}
                    />
                  )}
                </section>
              </div>
            </div>
          )
        ) : activeTab === 'chat' ? (
          <ChatVideoPage
            videos={aiVideos}
            assets={aiAssets}
            quota={quota}
            loadingQuota={loadingQuota}
            onRefreshQuota={fetchQuota}
            onGenerateVideo={handleGenerateAiVideo}
            onGenerateAsset={handleGenerateAiAsset}
            onDeleteVideo={handleDeleteAiVideo}
            onDeleteAsset={handleDeleteAiAsset}
            onClearChat={handleClearChat}
            onDownload={handleDownloadAiVideo}
            downloadingId={downloadingId}
            submitting={submittingAi}
            errorMsg={aiError}
            onClearError={() => setAiError(null)}
            defaultAspectRatio={effectivePrefs.defaultAspectRatio}
            defaultResolution={effectivePrefs.defaultResolution}
            pendingDraft={pendingDraft}
            onDraftConsumed={() => setPendingDraft(null)}
            isSignedIn={Boolean(user?.email)}
          />
        ) : activeTab === 'projects' ? (
          <UnifiedProjectsPage
            aiVideos={aiVideos}
            aiAssets={aiAssets}
            motionProjects={projects}
            activeMotionProjectId={activeProject.id}
            isSignedIn={Boolean(user)}
            onDownloadAiVideo={handleDownloadAiVideo}
            downloadingId={downloadingId}
            onDeleteAiVideo={handleDeleteAiVideo}
            onClearAllVideos={handleClearAllVideos}
            onDeleteAiAsset={handleDeleteAiAsset}
            onClearAllAssets={handleClearAllAssets}
            onReusePromptInChat={(item) => {
              setPendingDraft({
                prompt: item.prompt,
                aspectRatio: item.aspectRatio,
                resolution: item.resolution,
                mode: 'video',
                nonce: Date.now(),
              });
              setActiveTab('chat');
            }}
            onOpenMotionProject={(id) => {
              const target = projects.find((p) => p.id === id);
              if (target) {
                setActiveProjectId(target.id);
                setActiveSceneId(target.scenes[0]?.id ?? '');
                setCurrentTime(0);
                setIsPlaying(false);
                setExportResult(null);
                setEditorMode('stage');
                setMotionEditorOpen(true);
              }
            }}
            onDeleteMotionProject={handleDeleteMotionProject}
            onClearAllMotionProjects={handleClearAllMotionProjects}
            onCreateMotionProject={handleCreateMotionProject}
            onGoToChat={() => setActiveTab('chat')}
          />
        ) : activeTab === 'templates' ? (
          <TemplatesPage
            onUseAiTemplate={handleUseAiTemplate}
            onUseMotionTemplate={handleUseMotionTemplate}
          />
        ) : (
          <ProfilePage
            quota={quota}
            loadingQuota={loadingQuota}
            onRefreshQuota={fetchQuota}
            defaultAspectRatio={effectivePrefs.defaultAspectRatio}
            defaultResolution={effectivePrefs.defaultResolution}
            onChangeDefaults={handleChangeDefaults}
            onOpenMotionStudio={() => {
              setEditorMode('stage');
              setMotionEditorOpen(true);
            }}
            aiVideosCount={aiVideos.length}
            aiAssetsCount={aiAssets.length}
            motionProjectsCount={projects.length}
            onClearAllLocalFiles={handleClearAllLocalFiles}
          />
        )}
      </main>

      {!motionEditorOpen && (
        <BottomNav
          activeTab={activeTab}
          onChange={setActiveTab}
          projectsCount={aiVideos.length + aiAssets.length + projects.length}
        />
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={activeProject}
        isExporting={isExporting}
        progress={exportProgress}
        result={exportResult}
        error={exportError}
        isSignedIn={Boolean(user?.email)}
        onStartExport={handleStartExport}
        onCancelExport={() => exportAbortRef.current?.abort()}
        onDownloadResult={() => {
          if (!user?.email) {
            setDownloadGateOpen(true);
            return;
          }
          if (exportResult) triggerDownload(exportResult.blob, exportResult.filename);
        }}
      />

      {/* Email/Google Sign-In required to download modal */}
      {downloadGateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setDownloadGateOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#12161D] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setDownloadGateOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E89B3C]/15 text-[#E89B3C]">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-white">
              سجّل الدخول بالبريد لتنزيل الفيديو
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              يمكنك التصفح وإنشاء الفيديوهات كضيف، ولكن تنزيل الملف على جهازك يتطلب تسجيل الدخول ببريدك الإلكتروني (عبر Google).
            </p>
            <button
              type="button"
              disabled={authLoading}
              onClick={async () => {
                await signInWithGoogle();
                setDownloadGateOpen(false);
              }}
              className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#111317] transition-colors hover:bg-zinc-100 disabled:opacity-60"
            >
              <span>تسجيل الدخول بحساب Google / البريد</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ItarAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
