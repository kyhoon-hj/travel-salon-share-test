export const OBJECT_KINDS = {
  landmark:{name:'명소',icon:'🏛️',price:400,color:'#789cb1',ranks:['작은 명소','동네 명소','인기 명소','대표 명소','랜드마크']},
  food:{name:'맛집',icon:'🍴',price:300,color:'#e79868',ranks:['새로운 맛집','동네 맛집','인기 맛집','소문난 맛집','킹맛집']},
  special:{name:'특별한 장소',icon:'💎',price:200,color:'#a38fc6',ranks:['비밀 장소','발견한 장소','인기 장소','특별한 명소','전설의 장소']},
  event:{name:'이벤트',icon:'🎪',price:250,color:'#db8997',ranks:['작은 이벤트','동네 이벤트','인기 이벤트','대표 축제','별빛 축제']},
} as const;
export type ObjectKind=keyof typeof OBJECT_KINDS;
export const STAR_THRESHOLDS=[1,50,100,500,1000] as const;
export function objectLevel(votes:number){return STAR_THRESHOLDS.filter(n=>votes>=n).length;}
export function objectRank(kind:ObjectKind,votes:number){const level=objectLevel(votes);return level?OBJECT_KINDS[kind].ranks[level-1]:'등급 대기';}
export type CommunityObject={features?:string[];offer?:import('./placeOptions').PublicOffer;kind:ObjectKind;level:number;votes:number;rank:string;mine:boolean;recommendedByMe:boolean};
