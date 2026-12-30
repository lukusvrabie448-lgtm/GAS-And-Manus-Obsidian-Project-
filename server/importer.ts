import { getAudiusHost, isSafeUpstreamUrl, searchCatalog, type NormalizedTrack } from './catalog.ts';
import { parsePlaylistContent, scoreTrackMatch, type ParsedPlaylistEntry } from '../src/utils/playlistParser.ts';

const ALLOWED_PLAYLIST_HOSTS = [
  'audius.co',
  'www.audius.co',
  'open.spotify.com',
  'music.youtube.com',
  'www.youtube.com',
  'youtube.com',
  'music.apple.com',
  'soundcloud.com',
  'www.soundcloud.com',
  'deezer.com',
  'www.deezer.com',
  'tidal.com',
  'listen.tidal.com',
];

function isAllowedPlaylistUrl(rawUrl: string): URL | null {
  if (!isSafeUpstreamUrl(rawUrl)) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_PLAYLIST_HOSTS.includes(host)) return null;
  return parsed;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function extractTracksFromHtml(html: string): { playlistTitle: string; entries: ParsedPlaylistEntry[] } {
  const titleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
    ?? html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const playlistTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s*[-|]\s*(Spotify|YouTube|Apple Music|SoundCloud|Audius).*$/i, '').trim() : 'Imported Playlist';

  const entries: ParsedPlaylistEntry[] = [];
  const seen = new Set<string>();
  const pushEntry = (title: string, artist: string) => {
    const cleanTitle = decodeHtmlEntities(title).trim().slice(0, 160);
    const cleanArtist = decodeHtmlEntities(artist).trim().slice(0, 120);
    if (!cleanTitle) return;
    const key = `${cleanTitle.toLowerCase()}::${cleanArtist.toLowerCase()}`;
    if (seen.has(key) || entries.length >= 40) return;
    seen.add(key);
    entries.push({ title: cleanTitle, artist: cleanArtist });
  };

  // 1. Parse JSON-LD structured track lists (used by Apple Music, SoundCloud, some Spotify/Deezer pages)
  const ldMatches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const match of ldMatches) {
    try {
      const json = JSON.parse(match[1]) as Record<string, unknown>;
      const items = Array.isArray(json.track)
        ? json.track
        : json.track && typeof json.track === 'object' && Array.isArray((json.track as Record<string, unknown>).itemListElement)
          ? ((json.track as Record<string, unknown>).itemListElement as unknown[])
          : Array.isArray(json.itemListElement)
            ? json.itemListElement
            : [];
      for (const raw of items) {
        if (!raw || typeof raw !== 'object') continue;
        const obj = raw as Record<string, unknown>;
        const item = (obj.item && typeof obj.item === 'object' ? obj.item : obj) as Record<string, unknown>;
        const name = typeof item.name === 'string' ? item.name : '';
        const byArtist = item.byArtist as Record<string, unknown> | Array<Record<string, unknown>> | string | undefined;
        let artist = '';
        if (typeof byArtist === 'string') artist = byArtist;
        else if (Array.isArray(byArtist) && typeof byArtist[0]?.name === 'string') artist = byArtist[0].name;
        else if (byArtist && !Array.isArray(byArtist) && typeof byArtist === 'object' && typeof byArtist.name === 'string') artist = byArtist.name;
        if (name) pushEntry(name, artist);
      }
    } catch {
      // Skip malformed JSON-LD blocks
    }
  }

  // 2. Fallback: meta music:song / twitter / og track hints
  if (entries.length === 0) {
    const metaDescriptions = html.matchAll(/<meta[^>]+name=["']music:song["'][^>]+content=["']([^"']+)["']/gi);
    for (const m of metaDescriptions) {
      const slug = m[1].split('/').filter(Boolean).pop() ?? '';
      if (slug && !slug.includes('.')) {
        pushEntry(slug.replace(/[-_]+/g, ' '), '');
      }
    }
  }

  // 3. Fallback: Spotify / SoundCloud embedded song titles in description/body patterns
  if (entries.length === 0) {
    const songTitleRegex = /"trackName"\s*:\s*"([^"]{2,120})"\s*,\s*"artistName"\s*:\s*"([^"]{1,100})"/g;
    for (const m of html.matchAll(songTitleRegex)) {
      pushEntry(m[1], m[2]);
    }
  }

  return { playlistTitle, entries };
}

export async function parsePublicPlaylistUrl(rawUrl: string): Promise<{
  playlistTitle: string;
  entries: ParsedPlaylistEntry[];
  warning?: string;
}> {
  const parsedUrl = isAllowedPlaylistUrl(rawUrl.trim());
  if (!parsedUrl) {
    throw new Error(
      'Supported public playlist links: Audius, Spotify, YouTube Music, Apple Music, SoundCloud, Deezer, or Tidal.'
    );
  }

  const host = parsedUrl.hostname.toLowerCase();

  // Direct Audius playlist lookup via official Audius API v1
  if (host === 'audius.co' || host === 'www.audius.co') {
    const parts = parsedUrl.pathname.split('/').filter(Boolean);
    const playlistIdx = parts.indexOf('playlist');
    if (playlistIdx >= 0 && parts[playlistIdx + 1]) {
      const slugOrId = parts[playlistIdx + 1];
      const apiHost = await getAudiusHost();
      const searchRes = await fetch(
        `${apiHost}/v1/playlists/search?query=${encodeURIComponent(slugOrId.replace(/-/g, ' '))}&app_name=obsidian_player&limit=5`,
        { headers: { Accept: 'application/json', 'User-Agent': 'ObsidianPlayer/1.0' } }
      );
      if (searchRes.ok) {
        const payload = (await searchRes.json()) as { data?: Array<{ id?: string; playlist_name?: string }> };
        const first = payload.data?.[0];
        if (first?.id) {
          const tracksRes = await fetch(
            `${apiHost}/v1/playlists/${encodeURIComponent(first.id)}/tracks?app_name=obsidian_player`,
            { headers: { Accept: 'application/json', 'User-Agent': 'ObsidianPlayer/1.0' } }
          );
          if (tracksRes.ok) {
            const tracksJson = (await tracksRes.json()) as {
              data?: Array<{ title?: string; duration?: number; user?: { name?: string } }>;
            };
            const entries: ParsedPlaylistEntry[] = (tracksJson.data ?? [])
              .slice(0, 50)
              .map((t) => ({
                title: t.title ?? '',
                artist: t.user?.name ?? '',
                duration: t.duration,
              }))
              .filter((e) => Boolean(e.title));
            if (entries.length > 0) {
              return {
                playlistTitle: first.playlist_name || 'Audius Playlist',
                entries,
              };
            }
          }
        }
      }
    }
  }

  // Safe fetch of public playlist page metadata (strict timeout + redirect validation + body size limit)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    let currentUrl = parsedUrl.toString();
    let res: Response | null = null;
    for (let hop = 0; hop <= 4; hop += 1) {
      if (!isAllowedPlaylistUrl(currentUrl)) {
        throw new Error('Blocked redirect to unsupported playlist host.');
      }
      const attempt = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ObsidianPlayer/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (attempt.status >= 300 && attempt.status < 400) {
        const location = attempt.headers.get('location');
        if (!location) {
          throw new Error('Playlist host returned an invalid redirect.');
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }
      res = attempt;
      break;
    }
    if (!res) {
      throw new Error('Too many redirects while loading playlist URL.');
    }
    if (!res.ok) {
      throw new Error(`Playlist host returned status ${res.status}. Try exporting a CSV, M3U, JSON, or TXT file instead.`);
    }
    const text = (await res.text()).slice(0, 1_500_000);
    const extracted = extractTracksFromHtml(text);

    if (extracted.entries.length === 0) {
      // Try Spotify oEmbed title fallback to give helpful guidance
      return {
        playlistTitle: extracted.playlistTitle,
        entries: [],
        warning:
          'This platform hides track lists from public HTML. Export the playlist as CSV, M3U, JSON, or paste "Artist - Title" lines into the File / Text tab to match every track.',
      };
    }

    return extracted;
  } finally {
    clearTimeout(timer);
  }
}

export interface MatchedImportItem {
  query: ParsedPlaylistEntry;
  bestMatch: NormalizedTrack | null;
  confidence: 'exact' | 'close' | 'low' | 'none';
  score: number;
  alternates: NormalizedTrack[];
}

export async function matchPlaylistEntries(rawEntries: unknown[]): Promise<MatchedImportItem[]> {
  const entries: ParsedPlaylistEntry[] = [];
  for (const raw of rawEntries.slice(0, 40)) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 160) : '';
    const artist = typeof rec.artist === 'string' ? rec.artist.trim().slice(0, 120) : '';
    const duration = typeof rec.duration === 'number' && Number.isFinite(rec.duration) ? rec.duration : undefined;
    if (!title) continue;
    entries.push({ title, artist, duration });
  }

  // Run matches with bounded concurrency (4 at a time) to stay polite to Audius & Jamendo
  const results: MatchedImportItem[] = [];
  const batchSize = 4;

  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    const settled = await Promise.all(
      batch.map(async (entry): Promise<MatchedImportItem> => {
        const searchQuery = [entry.artist, entry.title].filter(Boolean).join(' ').slice(0, 120);
        try {
          const { tracks } = await searchCatalog(searchQuery);
          const best = scoreTrackMatch(entry, tracks);
          if (!best) {
            return {
              query: entry,
              bestMatch: null,
              confidence: 'none',
              score: 0,
              alternates: [],
            };
          }
          const alternates = tracks
            .filter((t) => !(t.source === best.track.source && t.id === best.track.id))
            .slice(0, 4);
          return {
            query: entry,
            bestMatch: best.track,
            confidence: best.confidence,
            score: best.score,
            alternates,
          };
        } catch {
          return {
            query: entry,
            bestMatch: null,
            confidence: 'none',
            score: 0,
            alternates: [],
          };
        }
      })
    );
    results.push(...settled);
  }

  return results;
}

export { parsePlaylistContent };
