import type { LrcLine } from '../types/obsidian';

const TIMESTAMP_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrc(lrc: string): LrcLine[] {
  if (!lrc || typeof lrc !== 'string') return [];

  const parsed: LrcLine[] = [];
  const rawLines = lrc.split(/\r?\n/);

  for (const rawLine of rawLines) {
    TIMESTAMP_REGEX.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null = TIMESTAMP_REGEX.exec(rawLine);

    while (match !== null) {
      const minutes = Number.parseInt(match[1], 10);
      const seconds = Number.parseInt(match[2], 10);
      const fracRaw = match[3] ?? '0';
      const frac =
        fracRaw.length === 1
          ? Number.parseInt(fracRaw, 10) / 10
          : fracRaw.length === 2
            ? Number.parseInt(fracRaw, 10) / 100
            : Number.parseInt(fracRaw, 10) / 1000;

      if (Number.isFinite(minutes) && Number.isFinite(seconds) && Number.isFinite(frac)) {
        timestamps.push(minutes * 60 + seconds + frac);
      }
      match = TIMESTAMP_REGEX.exec(rawLine);
    }

    const text = rawLine.replace(TIMESTAMP_REGEX, '').trim();
    if (timestamps.length === 0 || text.length === 0) continue;

    for (const time of timestamps) {
      parsed.push({ time, text });
    }
  }

  return parsed.sort((a, b) => a.time - b.time);
}

/**
 * Finds the active lyric index strictly from audio.currentTime,
 * keeping synchronization accurate at any playbackRate (0.5x–2.0x).
 */
export function findActiveLrcIndex(lines: LrcLine[], currentTime: number): number {
  if (!lines.length || !Number.isFinite(currentTime) || currentTime < lines[0].time) {
    return -1;
  }

  let low = 0;
  let high = lines.length - 1;
  let active = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= currentTime + 0.08) {
      active = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return active;
}
