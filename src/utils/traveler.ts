import { getAccountSession } from './accountSession';
const KEY_STORAGE = 'kr_travel_owner_key_v1';
const NAME_STORAGE = 'kr_travel_author_name_v1';
let memoryKey:string|undefined;

export function getTravelerKey(): string {
  const account=getAccountSession();if(account)return account.ownerKey;
  try {
    let existing = window.localStorage.getItem(KEY_STORAGE);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `trav-${crypto.randomUUID()}`
          : `trav-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      window.localStorage.setItem(KEY_STORAGE, existing);
    }
    memoryKey=existing;
    return existing;
  } catch {
    memoryKey??=`trav-${typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    return memoryKey;
  }
}

export function getSavedTravelerName(): string {
  try {
    return window.localStorage.getItem(NAME_STORAGE) || '내 여행기록';
  } catch {
    return '내 여행기록';
  }
}

export function saveTravelerName(name: string): void {
  try {
    const clean = name.trim();
    if (clean) {
      window.localStorage.setItem(NAME_STORAGE, clean);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function calcDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calcTotalRouteKm(points: { lat: number; lng: number }[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += calcDistanceKm(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  }
  return total;
}
