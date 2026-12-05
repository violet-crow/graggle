import type {Snowflake} from 'discord.js';

export enum MediaSource {
  Youtube,
  HLS,
}

export interface QueuedPlaylist {
  title: string;
  source: string;
}

export interface SongMetadata {
  title: string;
  trackTitle?: string;
  artist: string;
  url: string; // For YT, it's the video ID (not the full URI)
  length: number;
  offset: number;
  playlist: QueuedPlaylist | null;
  isLive: boolean;
  thumbnailUrl: string | null;
  source: MediaSource;
}

export const BASS_BOOST_EFFECTS = ['bassboost', 'bassboost-2', 'bassboost-3', 'bassboost-4', 'bassboost-5'] as const;
export type PlaybackEffect = 'nightcore' | 'slowed' | typeof BASS_BOOST_EFFECTS[number];

export interface QueuedSong extends SongMetadata {
  addedInChannelId: Snowflake;
  requestedBy: string | null;
  playbackEffect?: PlaybackEffect;
}

export type AgeRestrictedFallbackResolver = (song: QueuedSong) => Promise<SongMetadata | null>;
export type AutoplayResolver = (song: QueuedSong, recent: readonly QueuedSong[]) => Promise<SongMetadata | null>;

export enum STATUS {
  PLAYING,
  PAUSED,
  IDLE,
}

export interface PlayerEvents {
  statusChange: (oldStatus: STATUS, newStatus: STATUS) => void;
}

export const DEFAULT_VOLUME = 100;
