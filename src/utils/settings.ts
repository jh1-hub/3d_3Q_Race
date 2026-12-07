import { PlayerModelDetail } from '../game/types';

export type RaceBgmId = 'kiokuyouryou-no-uta';

export type RaceBgmSelection = 'random' | RaceBgmId;

export interface RaceBgmTrackMeta {
  id: RaceBgmId;
  title: string;
  fileName: string;
  url: string;
}

export const MENU_MIDI_URL = '/bgm/Neon_Tachyon_8-Bit_Overdrive.mid';
export const MENU_MIDI_TITLE = 'Neon_Tachyon_8-Bit_Overdrive.mid';

export const RACE_BGM_TRACKS: RaceBgmTrackMeta[] = [
  {
    id: 'kiokuyouryou-no-uta',
    title: '記憶容量と処理速度のうた',
    fileName: 'kiokuyouryou_no_uta.mp3',
    url: '/bgm/kiokuyouryou_no_uta.mp3',
  },
];

export type QuizHudLayout = 'learning' | 'race_view';

export interface GameSettings {
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  bgmVolume: number;
  sfxVolume: number;
  masterMuted: boolean;
  raceBgm: RaceBgmSelection;
  showBestGhost: boolean;
  showLastGhost: boolean;
  playerModelDetail: PlayerModelDetail;
  quizHudLayout: QuizHudLayout;
}

const SETTINGS_STORAGE_KEY = 'hyperion_gp_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  bgmEnabled: true,
  sfxEnabled: true,
  bgmVolume: 100,
  sfxVolume: 100,
  masterMuted: false,
  raceBgm: 'random',
  showBestGhost: true,
  showLastGhost: true,
  playerModelDetail: 'ultra',
  quizHudLayout: 'learning',
};

const VALID_TRACK_IDS = new Set<string>(RACE_BGM_TRACKS.map((t) => t.id));

function clampVolumePercent(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 100;
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function loadGameSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const rawRaceBgm =
      (parsed.raceBgm as string | undefined) === 'kokuyouryou-no-uta'
        ? 'kiokuyouryou-no-uta'
        : parsed.raceBgm;
    return {
      bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true,
      bgmVolume: clampVolumePercent(parsed.bgmVolume),
      sfxVolume: clampVolumePercent(parsed.sfxVolume),
      masterMuted: typeof parsed.masterMuted === 'boolean' ? parsed.masterMuted : false,
      raceBgm:
        rawRaceBgm === 'random' || (typeof rawRaceBgm === 'string' && VALID_TRACK_IDS.has(rawRaceBgm))
          ? (rawRaceBgm as RaceBgmSelection)
          : 'random',
      showBestGhost: typeof parsed.showBestGhost === 'boolean' ? parsed.showBestGhost : true,
      showLastGhost: typeof parsed.showLastGhost === 'boolean' ? parsed.showLastGhost : true,
      playerModelDetail: parsed.playerModelDetail === 'standard' ? 'standard' : 'ultra',
      quizHudLayout: parsed.quizHudLayout === 'race_view' ? 'race_view' : 'learning',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
