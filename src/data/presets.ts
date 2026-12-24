import { STYLE_PRESETS, VideoProject } from '../types/video';

export const PROMPT_IDEAS: { label: string; prompt: string }[] = [
  {
    label: 'رحلة القهوة المختصة',
    prompt: 'فيديو وثائقي قصير يحكي رحلة حبة القهوة من المزارع الجبلية حتى فنجان الصباح الدافئ بأسلوب هادئ وملهم.',
  },
  {
    label: 'مستقبل المدن الذكية',
    prompt: 'مقطع تعريفي عصري عن كيف تحوّل الطاقة النظيفة والذكاء الاصطناعي مدننا إلى مساحات أكثر هدوءاً واستدامة.',
  },
  {
    label: 'قواعد التركيز العميق',
    prompt: 'ثلاث خطوات عملية لاستعادة التركيز اليومي والتخلص من التشتت الرقمي بأسلوب سريع ومناسب للريلز.',
  },
  {
    label: 'إطلاق منتج إبداعي',
    prompt: 'إعلان تشويقي أنيق لتطبيق يساعد المصممين وصناع المحتوى على تنظيم أفكارهم وتحويلها إلى مشاريع جاهزة.',
  },
];

export function createStarterProject(): VideoProject {
  const style = STYLE_PRESETS.cinema_noir;
  const now = new Date().toISOString();

  return {
    id: 'starter-coffee-story',
    title: 'رحلة الضوء والقهوة',
    subtitle: 'قصة قصيرة عن الإتقان والهدوء الصباحي',
    prompt: PROMPT_IDEAS[0].prompt,
    language: 'ar',
    aspectRatio: '16:9',
    styleId: 'cinema_noir',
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
    scenes: [
      {
        id: 'starter-scene-1',
        index: 0,
        durationSec: 5,
        kicker: 'الفصل الأول',
        headline: 'كل فكرة عظيمة تبدأ بلحظة هدوء',
        caption: 'قبل صخب اليوم، تولد التفاصيل الصغيرة التي تصنع الفارق الحقيقي.',
        narration: 'كل فكرة عظيمة تبدأ بلحظة هدوء، قبل أن يبدأ صخب اليوم.',
        visualMotif: 'horizon',
        transition: 'fade',
        cameraMotion: 'zoom_in',
        audioStatus: 'idle',
      },
      {
        id: 'starter-scene-2',
        index: 1,
        durationSec: 5,
        kicker: 'التحول',
        headline: 'من الفكرة البسيطة إلى مشهد حي',
        caption: 'رتّب قصتك في مشاهد متسلسلة تجمع الإيقاع البصري والصوت الدافئ.',
        narration: 'من فكرة بسيطة، يمكنك بناء مشاهد متسلسلة تجمع الصورة والصوت.',
        visualMotif: 'orbital',
        transition: 'slide',
        cameraMotion: 'pan_left',
        audioStatus: 'idle',
      },
      {
        id: 'starter-scene-3',
        index: 2,
        durationSec: 5,
        kicker: 'التفاصيل',
        headline: 'صوت واضح وحركة متزنة',
        caption: 'عدّل كل عنوان، وأضف صورك الخاصة، واختر الموسيقى المناسبة لرسالتك.',
        narration: 'أضف صورك الخاصة وعدّل النصوص، لتخرج رسالتك بأفضل إيقاع.',
        visualMotif: 'waves',
        transition: 'zoom',
        cameraMotion: 'float',
        audioStatus: 'idle',
      },
      {
        id: 'starter-scene-4',
        index: 3,
        durationSec: 5,
        kicker: 'الختام',
        headline: 'جاهز للتحميل والمشاركة الآن',
        caption: 'صدّر الفيديو مباشرة إلى جهازك بجودة عالية دون انتظار.',
        narration: 'والآن، الفيديو جاهز للتحميل والمشاركة مباشرة على جهازك.',
        visualMotif: 'rings',
        transition: 'wipe',
        cameraMotion: 'zoom_out',
        audioStatus: 'idle',
      },
    ],
  };
}
