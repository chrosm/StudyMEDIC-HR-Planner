export type ChatSoundPreset =
  | 'chime'
  | 'bell'
  | 'pulse'
  | 'marimba'
  | 'radar'
  | 'chord';

export type ChatAlertMode = 'repeat_until_reply' | 'single';

export interface ChatSoundSettings {
  enabled: boolean;
  preset: ChatSoundPreset;
  volume: number;
  alertMode: ChatAlertMode;
  repeatIntervalMs: number;
}

export const CHAT_SOUND_PRESETS: {
  id: ChatSoundPreset;
  label: string;
  description: string;
}[] = [
  { id: 'chime', label: 'Studio Chime', description: 'Warm two-note chime' },
  { id: 'bell', label: 'Reception Bell', description: 'Crisp metallic desk bell' },
  { id: 'pulse', label: 'Urgent Ping', description: 'Three-note ascending alert' },
  { id: 'marimba', label: 'Soft Marimba', description: 'Gentle wooden double-tap' },
  { id: 'radar', label: 'Sonar Ring', description: 'Steady repeating alert tone' },
  { id: 'chord', label: 'Bright Chord', description: 'Uplifting major flourish' },
];

const SOUND_SETTINGS_KEY = 'studymedic_hr_chat_sound_settings_v1';
const LEGACY_SOUND_PREF_KEY = 'studymedic_hr_chat_sound';

const DEFAULT_SETTINGS: ChatSoundSettings = {
  enabled: true,
  preset: 'chime',
  volume: 0.75,
  alertMode: 'repeat_until_reply',
  repeatIntervalMs: 3500,
};

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function getChatSoundSettings(): ChatSoundSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SOUND_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChatSoundSettings>;
      const validPreset = CHAT_SOUND_PRESETS.some((p) => p.id === parsed.preset)
        ? (parsed.preset as ChatSoundPreset)
        : DEFAULT_SETTINGS.preset;
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_SETTINGS.enabled,
        preset: validPreset,
        volume:
          typeof parsed.volume === 'number' && parsed.volume >= 0.1 && parsed.volume <= 1
            ? parsed.volume
            : DEFAULT_SETTINGS.volume,
        alertMode:
          parsed.alertMode === 'single' || parsed.alertMode === 'repeat_until_reply'
            ? parsed.alertMode
            : DEFAULT_SETTINGS.alertMode,
        repeatIntervalMs:
          typeof parsed.repeatIntervalMs === 'number' &&
          parsed.repeatIntervalMs >= 2000 &&
          parsed.repeatIntervalMs <= 15000
            ? parsed.repeatIntervalMs
            : DEFAULT_SETTINGS.repeatIntervalMs,
      };
    }
    const legacy = window.localStorage.getItem(LEGACY_SOUND_PREF_KEY);
    return {
      ...DEFAULT_SETTINGS,
      enabled: legacy === null ? true : legacy === 'true',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveChatSoundSettings(next: ChatSoundSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(next));
    window.localStorage.setItem(LEGACY_SOUND_PREF_KEY, String(next.enabled));
  } catch {
    // Ignore storage quota errors
  }
}

export function getChatSoundEnabled(): boolean {
  return getChatSoundSettings().enabled;
}

export function setChatSoundEnabled(enabled: boolean): void {
  const current = getChatSoundSettings();
  saveChatSoundSettings({ ...current, enabled });
}

export async function unlockChatAudio(): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Browser requires direct user gesture
    }
  }
}

export async function playChatChime(options?: {
  preset?: ChatSoundPreset;
  volume?: number;
  force?: boolean;
}): Promise<void> {
  const settings = getChatSoundSettings();
  if (!options?.force && !settings.enabled) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }

  const preset = options?.preset ?? settings.preset;
  const vol = Math.min(1, Math.max(0.1, options?.volume ?? settings.volume));
  const now = ctx.currentTime;

  const playTone = (
    freq: number,
    startOffset: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = 'sine',
    endFreq?: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
    }

    const scaledPeak = Math.max(0.001, peakGain * vol);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(scaledPeak, now + startOffset + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.025);
  };

  switch (preset) {
    case 'bell':
      playTone(1046.5, 0, 0.42, 0.16, 'sine');
      playTone(2093.0, 0, 0.28, 0.06, 'triangle');
      playTone(1567.98, 0.14, 0.45, 0.14, 'sine');
      break;

    case 'pulse':
      playTone(523.25, 0, 0.11, 0.15, 'triangle');
      playTone(659.25, 0.11, 0.11, 0.16, 'triangle');
      playTone(783.99, 0.22, 0.22, 0.18, 'sine');
      break;

    case 'marimba':
      playTone(440.0, 0, 0.13, 0.18, 'triangle', 432);
      playTone(587.33, 0.11, 0.16, 0.2, 'triangle', 580);
      break;

    case 'radar':
      playTone(740.0, 0, 0.16, 0.16, 'sine');
      playTone(740.0, 0.22, 0.22, 0.16, 'sine');
      break;

    case 'chord':
      playTone(523.25, 0, 0.34, 0.11, 'sine');
      playTone(659.25, 0.05, 0.34, 0.11, 'sine');
      playTone(783.99, 0.1, 0.36, 0.11, 'sine');
      playTone(987.77, 0.15, 0.4, 0.1, 'sine');
      break;

    case 'chime':
    default:
      playTone(587.33, 0, 0.16, 0.15, 'sine');
      playTone(880.0, 0.09, 0.26, 0.17, 'sine');
      break;
  }
}
