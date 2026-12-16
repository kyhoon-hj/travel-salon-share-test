import {clean,normalizeDomestic} from './tourism-normalize.ts';
import type {StoryPlace} from '../src/mobile/travelPlaces.ts';

export const LIBRARY_SOURCE={id:'15013109',name:'전국도서관표준데이터',nameKey:'LBRRY_NM',storyKey:'travelStory'};
export function normalizePublicLibrary(row:Record<string,string>):StoryPlace|null {
  if(!['공공도서관','어린이도서관'].includes(clean(row.LBRRY_SE)))return null;
  if(/폐관|폐쇄|개관\s*예정|운영\s*중단/.test(clean(row.LBRRY_NM)))return null;
  // Rooms in the same library are not separate travel destinations.
  const name=clean(row.LBRRY_NM).replace(/\s*\((?:열람실|자료실)\)\s*$/,'');
  const travelStory=`${clean(row.CTPRVN_NM)} ${clean(row.SIGNGU_NM)}의 ${clean(row.LBRRY_SE)}입니다. 책을 읽고 지역의 자료를 만날 수 있는 공간이에요. 운영 시간과 프로그램은 도서관 공식 안내에서 확인해 주세요.`;
  const p=normalizeDomestic({...row,LBRRY_NM:name,travelStory},LIBRARY_SOURCE);
  return p?{...p,category:'도서관',catalogCategory:'도서관',specialtyMaterial:'책과 지역 문화',catalogRank:40}:null;
}

const city='https://www.uiwang.go.kr/culture/';
/** Display-only corrections to original landmarks; IDs and user records stay intact. */
export function enrichOriginalPlace<T extends StoryPlace>(p:T):T {
  if(p.isUserCreated)return p;
  if(p.id==='place-uiwang-wangsong')return {
    ...p,address:'경기도 의왕시 초평동 일원',sourceName:'의왕시 문화관광',sourceUrl:city+'UWTOURSEE0107',website:city+'UWTOURRENEW0002',
    sourceDate:'2026-11-17',neighborhood:'월암동',catalogCategory:'공원·호수',eventInfo:'',
    originStory:'1948년 조성된 호수입니다. 이름은 당시 일왕면의 왕과 매송면의 송을 따서 붙였으며, 철도박물관·조류생태과학관·자연학습공원과 이어지는 여행 코스로 소개됩니다.',
    visitGuide:{text:'의왕역 1번 출구에서 수원 방향으로 약 20분 걸으면 호수에 도착해요. 버스로 이동한다면 잿말 정류장에서 내려 약 5분 걸어요.',sourceName:'의왕시 왕송호수 안내',sourceUrl:city+'UWTOURSEE0107',checkedAt:'2026-11-27'},
  };
  if(p.id==='place-uiwang-rail')return {
    ...p,lat:37.3140471,lng:126.9512975,address:'경기도 의왕시 철도박물관로 142',neighborhood:'월암동',
    sourceName:'의왕시 문화관광',sourceUrl:city+'UWTOURRENEW0006',website:'https://www.railroadmuseum.co.kr/',
    sourceDate:'2026-11-17',coordinateSourceUrl:'https://www.data.go.kr/data/15017323/standard.do',catalogCategory:'박물관·미술관',eventInfo:'',
    visitGuide:{text:'1호선 의왕역 2번 출구에서 오른쪽으로 약 10분 걸으면 도착해요. 방문 전에 철도박물관 홈페이지에서 관람 시간과 휴관일을 확인해 주세요.',sourceName:'코레일 철도박물관 찾아오시는길',sourceUrl:'https://www.railroadmuseum.co.kr/page/access',checkedAt:'2026-11-27'},
  };
  if(p.id==='place-uiwang-baekun')return {...p,sourceName:'의왕시 문화관광',sourceUrl:city+'UWTOURRENEW0001',website:city+'UWTOURRENEW0001',sourceDate:'2026-11-17',neighborhood:'학의동',catalogCategory:'공원·호수',eventInfo:''};
  return p;
}
