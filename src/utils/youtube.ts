export const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function isValidYouTubeVideoId(id: string): boolean {
  return typeof id === 'string' && YOUTUBE_ID_REGEX.test(id);
}

/**
 * Parses ISO-8601 YouTube duration strings like "PT3M42S" or "PT1H2M5S" into seconds.
 */
export function parseIsoDuration(iso: string | undefined | null): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const hours = Number.parseInt(match[1] ?? '0', 10) || 0;
  const mins = Number.parseInt(match[2] ?? '0', 10) || 0;
  const secs = Number.parseInt(match[3] ?? '0', 10) || 0;
  return hours * 3600 + mins * 60 + secs;
}

/**
 * Parses human duration strings like "3:42" or "1:02:15" into seconds.
 */
export function parseDurationText(text: string | undefined | null): number {
  if (!text || typeof text !== 'string') return 0;
  const parts = text
    .trim()
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return 0;
  }
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

export function pickNearestYouTubeRate(rate: number): number {
  const allowed = [0.5, 0.75, 1, 1.25, 1.5, 2];
  let best = 1;
  let minDiff = Infinity;
  for (const r of allowed) {
    const diff = Math.abs(rate - r);
    if (diff < minDiff) {
      minDiff = diff;
      best = r;
    }
  }
  return best;
}

export interface ParsedYouTubeVideoItem {
  id: string;
  title: string;
  channelName: string;
  channelId: string;
  thumbnailUrl: string;
  duration: number;
  publishedText: string;
}

function readRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const rec = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof rec.simpleText === 'string') return rec.simpleText.trim();
  if (Array.isArray(rec.runs)) {
    return rec.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

/**
 * Extracts public videoRenderer entries from YouTube search page ytInitialData JSON.
 */
export function extractYouTubeVideosFromInitialData(
  data: unknown,
  limit = 16
): ParsedYouTubeVideoItem[] {
  const results: ParsedYouTubeVideoItem[] = [];
  const seen = new Set<string>();

  const walk = (node: unknown) => {
    if (results.length >= limit || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (results.length >= limit) break;
        walk(item);
      }
      return;
    }

    const rec = node as Record<string, unknown>;
    if (rec.videoRenderer && typeof rec.videoRenderer === 'object') {
      const vr = rec.videoRenderer as Record<string, unknown>;
      const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
      if (isValidYouTubeVideoId(videoId) && !seen.has(videoId)) {
        const title = readRunsText(vr.title);
        const channelName = readRunsText(vr.ownerText) || readRunsText(vr.longBylineText) || 'YouTube';
        const duration = parseDurationText(readRunsText(vr.lengthText));
        // Skip live streams without fixed duration or empty titles
        if (title) {
          seen.add(videoId);
          const ownerRuns = (vr.ownerText as { runs?: Array<{ navigationEndpoint?: { browseEndpoint?: { browseId?: string } } }> } | undefined)?.runs;
          const channelId = ownerRuns?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || 'youtube';
          const thumbList = (vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails;
          const rawThumb =
            Array.isArray(thumbList) && thumbList.length > 0
              ? thumbList[thumbList.length - 1]?.url
              : undefined;
          const thumbnailUrl =
            typeof rawThumb === 'string' && rawThumb.startsWith('https://')
              ? rawThumb
              : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

          results.push({
            id: videoId,
            title: title.slice(0, 180),
            channelName: channelName.slice(0, 120),
            channelId: String(channelId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'youtube',
            thumbnailUrl,
            duration,
            publishedText: readRunsText(vr.publishedTimeText).slice(0, 40),
          });
        }
      }
      return;
    }

    for (const val of Object.values(rec)) {
      if (results.length >= limit) break;
      if (val && typeof val === 'object') walk(val);
    }
  };

  walk(data);
  return results;
}
