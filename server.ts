import 'dotenv/config';
import express from 'express';
import path from 'path';
import { Readable } from 'stream';
import { createServer as createViteServer } from 'vite';
import {
  getArtistProfile,
  getLatestArtistTrack,
  getTrendingTracks,
  isJamendoEnabled,
  isSafeUpstreamUrl,
  isValidCatalogId,
  isValidSource,
  resolveStreamUrl,
  searchCatalog,
} from './server/catalog.ts';
import { broadcastEvent, registerSseClient } from './server/events.ts';
import {
  matchPlaylistEntries,
  parsePlaylistContent,
  parsePublicPlaylistUrl,
} from './server/importer.ts';
import { lookupLyrics } from './server/lyrics.ts';
import { isYouTubeApiConfigured, searchYouTubeTracks } from './server/youtube.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function fetchWithSafeRedirects(
  initialUrl: string,
  headers: Record<string, string>,
  maxRedirects = 5
): Promise<Response> {
  let currentUrl = initialUrl;
  for (let i = 0; i <= maxRedirects; i += 1) {
    if (!isSafeUpstreamUrl(currentUrl)) {
      throw new Error('Blocked unsafe redirect target');
    }
    const res = await fetch(currentUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Redirect without location header');
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error('Too many redirects');
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      sources: {
        audius: true,
        jamendo: isJamendoEnabled(),
        youtube: true,
        youtubeApi: isYouTubeApiConfigured(),
      },
    });
  });

  app.get('/api/events', (_req, res) => {
    registerSseClient(res);
  });

  app.get('/api/discover', async (req, res) => {
    try {
      const genre = typeof req.query.genre === 'string' ? req.query.genre : undefined;
      const limitRaw = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 24;
      const tracks = await getTrendingTracks(genre, Number.isFinite(limitRaw) ? limitRaw : 24);
      res.json({ tracks, jamendoEnabled: isJamendoEnabled() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to fetch catalog';
      res.status(502).json({ error: message, tracks: [] });
    }
  });

  app.get('/api/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const rawSource = typeof req.query.source === 'string' ? req.query.source : 'all';
      const sourceFilter =
        rawSource === 'audius' || rawSource === 'jamendo' || rawSource === 'youtube'
          ? rawSource
          : 'all';
      if (!q.trim()) {
        res.json({ tracks: [], artists: [] });
        return;
      }
      const results = await searchCatalog(q, sourceFilter);
      res.json(results);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Search failed';
      res.status(502).json({ error: message, tracks: [], artists: [] });
    }
  });

  app.get('/api/youtube/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limitRaw = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 12;
    if (!q.trim()) {
      res.json({ tracks: [], usingDataApi: isYouTubeApiConfigured() });
      return;
    }
    try {
      const tracks = await searchYouTubeTracks(q, Number.isFinite(limitRaw) ? limitRaw : 12);
      res.json({ tracks, usingDataApi: isYouTubeApiConfigured() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'YouTube search failed';
      res.status(502).json({ error: message, tracks: [] });
    }
  });

  app.get('/api/artists/:source/:artistId', async (req, res) => {
    const { source, artistId } = req.params;
    if (!isValidSource(source) || !isValidCatalogId(artistId)) {
      res.status(400).json({ error: 'Invalid source or artist ID' });
      return;
    }
    try {
      const data = await getArtistProfile(source, artistId);
      if (!data.artist) {
        res.status(404).json({ error: 'Artist not found', artist: null, tracks: [] });
        return;
      }
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load artist';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/lyrics', async (req, res) => {
    const trackName = typeof req.query.track_name === 'string' ? req.query.track_name : '';
    const artistName = typeof req.query.artist_name === 'string' ? req.query.artist_name : '';
    const albumName = typeof req.query.album_name === 'string' ? req.query.album_name : '';
    const durationRaw = typeof req.query.duration === 'string' ? Number.parseFloat(req.query.duration) : 0;

    if (!trackName.trim() || !artistName.trim()) {
      res.status(400).json({ mode: 'none', syncedLyrics: '', plainLyrics: '', instrumental: false });
      return;
    }

    broadcastEvent({
      type: 'lyrics',
      message: `Looking up lyrics for ${trackName}`,
    });

    const result = await lookupLyrics({
      trackName,
      artistName,
      albumName,
      duration: durationRaw,
    });
    res.json(result);
  });

  app.get('/api/stream/:source/:trackId', async (req, res) => {
    const { source, trackId } = req.params;
    if (source === 'youtube') {
      res.status(400).json({ error: 'YouTube tracks play through the official browser IFrame player.' });
      return;
    }
    if (!isValidSource(source) || !isValidCatalogId(trackId)) {
      res.status(400).json({ error: 'Invalid source or track ID' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    try {
      broadcastEvent({
        type: 'stream',
        message: 'Resolving audio stream',
        source,
        trackId,
      });

      const resolvedUrl = await resolveStreamUrl(source, trackId);
      if (!resolvedUrl) {
        res.status(404).json({ error: 'Track stream unavailable' });
        return;
      }

      const upstreamHeaders: Record<string, string> = {
        'User-Agent': 'ObsidianPlayer/1.0',
        Accept: 'audio/*,*/*;q=0.8',
      };
      if (typeof req.headers.range === 'string') {
        upstreamHeaders.Range = req.headers.range;
      }

      const upstreamRes = await fetchWithSafeRedirects(resolvedUrl, upstreamHeaders);
      if (!upstreamRes.ok && upstreamRes.status !== 206) {
        broadcastEvent({
          type: 'status',
          message: `Stream returned status ${upstreamRes.status}`,
          source,
          trackId,
        });
        res.status(upstreamRes.status === 404 ? 404 : 502).json({
          error: `Upstream audio returned ${upstreamRes.status}`,
        });
        return;
      }

      res.status(upstreamRes.status);
      const contentType = upstreamRes.headers.get('content-type') ?? 'audio/mpeg';
      const contentLength = upstreamRes.headers.get('content-length');
      const contentRange = upstreamRes.headers.get('content-range');
      const acceptRanges = upstreamRes.headers.get('accept-ranges') ?? 'bytes';

      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', acceptRanges);
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Cache-Control', 'public, max-age=180');

      broadcastEvent({
        type: 'stream',
        message: 'Streaming ready',
        source,
        trackId,
      });

      if (!upstreamRes.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstreamRes.body as unknown as import('stream/web').ReadableStream);
      req.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } catch (err) {
      broadcastEvent({
        type: 'status',
        message: 'Stream connection interrupted',
        source,
        trackId,
      });
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Stream proxy failure';
        res.status(502).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  app.post('/api/releases/check', async (req, res) => {
    const body = req.body as { artists?: unknown };
    if (!Array.isArray(body?.artists)) {
      res.status(400).json({ error: 'Expected artists array', drops: [] });
      return;
    }

    const uniqueArtists = new Map<string, { source: 'audius' | 'jamendo'; artistId: string; lastSeenTrackId: string }>();
    for (const item of body.artists.slice(0, 25)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const source = typeof rec.source === 'string' ? rec.source : '';
      const artistId = typeof rec.artistId === 'string' ? rec.artistId : '';
      const lastSeenTrackId = typeof rec.lastSeenTrackId === 'string' ? rec.lastSeenTrackId : '';
      if ((source !== 'audius' && source !== 'jamendo') || !isValidCatalogId(artistId)) continue;
      uniqueArtists.set(`${source}:${artistId}`, { source, artistId, lastSeenTrackId });
    }

    const checks = Array.from(uniqueArtists.values());
    const results = await Promise.allSettled(
      checks.map(async (entry) => {
        const latest = await getLatestArtistTrack(entry.source, entry.artistId);
        if (!latest) return null;
        if (entry.lastSeenTrackId && latest.id === entry.lastSeenTrackId) {
          return null;
        }
        return {
          source: entry.source,
          artistId: entry.artistId,
          track: latest,
          isInitialBaseline: !entry.lastSeenTrackId,
        };
      })
    );

    const drops: Array<{ source: string; artistId: string; track: unknown; isInitialBaseline: boolean }> = [];
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value) {
        drops.push(result.value);
        if (!result.value.isInitialBaseline) {
          broadcastEvent({
            type: 'release',
            message: `New drop from ${result.value.track.artistName}: ${result.value.track.title}`,
            source: result.value.source,
            trackId: result.value.track.id,
          });
        }
      }
    }

    res.json({ checkedCount: checks.length, drops });
  });

  app.post('/api/import/parse', async (req, res) => {
    const body = req.body as { url?: unknown; content?: unknown; filename?: unknown };
    try {
      if (typeof body?.url === 'string' && body.url.trim()) {
        const result = await parsePublicPlaylistUrl(body.url.trim());
        res.json(result);
        return;
      }
      if (typeof body?.content === 'string' && body.content.trim()) {
        const safeFilename = typeof body.filename === 'string' ? body.filename.slice(0, 120) : '';
        const entries = parsePlaylistContent(body.content.slice(0, 500_000), safeFilename);
        res.json({ playlistTitle: safeFilename.replace(/\.[^.]+$/, '') || 'Imported Playlist', entries });
        return;
      }
      res.status(400).json({ error: 'Provide a public playlist URL or file content.', entries: [] });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to parse playlist';
      res.status(400).json({ error: message, entries: [] });
    }
  });

  app.post('/api/import/match', async (req, res) => {
    const body = req.body as { entries?: unknown };
    if (!Array.isArray(body?.entries) || body.entries.length === 0) {
      res.status(400).json({ error: 'Expected non-empty entries array.', matches: [] });
      return;
    }
    try {
      const matches = await matchPlaylistEntries(body.entries);
      res.json({ matches });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Matching failed';
      res.status(502).json({ error: message, matches: [] });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Obsidian server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Obsidian server:', err);
  process.exit(1);
});
