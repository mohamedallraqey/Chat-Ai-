import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { AspectRatio, AudioMood, VisualStyleId } from './types/video';

const app = initializeApp(firebaseConfig);

export const db = initializeFirestore(
  app,
  { experimentalAutoDetectLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    // Default-deny rule rejects test/connection with permission-denied when connected.
    // Only warn on real network unavailability without triggering alarming error overlays.
    if (code === 'unavailable') {
      console.warn('Firestore backend temporarily unavailable; continuing in local/offline mode.');
    }
  }
}

testConnection();

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  defaultAspectRatio: '16:9' | '9:16';
  defaultResolution: '720p' | '1080p';
  createdAt?: string;
  updatedAt?: string;
}

export interface CloudVideoRecord {
  taskId: string;
  ownerId: string;
  prompt: string;
  resolution: '720p' | '1080p';
  aspectRatio: '16:9' | '9:16';
  status: 'pending' | 'success' | 'failed';
  videoUrl?: string;
  error?: string;
  createdAt: string;
}

export interface CloudMotionSummary {
  id: string;
  ownerId: string;
  title: string;
  subtitle: string;
  aspectRatio: AspectRatio;
  styleId: VisualStyleId;
  audioMood: AudioMood;
  sceneCount: number;
  totalDurationSec: number;
  createdAt: string;
  updatedAt: string;
}

function sanitizeHttpsUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  return url.startsWith('https://') ? url.slice(0, 1024) : '';
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutCurrentUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeDisplayName = (user.displayName || user.email?.split('@')[0] || 'مستخدم إطار').slice(0, 120);
  const safePhoto = sanitizeHttpsUrl(user.photoURL);
  const safeEmail = (user.email || '').slice(0, 254);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhoto,
        defaultAspectRatio: '16:9',
        defaultResolution: '720p',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid: user.uid,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhoto,
        defaultAspectRatio: '16:9',
        defaultResolution: '720p',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const data = snap.data();
    const profile: UserProfile = {
      uid: user.uid,
      displayName: typeof data.displayName === 'string' ? data.displayName : safeDisplayName,
      email: typeof data.email === 'string' ? data.email : safeEmail,
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : safePhoto,
      defaultAspectRatio: data.defaultAspectRatio === '9:16' ? '9:16' : '16:9',
      defaultResolution: data.defaultResolution === '1080p' ? '1080p' : '720p',
      createdAt: timestampToIso(data.createdAt),
      updatedAt: timestampToIso(data.updatedAt),
    };

    if (profile.displayName !== safeDisplayName || profile.photoURL !== safePhoto) {
      await updateDoc(ref, {
        displayName: safeDisplayName,
        photoURL: safePhoto,
        updatedAt: serverTimestamp(),
      });
      profile.displayName = safeDisplayName;
      profile.photoURL = safePhoto;
    }

    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  prefs: { defaultAspectRatio: '16:9' | '9:16'; defaultResolution: '720p' | '1080p' }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      defaultAspectRatio: prefs.defaultAspectRatio,
      defaultResolution: prefs.defaultResolution,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserVideos(uid: string): Promise<CloudVideoRecord[]> {
  const path = `users/${uid}/videos`;
  try {
    const q = query(
      collection(db, 'users', uid, 'videos'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        taskId: String(data.taskId || d.id),
        ownerId: String(data.ownerId || uid),
        prompt: String(data.prompt || ''),
        resolution: data.resolution === '1080p' ? '1080p' : '720p',
        aspectRatio: data.aspectRatio === '9:16' ? '9:16' : '16:9',
        status:
          data.status === 'success' || data.status === 'failed' ? data.status : 'pending',
        videoUrl: typeof data.videoUrl === 'string' && data.videoUrl ? data.videoUrl : undefined,
        error: typeof data.error === 'string' && data.error ? data.error : undefined,
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserVideoRecord(
  uid: string,
  record: {
    taskId: string;
    prompt: string;
    resolution: '720p' | '1080p';
    aspectRatio: '16:9' | '9:16';
  }
): Promise<void> {
  const path = `users/${uid}/videos/${record.taskId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'videos', record.taskId), {
      taskId: record.taskId,
      ownerId: uid,
      prompt: record.prompt.slice(0, 2000),
      resolution: record.resolution,
      aspectRatio: record.aspectRatio,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function finalizeUserVideoSuccess(
  uid: string,
  taskId: string,
  videoUrl: string
): Promise<void> {
  const safeUrl = sanitizeHttpsUrl(videoUrl);
  if (!safeUrl) return;
  const path = `users/${uid}/videos/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'videos', taskId), {
      status: 'success',
      videoUrl: safeUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finalizeUserVideoFailed(
  uid: string,
  taskId: string,
  errorMessage: string
): Promise<void> {
  const path = `users/${uid}/videos/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'videos', taskId), {
      status: 'failed',
      error: (errorMessage || 'تعذّر إكمال التوليد').slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserVideoRecord(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/videos/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'videos', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserMotionProjects(uid: string): Promise<CloudMotionSummary[]> {
  const path = `users/${uid}/motionProjects`;
  try {
    const q = query(
      collection(db, 'users', uid, 'motionProjects'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        ownerId: String(data.ownerId || uid),
        title: String(data.title || 'مشروع'),
        subtitle: String(data.subtitle || ''),
        aspectRatio:
          data.aspectRatio === '9:16' || data.aspectRatio === '1:1' ? data.aspectRatio : '16:9',
        styleId: (data.styleId as VisualStyleId) || 'cinema_noir',
        audioMood: (data.audioMood as AudioMood) || 'cinematic',
        sceneCount: Number(data.sceneCount) || 1,
        totalDurationSec: Number(data.totalDurationSec) || 5,
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertUserMotionProject(
  uid: string,
  summary: Omit<CloudMotionSummary, 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safeId = summary.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `users/${uid}/motionProjects/${safeId}`;
  const ref = doc(db, 'users', uid, 'motionProjects', safeId);
  try {
    const snap = await getDoc(ref);
    const cleanPayload = {
      title: (summary.title || 'مشروع بدون عنوان').slice(0, 160),
      subtitle: (summary.subtitle || '').slice(0, 300),
      aspectRatio: summary.aspectRatio,
      styleId: summary.styleId,
      audioMood: summary.audioMood,
      sceneCount: Math.max(1, Math.min(40, Math.round(summary.sceneCount))),
      totalDurationSec: Math.max(1, Math.min(600, Number(summary.totalDurationSec) || 5)),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserMotionProject(uid: string, projectId: string): Promise<void> {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `users/${uid}/motionProjects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'motionProjects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
