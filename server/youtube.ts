import {
  extractYouTubeVideosFromInitialData,
  isValidYouTubeVideoId,
  parseIsoDuration,
} from '../src/utils/youtube.ts';

export interface YouTubeNormalizedTrack {
  id: string;
  source: 'youtube';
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
  attributionUrl: string;
}

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

interface CacheEntry {
  tracks: YouTubeNormalizedTrack[];
  expiresAt: number;
}

const ytSearchCache = new Map<string, CacheEntry>();

function setYtCache(key: string, tracks: YouTubeNormalizedTrack[]): void {
  if (ytSearchCache.size >= 120) {
    const first = ytSearchCache.keys().next().value;
    if (first) ytSearchCache.delete(first);
  }
  ytSearchCache.set(key, { tracks, expiresAt: Date.now() + 5 * 60 * 1000 });
}

function getYtCache(key: string): YouTubeNormalizedTrack[] | null {
  const hit = ytSearchCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    ytSearchCache.delete(key);
    return null;
  }
  return hit.tracks;
}

export function isYouTubeApiConfigured(): boolean {
  return Boolean((process.env.YOUTUBE_API_KEY ?? '').trim());
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function searchViaYouTubeDataApi(
  query: string,
  apiKey: string,
  limit: number
): Promise<YouTubeNormalizedTrack[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const searchParams = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      videoCategoryId: '10', // Music category
      maxResults: String(Math.max(1, Math.min(20, limit))),
      q: query,
      key: apiKey,
    });
    const searchRes = await fetch(`${YOUTUBE_API_BASE}/search?${searchParams.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!searchRes.ok) {
      throw new Error(`YouTube API returned ${searchRes.status}`);
    }
    const searchData = (await searchRes.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelId?: string;
          channelTitle?: string;
          publishedAt?: string;
          thumbnails?: {
            high?: { url?: string };
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
      }>;
    };

    const items = (searchData.items ?? []).filter((item) =>
      isValidYouTubeVideoId(item.id?.videoId ?? '')
    );
    if (items.length === 0) return [];

    // Fetch exact durations via /videos
    const ids = items.map((i) => i.id!.videoId!).join(',');
    const durationMap = new Map<string, number>();
    try {
      const detailParams = new URLSearchParams({
        part: 'contentDetails',
        id: ids,
        key: apiKey,
      });
      const detailRes = await fetch(`${YOUTUBE_API_BASE}/videos?${detailParams.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (detailRes.ok) {
        const detailJson = (await detailRes.json()) as {
          items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
        };
        for (const d of detailJson.items ?? []) {
          if (d.id) {
            durationMap.set(d.id, parseIsoDuration(d.contentDetails?.duration));
          }
        }
      }
    } catch {
      // Duration lookup is optional; player fills exact duration once loaded.
    }

    return items.map((item): YouTubeNormalizedTrack => {
      const videoId = item.id!.videoId!;
      const sn = item.snippet ?? {};
      const thumb =
        sn.thumbnails?.high?.url ||
        sn.thumbnails?.medium?.url ||
        sn.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      return {
        id: videoId,
        source: 'youtube',
        title: decodeBasicEntities(sn.title || 'YouTube Track').slice(0, 180),
        artistId: (sn.channelId || 'youtube').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'youtube',
        artistName: decodeBasicEntities(sn.channelTitle || 'YouTube').slice(0, 120),
        artistAvatar: thumb.startsWith('https://') ? thumb : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        albumName: 'YouTube',
        coverUrl: thumb.startsWith('https://') ? thumb : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        duration: durationMap.get(videoId) ?? 0,
        genre: 'YouTube',
        bpm: null,
        releaseDate: (sn.publishedAt || '').slice(0, 40),
        attributionUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    });
  } finally {
    clearTimeout(timer);
  }
}

async function searchViaPublicYouTubeResults(
  query: string,
  limit: number
): Promise<YouTubeNormalizedTrack[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%3D%3D`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'text/html',
      },
    });
    if (!res.ok) return [];
    const html = (await res.text()).slice(0, 2_000_000);

    const marker = 'var ytInitialData = ';
    const idx = html.indexOf(marker);
    if (idx < 0) return [];
    const jsonStart = idx + marker.length;
    const endIdx = html.indexOf(';</script>', jsonStart);
    if (endIdx < 0) return [];

    const parsed = JSON.parse(html.slice(jsonStart, endIdx)) as unknown;
    const videos = extractYouTubeVideosFromInitialData(parsed, limit);

    return videos.map((v): YouTubeNormalizedTrack => ({
      id: v.id,
      source: 'youtube',
      title: v.title,
      artistId: v.channelId,
      artistName: v.channelName,
      artistAvatar: v.thumbnailUrl,
      albumName: 'YouTube',
      coverUrl: v.thumbnailUrl,
      duration: v.duration,
      genre: 'YouTube',
      bpm: null,
      releaseDate: v.publishedText,
      attributionUrl: `https://www.youtube.com/watch?v=${v.id}`,
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Searches YouTube for public embeddable video IDs & metadata only.
 * Playback runs legitimately through the official YouTube IFrame Player API in the browser.
 */
export async function searchYouTubeTracks(
  query: string,
  limit = 12
): Promise<YouTubeNormalizedTrack[]> {
  const cleanQuery = query.trim().slice(0, 120);
  if (!cleanQuery) return [];
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const cacheKey = `${cleanQuery.toLowerCase()}:${safeLimit}`;
  const cached = getYtCache(cacheKey);
  if (cached) return cached;

  const apiKey = (process.env.YOUTUBE_API_KEY ?? '').trim();
  let tracks: YouTubeNormalizedTrack[] = [];

  if (apiKey) {
    try {
      tracks = await searchViaYouTubeDataApi(cleanQuery, apiKey, safeLimit);
    } catch {
      tracks = await searchViaPublicYouTubeResults(cleanQuery, safeLimit);
    }
  } else {
    tracks = await searchViaPublicYouTubeResults(cleanQuery, safeLimit);
  }

  if (tracks.length > 0) {
    setYtCache(cacheKey, tracks);
  }
  return tracks;
}
