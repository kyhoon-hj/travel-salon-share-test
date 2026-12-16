import type { CommunityObject } from './communityObjects';
import type { Place } from '../types/world';
import type { VisitorFacility } from './visitorFacilities';
export const PLACE_FILTERS = ['전체','사진 명소','랜드마크','음식점','카페·찻집','숙소','박물관·미술관','과학·체험','도서관','학교','산','절·사찰','고궁·유산','공원·호수','해변','행사'] as const;
export type PlaceFilter = typeof PLACE_FILTERS[number];
type CafeVisitSource = {note:string;sourceName:string;sourceUrl:string};
export type CafeVisitInfo = {checkedOn:string;parking?:CafeVisitSource & {available:boolean};quiet?:CafeVisitSource};
export type StoryPlace = Place & { communityObject?:CommunityObject; registeredMarker?:Moment; visitorFacility?:VisitorFacility; diningKind?:'food'|'cafe'; cafeVisitInfo?:CafeVisitInfo; coverPhotoUrl?:string; photoSpot?:boolean; photoTip?:string; photoSpotSourceUrl?:string; aliases?:string[]; sourceUrl?: string; sourceName?: string; sourceDate?: string; coordinateSourceUrl?:string; coordinateSourceDate?:string; address?: string; district?: string; neighborhood?: string; catalogCategory?: PlaceFilter; website?: string; storyUrl?:string; catalogRank?:number; catalog?: boolean;
  visitGuide?: {text:string;sourceName:string;sourceUrl:string;checkedAt:string};
};
export function placeCategory(place: Place): PlaceFilter {
  if ((place as StoryPlace).catalogCategory) return (place as StoryPlace).catalogCategory!;
  const text = `${place.name} ${place.category}`;
  const story=place as StoryPlace;
  if(story.business?.kind==='행사')return '행사';
  if(story.business?.kind==='음식점')return '음식점';
  if(story.business?.kind==='카페')return '카페·찻집';
  if(story.business?.kind==='숙소')return '숙소';
  if(story.communityObject?.kind==='food'||story.registeredMarker?.registeredPlaceKind==='food'||place.category==='맛집'){
    return /카페|찻집|커피|베이커리|caf[eé]/i.test(text)?'카페·찻집':'음식점';
  }
  if (/도서관/.test(text)) return '도서관';
  if (/과학관|천문대|생태체험/.test(text)) return '과학·체험';
  if (/학교|대학교|대학 |캠퍼스/.test(text)) return '학교';
  if (/사찰|삼막사|향일암|불국사|봉은사|조계사|해인사|통도사/.test(text)) return '절·사찰';
  if (place.spotType === 'museum' || /박물관|미술관/.test(text)) return '박물관·미술관';
  if (/호수|공원|수목원|습지|숲/.test(text) && !/국립공원|백운대|울산바위/.test(text)) return '공원·호수';
  if (place.spotType === 'mountain' || /후지산|한라산|성산일출봉/.test(text)) return '산';
  if (place.spotType === 'heritage') return '고궁·유산';
  if (place.spotType === 'beach') return '해변';
  if (place.spotType === 'festival') return '행사';
  return '랜드마크';
}
export function matchesPlaceCategory(place:StoryPlace, filter:string):boolean {
  if(place.visitorFacility) return filter==='전체';
  if (filter === '사진 명소') return place.photoSpot === true;
  return filter === '전체' || placeCategory(place) === filter;
}
// Educational destinations: map points refer to the campus entrance, not classroom access.
export const CAMPUS_PLACES: StoryPlace[] = [
  { id:'campus-snu',name:'서울대학교 관악캠퍼스',cityId:'seoul',cityName:'서울',province:'서울',country:'대한민국',category:'학교·캠퍼스',lat:37.4663,lng:126.9483,specialtyMaterial:'캠퍼스 건축과 산책',description:'관악산 자락에 자리한 서울대학교의 캠퍼스입니다. 지도 위치는 정문 부근이며, 건물 출입과 관람은 학교 안내를 확인해 주세요.',originStory:'1946년에 설립된 서울대학교는 여러 곳에 흩어져 있던 대학을 통합하면서 1975년 관악캠퍼스로 이전했습니다.',sourceUrl:'https://snu.ac.kr/about/history/timeline',isFeatured:1 },
  { id:'campus-ewha',name:'이화여자대학교 신촌캠퍼스',cityId:'seoul',cityName:'서울',province:'서울',country:'대한민국',category:'학교·캠퍼스',lat:37.5597,lng:126.9458,specialtyMaterial:'근대 교육과 캠퍼스 건축',description:'서울 신촌에 있는 이화여자대학교입니다. 정문에서 시작하는 캠퍼스 풍경과 건축을 살펴볼 수 있으며, 방문 가능 구역은 학교 안내를 따라 주세요.',originStory:'1886년 이화학당에서 시작된 학교입니다. 정동에서 출발한 교육의 역사는 1935년 신촌으로 교사를 옮기며 이어졌습니다.',sourceUrl:'https://ewha.ac.kr/ewha/intro/history-campus.do',isFeatured:1 },
];
import type {Moment} from './types';
