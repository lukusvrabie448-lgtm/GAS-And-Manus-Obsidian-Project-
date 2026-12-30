import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Menu, X } from 'lucide-react';
import { audioEngine } from './audio/engine';
import { AudioDrawers } from './components/AudioDrawers';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImportPlaylistModal } from './components/ImportPlaylistModal';
import {
  NewYearIntroModal,
  type SelectedResolutionDraft,
} from './components/NewYearIntroModal';
import { PlayerDock } from './components/PlayerDock';
import {
  AddToPlaylistModal,
  CreatePlaylistModal,
} from './components/PlaylistModal';
import { Sidebar } from './components/Sidebar';
import { ObsidianMark } from './components/ObsidianMark';
import {
  YouTubePlayerBridge,
  type YouTubePlayerHandle,
} from './components/YouTubePlayerBridge';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from './lib/firebase';
import {
  addListeningMinutes,
  addTrackToPlaylistDoc,
  createNotificationDoc,
  createPlaylistDoc,
  createPlaylistWithTracksDoc,
  createResolutionDoc,
  deletePlaylistDoc,
  deleteResolutionDoc,
  followArtistDoc,
  initializeUserDocuments,
  markNotificationRead,
  recordTrackPlay,
  removeTrackFromPlaylistDoc,
  saveAudioSettings,
  toggleTrackLike,
  unfollowArtistDoc,
  updateFollowLastSeen,
  updateResolutionProgress,
  updateUserProfileFields,
} from './lib/firestore';
import {
  addTrackToRoomQueue,
  createListeningRoom,
  deleteListeningRoom,
  joinListeningRoom,
  leaveListeningRoom,
  lookupObsidianUser,
  removeRoomQueueItem,
  sendRoomInviteNotification,
  sortRoomQueue,
  syncRoomPlaybackState,
  syncUserDirectoryProfile,
  toggleRoomQueueVote,
} from './lib/rooms';
import { HomePage } from './pages/HomePage';
import { ArtistPage, PlaylistPage, TrackCollectionPage } from './pages/LibraryViews';
import { ResolutionsPage } from './pages/ResolutionsPage';
import { RoomsPage } from './pages/RoomsPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { ThemesPage } from './pages/ThemesPage';
import {
  clampPlaybackRate,
  clampUnit,
  dedupeTracks,
  DEFAULT_AUDIO_SETTINGS,
  detectEqPreset,
  EQ_PRESETS,
  getArtistKey,
  getTrackKey,
  normalizeEqBands,
} from './utils/music';
import type {
  ActiveDrawer,
  Artist,
  AudioSettings,
  DiscoveryFilter,
  EqPresetName,
  FollowRecord,
  LibraryTrack,
  LiveEventPayload,
  LyricsMode,
  LyricsResponse,
  NavPage,
  NotificationItem,
  Playlist,
  ResolutionItem,
  ResolutionType,
  RoomDoc,
  RoomQueueItem,
  ThemeId,
  ToastMessage,
  Track,
  TrackSource,
  UserProfile,
} from './types/obsidian';

function ObsidianAppInner() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytPlayerRef = useRef<YouTubePlayerHandle | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const ytLastTimeRef = useRef<number>(0);
  const ytListenedSecondsRef = useRef<number>(0);
  const saveAudioTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);
  const listenedSecondsRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const checkingDropsRef = useRef<boolean>(false);
  const isRemoteRoomSyncRef = useRef<boolean>(false);
  const lastRoomSyncKeyRef = useRef<string>('');
  const lastMemberSyncKeyRef = useRef<string>('');

  const autostartSkip = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  // Auth & profile
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile>({
    displayName: '',
    email: '',
    photoURL: '',
    theme: 'obsidian-silver',
    lyricsMode: 'synced',
    browserNotifications: false,
    hasSeenNyAnim: true,
    totalMinutesListened: 0,
    discoveredGenres: [],
    createdAt: null,
  });

  // Synced Firestore collections
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [libraryTracks, setLibraryTracks] = useState<LibraryTrack[]>([]);
  const [follows, setFollows] = useState<FollowRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [resolutions, setResolutions] = useState<ResolutionItem[]>([]);
  const [publicRooms, setPublicRooms] = useState<RoomDoc[]>([]);
  const [memberRooms, setMemberRooms] = useState<RoomDoc[]>([]);
  const [invitedRooms, setInvitedRooms] = useState<RoomDoc[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomQueue, setRoomQueue] = useState<RoomQueueItem[]>([]);

  // Audio FX settings
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(DEFAULT_AUDIO_SETTINGS);
  const [isMuted, setIsMuted] = useState(false);

  // Navigation & UI overlays
  const [activePage, setActivePage] = useState<NavPage>('home');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activeArtistRef, setActiveArtistRef] = useState<{
    source: TrackSource;
    artistId: string;
  } | null>(null);
  const [activeArtistData, setActiveArtistData] = useState<{
    artist: Artist | null;
    tracks: Track[];
    loading: boolean;
  }>({ artist: null, tracks: [], loading: false });

  const [discoveryFilter, setDiscoveryFilter] = useState<DiscoveryFilter>('all');
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [importWizardOpen, setImportWizardOpen] = useState(false);
  const [addToPlaylistTrack, setAddToPlaylistTrack] = useState<Track | null>(null);
  const [showNyIntro, setShowNyIntro] = useState(false);

  // Catalog & playback
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [jamendoEnabled, setJamendoEnabled] = useState(false);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [ytExpanded, setYtExpanded] = useState(false);
  const [ytEmbedError, setYtEmbedError] = useState<number | null>(null);
  currentTrackRef.current = currentTrack;
  const [queue, setQueue] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');

  // Lyrics
  const [lyricsData, setLyricsData] = useState<LyricsResponse | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);

  // Notifications & toasts
  const [checkingDrops, setCheckingDrops] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) =>
      [{ ...toast, id }, ...prev.filter((item) => item.title !== toast.title)].slice(0, 4)
    );
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  // Apply active theme to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', profile.theme || 'obsidian-silver');
  }, [profile.theme]);

  // Attach persistent audio element to Web Audio engine
  useEffect(() => {
    if (audioRef.current) {
      audioEngine.attachAudioElement(audioRef.current);
      audioEngine.applySettings(audioSettings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync audioSettings changes into the live Web Audio graph
  useEffect(() => {
    audioEngine.applyEq(audioSettings.eqBands, audioSettings.eqEnabled);
    audioEngine.applyReverb(audioSettings.reverbMix);
    audioEngine.applyPlaybackRate(audioSettings.playbackRate, audioSettings.preservesPitch);
    audioEngine.applyVolume(isMuted ? 0 : audioSettings.volume);
  }, [audioSettings, isMuted]);

  const persistAudioSettingsDebounced = useCallback(
    (next: AudioSettings) => {
      if (!user) return;
      if (saveAudioTimerRef.current) {
        window.clearTimeout(saveAudioTimerRef.current);
      }
      saveAudioTimerRef.current = window.setTimeout(() => {
        void saveAudioSettings(user.uid, next).catch(() => {
          // Error already logged by handleFirestoreError.
        });
      }, 650);
    },
    [user]
  );

  // Load initial trending catalog from Express proxy
  const loadTrendingCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const res = await fetch('/api/discover?limit=24');
      if (!res.ok) throw new Error(`Catalog returned ${res.status}`);
      const data = (await res.json()) as { tracks?: Track[]; jamendoEnabled?: boolean };
      const tracks = dedupeTracks(Array.isArray(data.tracks) ? data.tracks : []);
      setTrendingTracks(tracks);
      setJamendoEnabled(Boolean(data.jamendoEnabled));
      if (tracks.length > 0) {
        setQueue((prev) => (prev.length > 0 ? prev : tracks.slice(1, 14)));
      }
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to reach Audius catalog');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrendingCatalog();
  }, [loadTrendingCatalog]);

  // Subscribe to SSE live events from backend
  useEffect(() => {
    const source = new EventSource('/api/events');
    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as LiveEventPayload;
        if (payload.type === 'release') {
          pushToast({
            title: 'New artist drop',
            detail: payload.message,
            kind: 'drop',
          });
        }
      } catch {
        // Ignore malformed SSE lines.
      }
    };
    return () => {
      source.close();
    };
  }, [pushToast]);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const initialized = await initializeUserDocuments(nextUser);
          setProfile(initialized);
          void syncUserDirectoryProfile({
            uid: nextUser.uid,
            displayName: initialized.displayName || nextUser.displayName || 'Listener',
            email: nextUser.email || initialized.email || '',
            photoURL: nextUser.photoURL || initialized.photoURL || '',
          }).catch(() => {
            // Directory sync logged in helper.
          });
          // Always-trigger 2027 intro for every new user (even with 0 plays, likes, playlists)
          if (!initialized.hasSeenNyAnim && !autostartSkip) {
            setShowNyIntro(true);
          }
        } catch {
          // Structured error logged in firestore helper.
        }
      } else {
        setPlaylists([]);
        setLibraryTracks([]);
        setFollows([]);
        setNotifications([]);
        setResolutions([]);
        setPublicRooms([]);
        setMemberRooms([]);
        setInvitedRooms([]);
        setActiveRoomId(null);
        setRoomQueue([]);
        setProfile((prev) => ({
          ...prev,
          displayName: '',
          email: '',
          photoURL: '',
          hasSeenNyAnim: true,
        }));
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, [autostartSkip]);

  // Firestore real-time listeners (gated on authReady + uid)
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Partial<UserProfile>;
          setProfile({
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
          });
        },
        (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'audioSettings', 'default'),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Partial<AudioSettings>;
          setAudioSettings({
            eqBands: normalizeEqBands(data.eqBands),
            eqPreset: (data.eqPreset as EqPresetName) ?? 'Flat',
            eqEnabled: data.eqEnabled ?? true,
            playbackRate: clampPlaybackRate(Number(data.playbackRate ?? 1)),
            preservesPitch: data.preservesPitch ?? true,
            reverbMix: clampUnit(Number(data.reverbMix ?? 0)),
            volume: clampUnit(Number(data.volume ?? 0.8)),
          });
        },
        (error) =>
          handleFirestoreError(error, OperationType.GET, `users/${uid}/audioSettings/default`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'playlists'), limit(50)),
        (snap) => {
          setPlaylists(
            snap.docs.map((d) => {
              const data = d.data() as Omit<Playlist, 'id'>;
              return {
                id: d.id,
                title: data.title ?? 'Untitled Playlist',
                description: data.description ?? '',
                coverUrl: data.coverUrl ?? '',
                tracks: Array.isArray(data.tracks) ? data.tracks : [],
                createdAt: data.createdAt,
                updatedAt: data.updatedAt,
              };
            })
          );
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/playlists`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'libraryTracks'), limit(120)),
        (snap) => {
          setLibraryTracks(
            snap.docs.map((d) => {
              const data = d.data() as Omit<LibraryTrack, 'key'>;
              return { ...data, key: d.id };
            })
          );
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/libraryTracks`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'follows'), limit(60)),
        (snap) => {
          setFollows(
            snap.docs.map((d) => {
              const data = d.data() as Omit<FollowRecord, 'key'>;
              return { ...data, key: d.id };
            })
          );
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/follows`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'notifications'), limit(40)),
        (snap) => {
          const items = snap.docs.map((d) => {
            const data = d.data() as Omit<NotificationItem, 'id'>;
            return { ...data, id: d.id };
          });
          items.sort((a, b) => {
            const at = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
            const bt = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
            return bt - at;
          });
          setNotifications(items);
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/notifications`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'resolutions'), limit(40)),
        (snap) => {
          setResolutions(
            snap.docs.map((d) => {
              const data = d.data() as Omit<ResolutionItem, 'id'>;
              return { ...data, id: d.id };
            })
          );
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/resolutions`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rooms'), where('isPublic', '==', true), limit(25)),
        (snap) => {
          setPublicRooms(
            snap.docs.map((d) => ({ ...(d.data() as Omit<RoomDoc, 'id'>), id: d.id }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'rooms(public)')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rooms'), where('memberUids', 'array-contains', uid), limit(25)),
        (snap) => {
          setMemberRooms(
            snap.docs.map((d) => ({ ...(d.data() as Omit<RoomDoc, 'id'>), id: d.id }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'rooms(member)')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rooms'), where('invitedUids', 'array-contains', uid), limit(25)),
        (snap) => {
          setInvitedRooms(
            snap.docs.map((d) => ({ ...(d.data() as Omit<RoomDoc, 'id'>), id: d.id }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'rooms(invited)')
      )
    );

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, uid]);

  // Subscribe to active room queue subcollection
  useEffect(() => {
    if (!authReady || !uid || !activeRoomId) {
      setRoomQueue([]);
      return;
    }
    const q = query(collection(db, 'rooms', activeRoomId, 'queue'), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({
          ...(d.data() as Omit<RoomQueueItem, 'queueItemId'>),
          queueItemId: d.id,
        }));
        setRoomQueue(sortRoomQueue(items));
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, `rooms/${activeRoomId}/queue`)
    );
    return () => unsub();
  }, [authReady, uid, activeRoomId]);

  const rooms = useMemo(() => {
    const map = new Map<string, RoomDoc>();
    for (const r of [...invitedRooms, ...memberRooms, ...publicRooms]) {
      map.set(r.id, r);
    }
    return Array.from(map.values());
  }, [invitedRooms, memberRooms, publicRooms]);

  const activeRoom = useMemo(
    () => (activeRoomId ? rooms.find((r) => r.id === activeRoomId) ?? null : null),
    [activeRoomId, rooms]
  );

  // Derived library sets
  const likedTracks = useMemo(
    () => libraryTracks.filter((t) => t.liked),
    [libraryTracks]
  );

  const recentTracks = useMemo(() => {
    return [...libraryTracks]
      .filter((t) => (t.playCount ?? 0) > 0)
      .sort((a, b) => {
        const at = (a.lastPlayedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const bt = (b.lastPlayedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return bt - at;
      })
      .slice(0, 40);
  }, [libraryTracks]);

  const likedKeys = useMemo(
    () => new Set(likedTracks.map((t) => t.key)),
    [likedTracks]
  );

  const followedArtistKeys = useMemo(
    () => new Set(follows.map((f) => f.key)),
    [follows]
  );

  const savedAlbums = useMemo(() => {
    const map = new Map<string, { name: string; artistName: string; coverUrl: string; track: Track }>();
    for (const item of libraryTracks) {
      const name = item.albumName?.trim();
      if (!name || name === 'Single') continue;
      if (map.has(name)) continue;
      map.set(name, {
        name,
        artistName: item.artistName,
        coverUrl: item.coverUrl,
        track: {
          id: item.trackId,
          source: item.source,
          title: item.title,
          artistId: item.artistId,
          artistName: item.artistName,
          artistAvatar: item.artistAvatar ?? '',
          albumName: name,
          coverUrl: item.coverUrl,
          duration: item.duration,
          genre: item.genre,
          bpm: item.bpm,
          releaseDate: item.releaseDate ?? '',
        },
      });
    }
    return Array.from(map.values());
  }, [libraryTracks]);

  // Fetch synced lyrics whenever currentTrack changes
  useEffect(() => {
    if (!currentTrack || profile.lyricsMode === 'off') {
      setLyricsData(null);
      return;
    }

    const controller = new AbortController();
    setLyricsLoading(true);
    const params = new URLSearchParams({
      track_name: currentTrack.title,
      artist_name: currentTrack.artistName,
      album_name: currentTrack.albumName,
      duration: String(currentTrack.duration || 0),
    });

    fetch(`/api/lyrics?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data: LyricsResponse) => setLyricsData(data))
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setLyricsData({ mode: 'none', syncedLyrics: '', plainLyrics: '', instrumental: false });
        }
      })
      .finally(() => setLyricsLoading(false));

    return () => controller.abort();
  }, [currentTrack, profile.lyricsMode]);

  // Core playback handler
  const playTrack = useCallback(
    async (track: Track, contextList?: Track[]) => {
      retryCountRef.current = 0;
      setYtEmbedError(null);
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      setIsBuffering(true);

      if (contextList && contextList.length > 0) {
        const idx = contextList.findIndex(
          (t) => t.source === track.source && t.id === track.id
        );
        if (idx >= 0) {
          setQueue(contextList.slice(idx + 1));
        } else {
          setQueue(contextList.filter((t) => !(t.source === track.source && t.id === track.id)));
        }
      }

      if (track.source === 'youtube') {
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
        ytLastTimeRef.current = 0;
        ytListenedSecondsRef.current = 0;
        setIsPlaying(true);
        ytPlayerRef.current?.loadAndPlay(track.id, 0);
      } else {
        ytPlayerRef.current?.stop();
        const audio = audioRef.current;
        if (!audio) return;

        await audioEngine.resumeContext();
        audioEngine.applyPlaybackRate(audioSettings.playbackRate, audioSettings.preservesPitch);

        const streamUrl = `/api/stream/${encodeURIComponent(track.source)}/${encodeURIComponent(track.id)}`;
        if (audio.src !== window.location.origin + streamUrl) {
          audio.src = streamUrl;
        } else {
          audio.currentTime = 0;
        }

        try {
          await audio.play();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
          pushToast({
            title: 'Playback paused by browser',
            detail: 'Press Play to start audio.',
            kind: 'info',
          });
        } finally {
          setIsBuffering(false);
        }
      }

      if (user) {
        const isLiked = likedKeys.has(getTrackKey(track.source, track.id));
        void recordTrackPlay(user.uid, track, profile.discoveredGenres, isLiked).catch(() => {
          // Structured error logged.
        });
      }
    },
    [audioSettings.playbackRate, audioSettings.preservesPitch, likedKeys, profile.discoveredGenres, pushToast, user]
  );

  const togglePlay = useCallback(async () => {
    if (!currentTrack && trendingTracks.length > 0) {
      await playTrack(trendingTracks[0], trendingTracks);
      return;
    }

    if (currentTrack?.source === 'youtube') {
      if (isPlaying) {
        ytPlayerRef.current?.pause();
        setIsPlaying(false);
      } else {
        ytPlayerRef.current?.play();
        setIsPlaying(true);
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    await audioEngine.resumeContext();
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        pushToast({
          title: 'Could not start playback',
          detail: 'Try pressing play again or pick another track.',
          kind: 'error',
        });
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentTrack, isPlaying, playTrack, pushToast, trendingTracks]);

  const handleNext = useCallback(() => {
    if (queue.length === 0) {
      if (repeatMode === 'all' && trendingTracks.length > 0) {
        void playTrack(trendingTracks[0], trendingTracks);
      } else {
        setIsPlaying(false);
      }
      return;
    }

    const nextIdx = shuffle ? Math.floor(Math.random() * queue.length) : 0;
    const nextTrack = queue[nextIdx];
    const remaining = queue.filter((_, i) => i !== nextIdx);
    setQueue(remaining);
    void playTrack(nextTrack);
  }, [playTrack, queue, repeatMode, shuffle, trendingTracks]);

  const handlePrev = useCallback(() => {
    if (currentTrack?.source === 'youtube') {
      if (currentTime > 4) {
        ytPlayerRef.current?.seekTo(0);
        setCurrentTime(0);
        return;
      }
    } else {
      const audio = audioRef.current;
      if (audio && audio.currentTime > 4) {
        audio.currentTime = 0;
        setCurrentTime(0);
        return;
      }
    }
    if (trendingTracks.length > 0) {
      const idx = currentTrack
        ? trendingTracks.findIndex(
            (t) => t.source === currentTrack.source && t.id === currentTrack.id
          )
        : 0;
      const prevIdx = (idx - 1 + trendingTracks.length) % trendingTracks.length;
      void playTrack(trendingTracks[prevIdx], trendingTracks);
    }
  }, [currentTime, currentTrack, playTrack, trendingTracks]);

  const handleSeek = useCallback((time: number) => {
    if (!Number.isFinite(time)) return;
    if (currentTrack?.source === 'youtube') {
      const maxDur = duration || ytPlayerRef.current?.getDuration() || time;
      const clamped = Math.max(0, Math.min(time, maxDur));
      ytPlayerRef.current?.seekTo(clamped);
      setCurrentTime(clamped);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(time, audio.duration || duration || time));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [currentTrack, duration]);

  const handleSurpriseMe = useCallback(() => {
    if (trendingTracks.length === 0) return;
    const pool = currentTrack
      ? trendingTracks.filter((t) => !(t.source === currentTrack.source && t.id === currentTrack.id))
      : trendingTracks;
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? trendingTracks[0];
    void playTrack(pick, trendingTracks);
  }, [currentTrack, playTrack, trendingTracks]);

  // Audio element events (playback, buffering, auto-retry, listening minute tracking)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const isYtActive = () => currentTrackRef.current?.source === 'youtube';
    const onPlay = () => {
      if (!isYtActive()) setIsPlaying(true);
    };
    const onPause = () => {
      if (!isYtActive()) setIsPlaying(false);
    };
    const onWaiting = () => {
      if (!isYtActive()) setIsBuffering(true);
    };
    const onCanPlay = () => {
      if (!isYtActive()) setIsBuffering(false);
    };
    const onLoadedMetadata = () => {
      if (!isYtActive() && Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onTimeUpdate = () => {
      if (isYtActive()) return;
      const t = audio.currentTime;
      setCurrentTime(t);
      const delta = t - lastTimeRef.current;
      lastTimeRef.current = t;
      if (delta > 0 && delta < 3 && user && !audio.paused) {
        listenedSecondsRef.current += delta;
        if (listenedSecondsRef.current >= 30) {
          const mins = listenedSecondsRef.current / 60;
          listenedSecondsRef.current = 0;
          void addListeningMinutes(user.uid, mins).catch(() => {
            // Logged in helper.
          });
        }
      }
    };
    const onEnded = () => {
      if (isYtActive()) return;
      if (repeatMode === 'one') {
        audio.currentTime = 0;
        void audio.play();
      } else {
        handleNext();
      }
    };
    const onError = () => {
      if (isYtActive()) return;
      setIsBuffering(false);
      if (!currentTrack) return;
      if (retryCountRef.current < 1) {
        retryCountRef.current += 1;
        pushToast({
          title: 'Stream hiccup',
          detail: 'Retrying audio connection...',
          kind: 'info',
        });
        window.setTimeout(() => {
          audio.load();
          void audio.play().catch(() => {
            handleNext();
          });
        }, 700);
      } else {
        pushToast({
          title: 'Track unavailable',
          detail: 'Skipping to next track.',
          kind: 'error',
        });
        handleNext();
      }
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [currentTrack, handleNext, pushToast, repeatMode, user]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        setIsMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'l') {
        setActiveDrawer((d) => (d === 'lyrics' ? 'none' : 'lyrics'));
      } else if (e.key.toLowerCase() === 'e') {
        setActiveDrawer((d) => (d === 'eq' ? 'none' : 'eq'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, handleSeek, togglePlay]);

  // Load Artist Profile view
  const openArtist = useCallback(async (source: TrackSource, artistId: string) => {
    if (source === 'youtube') {
      pushToast({
        title: 'YouTube channel',
        detail: 'Use the YouTube player link to open this channel on YouTube.',
        kind: 'info',
      });
      return;
    }
    setActiveArtistRef({ source, artistId });
    setActivePage('artist');
    setActiveArtistData({ artist: null, tracks: [], loading: true });
    try {
      const res = await fetch(
        `/api/artists/${encodeURIComponent(source)}/${encodeURIComponent(artistId)}`
      );
      const data = (await res.json()) as { artist?: Artist | null; tracks?: Track[] };
      setActiveArtistData({
        artist: data.artist ?? null,
        tracks: Array.isArray(data.tracks) ? data.tracks : [],
        loading: false,
      });
    } catch {
      setActiveArtistData({ artist: null, tracks: [], loading: false });
    }
  }, [pushToast]);

  // Follow / unfollow toggle
  const toggleFollowArtist = useCallback(
    async (artist: {
      source: TrackSource;
      artistId: string;
      artistName: string;
      artistAvatar: string;
      lastSeenTrackId?: string;
    }) => {
      if (!user) {
        setAuthModalOpen(true);
        return;
      }
      if (artist.source === 'youtube') {
        pushToast({
          title: 'Follow available on Audius & Jamendo',
          detail: 'YouTube channels are not polled for release drops.',
          kind: 'info',
        });
        return;
      }
      const key = getArtistKey(artist.source, artist.artistId);
      const alreadyFollowing = followedArtistKeys.has(key);
      if (alreadyFollowing) {
        await unfollowArtistDoc(user.uid, artist.source, artist.artistId);
        pushToast({ title: `Unfollowed ${artist.artistName}`, kind: 'info' });
      } else {
        await followArtistDoc(user.uid, artist);
        pushToast({
          title: `Following ${artist.artistName}`,
          detail: 'We’ll alert you when they drop a new track.',
          kind: 'info',
        });
      }
    },
    [followedArtistKeys, pushToast, user]
  );

  // Like / unlike toggle
  const handleToggleLike = useCallback(
    async (track: Track) => {
      if (!user) {
        setAuthModalOpen(true);
        return;
      }
      const key = getTrackKey(track.source, track.id);
      const nextLiked = !likedKeys.has(key);
      await toggleTrackLike(user.uid, track, nextLiked);
      pushToast({
        title: nextLiked ? 'Saved to Liked Songs' : 'Removed from Liked Songs',
        detail: track.title,
        kind: 'info',
      });
    },
    [likedKeys, pushToast, user]
  );

  // Automatic & manual new-release checker (runs on login + every 15 minutes)
  const checkForDrops = useCallback(
    async (manual = false) => {
      if (!user || follows.length === 0 || checkingDropsRef.current) {
        if (manual && follows.length === 0) {
          pushToast({
            title: 'Follow artists first',
            detail: 'Follow artists to check for their newest drops.',
            kind: 'info',
          });
        }
        return;
      }

      checkingDropsRef.current = true;
      setCheckingDrops(true);
      try {
        const res = await fetch('/api/releases/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            artists: follows.map((f) => ({
              source: f.source,
              artistId: f.artistId,
              lastSeenTrackId: f.lastSeenTrackId,
            })),
          }),
        });
        if (!res.ok) throw new Error('Release check failed');
        const data = (await res.json()) as {
          drops?: Array<{
            source: TrackSource;
            artistId: string;
            track: Track;
            isInitialBaseline: boolean;
          }>;
        };
        const drops = data.drops ?? [];
        let newCount = 0;

        for (const drop of drops) {
          const followKey = getArtistKey(drop.source, drop.artistId);
          await updateFollowLastSeen(user.uid, followKey, drop.track.id);
          if (!drop.isInitialBaseline) {
            newCount += 1;
            await createNotificationDoc(user.uid, {
              source: drop.source,
              artistId: drop.artistId,
              artistName: drop.track.artistName,
              trackId: drop.track.id,
              trackTitle: drop.track.title,
              coverUrl: drop.track.coverUrl,
            });
            pushToast({
              title: `New drop · ${drop.track.artistName}`,
              detail: drop.track.title,
              kind: 'drop',
              track: drop.track,
            });
            if (
              profile.browserNotifications &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              new Notification(`New drop from ${drop.track.artistName}`, {
                body: drop.track.title,
                icon: drop.track.coverUrl || undefined,
              });
            }
          }
        }

        if (manual) {
          pushToast({
            title: newCount > 0 ? `${newCount} new drop${newCount > 1 ? 's' : ''} found` : 'All caught up',
            detail: newCount > 0 ? 'Tap the notification bell to listen.' : 'No new tracks since your last check.',
            kind: 'info',
          });
        }
      } catch {
        if (manual) {
          pushToast({
            title: 'Could not check drops',
            detail: 'Please try again in a moment.',
            kind: 'error',
          });
        }
      } finally {
        checkingDropsRef.current = false;
        setCheckingDrops(false);
      }
    },
    [follows, profile.browserNotifications, pushToast, user]
  );

  // Run release check on login & every 15 minutes
  const initialDropCheckDoneRef = useRef<string | null>(null);
  useEffect(() => {
    if (!uid || follows.length === 0) return;
    if (initialDropCheckDoneRef.current !== uid) {
      initialDropCheckDoneRef.current = uid;
      void checkForDrops(false);
    }
    const interval = window.setInterval(() => {
      void checkForDrops(false);
    }, 15 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [checkForDrops, follows.length, uid]);

  // Audio FX handlers
  const updateAudioSettings = useCallback(
    (updater: (prev: AudioSettings) => AudioSettings) => {
      setAudioSettings((prev) => {
        const next = updater(prev);
        persistAudioSettingsDebounced(next);
        return next;
      });
    },
    [persistAudioSettingsDebounced]
  );

  const handleUpdateEqBand = (index: number, value: number) => {
    updateAudioSettings((prev) => {
      const nextBands = [...prev.eqBands];
      nextBands[index] = value;
      return {
        ...prev,
        eqBands: nextBands,
        eqPreset: detectEqPreset(nextBands),
      };
    });
  };

  const handleSelectEqPreset = (preset: Exclude<EqPresetName, 'Custom'>) => {
    updateAudioSettings((prev) => ({
      ...prev,
      eqBands: [...EQ_PRESETS[preset]],
      eqPreset: preset,
      eqEnabled: true,
    }));
  };

  const handleUpdateSpeed = (rate: number, preservesPitch?: boolean, reverb?: number) => {
    updateAudioSettings((prev) => ({
      ...prev,
      playbackRate: clampPlaybackRate(rate),
      preservesPitch: preservesPitch ?? prev.preservesPitch,
      reverbMix: reverb !== undefined ? clampUnit(reverb) : prev.reverbMix,
    }));
  };

  // 2027 New Year's Intro save/skip handlers
  const handleSaveNyResolutions = async (drafts: SelectedResolutionDraft[]) => {
    if (user) {
      for (const draft of drafts) {
        await createResolutionDoc(user.uid, draft);
      }
      await updateUserProfileFields(user.uid, { hasSeenNyAnim: true });
    } else {
      const localItems: ResolutionItem[] = drafts.map((d, idx) => ({
        id: d.id ?? `local-${Date.now()}-${idx}`,
        year: 2027,
        type: d.type,
        label: d.label,
        targetValue: d.targetValue,
        currentValue: 0,
        completed: false,
        createdAt: null,
      }));
      setResolutions((prev) => [...prev, ...localItems]);
    }
    setShowNyIntro(false);
    pushToast({ title: '2027 resolutions saved', kind: 'info' });
  };

  const handleSkipNyIntro = async () => {
    setShowNyIntro(false);
    if (user && !profile.hasSeenNyAnim) {
      await updateUserProfileFields(user.uid, { hasSeenNyAnim: true });
    }
  };

  const handleChangeLyricsMode = async (mode: LyricsMode) => {
    setProfile((prev) => ({ ...prev, lyricsMode: mode }));
    if (user) await updateUserProfileFields(user.uid, { lyricsMode: mode });
  };

  const handleSelectTheme = async (theme: ThemeId) => {
    setProfile((prev) => ({ ...prev, theme }));
    if (user) await updateUserProfileFields(user.uid, { theme });
  };

  const handleToggleBrowserNotifications = async () => {
    const next = !profile.browserNotifications;
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        pushToast({
          title: 'Browser alerts blocked',
          detail: 'Enable notifications in browser settings to receive desktop alerts.',
          kind: 'info',
        });
        return;
      }
    }
    setProfile((prev) => ({ ...prev, browserNotifications: next }));
    if (user) await updateUserProfileFields(user.uid, { browserNotifications: next });
  };

  const handleNotificationClick = async (item: NotificationItem) => {
    if (user && !item.read) {
      void markNotificationRead(user.uid, item.id);
    }
    if (item.type === 'room_invite' && item.roomId) {
      if (user) {
        try {
          await joinListeningRoom(item.roomId, user.uid);
        } catch {
          // Room may already include user or have been ended.
        }
      }
      setActiveRoomId(item.roomId);
      setActivePage('rooms');
      pushToast({
        title: `Joined ${item.roomName || 'listening room'}`,
        kind: 'info',
      });
      return;
    }
    const track: Track = {
      id: item.trackId,
      source: item.source,
      title: item.trackTitle,
      artistId: item.artistId,
      artistName: item.artistName,
      artistAvatar: '',
      albumName: 'New Release',
      coverUrl: item.coverUrl,
      duration: 0,
      genre: 'New Drop',
      bpm: null,
      releaseDate: '',
    };
    await playTrack(track);
  };

  // Host pushes live playback state to active room; members stay synced without loops
  useEffect(() => {
    if (!activeRoom || !uid) return;
    const isHost = activeRoom.hostUid === uid;
    if (!isHost) return;
    if (isRemoteRoomSyncRef.current) return;

    const trackPayload = currentTrack
      ? {
          id: currentTrack.id,
          source: currentTrack.source,
          title: currentTrack.title,
          artistId: currentTrack.artistId,
          artistName: currentTrack.artistName,
          artistAvatar: currentTrack.artistAvatar ?? '',
          albumName: currentTrack.albumName ?? 'Single',
          coverUrl: currentTrack.coverUrl ?? '',
          duration: Math.max(0, Math.round(currentTrack.duration || 0)),
          genre: currentTrack.genre ?? 'Electronic',
          bpm: currentTrack.bpm ?? null,
          releaseDate: currentTrack.releaseDate ?? '',
        }
      : null;

    const syncKey = `${activeRoom.id}:${currentTrack?.source ?? ''}:${currentTrack?.id ?? ''}:${isPlaying ? 'playing' : 'paused'}`;
    if (lastRoomSyncKeyRef.current === syncKey) return;
    lastRoomSyncKeyRef.current = syncKey;

    void syncRoomPlaybackState({
      roomId: activeRoom.id,
      currentTrack: trackPayload,
      playbackState: isPlaying ? 'playing' : 'paused',
      positionSec: currentTime,
    }).catch(() => {
      // Logged in helper.
    });
  }, [activeRoom, currentTrack, isPlaying, uid, currentTime]);

  const syncPlaybackToActiveRoom = useCallback(async () => {
    if (!activeRoom?.currentTrack) return;
    const tr: Track = { ...activeRoom.currentTrack };
    const audio = audioRef.current;
    isRemoteRoomSyncRef.current = true;
    try {
      const sameTrack = currentTrack?.source === tr.source && currentTrack?.id === tr.id;
      if (!sameTrack) {
        await playTrack(tr);
      }
      const targetPos = Math.max(0, activeRoom.positionSec || 0);
      if (tr.source === 'youtube') {
        const yt = ytPlayerRef.current;
        if (yt) {
          if (Math.abs(yt.getCurrentTime() - targetPos) > 3.5) {
            yt.seekTo(targetPos);
            setCurrentTime(targetPos);
          }
          if (activeRoom.playbackState === 'playing') {
            yt.play();
            setIsPlaying(true);
          } else {
            yt.pause();
            setIsPlaying(false);
          }
        }
      } else if (audio) {
        if (Math.abs(audio.currentTime - targetPos) > 3.5) {
          audio.currentTime = targetPos;
          setCurrentTime(targetPos);
        }
        if (activeRoom.playbackState === 'playing' && audio.paused) {
          await audio.play().catch(() => {});
        } else if (activeRoom.playbackState === 'paused' && !audio.paused) {
          audio.pause();
        }
      }
    } finally {
      window.setTimeout(() => {
        isRemoteRoomSyncRef.current = false;
      }, 400);
    }
  }, [activeRoom, currentTrack, playTrack]);

  // Members automatically follow host track/play-pause transitions while in the active room
  useEffect(() => {
    if (!activeRoom || !uid || !activeRoom.currentTrack) return;
    if (activeRoom.hostUid === uid) return;
    if (!activeRoom.memberUids.includes(uid)) return;
    const memberKey = `${activeRoom.id}:${activeRoom.currentTrack.source}:${activeRoom.currentTrack.id}:${activeRoom.playbackState}`;
    if (lastMemberSyncKeyRef.current === memberKey) return;
    lastMemberSyncKeyRef.current = memberKey;
    void syncPlaybackToActiveRoom();
  }, [activeRoom, uid, syncPlaybackToActiveRoom]);

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) ?? null;

  const resolutionStats = {
    totalMinutesListened: profile.totalMinutesListened,
    followsCount: follows.length,
    genresCount: profile.discoveredGenres.length,
    playlistsCount: playlists.length,
  };

  const currentTrackKey = currentTrack ? getTrackKey(currentTrack.source, currentTrack.id) : '';
  const heroTrack = currentTrack ?? trendingTracks[0] ?? null;
  const heroTrackLiked = heroTrack ? likedKeys.has(getTrackKey(heroTrack.source, heroTrack.id)) : false;
  const heroArtistFollowed = heroTrack
    ? followedArtistKeys.has(getArtistKey(heroTrack.source, heroTrack.artistId))
    : false;

  return (
    <div className="archive-app-shell h-screen w-full flex bg-[#08080A] text-[#F5F5F7] overflow-hidden relative">
      {/* Persistent hidden HTML5 audio element wired into Web Audio API */}
      <audio ref={audioRef} crossOrigin="anonymous" preload="metadata" className="hidden" />

      {/* Sidebar */}
      <Sidebar
        activePage={activePage}
        activePlaylistId={activePlaylistId}
        activeArtistKey={
          activeArtistRef ? getArtistKey(activeArtistRef.source, activeArtistRef.artistId) : null
        }
        onNavigate={(page) => setActivePage(page)}
        onOpenPlaylist={(id) => {
          setActivePlaylistId(id);
          setActivePage('playlist');
        }}
        onOpenArtist={(source, artistId) => void openArtist(source, artistId)}
        onCreatePlaylist={() => {
          if (!user) {
            setAuthModalOpen(true);
          } else {
            setCreatePlaylistOpen(true);
          }
        }}
        onOpenImportWizard={() => setImportWizardOpen(true)}
        playlists={playlists}
        follows={follows}
        likedCount={likedTracks.length}
        notifications={notifications}
        checkingDrops={checkingDrops}
        onCheckDrops={() => void checkForDrops(true)}
        onNotificationClick={(n) => void handleNotificationClick(n)}
        onMarkAllNotificationsRead={() => {
          if (!user) return;
          for (const n of notifications) {
            if (!n.read) void markNotificationRead(user.uid, n.id);
          }
        }}
        userDisplayName={profile.displayName || user?.displayName || 'Listener'}
        userPhotoUrl={profile.photoURL || user?.photoURL || ''}
        isSignedIn={Boolean(user)}
        onOpenAuth={() => setAuthModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        savedAlbums={savedAlbums}
        onPlayTrack={(t) => void playTrack(t, trendingTracks)}
      />

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Compact mobile top bar */}
        <header className="archive-mobile-header lg:hidden flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-[#0B0B0E]/90 backdrop-blur-md shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 rounded-xl text-[#D1D5DB] hover:bg-white/[0.06]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 font-display text-[15px] font-semibold tracking-tight">
            <ObsidianMark size={25} className="archive-brand-mark" />
            <span>Obsidian</span>
          </div>
          <button
            type="button"
            onClick={() => (user ? setActivePage('settings') : setAuthModalOpen(true))}
            className="text-[12px] font-medium text-[#D1D5DB] px-3 py-1.5 rounded-full bg-white/[0.06]"
          >
            {user ? 'Account' : 'Sign in'}
          </button>
        </header>

        <main
          className={`flex-1 overflow-y-auto obsidian-scroll px-4 sm:px-7 lg:px-9 pt-6 pb-[136px] sm:pb-[116px] transition-[padding] duration-200 ${
            activeDrawer !== 'none' ? 'xl:pr-[420px]' : ''
          }`}
        >
          <div className="max-w-[1280px] mx-auto">
            {activePage === 'home' && (
              <HomePage
                displayName={profile.displayName || user?.displayName || ''}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                isCurrentLiked={heroTrackLiked}
                isCurrentArtistFollowed={heroArtistFollowed}
                trendingTracks={trendingTracks}
                loading={catalogLoading}
                error={catalogError}
                discoveryFilter={discoveryFilter}
                onChangeDiscoveryFilter={setDiscoveryFilter}
                likedTracks={likedTracks}
                recentTracks={recentTracks}
                playlists={playlists}
                follows={follows}
                likedKeys={likedKeys}
                onPlayTrack={(track, list) => void playTrack(track, list)}
                onTogglePlay={() => void togglePlay()}
                onSurpriseMe={handleSurpriseMe}
                onToggleLike={(track) => void handleToggleLike(track)}
                onToggleFollow={(track) =>
                  void toggleFollowArtist({
                    source: track.source,
                    artistId: track.artistId,
                    artistName: track.artistName,
                    artistAvatar: track.artistAvatar,
                    lastSeenTrackId: track.id,
                  })
                }
                onOpenFxDrawer={() => setActiveDrawer('eq')}
                onOpenLiked={() => setActivePage('liked')}
                onOpenPlaylist={(id) => {
                  setActivePlaylistId(id);
                  setActivePage('playlist');
                }}
                onOpenArtist={(source, artistId) => void openArtist(source, artistId)}
                onRetryLoad={() => void loadTrendingCatalog()}
              />
            )}

            {activePage === 'search' && (
              <SearchPage
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                likedKeys={likedKeys}
                followedArtistKeys={followedArtistKeys}
                trendingTracks={trendingTracks}
                onPlayTrack={(track, list) => void playTrack(track, list)}
                onToggleLike={(track) => void handleToggleLike(track)}
                onAddToPlaylist={(track) => {
                  if (!user) {
                    setAuthModalOpen(true);
                  } else {
                    setAddToPlaylistTrack(track);
                  }
                }}
                onOpenArtist={(source, artistId) => void openArtist(source, artistId)}
                onToggleFollowArtist={(artist) => void toggleFollowArtist(artist)}
              />
            )}

            {activePage === 'liked' && (
              <TrackCollectionPage
                mode="liked"
                items={likedTracks}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                likedKeys={likedKeys}
                onPlayTrack={(track, list) => void playTrack(track, list)}
                onToggleLike={(track) => void handleToggleLike(track)}
                onAddToPlaylist={(track) => setAddToPlaylistTrack(track)}
                onOpenArtist={(source, artistId) => void openArtist(source, artistId)}
              />
            )}

            {activePage === 'recents' && (
              <TrackCollectionPage
                mode="recents"
                items={recentTracks}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                likedKeys={likedKeys}
                onPlayTrack={(track, list) => void playTrack(track, list)}
                onToggleLike={(track) => void handleToggleLike(track)}
                onAddToPlaylist={(track) => setAddToPlaylistTrack(track)}
                onOpenArtist={(source, artistId) => void openArtist(source, artistId)}
              />
            )}

            {activePage === 'rooms' && (
              <RoomsPage
                isSignedIn={Boolean(user)}
                currentUserId={user?.uid ?? null}
                currentUserName={profile.displayName || user?.displayName || 'Listener'}
                rooms={rooms}
                activeRoom={activeRoom}
                roomQueue={roomQueue}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                onRequireAuth={() => setAuthModalOpen(true)}
                onSelectRoom={(id) => setActiveRoomId(id)}
                onCreateRoom={async ({ name, description, isPublic }) => {
                  if (!user) return;
                  const newId = await createListeningRoom({
                    name,
                    description,
                    isPublic,
                    hostUid: user.uid,
                    hostName: profile.displayName || user.displayName || 'Host',
                    initialTrack: currentTrack,
                  });
                  setActiveRoomId(newId);
                  pushToast({ title: `Room "${name}" is live`, kind: 'info' });
                }}
                onJoinRoomById={async (roomId) => {
                  if (!user) return;
                  try {
                    await joinListeningRoom(roomId, user.uid);
                    setActiveRoomId(roomId);
                    pushToast({ title: 'Joined listening room', kind: 'info' });
                  } catch {
                    pushToast({
                      title: 'Could not join room',
                      detail: 'Check that the room code is valid and accessible.',
                      kind: 'error',
                    });
                  }
                }}
                onLeaveRoom={async (roomId) => {
                  if (!user) return;
                  await leaveListeningRoom(roomId, user.uid);
                  setActiveRoomId(null);
                  pushToast({ title: 'Left room', kind: 'info' });
                }}
                onDeleteRoom={async (roomId) => {
                  await deleteListeningRoom(roomId);
                  setActiveRoomId(null);
                  pushToast({ title: 'Room ended', kind: 'info' });
                }}
                onLookupUsers={lookupObsidianUser}
                onInviteUser={async (room, invitee) => {
                  if (!user) return;
                  await sendRoomInviteNotification({
                    room,
                    inviterUid: user.uid,
                    inviterName: profile.displayName || user.displayName || 'Listener',
                    invitee,
                  });
                  pushToast({
                    title: `Invite sent to ${invitee.displayName}`,
                    detail: 'Delivered to their Obsidian inbox.',
                    kind: 'info',
                  });
                }}
                onAddTrackToQueue={async (roomId, track) => {
                  if (!user) return;
                  await addTrackToRoomQueue({
                    roomId,
                    track,
                    addedByUid: user.uid,
                    addedByName: profile.displayName || user.displayName || 'Listener',
                  });
                  pushToast({ title: `Queued "${track.title}"`, kind: 'info' });
                }}
                onToggleVote={async (roomId, item) => {
                  if (!user) return;
                  await toggleRoomQueueVote({ roomId, item, uid: user.uid });
                }}
                onRemoveQueueItem={async (roomId, queueItemId) => {
                  await removeRoomQueueItem(roomId, queueItemId);
                }}
                onHostPlayTopVoted={async () => {
                  if (!activeRoom || roomQueue.length === 0) return;
                  const top = roomQueue[0];
                  await playTrack({ ...top });
                  await removeRoomQueueItem(activeRoom.id, top.queueItemId);
                }}
                onHostTogglePlay={async () => {
                  await togglePlay();
                }}
                onSyncWithRoom={syncPlaybackToActiveRoom}
              />
            )}

            {activePage === 'playlist' && activePlaylist && (
              <PlaylistPage
                playlist={activePlaylist}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                likedKeys={likedKeys}
                onPlayTrack={(track, list) => void playTrack(track, list)}
                onToggleLike={(track) => void handleToggleLike(track)}
                onAddToPlaylist={(track) => setAddToPlaylistTrack(track)}
                onRemoveFromPlaylist={(source, trackId) => {
                  if (user) {
                    void removeTrackFromPlaylistDoc(user.uid, activePlaylist, source, trackId);
                  }
                }}
                onDeletePlaylist={async () => {
                  if (user) {
                    await deletePlaylistDoc(user.uid, activePlaylist.id);
                    setActivePage('home');
                    setActivePlaylistId(null);
                    pushToast({ title: 'Playlist deleted', kind: 'info' });
                  }
                }}
                onOpenArtist={(source, artistId) => void openArtist(source, artistId)}
              />
            )}

            {activePage === 'artist' && (
              <ArtistPage
                artist={activeArtistData.artist}
                tracks={activeArtistData.tracks}
                loading={activeArtistData.loading}
                isFollowing={
                  activeArtistRef
                    ? followedArtistKeys.has(
                        getArtistKey(activeArtistRef.source, activeArtistRef.artistId)
                      )
                    : false
                }
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                likedKeys={likedKeys}
                onToggleFollow={() => {
                  if (!activeArtistData.artist) return;
                  void toggleFollowArtist({
                    source: activeArtistData.artist.source,
                    artistId: activeArtistData.artist.id,
                    artistName: activeArtistData.artist.name,
                    artistAvatar: activeArtistData.artist.avatarUrl,
                    lastSeenTrackId: activeArtistData.tracks[0]?.id,
                  });
                }}
                onPlayTrack={(track, list) => void playTrack(track, list)}
                onToggleLike={(track) => void handleToggleLike(track)}
                onAddToPlaylist={(track) => {
                  if (!user) setAuthModalOpen(true);
                  else setAddToPlaylistTrack(track);
                }}
                onOpenArtist={(source, artistId) => void openArtist(source, artistId)}
              />
            )}

            {activePage === 'themes' && (
              <ThemesPage
                activeTheme={profile.theme}
                onSelectTheme={(t) => void handleSelectTheme(t)}
              />
            )}

            {activePage === 'resolutions' && (
              <ResolutionsPage
                resolutions={resolutions}
                stats={resolutionStats}
                onReplayIntro={() => setShowNyIntro(true)}
                onAddResolution={async (item: {
                  type: ResolutionType;
                  label: string;
                  targetValue: number;
                }) => {
                  if (user) {
                    await createResolutionDoc(user.uid, item);
                  } else {
                    setResolutions((prev) => [
                      ...prev,
                      {
                        id: `local-${Date.now()}`,
                        year: 2027,
                        type: item.type,
                        label: item.label,
                        targetValue: item.targetValue,
                        currentValue: 0,
                        completed: false,
                        createdAt: null,
                      },
                    ]);
                  }
                }}
                onToggleCustomComplete={(item) => {
                  const nextDone = !item.completed;
                  if (user) {
                    void updateResolutionProgress(
                      user.uid,
                      item.id,
                      nextDone ? item.targetValue : 0,
                      nextDone
                    );
                  } else {
                    setResolutions((prev) =>
                      prev.map((r) =>
                        r.id === item.id
                          ? { ...r, completed: nextDone, currentValue: nextDone ? r.targetValue : 0 }
                          : r
                      )
                    );
                  }
                }}
                onDeleteResolution={(id) => {
                  if (user) {
                    void deleteResolutionDoc(user.uid, id);
                  } else {
                    setResolutions((prev) => prev.filter((r) => r.id !== id));
                  }
                }}
              />
            )}

            {activePage === 'settings' && (
              <SettingsPage
                isSignedIn={Boolean(user)}
                displayName={profile.displayName || user?.displayName || 'Listener'}
                email={profile.email || user?.email || ''}
                isAnonymous={Boolean(user?.isAnonymous)}
                lyricsMode={profile.lyricsMode}
                browserNotifications={profile.browserNotifications}
                jamendoEnabled={jamendoEnabled}
                onChangeLyricsMode={(mode) => void handleChangeLyricsMode(mode)}
                onToggleBrowserNotifications={() => void handleToggleBrowserNotifications()}
                onOpenAuth={() => setAuthModalOpen(true)}
                onSignOut={async () => {
                  await signOutUser();
                  pushToast({ title: 'Signed out', kind: 'info' });
                }}
                onReplayIntro={() => setShowNyIntro(true)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Right Slide-Over Audio Controls Drawer */}
      <AudioDrawers
        activeDrawer={activeDrawer}
        onClose={() => setActiveDrawer('none')}
        onSwitchDrawer={(d) => setActiveDrawer(d)}
        audioSettings={audioSettings}
        onUpdateEqBand={handleUpdateEqBand}
        onSelectEqPreset={handleSelectEqPreset}
        onToggleEqEnabled={() =>
          updateAudioSettings((prev) => ({ ...prev, eqEnabled: !prev.eqEnabled }))
        }
        onResetEq={() => handleSelectEqPreset('Flat')}
        onUpdateSpeed={handleUpdateSpeed}
        onTogglePreservePitch={() =>
          updateAudioSettings((prev) => ({ ...prev, preservesPitch: !prev.preservesPitch }))
        }
        onUpdateReverb={(mix) =>
          updateAudioSettings((prev) => ({ ...prev, reverbMix: clampUnit(mix) }))
        }
        currentTrack={currentTrack}
        currentTime={currentTime}
        lyricsMode={profile.lyricsMode}
        onChangeLyricsMode={(mode) => void handleChangeLyricsMode(mode)}
        lyricsData={lyricsData}
        lyricsLoading={lyricsLoading}
        onSeek={handleSeek}
        queue={queue}
        onPlayQueueTrack={(track, idx) => {
          const remaining = queue.filter((_, i) => i > idx);
          setQueue(remaining);
          void playTrack(track);
        }}
        onRemoveQueueItem={(idx) =>
          setQueue((prev) => prev.filter((_, i) => i !== idx))
        }
        onClearQueue={() => setQueue([])}
      />

      {/* Official YouTube IFrame Player Bridge */}
      <YouTubePlayerBridge
        ref={ytPlayerRef}
        activeTrack={currentTrack}
        volume={audioSettings.volume}
        isMuted={isMuted}
        playbackRate={audioSettings.playbackRate}
        expanded={ytExpanded}
        drawerOpen={activeDrawer !== 'none'}
        embedError={ytEmbedError}
        onToggleExpanded={() => setYtExpanded((v) => !v)}
        onStateChange={({ playing, buffering }) => {
          if (currentTrackRef.current?.source === 'youtube') {
            if (playing) setYtEmbedError(null);
            setIsPlaying(playing);
            setIsBuffering(buffering);
          }
        }}
        onTimeUpdate={(ct, dur) => {
          if (currentTrackRef.current?.source !== 'youtube') return;
          setCurrentTime(ct);
          if (dur > 0) setDuration(dur);
          const delta = ct - ytLastTimeRef.current;
          ytLastTimeRef.current = ct;
          if (delta > 0 && delta < 3 && user && isPlaying) {
            ytListenedSecondsRef.current += delta;
            if (ytListenedSecondsRef.current >= 30) {
              const mins = ytListenedSecondsRef.current / 60;
              ytListenedSecondsRef.current = 0;
              void addListeningMinutes(user.uid, mins).catch(() => {
                // Logged in helper.
              });
            }
          }
        }}
        onEnded={() => {
          if (currentTrackRef.current?.source !== 'youtube') return;
          if (repeatMode === 'one') {
            ytPlayerRef.current?.seekTo(0);
            ytPlayerRef.current?.play();
          } else {
            handleNext();
          }
        }}
        onError={(code) => {
          setYtEmbedError(code);
          setIsPlaying(false);
          setIsBuffering(false);
          pushToast({
            title: 'YouTube embed restricted',
            detail:
              code === 101 || code === 150
                ? 'Open it on YouTube or choose another track.'
                : 'This video cannot play embedded. Pick another track.',
            kind: 'info',
          });
        }}
      />

      {/* Floating Bottom Player Pill */}
      <PlayerDock
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        volume={audioSettings.volume}
        isMuted={isMuted}
        isLiked={currentTrack ? likedKeys.has(currentTrackKey) : false}
        shuffle={shuffle}
        repeatMode={repeatMode}
        activeDrawer={activeDrawer}
        playbackRate={audioSettings.playbackRate}
        onTogglePlay={() => void togglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onVolumeChange={(vol) => {
          setIsMuted(false);
          updateAudioSettings((prev) => ({ ...prev, volume: clampUnit(vol) }));
        }}
        onToggleMute={() => setIsMuted((m) => !m)}
        onToggleLike={() => {
          if (currentTrack) void handleToggleLike(currentTrack);
        }}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onToggleDrawer={(drawer) =>
          setActiveDrawer((curr) => (curr === drawer ? 'none' : drawer))
        }
        onOpenArtist={() => {
          if (currentTrack) void openArtist(currentTrack.source, currentTrack.artistId);
        }}
      />

      {/* Monochrome Liquid Glass Toasts */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[60] flex flex-col gap-2 w-[min(320px,calc(100vw-2rem))] pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto rounded-2xl glass-panel-strong px-4 py-3 shadow-[0_16px_40px_rgba(0,0,0,0.7)] flex items-start justify-between gap-3 animate-obsidian-in"
          >
            <button
              type="button"
              onClick={() => {
                if (toast.track) void playTrack(toast.track);
                setToasts((prev) => prev.filter((item) => item.id !== toast.id));
              }}
              className="text-left min-w-0 flex-1"
            >
              <p className="text-[12.5px] font-semibold text-[#F5F5F7] truncate">
                {toast.title}
              </p>
              {toast.detail && (
                <p className="text-[11.5px] text-[#9CA3AF] truncate mt-0.5">
                  {toast.detail}
                </p>
              )}
            </button>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
              aria-label="Dismiss notification"
              className="text-[#6B7280] hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => {
          pushToast({ title: 'Welcome to Obsidian', kind: 'info' });
        }}
      />

      <CreatePlaylistModal
        open={createPlaylistOpen}
        onClose={() => setCreatePlaylistOpen(false)}
        onCreate={async (title, description) => {
          if (!user) return;
          const id = await createPlaylistDoc(user.uid, title, description, '');
          setActivePlaylistId(id);
          setActivePage('playlist');
          pushToast({ title: `Created "${title}"`, kind: 'info' });
        }}
      />

      <AddToPlaylistModal
        track={addToPlaylistTrack}
        playlists={playlists}
        onClose={() => setAddToPlaylistTrack(null)}
        onAdd={async (playlist, track) => {
          if (!user) return;
          await addTrackToPlaylistDoc(user.uid, playlist, track);
          pushToast({
            title: `Added to ${playlist.title}`,
            detail: track.title,
            kind: 'info',
          });
        }}
        onCreateNew={() => setCreatePlaylistOpen(true)}
      />

      <NewYearIntroModal
        open={showNyIntro}
        onSave={handleSaveNyResolutions}
        onSkip={handleSkipNyIntro}
      />

      <ImportPlaylistModal
        open={importWizardOpen}
        isSignedIn={Boolean(user)}
        jamendoEnabled={jamendoEnabled}
        onClose={() => setImportWizardOpen(false)}
        onRequireAuth={() => setAuthModalOpen(true)}
        onSavePlaylist={async (title, description, tracks) => {
          if (!user) return;
          const id = await createPlaylistWithTracksDoc(user.uid, title, description, tracks);
          setActivePlaylistId(id);
          setActivePage('playlist');
          pushToast({
            title: `Imported "${title}"`,
            detail: `${tracks.length} tracks saved to your library.`,
            kind: 'info',
          });
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ObsidianAppInner />
    </ErrorBoundary>
  );
}
