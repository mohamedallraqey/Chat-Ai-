import React, { useState } from 'react';
import {
  Check,
  Film,
  Layers,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { VideoQuota } from './ChatVideoPage';

interface ProfilePageProps {
  quota: VideoQuota | null;
  loadingQuota: boolean;
  onRefreshQuota: () => void;
  defaultAspectRatio: '16:9' | '9:16';
  defaultResolution: '720p' | '1080p';
  onChangeDefaults: (prefs: {
    defaultAspectRatio: '16:9' | '9:16';
    defaultResolution: '720p' | '1080p';
  }) => Promise<void>;
  onOpenMotionStudio: () => void;
  aiVideosCount: number;
  aiAssetsCount: number;
  motionProjectsCount: number;
  onClearAllLocalFiles: () => void;
}

const GoogleGlyph: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
    />
    <path
      fill="#34A853"
      d="M3.5 7.4l3.2 2.3C7.5 7.8 9.6 6.4 12 6.4c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 8.2 2.4 4.9 4.5 3.5 7.4z"
      opacity="0.2"
    />
    <path
      fill="#FBBC05"
      d="M12 21.6c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.4c1.5 3.3 4.8 5.6 8.8 5.6z"
      opacity="0.2"
    />
    <path
      fill="#4285F4"
      d="M21.6 12.2c0-.7-.1-1.3-.2-2H12v3.9h5.4c-.3 1.2-1 2.2-2 2.9l3 2.5c1.8-1.7 3.2-4.1 3.2-7.3z"
    />
  </svg>
);

export const ProfilePage: React.FC<ProfilePageProps> = ({
  quota,
  loadingQuota,
  onRefreshQuota,
  defaultAspectRatio,
  defaultResolution,
  onChangeDefaults,
  onOpenMotionStudio,
  aiVideosCount,
  aiAssetsCount,
  motionProjectsCount,
  onClearAllLocalFiles,
}) => {
  const {
    user,
    profile,
    authReady,
    authLoading,
    authError,
    isGuest,
    continueAsGuest,
    signInWithGoogle,
    signOutUser,
  } = useAuth();
  const [imgFailed, setImgFailed] = useState(false);
  const [guestConfirmed, setGuestConfirmed] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipedDone, setWipedDone] = useState(false);

  const handlePrefChange = async (
    nextAspect: '16:9' | '9:16',
    nextRes: '720p' | '1080p'
  ) => {
    setSavingPrefs(true);
    setPrefsSaved(false);
    try {
      await onChangeDefaults({
        defaultAspectRatio: nextAspect,
        defaultResolution: nextRes,
      });
      setPrefsSaved(true);
      window.setTimeout(() => setPrefsSaved(false), 1800);
    } catch {
      // handled silently / logged
    } finally {
      setSavingPrefs(false);
    }
  };

  const displayName = profile?.displayName || user?.displayName || 'مستخدم إطار';
  const email = profile?.email || user?.email || '';
  const photoURL = !imgFailed ? profile?.photoURL || user?.photoURL || '' : '';
  const initials = (displayName.trim()[0] || 'م').toUpperCase();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 pt-6 pb-28 sm:px-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">الصفحة الشخصية</h1>
        <p className="mt-1 text-sm text-zinc-400">
          إدارة حساب Google الخاص بك، الرصيد اليومي، وتفضيلات توليد الفيديو.
        </p>
      </div>

      {/* Account Card */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#12161D] p-6">
        {!authReady ? (
          <div className="flex items-center gap-3 text-sm text-zinc-400">
            <Loader2 className="h-5 w-5 animate-spin text-[#E89B3C]" />
            <span>جارٍ التحقق من حالة الحساب…</span>
          </div>
        ) : user ? (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-white/15 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#E89B3C]/40 bg-[#E89B3C]/15 font-display text-2xl font-bold text-[#E89B3C]">
                  {initials}
                </div>
              )}

              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-bold text-white">{displayName}</h2>
                <p className="mt-0.5 truncate font-mono text-xs text-zinc-400" dir="ltr">
                  {email}
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>متصل عبر Google</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={signOutUser}
              disabled={authLoading}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-zinc-200 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-200 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/[0.12] bg-[#090B0E] text-zinc-300">
                <UserRound className="h-6 w-6" />
              </div>
              <div className="max-w-md">
                <h2 className="font-display text-xl font-bold text-white">
                  {isGuest ? 'أنت تتصفح كضيف' : 'سجّل الدخول بحساب Google'}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                  {isGuest
                    ? 'يمكنك استخدام الدردشة والقوالب وحفظ مشاريعك محلياً على هذا الجهاز، أو ربط حساب Google للمزامنة.'
                    : 'اختر الدخول كضيف للحفظ المحلي على جهازك أو سجّل بحساب Google للمزامنة.'}
                </p>
                {guestConfirmed && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                    <span>تم تفعيل وضع الضيف — يمكنك البدء فوراً</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:shrink-0">
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={authLoading}
                className="flex h-11 items-center justify-center gap-3 rounded-xl bg-white px-5 text-sm font-semibold text-[#111317] transition-colors hover:bg-zinc-100 disabled:opacity-60 whitespace-nowrap"
              >
                {authLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleGlyph />}
                <span>تسجيل الدخول بجوجل</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  continueAsGuest();
                  setGuestConfirmed(true);
                  window.setTimeout(() => setGuestConfirmed(false), 2500);
                }}
                className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.04] px-5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap"
              >
                <UserRound className="h-4 w-4 text-[#E89B3C]" />
                <span>الدخول كضيف</span>
              </button>
            </div>
          </div>
        )}

        {authError && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-200">
            {authError}
          </div>
        )}
      </section>

      {/* Stats & JSON2Video Status */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#12161D] p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-white">حالة المفتاح والرصيد اليومي</h2>
          <button
            type="button"
            onClick={onRefreshQuota}
            disabled={loadingQuota}
            aria-label="فحص المفتاح وتحديث الرصيد"
            className="flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-xs text-zinc-200 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingQuota ? 'animate-spin' : ''}`} />
            <span>فحص المفتاح</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.06] bg-[#090B0E] p-4">
            <div
              className={`font-display text-lg font-bold ${
                quota?.configured ? 'text-emerald-400' : 'text-[#E89B3C]'
              }`}
            >
              {quota === null ? '—' : quota.configured ? 'شغّال' : 'غير مُضاف'}
            </div>
            <div className="mt-1 text-xs text-zinc-400">
              {quota?.remainingCredits !== null && quota?.remainingCredits !== undefined
                ? `رصيد API: ${quota.remainingCredits}`
                : 'مفتاح JSON2Video'}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-[#090B0E] p-4">
            <div className="font-mono text-2xl font-semibold text-[#E89B3C] tabular-nums">
              {quota?.remainingToday ?? 2} / {quota?.dailyLimit ?? 2}
            </div>
            <div className="mt-1 text-xs text-zinc-400">المتاح لك اليوم</div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-[#090B0E] p-4">
            <div className="font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
              {quota?.durationSec ?? 10}ث
            </div>
            <div className="mt-1 text-xs text-zinc-400">مدة كل فيديو</div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-[#090B0E] p-4">
            <div className="font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
              {quota?.queue?.total ?? 0}
            </div>
            <div className="mt-1 text-xs text-zinc-400">قائمة الازدحام</div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 tabular-nums">
          <span>
            العلامة المائية: <strong className="font-mono text-zinc-300">mohamed younes 2010</strong>
          </span>
          <span>
            ملفاتك: {aiVideosCount} فيديو · {aiAssetsCount} ملف · {motionProjectsCount} موشن
          </span>
        </div>
      </section>

      {/* Default Generation Preferences */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#12161D] p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-white">الإعدادات الافتراضية</h2>
          {(savingPrefs || prefsSaved) && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              {savingPrefs ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>{savingPrefs ? 'جارٍ الحفظ…' : 'تم الحفظ'}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-zinc-400">المقاس الافتراضي</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#090B0E] p-1">
              {(['16:9', '9:16'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handlePrefChange(r, defaultResolution)}
                  dir="ltr"
                  className={`h-10 rounded-lg font-mono text-xs font-semibold tabular-nums transition-colors ${
                    defaultAspectRatio === r
                      ? 'bg-white/[0.14] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-zinc-400">الدقة الافتراضية</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#090B0E] p-1">
              {(['720p', '1080p'] as const).map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => handlePrefChange(defaultAspectRatio, res)}
                  dir="ltr"
                  className={`h-10 rounded-lg font-mono text-xs font-semibold tabular-nums transition-colors ${
                    defaultResolution === res
                      ? 'bg-white/[0.14] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Motion Studio Shortcut */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#12161D] p-6 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E89B3C]/12 text-[#E89B3C]">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">محرر الموشن المحلي</h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              صمّم فيديوهات نصية وبصرية مع موسيقى وصدّرها مباشرة إلى جهازك بدون استهلاك نقاط.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenMotionStudio}
          className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] whitespace-nowrap"
        >
          <Film className="h-4 w-4 text-[#E89B3C]" />
          <span>فتح المحرر</span>
        </button>
      </section>

      {/* Clear all local files card */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#12161D] p-6 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500/12 text-red-300">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">مسح الملفات والسجل</h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              احذف جميع الفيديوهات والنصوص والأكواد والأصوات ومشاريع الموشن المحفوظة من التطبيق.
            </p>
            {wipedDone && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                <span>تم مسح جميع الملفات بنجاح</span>
              </p>
            )}
          </div>
        </div>

        {confirmWipe ? (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClearAllLocalFiles();
                setConfirmWipe(false);
                setWipedDone(true);
                window.setTimeout(() => setWipedDone(false), 2500);
              }}
              className="flex h-10 items-center gap-2 rounded-xl bg-red-500/90 px-4 text-xs font-semibold text-white transition-colors hover:bg-red-500"
            >
              تأكيد المسح النهائي
            </button>
            <button
              type="button"
              onClick={() => setConfirmWipe(false)}
              className="flex h-10 items-center rounded-xl border border-white/[0.12] px-3 text-xs text-zinc-300 hover:bg-white/[0.06]"
            >
              إلغاء
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/20 whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" />
            <span>مسح كل الملفات</span>
          </button>
        )}
      </section>
    </div>
  );
};
