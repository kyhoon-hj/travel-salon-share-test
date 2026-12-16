import type {CafeVisitInfo} from '../src/mobile/travelPlaces.ts';

type ReviewedCafe = Omit<CafeVisitInfo,'checkedOn'> & {name:string;address:string};
const checkedOn='2026-11-26';
const review=(id:string,note:string)=>({note,sourceName:'다이닝코드 방문 후기',sourceUrl:`https://www.diningcode.com/profile.php?rid=${id}`});

// Keep the public catalog ID. Verify the name and address again when loading a newer snapshot.
export const seongsuCafeVisitInfo: ReadonlyMap<string,ReviewedCafe> = new Map([
  ['MA010120220803728195',{
    name:'김종욱커피',address:'서울특별시 성동구 상원10길 16',
    parking:{available:true,...review('Ot18T7c5GmNI','방문 후기에 주차가 가능하다고 안내돼 있어요. 이용 방법과 요금은 매장에 확인해 주세요.')},
    quiet:review('Ot18T7c5GmNI','방문자들이 뚝섬역 뒤편 골목의 조용한 로스터리로 소개했어요.'),
  }],
  ['MA0101202310A0093029',{
    name:'카페소림',address:'서울특별시 성동구 성수이로 66',
    parking:{available:true,note:'서울숲 드림타워에 유료 주차할 수 있어요.',sourceName:'카페소림 방문 후기',sourceUrl:'https://www.diningcode.com/profile.php?rid=P845OQg4AYFa'},
    quiet:{note:'혼자 쉬거나 작업하기 조용했다는 후기 자료가 있어요. 단체 이용이 있는 시간에는 달라질 수 있어요.',sourceName:'오늘의 카페 방문 후기 요약',sourceUrl:'https://cafe.ambitstock.com/seongsu/cafe/%EC%B9%B4%ED%8E%98%EC%86%8C%EB%A6%BC/'},
  }],
  ['MA010120220812441548',{
    name:'어퍼룸',address:'서울특별시 성동구 성수일로12길 21',
    parking:{available:false,...review('pwmOtLa3ISXw','매장 주차는 불가하며, 인근 성수2가3동 공영주차장을 이용할 수 있어요.')},
    quiet:review('pwmOtLa3ISXw','방문 후기에서 안쪽 소파 자리를 조용하고 아늑한 자리로 소개했어요.'),
  }],
  ['MA010120220803588777',{
    name:'파머스카페',address:'서울특별시 성동구 왕십리로6길 11',
    parking:{available:false,...review('wntlXKRTCPjQ','방문 후기에서는 매장 주차가 불가하다고 안내해요.')},
    quiet:review('wntlXKRTCPjQ','방문 후기에서는 차분하게 이야기를 나누거나 노트북 작업을 하기 괜찮았다고 해요.'),
  }],
  ['MA010120220804720405',{
    name:'타크',address:'서울특별시 성동구 서울숲4길 16',
    parking:{available:false,...review('QEcILqwbnI42','방문 후기에서 전용 주차장이 없다고 안내해요.')},
    quiet:review('QEcILqwbnI42','평일에 다녀온 방문자가 서울숲 골목 2층의 좌석에서 한가롭게 머물렀다고 해요.'),
  }],
  ['MA010120220802884683',{
    name:'목로정원',address:'서울특별시 성동구 서울숲2길 47',
    parking:{available:false,...review('kZvxXDKbMbEq','방문 후기에서는 매장 주차가 불가하다고 안내해요.')},
    quiet:review('kZvxXDKbMbEq','방문자가 식물이 있는 실내에서 조용하고 편안하게 머물렀다고 해요.'),
  }],
]);

export function getCafeVisitInfo(id:string,name:string,address:string):CafeVisitInfo|undefined {
  const entry=seongsuCafeVisitInfo.get(id);
  if(!entry||entry.name!==name||entry.address!==address)return;
  return {checkedOn,parking:entry.parking,quiet:entry.quiet};
}
