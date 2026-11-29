import type {QueuedSong} from '../services/player-types.js';

export const NIGHTCORE_SPEED = 1.35;

export const getPlaybackSpeed = (song: QueuedSong): number => song.nightcore ? NIGHTCORE_SPEED : 1;

export const getPlaybackDuration = (song: QueuedSong): number => song.length / getPlaybackSpeed(song);
