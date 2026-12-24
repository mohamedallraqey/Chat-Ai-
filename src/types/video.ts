export type AspectRatio = '16:9' | '9:16' | '1:1';

export type VisualStyleId =
  | 'cinema_noir'
  | 'warm_doc'
  | 'modern_tech'
  | 'editorial_minimal'
  | 'desert_amber';

export type VisualMotif =
  | 'orbital'
  | 'waves'
  | 'particles'
  | 'horizon'
  | 'prism'
  | 'rings'
  | 'aurora'
  | 'grid'
  | 'pillars';

export type TransitionType = 'fade' | 'slide' | 'zoom' | 'wipe';

export type CameraMotion = 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'float';

export type VoiceId = 'Kore' | 'Charon' | 'Puck' | 'Fenrir' | 'Zephyr';

export type AudioMood = 'cinematic' | 'calm' | 'uplifting' | 'minimal' | 'none';

export interface StylePalette {
  id: VisualStyleId;
  label: string;
  description: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  secondary: string;
  textPrimary: string;
  textMuted: string;
  grain: number;
}

export interface VideoScene {
  id: string;
  index: number;
  durationSec: number;
  kicker: string;
  headline: string;
  caption: string;
  narration: string;
  visualMotif: VisualMotif;
  transition: TransitionType;
  cameraMotion: CameraMotion;
  accentColor?: string;
  /** Optional user-uploaded image (data URL or object URL) for background */
  imageUrl?: string;
  /** Generated voiceover WAV data URL (ephemeral in memory, not persisted to localStorage) */
  audioDataUrl?: string;
  /** Measured audio duration in seconds if voiceover is loaded */
  audioDurationSec?: number;
  /** Status for individual scene audio generation */
  audioStatus?: 'idle' | 'loading' | 'ready' | 'error';
  audioError?: string;
}

export interface VideoProject {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  language: 'ar' | 'en';
  aspectRatio: AspectRatio;
  styleId: VisualStyleId;
  audioMood: AudioMood;
  voiceId: VoiceId;
  showSubtitles: boolean;
  showProgressBar: boolean;
  palette: {
    bgStart: string;
    bgEnd: string;
    accent: string;
    secondary: string;
    textPrimary: string;
    textMuted: string;
  };
  scenes: VideoScene[];
  createdAt: string;
  updatedAt: string;
}

export const STYLE_PRESETS: Record<VisualStyleId, StylePalette> = {
  cinema_noir: {
    id: 'cinema_noir',
    label: 'سينمائي ليلي',
    description: 'تباين عميق مع إضاءة ذهبية دافئة',
    bgStart: '#0D1016',
    bgEnd: '#191D26',
    accent: '#E89B3C',
    secondary: '#6B82A8',
    textPrimary: '#F7F8FA',
    textMuted: '#B4BCC9',
    grain: 0.05,
  },
  warm_doc: {
    id: 'warm_doc',
    label: 'وثائقي دافئ',
    description: 'أجواء أرضية هادئة ومظهر تحريري رصين',
    bgStart: '#171310',
    bgEnd: '#2A211A',
    accent: '#D9824C',
    secondary: '#B89B72',
    textPrimary: '#FAF4ED',
    textMuted: '#CEBFAE',
    grain: 0.06,
  },
  modern_tech: {
    id: 'modern_tech',
    label: 'تقني معاصر',
    description: 'خطوط هندسية دقيقة وتدرج كحلي متزن',
    bgStart: '#0B1219',
    bgEnd: '#132230',
    accent: '#4FA8C8',
    secondary: '#7C93B0',
    textPrimary: '#F1F6FA',
    textMuted: '#A8BCCF',
    grain: 0.03,
  },
  editorial_minimal: {
    id: 'editorial_minimal',
    label: 'تحريري هادئ',
    description: 'خلفية فاتحة نظيفة مع طباعة قوية واضحة',
    bgStart: '#F2EFEA',
    bgEnd: '#E5DFD6',
    accent: '#C2592B',
    secondary: '#4A5568',
    textPrimary: '#1A1816',
    textMuted: '#5C544B',
    grain: 0.025,
  },
  desert_amber: {
    id: 'desert_amber',
    label: 'غروب صحراوي',
    description: 'ألوان الغروب البرونزية مع حركة ناعمة',
    bgStart: '#1D1210',
    bgEnd: '#3A1F18',
    accent: '#F0A44D',
    secondary: '#C96F53',
    textPrimary: '#FDF4EC',
    textMuted: '#D6B8A6',
    grain: 0.045,
  },
};

export const ASPECT_RATIO_CONFIG: Record<
  AspectRatio,
  { label: string; sublabel: string; width: number; height: number; cssClass: string }
> = {
  '16:9': {
    label: 'أفقي 16:9',
    sublabel: 'يوتيوب وعروض',
    width: 1280,
    height: 720,
    cssClass: 'aspect-video',
  },
  '9:16': {
    label: 'عمودي 9:16',
    sublabel: 'ريلز وتيك توك',
    width: 720,
    height: 1280,
    cssClass: 'aspect-[9/16]',
  },
  '1:1': {
    label: 'مربع 1:1',
    sublabel: 'إنستغرام ومنشورات',
    width: 1080,
    height: 1080,
    cssClass: 'aspect-square',
  },
};

export const MOTIF_LABELS: Record<VisualMotif, string> = {
  orbital: 'مدارات ضوئية',
  waves: 'أمواج صوتية',
  particles: 'جزيئات متحركة',
  horizon: 'أفق سينمائي',
  prism: 'أشكال هندسية',
  rings: 'حلقات متحدة',
  aurora: 'أضواء متدرجة',
  grid: 'شبكة منظورية',
  pillars: 'أعمدة إيقاعية',
};

export const TRANSITION_LABELS: Record<TransitionType, string> = {
  fade: 'تلاشي ناعم',
  slide: 'انزلاق جانبي',
  zoom: 'تكبير تدريجي',
  wipe: 'مسح سينمائي',
};

export const CAMERA_LABELS: Record<CameraMotion, string> = {
  zoom_in: 'تقريب بطيء',
  zoom_out: 'تبعيد بطيء',
  pan_left: 'تحريك لليسار',
  pan_right: 'تحريك لليمين',
  float: 'انسياب هادئ',
};

export const VOICE_OPTIONS: { id: VoiceId; label: string; tone: string }[] = [
  { id: 'Kore', label: 'كوري', tone: 'دافئ وواضح' },
  { id: 'Charon', label: 'كارون', tone: 'عميق ووثائقي' },
  { id: 'Puck', label: 'باك', tone: 'حيوي وحماسي' },
  { id: 'Fenrir', label: 'فنرير', tone: 'رصين ومهني' },
  { id: 'Zephyr', label: 'زفير', tone: 'هادئ وناعم' },
];

export const AUDIO_MOOD_OPTIONS: { id: AudioMood; label: string }[] = [
  { id: 'cinematic', label: 'سينمائية عميقة' },
  { id: 'calm', label: 'هادئة ومريحة' },
  { id: 'uplifting', label: 'ملهمة ونشيطة' },
  { id: 'minimal', label: 'خلفية خافتة' },
  { id: 'none', label: 'بدون موسيقى' },
];
