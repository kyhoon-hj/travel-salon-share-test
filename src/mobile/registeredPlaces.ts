export const REGISTERED_PLACE_LABELS = {
  sight:'명소', food:'맛집', event:'이벤트 장소', festival:'행사 장소', other:'기타',
} as const;
export type RegisteredPlaceKind = keyof typeof REGISTERED_PLACE_LABELS;
export type MarkerGrowth = {votes:number;level:number;recommendedByMe:boolean};
export const markerGrowth=(votes:number,recommendedByMe:boolean):MarkerGrowth=>({votes,level:objectLevel(votes),recommendedByMe});
export function isRegisteredPlaceKind(value: unknown): value is RegisteredPlaceKind {
  return typeof value==='string' && Object.hasOwn(REGISTERED_PLACE_LABELS,value);
}
import {objectLevel} from './communityObjects.ts';

