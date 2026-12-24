import { AspectRatio, VisualStyleId } from '../types/video';

export type TemplateCategory = 'all' | 'ads' | 'reels' | 'nature' | 'doc' | 'motion';

export interface VideoTemplateItem {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<TemplateCategory, 'all'>;
  kind: 'ai' | 'motion';
  aspectRatio: '16:9' | '9:16';
  resolution: '720p' | '1080p';
  prompt: string;
  visualGradient: string;
  accentColor: string;
  pattern: 'rings' | 'horizon' | 'grid' | 'waves' | 'diagonal' | 'orb';
  motionPreset?: {
    styleId: VisualStyleId;
    aspectRatio: AspectRatio;
    title: string;
    subtitle: string;
    scenes: {
      kicker: string;
      headline: string;
      caption: string;
      visualMotif: 'orbital' | 'waves' | 'particles' | 'horizon' | 'prism' | 'rings' | 'aurora' | 'grid' | 'pillars';
      transition: 'fade' | 'slide' | 'zoom' | 'wipe';
      cameraMotion: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'float';
      durationSec: number;
    }[];
  };
}

export const TEMPLATE_CATEGORIES: { id: TemplateCategory; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'ads', label: 'إعلانات' },
  { id: 'reels', label: 'ريلز' },
  { id: 'nature', label: 'طبيعة' },
  { id: 'doc', label: 'وثائقي' },
  { id: 'motion', label: 'موشن' },
];

export const VIDEO_TEMPLATES: VideoTemplateItem[] = [
  {
    id: 'tpl-luxury-perfume',
    title: 'إعلان عطر فاخر',
    subtitle: 'إضاءة دافئة مع قطرات ضوء وحركة كاميرا بطيئة حول الزجاجة.',
    category: 'ads',
    kind: 'ai',
    aspectRatio: '9:16',
    resolution: '1080p',
    prompt:
      'لقطة إعلانية سينمائية فاخرة لزجاجة عطر زجاجية داكنة على سطح رخام أسود، إضاءة ذهبية جانبية ناعمة، رذاذ عطر خفيف يتلألأ بالضوء في حركة بطيئة، عمق ميدان ضحل، جودة سينمائية عالية.',
    visualGradient: 'linear-gradient(145deg, #161009 0%, #2C1C0E 55%, #0D0F13 100%)',
    accentColor: '#E89B3C',
    pattern: 'orb',
  },
  {
    id: 'tpl-desert-sunrise',
    title: 'شروق الصحراء',
    subtitle: 'لقطة جوية هادئة للكثبان الرملية عند الفجر الذهبي.',
    category: 'nature',
    kind: 'ai',
    aspectRatio: '16:9',
    resolution: '720p',
    prompt:
      'تصوير جوي سينمائي بطيء فوق كثبان صحراوية ناعمة وقت الشروق، ضوء الشمس الذهبي يمتد ببطء على قمم الرمال، ظلال طويلة وهادئة، هدوء بصري كامل بأسلوب وثائقي.',
    visualGradient: 'linear-gradient(140deg, #1D1210 0%, #4A2416 55%, #16181F 100%)',
    accentColor: '#F2A65A',
    pattern: 'horizon',
  },
  {
    id: 'tpl-specialty-coffee',
    title: 'صبّ القهوة المختصة',
    subtitle: 'مشهد مقرب لبخار القهوة والماء الساخن بإيقاع مريح للريلز.',
    category: 'reels',
    kind: 'ai',
    aspectRatio: '9:16',
    resolution: '720p',
    prompt:
      'لقطة مقربة بحركة بطيئة لصب الماء الساخن على قهوة مختصة في إناء زجاجي، بخار دافئ يتصاعد في شعاع شمس صباحي، خلفية مقهى خشبية هادئة، ألوان سينمائية دافئة.',
    visualGradient: 'linear-gradient(160deg, #19130F 0%, #34231A 52%, #111317 100%)',
    accentColor: '#D98C4E',
    pattern: 'waves',
  },
  {
    id: 'tpl-future-city',
    title: 'مدينة المستقبل ليلاً',
    subtitle: 'أبراج زجاجية مضيئة ومسارات ضوئية متزنة من زاوية عالية.',
    category: 'reels',
    kind: 'ai',
    aspectRatio: '9:16',
    resolution: '1080p',
    prompt:
      'مشهد سينمائي جوي لمدينة حديثة مستدامة وقت الغسق، أبراج زجاجية وحدائق معلقة مضاءة بإضاءة كهرمانية وزرقاء هادئة، حركة انسيابية سلسة للأمام.',
    visualGradient: 'linear-gradient(145deg, #0B1219 0%, #15263A 55%, #0D1014 100%)',
    accentColor: '#56B1CF',
    pattern: 'grid',
  },
  {
    id: 'tpl-ocean-cliffs',
    title: 'أمواج الساحل الصخري',
    subtitle: 'لقطة طبيعية واسعة لاصطدام الأمواج الهادئ مع ضباب بحري.',
    category: 'nature',
    kind: 'ai',
    aspectRatio: '16:9',
    resolution: '720p',
    prompt:
      'تصوير سينمائي واسع لساحل صخري هادئ وقت الغروب، أمواج زرقاء داكنة تنكسر برفق على الصخور، ضباب بحري خفيف يعبر الإطار، حركة كاميرا جانبية ناعمة.',
    visualGradient: 'linear-gradient(145deg, #0A141C 0%, #173042 52%, #0D0F13 100%)',
    accentColor: '#69B5C9',
    pattern: 'waves',
  },
  {
    id: 'tpl-heritage-doc',
    title: 'قصة حرفة تقليدية',
    subtitle: 'أسلوب وثائقي دافئ يركز على تفاصيل اليدين والإضاءة الطبيعية.',
    category: 'doc',
    kind: 'ai',
    aspectRatio: '16:9',
    resolution: '1080p',
    prompt:
      'لقطة وثائقية سينمائية لحرفي يعمل بإتقان على قطعة فخار يدوية داخل ورشة قديمة، أشعة شمس تدخل من نافذة خشبية وتبرز ذرات الغبار في الهواء، ألوان طبيعية هادئة.',
    visualGradient: 'linear-gradient(145deg, #181410 0%, #2F241A 55%, #12100E 100%)',
    accentColor: '#C99562',
    pattern: 'rings',
  },
  {
    id: 'tpl-tech-product',
    title: 'عرض منتج تقني',
    subtitle: 'زوايا استوديو نظيفة لسماعات أو ساعة ذكية بلمعة معدنية.',
    category: 'ads',
    kind: 'ai',
    aspectRatio: '16:9',
    resolution: '1080p',
    prompt:
      'إعلان استوديو أنيق لساعة ذكية معدنية تطفو وتدور ببطء في خلفية داكنة بسيطة، انعكاسات ضوئية دقيقة على الشاشة والحواف المصقولة، إخراج تجاري احترافي.',
    visualGradient: 'linear-gradient(150deg, #0D1117 0%, #1B2432 55%, #0A0C10 100%)',
    accentColor: '#7EA8D8',
    pattern: 'diagonal',
  },
  {
    id: 'tpl-motion-launch',
    title: 'قالب إطلاق سريع (موشن)',
    subtitle: '4 مشاهد نصية جاهزة للتعديل الفوري والتصدير دون استهلاك رصيد.',
    category: 'motion',
    kind: 'motion',
    aspectRatio: '16:9',
    resolution: '720p',
    prompt: '',
    visualGradient: 'linear-gradient(140deg, #111319 0%, #251B12 58%, #0E1015 100%)',
    accentColor: '#E89B3C',
    pattern: 'rings',
    motionPreset: {
      styleId: 'cinema_noir',
      aspectRatio: '16:9',
      title: 'إطلاق المنتج الجديد',
      subtitle: 'عرض تقديمي قصير بأسلوب سينمائي',
      scenes: [
        {
          kicker: 'الافتتاحية',
          headline: 'فكرة جديدة تغيّر أسلوب العمل',
          caption: 'مصمم ببساطة ليعطيك نتائج أسرع وأكثر وضوحاً.',
          visualMotif: 'orbital',
          transition: 'fade',
          cameraMotion: 'zoom_in',
          durationSec: 4,
        },
        {
          kicker: 'الميزة الأولى',
          headline: 'كل أدواتك في مكان واحد',
          caption: 'نظّم مشاريعك وراجع كل تفصيلة دون تشتت.',
          visualMotif: 'grid',
          transition: 'slide',
          cameraMotion: 'pan_left',
          durationSec: 4,
        },
        {
          kicker: 'الميزة الثانية',
          headline: 'سرعة في التنفيذ وجودة عالية',
          caption: 'انتقل من الفكرة إلى الفيديو الجاهز في دقائق.',
          visualMotif: 'waves',
          transition: 'zoom',
          cameraMotion: 'float',
          durationSec: 4,
        },
        {
          kicker: 'ابدأ الآن',
          headline: 'جاهز للعرض والمشاركة',
          caption: 'صدّر الفيديو مباشرة إلى جهازك بجودة عالية.',
          visualMotif: 'rings',
          transition: 'wipe',
          cameraMotion: 'zoom_out',
          durationSec: 4,
        },
      ],
    },
  },
  {
    id: 'tpl-motion-reel',
    title: 'قالب ريلز عمودي (موشن)',
    subtitle: '3 مشاهد عمودية سريعة للنصائح والمحتوى القصير.',
    category: 'motion',
    kind: 'motion',
    aspectRatio: '9:16',
    resolution: '720p',
    prompt: '',
    visualGradient: 'linear-gradient(160deg, #0D141C 0%, #162839 55%, #0B0D12 100%)',
    accentColor: '#4FA8C8',
    pattern: 'diagonal',
    motionPreset: {
      styleId: 'modern_tech',
      aspectRatio: '9:16',
      title: 'نصيحة اليوم السريعة',
      subtitle: 'فيديو عمودي للريلز والقصص',
      scenes: [
        {
          kicker: '01',
          headline: 'ابدأ بـ 30 دقيقة تركيز كاملة',
          caption: 'أبعد الإشعارات وابدأ بأهم خطوة في يومك.',
          visualMotif: 'prism',
          transition: 'zoom',
          cameraMotion: 'zoom_in',
          durationSec: 4,
        },
        {
          kicker: '02',
          headline: 'قسّم المهمة إلى خطوات صغيرة',
          caption: 'الإنجاز المتواصل أسهل من الكمال المفاجئ.',
          visualMotif: 'pillars',
          transition: 'slide',
          cameraMotion: 'pan_right',
          durationSec: 4,
        },
        {
          kicker: '03',
          headline: 'احفظ النتيجة وشاركها',
          caption: 'تابع هذا الحساب للمزيد من الأفكار العملية.',
          visualMotif: 'aurora',
          transition: 'fade',
          cameraMotion: 'zoom_out',
          durationSec: 4,
        },
      ],
    },
  },
];
