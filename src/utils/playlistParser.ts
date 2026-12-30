export interface ParsedPlaylistEntry {
  title: string;
  artist: string;
  duration?: number;
}

export interface ScoredTrackCandidate<T extends { title: string; artistName: string; duration?: number }> {
  track: T;
  score: number;
  confidence: 'exact' | 'close' | 'low';
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\(feat\.?[^)]*\)|\[feat\.?[^\]]*\]|\bfeat\.?\s+[^-]+/gi, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseCsvPlaylist(content: string): ParsedPlaylistEntry[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const headerFields = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const titleIdx = headerFields.findIndex((h) =>
    ['trackname', 'title', 'track', 'song', 'name'].includes(h)
  );
  const artistIdx = headerFields.findIndex((h) =>
    ['artistname', 'artistnames', 'artist', 'artists', 'performer'].includes(h)
  );
  const durIdx = headerFields.findIndex((h) =>
    ['durationms', 'duration', 'length', 'seconds'].includes(h)
  );

  const hasHeader = titleIdx >= 0;
  const startRow = hasHeader ? 1 : 0;
  const resolvedTitle = titleIdx >= 0 ? titleIdx : 0;
  const resolvedArtist = artistIdx >= 0 ? artistIdx : 1;

  const entries: ParsedPlaylistEntry[] = [];
  for (let i = startRow; i < lines.length && entries.length < 50; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const title = (cols[resolvedTitle] ?? '').trim().slice(0, 160);
    const artistRaw = (cols[resolvedArtist] ?? '').trim().slice(0, 120);
    // For multi-artist CSV cells like "Artist A;Artist B", pick primary
    const artist = artistRaw.split(/[;,]/)[0].trim();
    if (!title) continue;

    let duration: number | undefined;
    if (durIdx >= 0 && cols[durIdx]) {
      const num = Number(cols[durIdx]);
      if (Number.isFinite(num) && num > 0) {
        duration = headerFields[durIdx].includes('ms') ? Math.round(num / 1000) : Math.round(num);
      }
    }
    entries.push({ title, artist, duration });
  }
  return entries;
}

function parseM3uPlaylist(content: string): ParsedPlaylistEntry[] {
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  const entries: ParsedPlaylistEntry[] = [];

  for (const line of lines) {
    if (entries.length >= 50) break;
    if (!line.startsWith('#EXTINF:')) continue;

    const rest = line.slice('#EXTINF:'.length);
    const commaIdx = rest.indexOf(',');
    if (commaIdx < 0) continue;

    const durPart = Number.parseFloat(rest.slice(0, commaIdx));
    const label = rest.slice(commaIdx + 1).trim();
    const dashMatch = label.split(/\s+[-–—]\s+/);

    if (dashMatch.length >= 2) {
      entries.push({
        artist: dashMatch[0].trim().slice(0, 120),
        title: dashMatch.slice(1).join(' - ').trim().slice(0, 160),
        duration: Number.isFinite(durPart) && durPart > 0 ? Math.round(durPart) : undefined,
      });
    } else if (label) {
      entries.push({
        title: label.slice(0, 160),
        artist: '',
        duration: Number.isFinite(durPart) && durPart > 0 ? Math.round(durPart) : undefined,
      });
    }
  }
  return entries;
}

function parseJsonPlaylist(content: string): ParsedPlaylistEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return [];
  }

  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.tracks)) list = obj.tracks;
    else if (obj.tracks && typeof obj.tracks === 'object' && Array.isArray((obj.tracks as Record<string, unknown>).items)) {
      list = (obj.tracks as Record<string, unknown>).items as unknown[];
    } else if (Array.isArray(obj.items)) {
      list = obj.items;
    }
  }

  const entries: ParsedPlaylistEntry[] = [];
  for (const raw of list) {
    if (entries.length >= 50) break;
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const nested = (item.track && typeof item.track === 'object' ? item.track : item) as Record<string, unknown>;

    const title = String(nested.title ?? nested.name ?? nested.trackName ?? '').trim().slice(0, 160);
    let artist = '';
    if (typeof nested.artist === 'string') artist = nested.artist;
    else if (typeof nested.artistName === 'string') artist = nested.artistName;
    else if (Array.isArray(nested.artists) && nested.artists.length > 0) {
      const first = nested.artists[0];
      artist = typeof first === 'string' ? first : String((first as Record<string, unknown>)?.name ?? '');
    }
    artist = artist.trim().slice(0, 120);
    if (!title) continue;
    entries.push({ title, artist });
  }
  return entries;
}

function parsePlainTextPlaylist(content: string): ParsedPlaylistEntry[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const entries: ParsedPlaylistEntry[] = [];
  for (const line of lines) {
    if (entries.length >= 50) break;
    const byMatch = line.match(/^(.+?)\s+by\s+(.+)$/i);
    const dashParts = line.split(/\s+[-–—]\s+/);

    if (dashParts.length >= 2) {
      entries.push({
        artist: dashParts[0].trim().slice(0, 120),
        title: dashParts.slice(1).join(' - ').trim().slice(0, 160),
      });
    } else if (byMatch) {
      entries.push({
        title: byMatch[1].trim().slice(0, 160),
        artist: byMatch[2].trim().slice(0, 120),
      });
    } else {
      entries.push({
        title: line.slice(0, 160),
        artist: '',
      });
    }
  }
  return entries;
}

export function parsePlaylistContent(content: string, filename = ''): ParsedPlaylistEntry[] {
  const trimmed = (content ?? '').trim();
  if (!trimmed) return [];
  const lowerName = filename.toLowerCase();

  if (lowerName.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const jsonEntries = parseJsonPlaylist(trimmed);
    if (jsonEntries.length > 0) return jsonEntries;
  }

  if (lowerName.endsWith('.m3u') || lowerName.endsWith('.m3u8') || trimmed.includes('#EXTINF:')) {
    const m3uEntries = parseM3uPlaylist(trimmed);
    if (m3uEntries.length > 0) return m3uEntries;
  }

  if (
    lowerName.endsWith('.csv') ||
    (trimmed.includes(',') && /track|title|artist|song/i.test(trimmed.split(/\r?\n/)[0] ?? ''))
  ) {
    const csvEntries = parseCsvPlaylist(trimmed);
    if (csvEntries.length > 0) return csvEntries;
  }

  return parsePlainTextPlaylist(trimmed);
}

function tokenJaccard(a: string, b: string): number {
  const setA = new Set(a.split(' ').filter((w) => w.length > 1));
  const setB = new Set(b.split(' ').filter((w) => w.length > 1));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersect = 0;
  for (const token of setA) {
    if (setB.has(token)) intersect += 1;
  }
  return intersect / (setA.size + setB.size - intersect);
}

export function scoreTrackMatch<
  T extends { title: string; artistName: string; duration?: number },
>(entry: ParsedPlaylistEntry, candidates: T[]): ScoredTrackCandidate<T> | null {
  if (!candidates.length) return null;

  const targetTitle = normalizeText(entry.title);
  const targetArtist = normalizeText(entry.artist);

  let best: ScoredTrackCandidate<T> | null = null;

  for (const track of candidates) {
    const candTitle = normalizeText(track.title);
    const candArtist = normalizeText(track.artistName);

    let titleScore = 0;
    if (targetTitle && candTitle === targetTitle) titleScore = 1;
    else if (targetTitle && (candTitle.includes(targetTitle) || targetTitle.includes(candTitle))) {
      titleScore = 0.82;
    } else {
      titleScore = tokenJaccard(targetTitle, candTitle);
    }

    let artistScore = 0;
    if (!targetArtist) {
      artistScore = 0.5;
    } else if (candArtist === targetArtist) {
      artistScore = 1;
    } else if (candArtist.includes(targetArtist) || targetArtist.includes(candArtist)) {
      artistScore = 0.82;
    } else {
      artistScore = tokenJaccard(targetArtist, candArtist);
    }

    let score = targetArtist ? titleScore * 0.65 + artistScore * 0.35 : titleScore;

    if (entry.duration && track.duration && entry.duration > 0 && track.duration > 0) {
      const diff = Math.abs(entry.duration - track.duration);
      if (diff <= 4) score += 0.08;
      else if (diff <= 12) score += 0.03;
    }

    const clamped = Math.min(1, score);
    const confidence: 'exact' | 'close' | 'low' =
      clamped >= 0.78 ? 'exact' : clamped >= 0.48 ? 'close' : 'low';

    if (!best || clamped > best.score) {
      best = { track, score: Math.round(clamped * 100) / 100, confidence };
    }
  }

  return best;
}

export function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase();
}
