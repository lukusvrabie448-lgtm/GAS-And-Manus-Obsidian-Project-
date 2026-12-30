import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLrc, findActiveLrcIndex } from './lrc';
import {
  clampEqGain,
  clampPlaybackRate,
  computeResolutionValue,
  detectEqPreset,
  EQ_PRESETS,
  formatTime,
  getArtistKey,
  getTimeGreeting,
  getTrackKey,
  normalizeEqBands,
  safeExternalUrl,
} from './music';

test('parseLrc parses synced timestamps in ascending order and handles multiple tags per line', () => {
  const sample = `[00:12.50]First line\n[00:05.20][00:25.100]Chorus line\n[ar:Obsidian]\n[00:18.00]Second line`;
  const lines = parseLrc(sample);
  assert.equal(lines.length, 4);
  assert.deepEqual(lines[0], { time: 5.2, text: 'Chorus line' });
  assert.deepEqual(lines[1], { time: 12.5, text: 'First line' });
  assert.deepEqual(lines[2], { time: 18, text: 'Second line' });
  assert.deepEqual(lines[3], { time: 25.1, text: 'Chorus line' });
});

test('findActiveLrcIndex tracks audio.currentTime accurately regardless of playback rate', () => {
  const lines = parseLrc(`[00:00.00]Intro\n[00:10.00]Verse 1\n[00:20.00]Chorus\n[00:35.50]Bridge`);
  assert.equal(findActiveLrcIndex(lines, 0), 0);
  assert.equal(findActiveLrcIndex(lines, 9.5), 0);
  assert.equal(findActiveLrcIndex(lines, 10.0), 1);
  assert.equal(findActiveLrcIndex(lines, 24.8), 2);
  assert.equal(findActiveLrcIndex(lines, 40.0), 3);
  assert.equal(findActiveLrcIndex([], 12), -1);
});

test('formatTime handles normal, long, and invalid durations safely', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(75.9), '1:15');
  assert.equal(formatTime(605), '10:05');
  assert.equal(formatTime(3948), '1:05:48');
  assert.equal(formatTime(-5), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
});

test('getTimeGreeting uses time of day and first name', () => {
  assert.equal(getTimeGreeting(new Date('2026-12-30T09:00:00'), 'Alex Mercer'), 'Good morning, Alex');
  assert.equal(getTimeGreeting(new Date('2026-12-30T14:30:00'), 'Alex'), 'Good afternoon, Alex');
  assert.equal(getTimeGreeting(new Date('2026-12-30T21:15:00')), 'Good evening');
});

test('EQ clamping, normalization, and preset detection work reliably', () => {
  assert.equal(clampEqGain(24), 12);
  assert.equal(clampEqGain(-20), -12);
  assert.equal(clampPlaybackRate(0.1), 0.5);
  assert.equal(clampPlaybackRate(3.0), 2.0);
  assert.equal(clampPlaybackRate(0.84), 0.85);
  assert.deepEqual(normalizeEqBands([20, -20, 0, 1, 2, 3, 4, 5, 6, 7]), [12, -12, 0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(normalizeEqBands('bad'), EQ_PRESETS.Flat);
  assert.equal(detectEqPreset(EQ_PRESETS['Bass Boost']), 'Bass Boost');
  assert.equal(detectEqPreset([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'Custom');
});

test('Firestore key helpers produce safe IDs matching rules regex', () => {
  const key = getTrackKey('audius', 'ab/cd?123');
  assert.equal(key, 'audius_ab_cd_123');
  assert.match(key, /^[a-zA-Z0-9_-]+$/);
  const artistKey = getArtistKey('jamendo', 'artist:99');
  assert.match(artistKey, /^[a-zA-Z0-9_-]+$/);
});

test('safeExternalUrl blocks javascript and data URLs', () => {
  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(safeExternalUrl('data:text/html,hi'), null);
  assert.equal(safeExternalUrl('https://audius.co/artist'), 'https://audius.co/artist');
});

test('computeResolutionValue updates live progress and completion flag', () => {
  const followRes = {
    id: 'r1',
    year: 2027,
    type: 'follows' as const,
    label: 'Follow 10 new artists',
    targetValue: 10,
    currentValue: 2,
    completed: false,
    createdAt: null,
  };
  const updated = computeResolutionValue(followRes, {
    totalMinutesListened: 120,
    followsCount: 10,
    genresCount: 3,
    playlistsCount: 1,
  });
  assert.equal(updated.currentValue, 10);
  assert.equal(updated.completed, true);
  assert.equal(updated.pct, 100);
});
