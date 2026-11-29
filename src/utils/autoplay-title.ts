import type {SongMetadata} from '../services/player-types.js';
import {cleanVideoTitle} from './youtube-audio-fallback.js';

const UPLOAD_LABEL = /\b(?:official|lyrics?|visuali[sz]er|remaster(?:ed)?|re[- ]?upload|4k|hd|hq|nightcore|slowed|sped up|radio edit)\b/iu;
const TRAILING_LABEL = /\s+(?:[-–—|]\s*)?(?:(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?|(?:official\s+)?(?:music video|audio|lyrics?|visuali[sz]er)|re[- ]?upload|4k|hd|hq)\s*$/iu;
const FEATURED_ARTIST = /\s+(?:feat(?:uring)?|ft)\.?\s+.+$/iu;
const normalize = (value: string) => value.normalize('NFKD')
  .replace(/\p{M}/gu, '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

export const getAutoplayTrackIdentity = ({title, artist, length}: Pick<SongMetadata, 'title' | 'artist' | 'length'>) => {
  const parts = cleanVideoTitle(title)
    .replace(/\([^()]*\)|\[[^\]]*\]/gu, group => (
      UPLOAD_LABEL.test(group) || /^(?:\(|\[)\s*(?:feat(?:uring)?|ft)\b/iu.test(group) ? ' ' : group
    ))
    .replace(TRAILING_LABEL, '')
    .split(/\s+[-|]\s+|\s*[–—]\s*/u)
    .map(part => normalize(part.replace(FEATURED_ARTIST, '')))
    .filter(Boolean);

  return {
    title: parts.join(' '),
    parts,
    artist: normalize(artist.replace(/\s*-\s*Topic$|VEVO$|\s+Official$/iu, '')),
    length,
  };
};

type TrackIdentity = ReturnType<typeof getAutoplayTrackIdentity>;

const removeArtist = ({parts, title}: TrackIdentity, artists: Set<string>): {title: string; artist?: string} => {
  if (parts.length < 2) {
    return {title};
  }

  if (artists.has(parts[0])) {
    return {title: parts.slice(1).join(' '), artist: parts[0]};
  }

  const last = parts[parts.length - 1];
  return artists.has(last) ? {title: parts.slice(0, -1).join(' '), artist: last} : {title};
};

const matchesUnqualifiedTitle = (left: TrackIdentity, right: TrackIdentity) => (
  left.parts.length === 2 && right.parts.length === 1 && left.parts[1] === right.title
);

export const isSameAutoplayTrack = (left: TrackIdentity, right: TrackIdentity): boolean => {
  if (!left.title || !right.title) {
    return false;
  }

  const artists = new Set([left.artist, right.artist]);
  const first = removeArtist(left, artists);
  const second = removeArtist(right, artists);
  if (first.artist && second.artist && first.artist !== second.artist) {
    return false;
  }

  if (left.title === right.title || first.title === second.title) {
    return true;
  }

  // A re-upload may omit the artist entirely and come from an unrelated channel.
  const shorter = Math.min(left.length, right.length);
  const durationsMatch = shorter > 0 && Math.abs(left.length - right.length) <= Math.max(10, shorter * 0.1);
  return durationsMatch && (matchesUnqualifiedTitle(left, right) || matchesUnqualifiedTitle(right, left));
};
