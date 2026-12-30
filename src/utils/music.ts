import type {
  AudioSettings,
  EqPresetName,
  ResolutionItem,
  ResolutionType,
  ThemeId,
  Track,
  TrackSource,
} from '../types/obsidian';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_LABELS = [
  '32Hz',
  '64Hz',
  '125Hz',
  '250Hz',
  '500Hz',
  '1kHz',
  '2kHz',
  '4kHz',
  '8kHz',
  '16kHz',
] as const;

export const EQ_PRESETS: Record<Exclude<EqPresetName, 'Custom'>, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [6, 5, 4, 2, 0, -1, 0, 1, 2, 2],
  Vocal: [-2, -2, -1, 1, 3, 4, 4, 2, 1, 0],
  'Late Night': [3, 2, 1, 0, -1, -2, -1, 0, 1, 2],
  'Treble Boost': [-1, -1, 0, 0, 1, 2, 3, 5, 6, 6],
};

export const SPEED_PRESETS: Array<{ label: string; rate: number; preservesPitch?: boolean; reverb?: number }> = [
  { label: '0.75x', rate: 0.75 },
  { label: '0.85x Slowed', rate: 0.85, preservesPitch: false, reverb: 0.28 },
  { label: '1.0x', rate: 1.0, preservesPitch: true, reverb: 0 },
  { label: '1.25x', rate: 1.25 },
  { label: '1.5x Sped Up', rate: 1.5, preservesPitch: false, reverb: 0 },
];

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  eqPreset: 'Flat',
  eqEnabled: true,
  playbackRate: 1,
  preservesPitch: true,
  reverbMix: 0,
  volume: 0.8,
};

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  ringPreview: string;
  swatchHex: string;
}

export const OBSIDIAN_THEMES: ThemeOption[] = [
  {
    id: 'obsidian-silver',
    name: 'Obsidian Silver',
    description: 'Default pure monochrome liquid glass with brushed silver glow rings.',
    ringPreview: 'rgba(255, 255, 255, 0.78)',
    swatchHex: '#F5F5F7',
  },
  {
    id: 'titanium-ice',
    name: 'Titanium Ice',
    description: 'Cool anodized aluminum accents with frosted mineral edge rings.',
    ringPreview: 'rgba(186, 212, 236, 0.78)',
    swatchHex: '#BAD4EC',
  },
  {
    id: 'graphite-amber',
    name: 'Graphite Amber',
    description: 'Warm tungsten studio ring over deep matte obsidian glass.',
    ringPreview: 'rgba(228, 198, 152, 0.78)',
    swatchHex: '#E4C698',
  },
  {
    id: 'slate-emerald',
    name: 'Slate Sage',
    description: 'Muted mineral sage halo inspired by analog mastering meters.',
    ringPreview: 'rgba(162, 214, 192, 0.78)',
    swatchHex: '#A2D6C0',
  },
  {
    id: 'ash-rose',
    name: 'Ash Quartz',
    description: 'Subtle smoked quartz accent ring with low-glare neutral chrome.',
    ringPreview: 'rgba(218, 182, 188, 0.78)',
    swatchHex: '#DAB6BC',
  },
];

export interface StarterResolution {
  id: string;
  type: ResolutionType;
  label: string;
  targetValue: number;
  unit: string;
}

export const STARTER_RESOLUTIONS: StarterResolution[] = [
  { id: 'res-hours-50', type: 'minutes', label: 'Listen for 50 hours', targetValue: 3000, unit: 'min' },
  { id: 'res-follow-10', type: 'follows', label: 'Follow 10 new artists', targetValue: 10, unit: 'artists' },
  { id: 'res-genres-5', type: 'genres', label: 'Discover 5 genres', targetValue: 5, unit: 'genres' },
  { id: 'res-playlists-3', type: 'playlists', label: 'Build 3 playlists', targetValue: 3, unit: 'playlists' },
];

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(Math.floor(count));
}

export function getTimeGreeting(date: Date = new Date(), displayName?: string): string {
  const hour = date.getHours();
  const base =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const trimmed = (displayName ?? '').trim();
  const firstName = trimmed ? trimmed.split(/\s+/)[0] : '';
  return firstName ? `${base}, ${firstName}` : base;
}

export function sanitizeIdSegment(value: string): string {
  const cleaned = String(value ?? '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return cleaned || 'unknown';
}

export function getTrackKey(source: TrackSource, trackId: string): string {
  return `${sanitizeIdSegment(source)}_${sanitizeIdSegment(trackId)}`.slice(0, 120);
}

export function getArtistKey(source: TrackSource, artistId: string): string {
  return `${sanitizeIdSegment(source)}_${sanitizeIdSegment(artistId)}`.slice(0, 120);
}

export function clampEqGain(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-12, Math.min(12, Math.round(value * 10) / 10));
}

export function normalizeEqBands(input: unknown): number[] {
  if (!Array.isArray(input) || input.length !== 10) {
    return [...EQ_PRESETS.Flat];
  }
  return input.map((val) => clampEqGain(Number(val)));
}

export function clampPlaybackRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.max(0.5, Math.min(2.0, Math.round(rate * 20) / 20));
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

export function detectEqPreset(bands: number[]): EqPresetName {
  const entries = Object.entries(EQ_PRESETS) as Array<[Exclude<EqPresetName, 'Custom'>, number[]]>;
  for (const [presetName, values] of entries) {
    if (values.every((v, idx) => Math.abs(v - (bands[idx] ?? 0)) < 0.01)) {
      return presetName;
    }
  }
  return 'Custom';
}

export function safeExternalUrl(url: string | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function computeResolutionValue(
  resolution: ResolutionItem,
  stats: {
    totalMinutesListened: number;
    followsCount: number;
    genresCount: number;
    playlistsCount: number;
  }
): { currentValue: number; completed: boolean; pct: number } {
  let currentValue = resolution.currentValue;
  switch (resolution.type) {
    case 'minutes':
      currentValue = Math.max(currentValue, Math.floor(stats.totalMinutesListened));
      break;
    case 'follows':
      currentValue = stats.followsCount;
      break;
    case 'genres':
      currentValue = stats.genresCount;
      break;
    case 'playlists':
      currentValue = stats.playlistsCount;
      break;
    case 'custom':
    default:
      currentValue = resolution.currentValue;
      break;
  }
  const target = Math.max(1, resolution.targetValue);
  const completed = currentValue >= target;
  const pct = Math.min(100, Math.round((currentValue / target) * 100));
  return { currentValue, completed, pct };
}

export function formatResolutionMetric(resolution: ResolutionItem, currentValue: number): string {
  if (resolution.type === 'minutes') {
    const currentHours = (currentValue / 60).toFixed(currentValue >= 60 ? 1 : 2);
    const targetHours = Math.round(resolution.targetValue / 60);
    return `${currentHours} / ${targetHours} hrs`;
  }
  return `${currentValue} / ${resolution.targetValue}`;
}

export function dedupeTracks(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  const result: Track[] = [];
  for (const track of tracks) {
    const key = getTrackKey(track.source, track.id);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(track);
  }
  return result;
}
