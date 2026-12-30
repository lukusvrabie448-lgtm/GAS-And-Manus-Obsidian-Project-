import { searchYouTubeTracks } from './youtube.ts';

const AUDIUS_PRIMARY_HOST = 'https://api.audius.co';
const AUDIUS_APP_NAME = 'obsidian_player';
const JAMENDO_API_BASE = 'https://api.jamendo.com/v3.0';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export type CatalogSource = 'audius' | 'jamendo' | 'youtube';

export interface NormalizedTrack {
  id: string;
  source: CatalogSource;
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

export interface NormalizedArtist {
  id: string;
  source: CatalogSource;
  name: string;
  handle: string;
  avatarUrl: string;
  coverUrl: string;
  followerCount: number;
  trackCount: number;
  bio: string;
  verified?: boolean;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const discoveryHostCache: CacheEntry<string | null> = { value: null, expiresAt: 0 };
const responseCache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 180;

function setCache<T>(key: string, value: T, ttlMs: number): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function getCache<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function isValidSource(source: string): source is CatalogSource {
  return source === 'audius' || source === 'jamendo' || source === 'youtube';
}

export function isValidCatalogId(id: string): boolean {
  return typeof id === 'string' && SAFE_ID_REGEX.test(id);
}

/**
 * Blocks loopback, private RFC1918, link-local, and non-HTTP(S) URLs
 * before the server fetches any resolved media stream URL.
 */
export function isSafeUpstreamUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.local') ||
    hostname.startsWith('169.254.') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  ) {
    return false;
  }
  return true;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  if (!isSafeUpstreamUrl(url)) {
    throw new Error('Blocked unsafe upstream URL');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ObsidianPlayer/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`Upstream returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getAudiusHost(): Promise<string> {
  if (discoveryHostCache.value && discoveryHostCache.expiresAt > Date.now()) {
    return discoveryHostCache.value;
  }
  try {
    const payload = await fetchJsonWithTimeout<{ data?: string[] }>(AUDIUS_PRIMARY_HOST, 4500);
    if (Array.isArray(payload.data) && payload.data.length > 0) {
      const candidate = payload.data.find((h) => typeof h === 'string' && isSafeUpstreamUrl(h));
      if (candidate) {
        discoveryHostCache.value = candidate.replace(/\/+$/, '');
        discoveryHostCache.expiresAt = Date.now() + 10 * 60 * 1000;
        return discoveryHostCache.value;
      }
    }
  } catch {
    // Fall back to the canonical Audius API gateway host.
  }
  discoveryHostCache.value = AUDIUS_PRIMARY_HOST;
  discoveryHostCache.expiresAt = Date.now() + 5 * 60 * 1000;
  return AUDIUS_PRIMARY_HOST;
}

function pickArtwork(obj: Record<string, unknown> | null | undefined): string {
  if (!obj) return '';
  const candidates = [obj['1000x1000'], obj['480x480'], obj['150x150']];
  for (const c of candidates) {
    if (typeof c === 'string' && isSafeUpstreamUrl(c)) {
      return c;
    }
  }
  return '';
}

function normalizeAudiusTrack(raw: Record<string, unknown>): NormalizedTrack | null {
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!id || !isValidCatalogId(id)) return null;

  const user = (raw.user ?? {}) as Record<string, unknown>;
  const artwork = (raw.artwork ?? null) as Record<string, unknown> | null;
  const profilePic = (user.profile_picture ?? null) as Record<string, unknown> | null;
  const bpmRaw = typeof raw.bpm === 'number' && Number.isFinite(raw.bpm) && raw.bpm > 0 ? Math.round(raw.bpm) : null;
  const durationRaw = typeof raw.duration === 'number' && Number.isFinite(raw.duration) ? Math.max(0, Math.round(raw.duration)) : 0;

  return {
    id,
    source: 'audius',
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled Track',
    artistId: typeof user.id === 'string' && user.id ? user.id : 'unknown',
    artistName: typeof user.name === 'string' && user.name.trim() ? user.name.trim() : 'Unknown Artist',
    artistAvatar: pickArtwork(profilePic),
    albumName:
      typeof raw.album_name === 'string' && raw.album_name.trim()
        ? raw.album_name.trim()
        : typeof raw.genre === 'string' && raw.genre.trim()
          ? `${raw.genre.trim()} Single`
          : 'Single',
    coverUrl: pickArtwork(artwork) || pickArtwork(profilePic),
    duration: durationRaw,
    genre: typeof raw.genre === 'string' && raw.genre.trim() ? raw.genre.trim() : 'Electronic',
    bpm: bpmRaw,
    releaseDate:
      typeof raw.release_date === 'string'
        ? raw.release_date
        : typeof raw.created_at === 'string'
          ? raw.created_at
          : '',
    attributionUrl: typeof raw.permalink === 'string' ? `https://audius.co${raw.permalink}` : undefined,
  };
}

function normalizeAudiusArtist(raw: Record<string, unknown>): NormalizedArtist | null {
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!id || !isValidCatalogId(id)) return null;
  const profilePic = (raw.profile_picture ?? null) as Record<string, unknown> | null;
  const coverPhoto = (raw.cover_photo ?? null) as Record<string, unknown> | null;
  const coverUrl =
    coverPhoto && typeof coverPhoto['2000x'] === 'string' && isSafeUpstreamUrl(coverPhoto['2000x'])
      ? coverPhoto['2000x']
      : coverPhoto && typeof coverPhoto['640x'] === 'string' && isSafeUpstreamUrl(coverPhoto['640x'])
        ? coverPhoto['640x']
        : pickArtwork(profilePic);

  return {
    id,
    source: 'audius',
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Unknown Artist',
    handle: typeof raw.handle === 'string' ? raw.handle : id,
    avatarUrl: pickArtwork(profilePic),
    coverUrl,
    followerCount: typeof raw.follower_count === 'number' ? raw.follower_count : 0,
    trackCount: typeof raw.track_count === 'number' ? raw.track_count : 0,
    bio: typeof raw.bio === 'string' ? raw.bio : '',
    verified: Boolean(raw.is_verified),
  };
}

function normalizeJamendoTrack(raw: Record<string, unknown>): NormalizedTrack | null {
  const idRaw = raw.id !== undefined ? String(raw.id) : '';
  if (!idRaw || !isValidCatalogId(idRaw)) return null;
  const imageUrl = typeof raw.album_image === 'string' && isSafeUpstreamUrl(raw.album_image)
    ? raw.album_image
    : typeof raw.image === 'string' && isSafeUpstreamUrl(raw.image)
      ? raw.image
      : '';
  const durationRaw = typeof raw.duration === 'number' ? Math.max(0, Math.round(raw.duration)) : Number(raw.duration) || 0;
  const shareUrl = typeof raw.shareurl === 'string' && isSafeUpstreamUrl(raw.shareurl) ? raw.shareurl : undefined;

  return {
    id: idRaw,
    source: 'jamendo',
    title: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Untitled Track',
    artistId: raw.artist_id !== undefined ? String(raw.artist_id) : 'jamendo_artist',
    artistName: typeof raw.artist_name === 'string' && raw.artist_name.trim() ? raw.artist_name.trim() : 'Jamendo Artist',
    artistAvatar: imageUrl,
    albumName: typeof raw.album_name === 'string' && raw.album_name.trim() ? raw.album_name.trim() : 'Single',
    coverUrl: imageUrl,
    duration: durationRaw,
    genre: 'Independent',
    bpm: null,
    releaseDate: typeof raw.releasedate === 'string' ? raw.releasedate : '',
    attributionUrl: shareUrl,
  };
}

export async function getTrendingTracks(genre?: string, limit = 24): Promise<NormalizedTrack[]> {
  const cleanGenre = (genre ?? '').trim();
  const safeLimit = Math.max(1, Math.min(40, Math.floor(limit)));
  const cacheKey = `trending:${cleanGenre}:${safeLimit}`;
  const cached = getCache<NormalizedTrack[]>(cacheKey);
  if (cached) return cached;

  const host = await getAudiusHost();
  const params = new URLSearchParams({
    app_name: AUDIUS_APP_NAME,
    limit: String(safeLimit),
  });
  if (cleanGenre && cleanGenre.toLowerCase() !== 'all') {
    params.set('genre', cleanGenre);
  }

  let tracks: NormalizedTrack[] = [];
  try {
    const res = await fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
      `${host}/v1/tracks/trending?${params.toString()}`,
      8500
    );
    tracks = (res.data ?? [])
      .map(normalizeAudiusTrack)
      .filter((t): t is NormalizedTrack => t !== null);
  } catch {
    // Fallback to primary gateway once if cached discovery host misbehaved.
    if (host !== AUDIUS_PRIMARY_HOST) {
      const res = await fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
        `${AUDIUS_PRIMARY_HOST}/v1/tracks/trending?${params.toString()}`,
        8500
      );
      tracks = (res.data ?? [])
        .map(normalizeAudiusTrack)
        .filter((t): t is NormalizedTrack => t !== null);
    }
  }

  const jamendoId = (process.env.JAMENDO_CLIENT_ID ?? '').trim();
  if (jamendoId) {
    try {
      const jParams = new URLSearchParams({
        client_id: jamendoId,
        format: 'json',
        limit: '8',
        order: 'popularity_week',
        imagesize: '600',
      });
      const jRes = await fetchJsonWithTimeout<{ results?: Array<Record<string, unknown>> }>(
        `${JAMENDO_API_BASE}/tracks/?${jParams.toString()}`,
        6500
      );
      const jTracks = (jRes.results ?? [])
        .map(normalizeJamendoTrack)
        .filter((t): t is NormalizedTrack => t !== null);
      tracks = [...tracks, ...jTracks];
    } catch {
      // Optional Jamendo source failed silently; Audius results continue smoothly.
    }
  }

  setCache(cacheKey, tracks, 3 * 60 * 1000);
  return tracks;
}

export async function searchCatalog(
  query: string,
  sourceFilter: 'all' | CatalogSource = 'all'
): Promise<{
  tracks: NormalizedTrack[];
  artists: NormalizedArtist[];
}> {
  const cleanQuery = query.trim().slice(0, 120);
  if (!cleanQuery) return { tracks: [], artists: [] };

  const cacheKey = `search:${sourceFilter}:${cleanQuery.toLowerCase()}`;
  const cached = getCache<{ tracks: NormalizedTrack[]; artists: NormalizedArtist[] }>(cacheKey);
  if (cached) return cached;

  const includeAudius = sourceFilter === 'all' || sourceFilter === 'audius';
  const includeJamendo = sourceFilter === 'all' || sourceFilter === 'jamendo';
  const includeYoutube = sourceFilter === 'all' || sourceFilter === 'youtube';

  let tracks: NormalizedTrack[] = [];
  let artists: NormalizedArtist[] = [];

  const tasks: Array<Promise<void>> = [];

  if (includeAudius) {
    tasks.push(
      (async () => {
        const host = await getAudiusHost();
        const trackParams = new URLSearchParams({
          query: cleanQuery,
          app_name: AUDIUS_APP_NAME,
          limit: '18',
        });
        const artistParams = new URLSearchParams({
          query: cleanQuery,
          app_name: AUDIUS_APP_NAME,
          limit: '10',
        });

        const [trackRes, artistRes] = await Promise.allSettled([
          fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
            `${host}/v1/tracks/search?${trackParams.toString()}`,
            8500
          ),
          fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
            `${host}/v1/users/search?${artistParams.toString()}`,
            8500
          ),
        ]);

        if (trackRes.status === 'fulfilled') {
          tracks = [
            ...tracks,
            ...(trackRes.value.data ?? [])
              .map(normalizeAudiusTrack)
              .filter((t): t is NormalizedTrack => t !== null),
          ];
        }
        if (artistRes.status === 'fulfilled') {
          artists = [
            ...artists,
            ...(artistRes.value.data ?? [])
              .map(normalizeAudiusArtist)
              .filter((a): a is NormalizedArtist => a !== null),
          ];
        }
      })()
    );
  }

  if (includeJamendo) {
    const jamendoId = (process.env.JAMENDO_CLIENT_ID ?? '').trim();
    if (jamendoId) {
      tasks.push(
        (async () => {
          try {
            const jParams = new URLSearchParams({
              client_id: jamendoId,
              format: 'json',
              limit: '10',
              search: cleanQuery,
              imagesize: '600',
            });
            const jRes = await fetchJsonWithTimeout<{ results?: Array<Record<string, unknown>> }>(
              `${JAMENDO_API_BASE}/tracks/?${jParams.toString()}`,
              6500
            );
            const jTracks = (jRes.results ?? [])
              .map(normalizeJamendoTrack)
              .filter((t): t is NormalizedTrack => t !== null);
            tracks = [...tracks, ...jTracks];
          } catch {
            // Optional Jamendo skipped on failure.
          }
        })()
      );
    }
  }

  if (includeYoutube) {
    tasks.push(
      (async () => {
        try {
          const ytLimit = sourceFilter === 'youtube' ? 16 : 8;
          const ytTracks = await searchYouTubeTracks(cleanQuery, ytLimit);
          tracks = [...tracks, ...ytTracks];
        } catch {
          // YouTube metadata lookup skipped cleanly on transient error.
        }
      })()
    );
  }

  await Promise.allSettled(tasks);

  const result = { tracks, artists };
  setCache(cacheKey, result, 2 * 60 * 1000);
  return result;
}

export async function getArtistProfile(
  source: CatalogSource,
  artistId: string
): Promise<{ artist: NormalizedArtist | null; tracks: NormalizedTrack[] }> {
  if (!isValidCatalogId(artistId)) return { artist: null, tracks: [] };
  if (source === 'youtube') return { artist: null, tracks: [] };
  const cacheKey = `artist:${source}:${artistId}`;
  const cached = getCache<{ artist: NormalizedArtist | null; tracks: NormalizedTrack[] }>(cacheKey);
  if (cached) return cached;

  if (source === 'jamendo') {
    const jamendoId = (process.env.JAMENDO_CLIENT_ID ?? '').trim();
    if (!jamendoId) return { artist: null, tracks: [] };
    try {
      const jParams = new URLSearchParams({
        client_id: jamendoId,
        format: 'json',
        artist_id: artistId,
        limit: '25',
        order: 'releasedate_desc',
        imagesize: '600',
      });
      const jRes = await fetchJsonWithTimeout<{ results?: Array<Record<string, unknown>> }>(
        `${JAMENDO_API_BASE}/tracks/?${jParams.toString()}`,
        7500
      );
      const tracks = (jRes.results ?? [])
        .map(normalizeJamendoTrack)
        .filter((t): t is NormalizedTrack => t !== null);
      const first = tracks[0];
      const artist: NormalizedArtist | null = first
        ? {
            id: artistId,
            source: 'jamendo',
            name: first.artistName,
            handle: first.artistName.toLowerCase().replace(/\s+/g, ''),
            avatarUrl: first.coverUrl,
            coverUrl: first.coverUrl,
            followerCount: 0,
            trackCount: tracks.length,
            bio: 'Independent creator via Jamendo.',
          }
        : null;
      const result = { artist, tracks };
      setCache(cacheKey, result, 3 * 60 * 1000);
      return result;
    } catch {
      return { artist: null, tracks: [] };
    }
  }

  const host = await getAudiusHost();
  const [userRes, tracksRes] = await Promise.allSettled([
    fetchJsonWithTimeout<{ data?: Record<string, unknown> }>(
      `${host}/v1/users/${encodeURIComponent(artistId)}?app_name=${AUDIUS_APP_NAME}`,
      8000
    ),
    fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
      `${host}/v1/users/${encodeURIComponent(artistId)}/tracks?app_name=${AUDIUS_APP_NAME}&sort=date&limit=25`,
      8000
    ),
  ]);

  const artist =
    userRes.status === 'fulfilled' && userRes.value.data
      ? normalizeAudiusArtist(userRes.value.data)
      : null;
  const tracks =
    tracksRes.status === 'fulfilled'
      ? (tracksRes.value.data ?? [])
          .map(normalizeAudiusTrack)
          .filter((t): t is NormalizedTrack => t !== null)
      : [];

  const result = { artist, tracks };
  setCache(cacheKey, result, 3 * 60 * 1000);
  return result;
}

export async function getLatestArtistTrack(
  source: CatalogSource,
  artistId: string
): Promise<NormalizedTrack | null> {
  if (!isValidCatalogId(artistId)) return null;
  if (source === 'youtube') return null;
  if (source === 'jamendo') {
    const jamendoId = (process.env.JAMENDO_CLIENT_ID ?? '').trim();
    if (!jamendoId) return null;
    try {
      const jParams = new URLSearchParams({
        client_id: jamendoId,
        format: 'json',
        artist_id: artistId,
        limit: '1',
        order: 'releasedate_desc',
        imagesize: '600',
      });
      const jRes = await fetchJsonWithTimeout<{ results?: Array<Record<string, unknown>> }>(
        `${JAMENDO_API_BASE}/tracks/?${jParams.toString()}`,
        6500
      );
      const first = jRes.results?.[0];
      return first ? normalizeJamendoTrack(first) : null;
    } catch {
      return null;
    }
  }

  const host = await getAudiusHost();
  try {
    const res = await fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
      `${host}/v1/users/${encodeURIComponent(artistId)}/tracks?app_name=${AUDIUS_APP_NAME}&sort=date&limit=1`,
      6500
    );
    const first = res.data?.[0];
    return first ? normalizeAudiusTrack(first) : null;
  } catch {
    return null;
  }
}

export async function resolveStreamUrl(source: CatalogSource, trackId: string): Promise<string | null> {
  if (!isValidCatalogId(trackId)) return null;
  if (source === 'youtube') return null;

  if (source === 'jamendo') {
    const jamendoId = (process.env.JAMENDO_CLIENT_ID ?? '').trim();
    if (!jamendoId) return null;
    try {
      const jParams = new URLSearchParams({
        client_id: jamendoId,
        format: 'json',
        id: trackId,
      });
      const jRes = await fetchJsonWithTimeout<{ results?: Array<Record<string, unknown>> }>(
        `${JAMENDO_API_BASE}/tracks/?${jParams.toString()}`,
        6500
      );
      const audio = jRes.results?.[0]?.audio;
      if (typeof audio === 'string' && isSafeUpstreamUrl(audio)) {
        return audio;
      }
      return null;
    } catch {
      return null;
    }
  }

  const host = await getAudiusHost();
  const primaryStream = `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=${AUDIUS_APP_NAME}`;
  return isSafeUpstreamUrl(primaryStream) ? primaryStream : null;
}

export function isJamendoEnabled(): boolean {
  return Boolean((process.env.JAMENDO_CLIENT_ID ?? '').trim());
}
