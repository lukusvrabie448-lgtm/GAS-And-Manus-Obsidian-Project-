import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractYouTubeVideosFromInitialData,
  isValidYouTubeVideoId,
  parseDurationText,
  parseIsoDuration,
  pickNearestYouTubeRate,
} from './youtube.ts';

test('isValidYouTubeVideoId accepts 11-char IDs and rejects invalid values', () => {
  assert.equal(isValidYouTubeVideoId('dQw4w9WgXcQ'), true);
  assert.equal(isValidYouTubeVideoId('abc_123-XYZ'), true);
  assert.equal(isValidYouTubeVideoId('too-short'), false);
  assert.equal(isValidYouTubeVideoId('dQw4w9WgXcQ!'), false);
  assert.equal(isValidYouTubeVideoId(''), false);
});

test('parseIsoDuration and parseDurationText parse seconds accurately', () => {
  assert.equal(parseIsoDuration('PT3M42S'), 222);
  assert.equal(parseIsoDuration('PT1H2M5S'), 3725);
  assert.equal(parseIsoDuration('PT45S'), 45);
  assert.equal(parseIsoDuration('invalid'), 0);

  assert.equal(parseDurationText('3:42'), 222);
  assert.equal(parseDurationText('1:02:15'), 3735);
  assert.equal(parseDurationText('LIVE'), 0);
});

test('pickNearestYouTubeRate snaps to supported IFrame playback speeds', () => {
  assert.equal(pickNearestYouTubeRate(0.85), 0.75);
  assert.equal(pickNearestYouTubeRate(0.95), 1);
  assert.equal(pickNearestYouTubeRate(1.2), 1.25);
  assert.equal(pickNearestYouTubeRate(1.6), 1.5);
  assert.equal(pickNearestYouTubeRate(1.9), 2);
});

test('extractYouTubeVideosFromInitialData extracts videoRenderer metadata cleanly', () => {
  const sample = {
    contents: [
      {
        videoRenderer: {
          videoId: 'jfKfPfyJRdk',
          title: { runs: [{ text: 'lofi hip hop radio' }] },
          ownerText: {
            runs: [
              {
                text: 'Lofi Girl',
                navigationEndpoint: { browseEndpoint: { browseId: 'UCSJ4gkVC6NrvII8umztf0Ow' } },
              },
            ],
          },
          lengthText: { simpleText: '4:12' },
          thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg' }] },
          publishedTimeText: { simpleText: '2 years ago' },
        },
      },
      {
        videoRenderer: {
          videoId: 'invalid',
          title: { runs: [{ text: 'Should be skipped' }] },
        },
      },
    ],
  };

  const videos = extractYouTubeVideosFromInitialData(sample, 10);
  assert.equal(videos.length, 1);
  assert.equal(videos[0].id, 'jfKfPfyJRdk');
  assert.equal(videos[0].title, 'lofi hip hop radio');
  assert.equal(videos[0].channelName, 'Lofi Girl');
  assert.equal(videos[0].duration, 252);
  assert.equal(videos[0].channelId, 'UCSJ4gkVC6NrvII8umztf0Ow');
});
