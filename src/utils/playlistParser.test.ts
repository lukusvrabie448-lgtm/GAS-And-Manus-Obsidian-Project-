import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaylistContent, scoreTrackMatch } from './playlistParser';

test('parsePlaylistContent parses quoted CSV with Track Name and Artist Name headers', () => {
  const csv = `Track Name,Artist Name,Duration (ms)\n"Midnight, Echo",Kairo,215000\nGlass Horizon,Nora Vance,180000`;
  const parsed = parsePlaylistContent(csv, 'spotify.csv');
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { title: 'Midnight, Echo', artist: 'Kairo', duration: 215 });
  assert.deepEqual(parsed[1], { title: 'Glass Horizon', artist: 'Nora Vance', duration: 180 });
});

test('parsePlaylistContent parses M3U8 EXTINF entries', () => {
  const m3u = `#EXTM3U\n#EXTINF:204,Camoufly - Cinema Edit\n/path/ignored.mp3\n#EXTINF:190,Zonii – Waiting Game\n/other.mp3`;
  const parsed = parsePlaylistContent(m3u, 'favorites.m3u8');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].artist, 'Camoufly');
  assert.equal(parsed[0].title, 'Cinema Edit');
  assert.equal(parsed[0].duration, 204);
  assert.equal(parsed[1].artist, 'Zonii');
});

test('parsePlaylistContent parses JSON track lists including nested Spotify-style shapes', () => {
  const json = JSON.stringify({
    tracks: {
      items: [
        { track: { name: 'Waiting Game', artists: [{ name: 'Zonii' }] } },
        { title: 'Debt (Original Mix)', artist: 'Konzyk' },
      ],
    },
  });
  const parsed = parsePlaylistContent(json, 'playlist.json');
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { title: 'Waiting Game', artist: 'Zonii' });
  assert.deepEqual(parsed[1], { title: 'Debt (Original Mix)', artist: 'Konzyk' });
});

test('parsePlaylistContent parses plain text lines with dash and "by"', () => {
  const txt = `1. Konzyk - Debt\nGolden Skin by Alexander Gorbunoff`;
  const parsed = parsePlaylistContent(txt, 'tracks.txt');
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { artist: 'Konzyk', title: 'Debt' });
  assert.deepEqual(parsed[1], { title: 'Golden Skin', artist: 'Alexander Gorbunoff' });
});

test('scoreTrackMatch ranks exact artist+title matches highest', () => {
  const match = scoreTrackMatch(
    { title: 'Waiting Game', artist: 'Zonii', duration: 200 },
    [
      { title: 'Game Over', artistName: 'Other', duration: 180 },
      { title: 'Waiting Game', artistName: 'Zonii', duration: 201 },
    ]
  );
  assert.ok(match);
  assert.equal(match.track.title, 'Waiting Game');
  assert.equal(match.confidence, 'exact');
  assert.ok(match.score >= 0.9);
});
