import type {MarkerGrowth,RegisteredPlaceKind} from './registeredPlaces.ts';

export type Category = '여행' | '맛집' | '사진';
export const MARKER_SHARE_POINTS = 20;
export type Coord = { lat: number; lng: number };
export type Moment = {
  id: string; title: string; memo: string; category: Category; photoUrl: string;
  automaticTitle?:true;
  registeredPlaceKind?: RegisteredPlaceKind;
  markerGrowth?: MarkerGrowth;
  ownsShare?: boolean;
  lat: number | null; lng: number | null; location: string; takenAt: string;
  gps: boolean; local: boolean; author: string; sharedId?: string; deviceMediaId?: string;
};
export type RoadCamera = { id: string; name: string; place: string; sourceName?: string; sourcePlace?: string; lat: number; lng: number; attribution: string; viewerUrl: string; licenseUrl?:string; playback: 'unverified'; country?: string; pack?: string; overview?: boolean; count?: number; mediaType?: string };
export type StoredMoment = Omit<Moment, 'photoUrl'> & { blob: Blob };
export type EventArea = {city:string;neighborhood:string;neighborhoodCode:string};
export type TravelEvent = { id: string; title: string; place: string; startDate: string; endDate: string; lat: number | null; lng: number | null; url: string; source: string; imageUrl?: string; thumbnailUrl?: string; imageCredit?: string; imageLicenseUrl?: string; description?: string; area?:EventArea };
export type DiscoverData = {
  region: string; fetchedAt: string;
  scheduleSnapshotAt?: string;
  eventArea?: EventArea;
  eventStatus: 'ready'|'stale'|'unavailable';
  weather: { temperature: number; sky: string; rainChance: number | null; time: string; updatedAt?:string; source: string; sourceUrl: string } | null;
  weatherMessage: string;
  events: TravelEvent[];
  eventMessage: string;
  roads: { id: string; name: string; speed: number | null; time: string | null; stale: boolean }[];
  trafficMessage: string;
};
export const REGIONS = [
  { id: 'seoul', name: '서울', lat: 37.5665, lng: 126.978 },
  { id: 'suwon', name: '수원', lat: 37.2636, lng: 127.0286 },
  { id: 'uijeongbu', name: '의정부', lat: 37.7381, lng: 127.0337 },
  { id: 'incheon', name: '인천', lat: 37.4563, lng: 126.7052 },
  { id: 'busan', name: '부산', lat: 35.1796, lng: 129.0756 },
  { id: 'jeju', name: '제주', lat: 33.4996, lng: 126.5312 },
] as const;
export function validCoord(lat: unknown, lng: unknown): boolean {
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90 && typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180;
}
