import { timelineDays } from './timeline.ts';
import { validCoord, type Moment } from './types.ts';
import {photoDetailsCopy} from './photoDetailsCopy';
import type {TravelLanguage} from './travelPreferences';

export const TRAVEL_STAMPS = [
  { id: 'first-photo', title: '첫 장면', goal: 1, hint: '사진 1장 담기' },
  { id: 'map-pin', title: '지도에 콕', goal: 1, hint: '위치가 있는 사진 담기' },
  { id: 'three-days', title: '사흘의 기록', goal: 3, hint: '서로 다른 날짜 3일 담기' },
  { id: 'route', title: '발자국 여행', goal: 1, hint: '같은 날 서로 다른 두 장소 담기' },
] as const;

export function travelBookProgress(photos: Moment[]) {
  const days = timelineDays(photos);
  const counts = [Number(photos.length > 0), Number(photos.some(photo => validCoord(photo.lat, photo.lng))),
    days.length, Number(days.some(day => day.playable))];
  const stamps = TRAVEL_STAMPS.map((stamp, index) => ({ ...stamp, current: Math.min(counts[index], stamp.goal) }));
  return { stamps, earned: stamps.filter(stamp => stamp.current === stamp.goal).length, days };
}

export function drawTravelMemory(photos: Moment[], currentId?: string, pick = Math.random): Moment | undefined {
  if (!photos.length) return undefined;
  const current = photos.findIndex(photo => photo.id === currentId);
  if (current < 0 || photos.length === 1) return photos[Math.floor(pick() * photos.length)];
  const index = Math.floor(pick() * (photos.length - 1));
  return photos[index < current ? index : index + 1];
}

export function travelPhotoTitle(photo: Pick<Moment, 'title' | 'category' | 'automaticTitle'>,language:TravelLanguage='ko') {
  const copy=photoDetailsCopy[language];
  if(photo.automaticTitle)return copy.untitled;
  const title = photo.title.trim();
  const cameraFile = /^(?:\d{10,}|(?:img|dsc|pxl|sam)[-_][\w-]+)\.(?:jpe?g|png|heic|webp)$/i;
  return title && !cameraFile.test(title) ? title : photo.category === '맛집' ? copy.foodFallback : copy.photoFallback;
}
