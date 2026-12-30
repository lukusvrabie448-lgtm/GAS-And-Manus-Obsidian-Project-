import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampPlaybackRate,
  clampUnit,
  DEFAULT_AUDIO_SETTINGS,
  getArtistKey,
  getTrackKey,
  normalizeEqBands,
  sanitizeIdSegment,
} from '../utils/music';
import type {
  AudioSettings,
  LyricsMode,
  Playlist,
  PlaylistTrackItem,
  ResolutionType,
  ThemeId,
  Track,
  TrackSource,
  UserProfile,
} from '../types/obsidian';

function sanitizeString(value: string | undefined | null, maxLen: number, fallback = ''): string {
  const s = (value ?? fallback).trim();
  return s.slice(0, maxLen);
}

/**
 * Ensures every new user gets initialized default documents with
 * hasSeenNyAnim: false so the 2027 New Year's intro fires immediately on first login.
 */
export async function initializeUserDocuments(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
}): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const audioRef = doc(db, 'users', user.uid, 'audioSettings', 'default');

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const displayName = sanitizeString(
        user.displayName,
        64,
        user.isAnonymous ? 'Guest Listener' : user.email?.split('@')[0] || 'Listener'
      );
      const profilePayload = {
        uid: user.uid,
        displayName,
        email: sanitizeString(user.email, 160),
        photoURL: sanitizeString(user.photoURL, 512),
        theme: 'obsidian-silver' as ThemeId,
        lyricsMode: 'synced' as LyricsMode,
        browserNotifications: false,
        hasSeenNyAnim: false,
        totalMinutesListened: 0,
        discoveredGenres: [] as string[],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, profilePayload);

      await setDoc(audioRef, {
        ...DEFAULT_AUDIO_SETTINGS,
        updatedAt: serverTimestamp(),
      });

      return profilePayload;
    }

    const audioSnap = await getDoc(audioRef);
    if (!audioSnap.exists()) {
      await setDoc(audioRef, {
        ...DEFAULT_AUDIO_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const data = snap.data() as Partial<UserProfile>;
    return {
      displayName: data.displayName ?? 'Listener',
      email: data.email ?? '',
      photoURL: data.photoURL ?? '',
      theme: (data.theme as ThemeId) ?? 'obsidian-silver',
      lyricsMode: (data.lyricsMode as LyricsMode) ?? 'synced',
      browserNotifications: Boolean(data.browserNotifications),
      hasSeenNyAnim: Boolean(data.hasSeenNyAnim),
      totalMinutesListened: Number(data.totalMinutesListened) || 0,
      discoveredGenres: Array.isArray(data.discoveredGenres) ? data.discoveredGenres : [],
      createdAt: data.createdAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<{
    displayName: string;
    theme: ThemeId;
    lyricsMode: LyricsMode;
    browserNotifications: boolean;
    hasSeenNyAnim: boolean;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (fields.displayName !== undefined) clean.displayName = sanitizeString(fields.displayName, 64, 'Listener');
    if (fields.theme !== undefined) clean.theme = fields.theme;
    if (fields.lyricsMode !== undefined) clean.lyricsMode = fields.lyricsMode;
    if (fields.browserNotifications !== undefined) clean.browserNotifications = Boolean(fields.browserNotifications);
    if (fields.hasSeenNyAnim !== undefined) clean.hasSeenNyAnim = Boolean(fields.hasSeenNyAnim);
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAudioSettings(uid: string, settings: AudioSettings): Promise<void> {
  const path = `users/${uid}/audioSettings/default`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'audioSettings', 'default'),
      {
        eqBands: normalizeEqBands(settings.eqBands),
        eqPreset: sanitizeString(settings.eqPreset, 32, 'Flat'),
        eqEnabled: Boolean(settings.eqEnabled),
        playbackRate: clampPlaybackRate(settings.playbackRate),
        preservesPitch: Boolean(settings.preservesPitch),
        reverbMix: clampUnit(settings.reverbMix),
        volume: clampUnit(settings.volume),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordTrackPlay(
  uid: string,
  track: Track,
  existingGenres: string[],
  currentlyLiked: boolean
): Promise<void> {
  const key = getTrackKey(track.source, track.id);
  const path = `users/${uid}/libraryTracks/${key}`;
  try {
    const ref = doc(db, 'users', uid, 'libraryTracks', key);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        playCount: increment(1),
        lastPlayedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        source: track.source,
        trackId: sanitizeString(track.id, 64),
        title: sanitizeString(track.title, 180, 'Untitled'),
        artistId: sanitizeString(track.artistId, 80, 'unknown'),
        artistName: sanitizeString(track.artistName, 120, 'Unknown Artist'),
        artistAvatar: sanitizeString(track.artistAvatar, 512),
        albumName: sanitizeString(track.albumName, 160, 'Single'),
        coverUrl: sanitizeString(track.coverUrl, 512),
        duration: Math.max(0, Math.min(86400, Math.round(track.duration || 0))),
        bpm: track.bpm && Number.isFinite(track.bpm) ? Math.round(track.bpm) : null,
        genre: sanitizeString(track.genre, 60, 'Electronic'),
        releaseDate: sanitizeString(track.releaseDate, 40),
        liked: currentlyLiked,
        playCount: 1,
        lastPlayedAt: serverTimestamp(),
      });
    }

    const cleanGenre = sanitizeString(track.genre, 40);
    if (cleanGenre && !existingGenres.includes(cleanGenre) && existingGenres.length < 40) {
      await updateDoc(doc(db, 'users', uid), {
        discoveredGenres: [...existingGenres, cleanGenre],
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addListeningMinutes(uid: string, minutesDelta: number): Promise<void> {
  if (!Number.isFinite(minutesDelta) || minutesDelta <= 0) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      totalMinutesListened: increment(Math.min(30, minutesDelta)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTrackLike(uid: string, track: Track, nextLiked: boolean): Promise<void> {
  const key = getTrackKey(track.source, track.id);
  const path = `users/${uid}/libraryTracks/${key}`;
  try {
    const ref = doc(db, 'users', uid, 'libraryTracks', key);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        liked: nextLiked,
        lastPlayedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        source: track.source,
        trackId: sanitizeString(track.id, 64),
        title: sanitizeString(track.title, 180, 'Untitled'),
        artistId: sanitizeString(track.artistId, 80, 'unknown'),
        artistName: sanitizeString(track.artistName, 120, 'Unknown Artist'),
        artistAvatar: sanitizeString(track.artistAvatar, 512),
        albumName: sanitizeString(track.albumName, 160, 'Single'),
        coverUrl: sanitizeString(track.coverUrl, 512),
        duration: Math.max(0, Math.min(86400, Math.round(track.duration || 0))),
        bpm: track.bpm && Number.isFinite(track.bpm) ? Math.round(track.bpm) : null,
        genre: sanitizeString(track.genre, 60, 'Electronic'),
        releaseDate: sanitizeString(track.releaseDate, 40),
        liked: nextLiked,
        playCount: 0,
        lastPlayedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createPlaylistDoc(
  uid: string,
  title: string,
  description: string,
  coverUrl: string
): Promise<string> {
  const path = `users/${uid}/playlists`;
  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'playlists'), {
      title: sanitizeString(title, 80, 'Untitled Playlist'),
      description: sanitizeString(description, 240),
      coverUrl: sanitizeString(coverUrl, 512),
      tracks: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createPlaylistWithTracksDoc(
  uid: string,
  title: string,
  description: string,
  tracks: Track[]
): Promise<string> {
  const path = `users/${uid}/playlists`;
  try {
    const items: PlaylistTrackItem[] = tracks.slice(0, 100).map((track) => ({
      id: sanitizeString(track.id, 64),
      source: track.source,
      title: sanitizeString(track.title, 180, 'Untitled'),
      artistId: sanitizeString(track.artistId, 80, 'unknown'),
      artistName: sanitizeString(track.artistName, 120, 'Unknown Artist'),
      artistAvatar: sanitizeString(track.artistAvatar, 512),
      albumName: sanitizeString(track.albumName, 160, 'Single'),
      coverUrl: sanitizeString(track.coverUrl, 512),
      duration: Math.max(0, Math.min(86400, Math.round(track.duration || 0))),
      genre: sanitizeString(track.genre, 60, 'Electronic'),
      bpm: track.bpm && Number.isFinite(track.bpm) ? Math.round(track.bpm) : null,
      releaseDate: sanitizeString(track.releaseDate, 40),
    }));
    const docRef = await addDoc(collection(db, 'users', uid, 'playlists'), {
      title: sanitizeString(title, 80, 'Imported Playlist'),
      description: sanitizeString(description, 240),
      coverUrl: items[0]?.coverUrl ?? '',
      tracks: items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addTrackToPlaylistDoc(
  uid: string,
  playlist: Playlist,
  track: Track
): Promise<void> {
  const path = `users/${uid}/playlists/${playlist.id}`;
  try {
    const exists = playlist.tracks.some((t) => t.source === track.source && t.id === track.id);
    if (exists || playlist.tracks.length >= 100) return;

    const item: PlaylistTrackItem = {
      id: sanitizeString(track.id, 64),
      source: track.source,
      title: sanitizeString(track.title, 180, 'Untitled'),
      artistId: sanitizeString(track.artistId, 80, 'unknown'),
      artistName: sanitizeString(track.artistName, 120, 'Unknown Artist'),
      artistAvatar: sanitizeString(track.artistAvatar, 512),
      albumName: sanitizeString(track.albumName, 160, 'Single'),
      coverUrl: sanitizeString(track.coverUrl, 512),
      duration: Math.max(0, Math.min(86400, Math.round(track.duration || 0))),
      genre: sanitizeString(track.genre, 60, 'Electronic'),
      bpm: track.bpm && Number.isFinite(track.bpm) ? Math.round(track.bpm) : null,
      releaseDate: sanitizeString(track.releaseDate, 40),
    };

    const nextTracks = [...playlist.tracks, item];
    await updateDoc(doc(db, 'users', uid, 'playlists', playlist.id), {
      tracks: nextTracks,
      coverUrl: playlist.coverUrl || item.coverUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeTrackFromPlaylistDoc(
  uid: string,
  playlist: Playlist,
  source: TrackSource,
  trackId: string
): Promise<void> {
  const path = `users/${uid}/playlists/${playlist.id}`;
  try {
    const nextTracks = playlist.tracks.filter((t) => !(t.source === source && t.id === trackId));
    await updateDoc(doc(db, 'users', uid, 'playlists', playlist.id), {
      tracks: nextTracks,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePlaylistDoc(uid: string, playlistId: string): Promise<void> {
  const path = `users/${uid}/playlists/${playlistId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'playlists', playlistId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function followArtistDoc(
  uid: string,
  artist: {
    source: TrackSource;
    artistId: string;
    artistName: string;
    artistAvatar: string;
    lastSeenTrackId?: string;
  }
): Promise<void> {
  const key = getArtistKey(artist.source, artist.artistId);
  const path = `users/${uid}/follows/${key}`;
  try {
    await setDoc(doc(db, 'users', uid, 'follows', key), {
      source: artist.source,
      artistId: sanitizeString(artist.artistId, 80),
      artistName: sanitizeString(artist.artistName, 120, 'Unknown Artist'),
      artistAvatar: sanitizeString(artist.artistAvatar, 512),
      lastSeenTrackId: sanitizeString(artist.lastSeenTrackId, 80),
      notifyEnabled: true,
      followedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unfollowArtistDoc(
  uid: string,
  source: TrackSource,
  artistId: string
): Promise<void> {
  const key = getArtistKey(source, artistId);
  const path = `users/${uid}/follows/${key}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'follows', key));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateFollowLastSeen(
  uid: string,
  followKey: string,
  trackId: string
): Promise<void> {
  const path = `users/${uid}/follows/${followKey}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'follows', followKey), {
      lastSeenTrackId: sanitizeString(trackId, 80),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createNotificationDoc(
  uid: string,
  payload: {
    source: TrackSource;
    artistId: string;
    artistName: string;
    trackId: string;
    trackTitle: string;
    coverUrl: string;
  }
): Promise<void> {
  const path = `users/${uid}/notifications`;
  try {
    const notifId = sanitizeIdSegment(`drop_${payload.source}_${payload.trackId}`);
    await setDoc(doc(db, 'users', uid, 'notifications', notifId), {
      type: 'drop',
      source: payload.source,
      artistId: sanitizeString(payload.artistId, 80),
      artistName: sanitizeString(payload.artistName, 120),
      trackId: sanitizeString(payload.trackId, 64),
      trackTitle: sanitizeString(payload.trackTitle, 180),
      coverUrl: sanitizeString(payload.coverUrl, 512),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createResolutionDoc(
  uid: string,
  resItem: {
    id?: string;
    type: ResolutionType;
    label: string;
    targetValue: number;
    currentValue?: number;
  }
): Promise<string> {
  const path = `users/${uid}/resolutions`;
  try {
    const safeTarget = Math.max(1, Math.min(100000, Math.round(resItem.targetValue)));
    const safeCurrent = Math.max(0, Math.min(safeTarget, Math.round(resItem.currentValue ?? 0)));
    const payload = {
      year: 2027,
      type: resItem.type,
      label: sanitizeString(resItem.label, 120, '2027 Goal'),
      targetValue: safeTarget,
      currentValue: safeCurrent,
      completed: safeCurrent >= safeTarget,
      createdAt: serverTimestamp(),
    };
    if (resItem.id) {
      const safeId = sanitizeIdSegment(resItem.id);
      await setDoc(doc(db, 'users', uid, 'resolutions', safeId), payload);
      return safeId;
    }
    const created = await addDoc(collection(db, 'users', uid, 'resolutions'), payload);
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateResolutionProgress(
  uid: string,
  resolutionId: string,
  currentValue: number,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/resolutions/${resolutionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'resolutions', resolutionId), {
      currentValue: Math.max(0, Math.round(currentValue)),
      completed: Boolean(completed),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResolutionDoc(uid: string, resolutionId: string): Promise<void> {
  const path = `users/${uid}/resolutions/${resolutionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'resolutions', resolutionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type { User };
