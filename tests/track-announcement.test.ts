import {Readable} from 'node:stream';
import {describe, expect, it} from 'vitest';
import {createAnnouncementMixer, getTrackAnnouncementText} from '../src/utils/track-announcement.js';

describe('track announcements', () => {
  it('uses song metadata before the fallback title and reads the spoken prefix verbatim', () => {
    expect(getTrackAnnouncementText({trackTitle: 'Dancing Queen', title: 'ABBA - Dancing Queen (Official Video)'}))
      .toBe('Now playing Dancing Queen');
    expect(getTrackAnnouncementText({trackTitle: '  ', title: 'Video title'})).toBe('Now playing Video title');
  });

  it('treats title markup as plain speech and skips unnamed streams', () => {
    expect(getTrackAnnouncementText({title: 'Song [[ phonemes ]]'})).toBe('Now playing Song phonemes');
    expect(getTrackAnnouncementText({title: 'https://example.com/live.m3u8'})).toBeUndefined();
  });

  it('mixes music and speech in the same frames and fades the music back to its original level', async () => {
    const music = Buffer.alloc(6_000 * 4);
    for (let offset = 0; offset < music.length; offset += 4) {
      music.writeInt16LE(10_000, offset);
      music.writeInt16LE(-10_000, offset + 2);
    }

    const speech = Buffer.alloc(2);
    speech.writeInt16LE(10_000);
    const mixer = Readable.from([music.subarray(0, 400), music.subarray(400)])
      .pipe(createAnnouncementMixer(speech));
    const chunks = [];
    for await (const chunk of mixer) {
      chunks.push(chunk);
    }

    const mixed = Buffer.concat(chunks);
    expect(mixed.length).toBe(music.length);
    expect(mixed.readInt16LE(0)).toBe(10_000);
    expect(mixed.readInt16LE(2)).toBe(4_000);
    expect(mixed.readInt16LE(4)).toBe(3_000);
    expect(mixed.readInt16LE(4 * 3000)).toBeGreaterThan(3_000);
    expect(mixed.readInt16LE(mixed.length - 2)).toBe(-10_000);
  });
});
