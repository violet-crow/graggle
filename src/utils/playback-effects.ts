import type {PlaybackEffect, QueuedSong} from '../services/player-types.js';

export type PlaybackEffectSettings = {
  label: string;
  speed: number;
  cacheNamespace: string;
  audioFilter: string;
};

const NIGHTCORE_SPEED = 1.35;
const SLOWED_SPEED = 0.8;
const REVERB_FILTER = 'aecho=1:0.72:23|37|53|71|89|113|139|167|197|229|263|307|353:0.075|0.062|0.05|0.043|0.034|0.027|0.022|0.018|0.014|0.011|0.009|0.007|0.005';

const rateFilter = (speed: number): string => (
  `aresample=48000,asetrate=${Math.round(48_000 * speed)},aresample=48000`
);

const bassBoost = (level: number): PlaybackEffectSettings => ({
  label: level === 1 ? 'Bass Boost' : `Bass Boost Level ${level}`,
  speed: 1,
  cacheNamespace: level === 1 ? 'bassboost-v1' : `bassboost-${level}-v1`,
  audioFilter: [
    'aformat=sample_fmts=dblp',
    'highpass=f=24:p=2',
    `bass=f=120:g=${22 + ((level - 1) * 6)}`,
    `volume=${-6 + ((level - 1) * 2)}dB`,
    `asoftclip=type=${level === 5 ? 'hard' : 'tanh'}:threshold=0.70:oversample=4`,
    'alimiter=limit=0.67:attack=3:release=60:level=0:latency=1',
  ].join(','),
});

const effects: Record<PlaybackEffect, PlaybackEffectSettings> = {
  nightcore: {
    label: 'Nightcore',
    speed: NIGHTCORE_SPEED,
    cacheNamespace: 'nightcore',
    audioFilter: rateFilter(NIGHTCORE_SPEED),
  },
  slowed: {
    label: 'Slowed + Reverb',
    speed: SLOWED_SPEED,
    cacheNamespace: 'slowed-v1',
    audioFilter: `${rateFilter(SLOWED_SPEED)},${REVERB_FILTER}`,
  },
  bassboost: bassBoost(1),
  'bassboost-2': bassBoost(2),
  'bassboost-3': bassBoost(3),
  'bassboost-4': bassBoost(4),
  'bassboost-5': bassBoost(5),
};

export const getPlaybackEffect = (effect?: PlaybackEffect): PlaybackEffectSettings | undefined => (
  effect ? effects[effect] : undefined
);

export const describePlaybackEffect = (effect?: PlaybackEffectSettings): string | undefined => (
  effect && (effect.speed === 1 ? effect.label : `${effect.label} ×${effect.speed}`)
);

export const getPlaybackSpeed = (song: QueuedSong): number => getPlaybackEffect(song.playbackEffect)?.speed ?? 1;

export const getPlaybackDuration = (song: QueuedSong): number => song.length / getPlaybackSpeed(song);
