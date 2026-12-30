export type TrackSource = 'audius' | 'jamendo' | 'youtube';

export type LyricsMode = 'synced' | 'plain' | 'off';

export type ThemeId =
  | 'obsidian-silver'
  | 'titanium-ice'
  | 'graphite-amber'
  | 'slate-emerald'
  | 'ash-rose';

export type NavPage =
  | 'home'
  | 'search'
  | 'liked'
  | 'recents'
  | 'rooms'
  | 'themes'
  | 'resolutions'
  | 'settings'
  | 'playlist'
  | 'artist';

export type ActiveDrawer = 'none' | 'lyrics' | 'eq' | 'speed' | 'queue';

export type DiscoveryFilter = 'all' | 'music' | 'trending' | 'following';

export type LibraryFilter = 'all' | 'playlists' | 'albums' | 'artists';

export type EqPresetName =
  | 'Flat'
  | 'Bass Boost'
  | 'Vocal'
  | 'Late Night'
  | 'Treble Boost'
  | 'Custom';

export interface Track {
  id: string;
  source: TrackSource;
  title: string;
  artistId: string;
  artistName: string;
  artistAvatar: string;
  albumName: string;
  coverUrl: string;
  duration: number;
  genre: string;
  bpm: number | null;
  releaseDate: string;
  attributionUrl?: string;
}

export interface Artist {
  id: string;
  source: TrackSource;
  name: string;
  handle: string;
  avatarUrl: string;
  coverUrl: string;
  followerCount: number;
  trackCount: number;
  bio: string;
  verified?: boolean;
}

export interface UserProfile {
  displayName: string;
  email: string;
  photoURL: string;
  theme: ThemeId;
  lyricsMode: LyricsMode;
  browserNotifications: boolean;
  hasSeenNyAnim: boolean;
  totalMinutesListened: number;
  discoveredGenres: string[];
  createdAt: unknown;
}

export interface AudioSettings {
  eqBands: number[];
  eqPreset: EqPresetName;
  eqEnabled: boolean;
  playbackRate: number;
  preservesPitch: boolean;
  reverbMix: number;
  volume: number;
  updatedAt?: unknown;
}

export interface PlaylistTrackItem {
  id: string;
  source: TrackSource;
  title: string;
  artistId: string;
  artistName: string;
  artistAvatar: string;
  albumName: string;
  coverUrl: string;
  duration: number;
  genre: string;
  bpm: number | null;
  releaseDate: string;
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  tracks: PlaylistTrackItem[];
  createdAt: unknown;
  updatedAt: unknown;
}

export interface LibraryTrack {
  key: string;
  source: TrackSource;
  trackId: string;
  title: string;
  artistId: string;
  artistName: string;
  artistAvatar?: string;
  albumName?: string;
  coverUrl: string;
  duration: number;
  bpm: number | null;
  genre: string;
  releaseDate?: string;
  liked: boolean;
  playCount: number;
  lastPlayedAt: unknown;
}

export interface FollowRecord {
  key: string;
  source: TrackSource;
  artistId: string;
  artistName: string;
  artistAvatar: string;
  lastSeenTrackId: string;
  notifyEnabled: boolean;
  followedAt: unknown;
}

export interface NotificationItem {
  id: string;
  type?: 'drop' | 'room_invite';
  source: TrackSource;
  artistId: string;
  artistName: string;
  trackId: string;
  trackTitle: string;
  coverUrl: string;
  read: boolean;
  createdAt: unknown;
  roomId?: string;
  roomName?: string;
  inviterUid?: string;
  inviterName?: string;
}

export interface DirectoryUser {
  uid: string;
  displayName: string;
  displayNameLower: string;
  photoURL: string;
  updatedAt?: unknown;
}

export interface RoomDoc {
  id: string;
  name: string;
  description: string;
  hostUid: string;
  hostName: string;
  memberUids: string[];
  invitedUids: string[];
  isPublic: boolean;
  currentTrack: PlaylistTrackItem | null;
  playbackState: 'playing' | 'paused';
  positionSec: number;
  lastSyncedAt: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface RoomQueueItem extends PlaylistTrackItem {
  queueItemId: string;
  addedByUid: string;
  addedByName: string;
  voterUids: string[];
  voteCount: number;
  addedAt: unknown;
}

export type ResolutionType = 'minutes' | 'follows' | 'genres' | 'playlists' | 'custom';

export interface ResolutionItem {
  id: string;
  year: number;
  type: ResolutionType;
  label: string;
  targetValue: number;
  currentValue: number;
  completed: boolean;
  createdAt: unknown;
}

export interface LrcLine {
  time: number;
  text: string;
}

export interface LyricsResponse {
  mode: 'synced' | 'plain' | 'none';
  syncedLyrics: string;
  plainLyrics: string;
  instrumental: boolean;
  trackName?: string;
  artistName?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  detail?: string;
  kind?: 'info' | 'drop' | 'error';
  track?: Track;
}

export interface LiveEventPayload {
  type: 'status' | 'stream' | 'metadata' | 'lyrics' | 'release' | 'connected';
  message: string;
  trackId?: string;
  source?: string;
  timestamp: number;
  data?: Record<string, unknown>;
}
