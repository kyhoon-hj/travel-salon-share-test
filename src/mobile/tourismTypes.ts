import type { StoryPlace } from './travelPlaces';
import { hasInternationalFacilities, type FacilityKind } from './visitorFacilities.ts';
import type { PlaceThemeId } from './placeThemes.ts';
import type {PlaceOrigin} from './g1MapStyle.ts';
export type MapBounds = [west: number, south: number, east: number, north: number];
export type TourismScope = { area: 'all'|'domestic'|'overseas'; country: string; province: string; district: string; neighborhood: string; query: string; category: string; facility?: FacilityKind|'exclude'|'include'; bbox?: MapBounds; explore?:'1'; natural?:'1'; theme?:PlaceThemeId; origin?:PlaceOrigin; bookable?:'1'; evidenceOnly?:'1' };
export const DEFAULT_TOURISM_SCOPE: TourismScope = { area:'domestic',country:'대한민국',province:'',district:'',neighborhood:'',query:'',category:'전체' };
export function facilityDefaultScope(facility:FacilityKind):TourismScope {
  const scope={...DEFAULT_TOURISM_SCOPE,facility};
  return hasInternationalFacilities(facility)?{...scope,area:'all',country:''}:scope;
}
export function viewportScope(scope:TourismScope|null,bounds:MapBounds):TourismScope {
  return {...(scope||{...DEFAULT_TOURISM_SCOPE,area:'all' as const,country:''}),bbox:bounds};
}
/** Camera bounds can change while the same category/search results remain valid. */
export function viewportFilterKey(scope:TourismScope|null){
  const params=tourismParams(viewportScope(scope,[-180,-90,180,90]));params.delete('bbox');return params.toString();
}
export function withinTourismBounds(place:{lat:number;lng:number},bounds:MapBounds) {
  const [west,south,east,north]=bounds;
  return place.lat>=south&&place.lat<=north&&(west<=east?place.lng>=west&&place.lng<=east:place.lng>=west||place.lng<=east);
}
export type RegionOption = { name: string; count: number };
export type TourismRegions = { countries: RegionOption[]; provinces: RegionOption[]; districts: RegionOption[]; neighborhoods: RegionOption[]; total: number; domestic: number; overseas: number; importedAt: string };
export type TourismResult = { items: StoryPlace[]; markers: StoryPlace[]; total: number; offset: number; hasMore: boolean; markerLimit: number; bounds: MapBounds|null; originCounts?:Record<PlaceOrigin,number>; searchEvidence?:Record<string,string[]>; conditionMatches?:number; exactFacility?:true };
export function tourismParams(scope: TourismScope) {
  const params = new URLSearchParams();
  for (const [key,value] of Object.entries(scope)) if (value) params.set(key,Array.isArray(value)?value.join(','):value);
  return params;
}
