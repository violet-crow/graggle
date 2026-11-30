import {pipeline, Readable, Transform} from 'node:stream';
import {execa} from 'execa';
import prismMedia from 'prism-media';
import type {SongMetadata} from '../services/player-types.js';
import debug from './debug.js';

const TTS_MODEL = '/opt/graggle-tts/en_AU.onnx';
const MODEL_SAMPLE_RATE = '22050';
const DISCORD_SAMPLE_RATE = 48_000;
const MAX_TITLE_LENGTH = 160;
const SPEECH_PROCESS_TIMEOUT_MS = 5_000;
const MUSIC_DUCK_GAIN = 0.30;
const VOICE_GAIN = 1 - MUSIC_DUCK_GAIN;
const MUSIC_FADE_FRAMES = Math.round(DISCORD_SAMPLE_RATE * 0.12);

const cleanTrackName = (value?: string): string | undefined => {
  const name = value?.replace(/[\p{Cc}\p{Cf}[\]]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return name && !/^https?:\/\//i.test(name) ? name : undefined;
};

export const getTrackAnnouncementText = ({trackTitle, title}: Pick<SongMetadata, 'trackTitle' | 'title'>): string | undefined => {
  const name = cleanTrackName(trackTitle) ?? cleanTrackName(title);
  return name ? 'Now playing ' + Array.from(name).slice(0, MAX_TITLE_LENGTH).join('') : undefined;
};

export const synthesizeTrackAnnouncement = async (song: SongMetadata): Promise<Buffer | undefined> => {
  const text = getTrackAnnouncementText(song);
  if (!text) {
    return undefined;
  }

  try {
    const {stdout: speech} = await execa('/opt/graggle-tts/bin/python', [
      '-m',
      'piper',
      '--model',
      TTS_MODEL,
      '--speaker',
      '7',
      '--length-scale',
      '1.12',
      '--output-raw',
    ], {input: text, encoding: null, stripFinalNewline: false, timeout: SPEECH_PROCESS_TIMEOUT_MS, maxBuffer: 1_500_000});

    const {stdout: pcm} = await execa('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      's16le',
      '-ar',
      MODEL_SAMPLE_RATE,
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-f',
      's16le',
      '-ar',
      String(DISCORD_SAMPLE_RATE),
      '-ac',
      '1',
      'pipe:1',
    ], {input: speech, encoding: null, stripFinalNewline: false, timeout: SPEECH_PROCESS_TIMEOUT_MS, maxBuffer: 3_000_000});
    return pcm.length > 0 ? pcm : undefined;
  } catch {
    debug('Could not synthesize the track announcement');
    return undefined;
  }
};

export const createAnnouncementMixer = (speech: Buffer): Transform => {
  const speechFrames = Math.floor(speech.length / 2);
  const mixedFrames = speechFrames + MUSIC_FADE_FRAMES;
  let frame = 0;

  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      for (let offset = 0; offset + 3 < chunk.length && frame < mixedFrames; offset += 4, frame++) {
        const voice = frame < speechFrames ? speech.readInt16LE(frame * 2) * VOICE_GAIN : 0;
        const gain = MUSIC_DUCK_GAIN + (VOICE_GAIN * Math.max(0, (frame - speechFrames) / MUSIC_FADE_FRAMES));
        chunk.writeInt16LE(Math.round((chunk.readInt16LE(offset) * gain) + voice), offset);
        chunk.writeInt16LE(Math.round((chunk.readInt16LE(offset + 2) * gain) + voice), offset + 2);
      }

      callback(null, chunk);
    },
  });
};

export const mixTrackAnnouncement = (music: Readable, speech: Buffer): Readable => {
  const demuxer = new prismMedia.opus.WebmDemuxer();
  const decoder = new prismMedia.opus.Decoder({rate: DISCORD_SAMPLE_RATE, channels: 2, frameSize: 960});
  const mixer = createAnnouncementMixer(speech);
  return pipeline(music, demuxer, decoder, mixer, error => {
    if (error) {
      debug('Track announcement audio pipeline closed');
    }
  });
};
