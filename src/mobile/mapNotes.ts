import {validCoord, type Coord} from './types';
import {isRegisteredPlaceKind, type RegisteredPlaceKind} from './registeredPlaces';

export type MarkerShareQuote = {enabled: true; points: number; balance: number} | {enabled:false;points:number};
export type MapNote = Coord & {id: string; kind: 'marker' | 'story'; title: string; body: string; hasPhoto?: boolean; registeredPlaceKind?:RegisteredPlaceKind};
const key = (space: string | null) => `oneworld-map-notes:${space ?? 'device'}`;

export function readMapNotes(space: string | null): MapNote[] {
  const value: unknown = JSON.parse(localStorage.getItem(key(space)) ?? '[]');
  if (!Array.isArray(value)) return [];
  return value.filter((note): note is MapNote => note && typeof note.id === 'string'
    && (note.kind === 'marker' || note.kind === 'story') && typeof note.title === 'string'
    && typeof note.body === 'string' && validCoord(note.lat, note.lng)
    && (note.registeredPlaceKind === undefined || isRegisteredPlaceKind(note.registeredPlaceKind)));
}

export function updateMapNote(space: string | null, id: string, value?: MapNote): MapNote[] {
  const others = readMapNotes(space).filter(note => note.id !== id);
  const next = value ? [value, ...others] : others;
  localStorage.setItem(key(space), JSON.stringify(next));
  return next;
}
