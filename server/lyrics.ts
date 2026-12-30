export interface LyricsResult {
  mode: 'synced' | 'plain' | 'none';
  syncedLyrics: string;
  plainLyrics: string;
  instrumental: boolean;
  trackName?: string;
  artistName?: string;
}

interface LrcCacheEntry {
  result: LyricsResult;
  expiresAt: number;
}

const LRCLIB_BASE = 'https://lrclib.net/api';
const USER_AGENT = 'ObsidianPlayer/1.0 (https://audius.co)';
const lyricsCache = new Map<string, LrcCacheEntry>();
const MAX_CACHE = 250;

function saveLyricsCache(key: string, result: LyricsResult, ttlMs: number): void {
  if (lyricsCache.size >= MAX_CACHE) {
    const oldest = lyricsCache.keys().next().value;
    if (oldest) lyricsCache.delete(oldest);
  }
  lyricsCache.set(key, { result, expiresAt: Date.now() + ttlMs });
}

interface LrcLibTrackRecord {
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

function toLyricsResult(record: LrcLibTrackRecord | null): LyricsResult {
  if (!record) {
    return { mode: 'none', syncedLyrics: '', plainLyrics: '', instrumental: false };
  }
  const synced = typeof record.syncedLyrics === 'string' ? record.syncedLyrics.trim() : '';
  const plain = typeof record.plainLyrics === 'string' ? record.plainLyrics.trim() : '';
  const instrumental = Boolean(record.instrumental);

  if (synced) {
    return {
      mode: 'synced',
      syncedLyrics: synced,
      plainLyrics: plain,
      instrumental,
      trackName: record.trackName,
      artistName: record.artistName,
    };
  }
  if (plain) {
    return {
      mode: 'plain',
      syncedLyrics: '',
      plainLyrics: plain,
      instrumental,
      trackName: record.trackName,
      artistName: record.artistName,
    };
  }
  return {
    mode: 'none',
    syncedLyrics: '',
    plainLyrics: '',
    instrumental,
    trackName: record.trackName,
    artistName: record.artistName,
  };
}

async function fetchLrcJson(url: string): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      return { status: res.status, data: null };
    }
    return { status: res.status, data: await res.json() };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupLyrics(params: {
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
}): Promise<LyricsResult> {
  const trackName = params.trackName.trim().slice(0, 160);
  const artistName = params.artistName.trim().slice(0, 160);
  const albumName = (params.albumName ?? '').trim().slice(0, 160);
  const duration = Number.isFinite(params.duration) && (params.duration ?? 0) > 0 ? Math.round(params.duration!) : 0;

  if (!trackName || !artistName) {
    return { mode: 'none', syncedLyrics: '', plainLyrics: '', instrumental: false };
  }

  const cacheKey = `${artistName.toLowerCase()}::${trackName.toLowerCase()}::${duration}`;
  const cached = lyricsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  try {
    const getParams = new URLSearchParams({
      track_name: trackName,
      artist_name: artistName,
    });
    if (albumName) getParams.set('album_name', albumName);
    if (duration > 0) getParams.set('duration', String(duration));

    const exact = await fetchLrcJson(`${LRCLIB_BASE}/get?${getParams.toString()}`);
    if (exact.status === 200 && exact.data && typeof exact.data === 'object') {
      const result = toLyricsResult(exact.data as LrcLibTrackRecord);
      saveLyricsCache(cacheKey, result, result.mode === 'none' ? 15 * 60 * 1000 : 6 * 60 * 60 * 1000);
      return result;
    }

    // Fallback to LRCLIB search and select closest duration match
    const searchParams = new URLSearchParams({
      track_name: trackName,
      artist_name: artistName,
    });
    const search = await fetchLrcJson(`${LRCLIB_BASE}/search?${searchParams.toString()}`);
    if (search.status === 200 && Array.isArray(search.data) && search.data.length > 0) {
      const records = search.data as LrcLibTrackRecord[];
      const withLyrics = records.filter((r) => (r.syncedLyrics && r.syncedLyrics.trim()) || (r.plainLyrics && r.plainLyrics.trim()));
      const pool = withLyrics.length > 0 ? withLyrics : records;

      pool.sort((a, b) => {
        const aSynced = a.syncedLyrics?.trim() ? 0 : 1;
        const bSynced = b.syncedLyrics?.trim() ? 0 : 1;
        if (duration > 0) {
          const da = Math.abs((a.duration ?? duration) - duration);
          const db = Math.abs((b.duration ?? duration) - duration);
          if (Math.abs(da - db) > 4) return da - db;
        }
        return aSynced - bSynced;
      });

      const result = toLyricsResult(pool[0]);
      saveLyricsCache(cacheKey, result, result.mode === 'none' ? 15 * 60 * 1000 : 6 * 60 * 60 * 1000);
      return result;
    }
  } catch {
    // Graceful empty state on upstream timeout or network error.
  }

  const empty: LyricsResult = { mode: 'none', syncedLyrics: '', plainLyrics: '', instrumental: false };
  saveLyricsCache(cacheKey, empty, 5 * 60 * 1000);
  return empty;
}
