import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  UserProfile,
  auth,
  ensureUserProfile,
  signInWithGooglePopup,
  signOutCurrentUser,
  updateUserPreferences,
} from '../firebase';

const GUEST_KEY = 'itar_guest_mode_v1';

function loadGuestPref(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) !== 'false';
  } catch {
    return true;
  }
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  isGuest: boolean;
  continueAsGuest: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  savePreferences: (prefs: {
    defaultAspectRatio: '16:9' | '9:16';
    defaultResolution: '720p' | '1080p';
  }) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isGuest, setIsGuest] = useState<boolean>(() => loadGuestPref());

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setIsGuest(false);
        try {
          localStorage.setItem(GUEST_KEY, 'false');
        } catch {
          // noop
        }
        try {
          const loaded = await ensureUserProfile(nextUser);
          setProfile(loaded);
        } catch (err) {
          console.error('Failed to sync user profile:', err);
          setProfile({
            uid: nextUser.uid,
            displayName: nextUser.displayName || 'مستخدم إطار',
            email: nextUser.email || '',
            photoURL: nextUser.photoURL?.startsWith('https://') ? nextUser.photoURL : '',
            defaultAspectRatio: '16:9',
            defaultResolution: '720p',
          });
        }
      } else {
        setProfile(null);
        setIsGuest(true);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const continueAsGuest = useCallback(() => {
    setAuthError(null);
    setIsGuest(true);
    try {
      localStorage.setItem(GUEST_KEY, 'true');
    } catch {
      // noop
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('تم حظر نافذة تسجيل الدخول. يرجى السماح بالنوافذ المنبثقة لهذا الموقع.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('هذا النطاق غير مصرّح له في إعدادات Google Auth حالياً.');
      } else {
        setAuthError('تعذّر إتمام تسجيل الدخول بحساب Google. حاول مرة أخرى.');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signOutCurrentUser();
      setProfile(null);
      setIsGuest(true);
      try {
        localStorage.setItem(GUEST_KEY, 'true');
      } catch {
        // noop
      }
    } catch {
      setAuthError('تعذّر تسجيل الخروج. حاول مرة أخرى.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const savePreferences = useCallback(
    async (prefs: {
      defaultAspectRatio: '16:9' | '9:16';
      defaultResolution: '720p' | '1080p';
    }) => {
      if (!user) return;
      setProfile((prev) => (prev ? { ...prev, ...prefs } : prev));
      await updateUserPreferences(user.uid, prefs);
    },
    [user]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        authLoading,
        authError,
        isGuest,
        continueAsGuest,
        signInWithGoogle,
        signOutUser,
        savePreferences,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
