import type {RegisteredPlaceKind} from './registeredPlaces.ts';
import type {Category} from './types.ts';
import type {ContentLanguage} from './contentTranslation.ts';
import {validCoord} from './types.ts';

export const DIARY_TOPICS = {course:'여행 코스', food:'맛집·카페', sightseeing:'명소·체험', transit:'교통', tips:'여행 팁', question:'질문'} as const;
export type DiaryTopic = keyof typeof DIARY_TOPICS;
export type DiaryKind = 'diary' | 'board';
export type DiaryVisibility = 'PRIVATE' | 'PUBLIC';
export const MAX_DIARY_STOPS = 12;
export type DiaryShareSelection = {photos:number[]; places:number[]};

export type DiaryStop = {
  position:number; title:string; memo:string; takenAt:string|null; lat:number|null; lng:number|null;
  category:Category; placeKind?:RegisteredPlaceKind; imageUrl?:string;
  publicPhoto?:boolean; publicPlace?:boolean;
};

export function publicDiaryStops(stops:DiaryStop[]):DiaryStop[] {
  return stops.flatMap(({publicPhoto,publicPlace,...stop})=>{
    const photo=publicPhoto!==false ? stop.imageUrl : undefined;
    const place=publicPlace!==false&&validCoord(stop.lat,stop.lng);
    if (!photo&&!place) return [];
    if (!place&&publicPlace!==true) return [{position:stop.position,title:'',memo:'',takenAt:null,lat:null,lng:null,category:'사진',imageUrl:photo}];
    return [{...stop,imageUrl:photo,takenAt:photo?stop.takenAt:null}];
  });
}
export type CourseDiaryDraft = {
  title:string;
  stops:(Pick<DiaryStop,'title'|'lat'|'lng'|'category'|'placeKind'>&{id:string})[];
};
export type DiarySummary = {
  id:string; kind:DiaryKind; country:string; topic:DiaryTopic; title:string; body:string; day:string;
  author:string; createdAt:string; visibility:DiaryVisibility; own:boolean;
  stopCount:number; commentCount:number; cover?:string; underReview?:boolean; lastVisitDay?:string; latestVisitExcerpt?:string;
  coursePreview?:{places:string[]; count:number};
};
export type DiaryComment = {id:string; body:string; author:string; createdAt:string; own:boolean};
export type DiaryVisit = DiaryComment & {visitDay:string};
export type DiaryDetail = DiarySummary & {stops:DiaryStop[]; comments:DiaryComment[]; visits?:DiaryVisit[]; translationLanguages?:ContentLanguage[]};
export const DIARY_VISIT_LIMIT = 200;

export const DIARY_ID = /^diary-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function diaryCountry(code:string, language='ko') {
  if (code==='ZZ') return '여러 나라';
  return new Intl.DisplayNames([language],{type:'region'}).of(code) ?? code;
}

export function isDiaryTopic(value:unknown):value is DiaryTopic {
  return typeof value==='string'&&Object.hasOwn(DIARY_TOPICS,value);
}
