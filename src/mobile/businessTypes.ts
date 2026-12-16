import type {RequestMode} from './businessRequestTypes';

export const BUSINESS_KINDS=['음식점','카페','상점','숙소','체험','행사'] as const;
export type BusinessKind=typeof BUSINESS_KINDS[number];
export const BUSINESS_CURRENCIES=['KRW','JPY','USD','EUR','CNY','TWD','THB','VND','GBP'] as const;
export const BUSINESS_LANGUAGES={ko:'한국어',en:'English',ja:'日本語','zh-Hans':'简体中文','zh-Hant':'繁體中文',vi:'Tiếng Việt',th:'ภาษาไทย',id:'Bahasa Indonesia'} as const;
export const BUSINESS_ITEM_LIMIT=12;
export const BUSINESS_COVER_LIMIT=600_000;
export const BUSINESS_MEDIA_LIMITS={gallery:4,menu:2} as const;
export type BusinessMediaKind=keyof typeof BUSINESS_MEDIA_LIMITS;
export type BusinessMediaRef={kind:BusinessMediaKind;key:string};
export type BusinessMediaInput=BusinessMediaRef|{kind:BusinessMediaKind;image:string};
export type BusinessMediaPhoto={kind:BusinessMediaKind;url:string};
export type BusinessItem={name:string;price?:number;capacity?:number;time?:string;note?:string};
export type BusinessDetails={currency:typeof BUSINESS_CURRENCIES[number];languages:(keyof typeof BUSINESS_LANGUAGES)[];timezone:string;items:BusinessItem[];
  checkIn?:string;checkOut?:string;eventStart?:string;eventEnd?:string;visitNotes?:string;bookingPolicy?:string};
export type BusinessDraft={features?:string[];name:string;kind:BusinessKind;description:string;address:string;country:string;lat:number;lng:number;phone:string;hours:string;website:string;naverPlaceUrl?:string;ownerContact:string;ownershipNote:string;proofUrl:string;details?:BusinessDetails};
export type PublicBusiness=Pick<BusinessDraft,'features'|'name'|'kind'|'description'|'address'|'country'|'lat'|'lng'|'phone'|'hours'|'website'|'naverPlaceUrl'|'details'>;
export type BusinessSnapshot=PublicBusiness&{coverKey?:string;media?:BusinessMediaRef[]};
export type PlaceBusiness=Pick<PublicBusiness,'features'|'kind'|'address'|'phone'|'hours'|'website'|'naverPlaceUrl'|'details'>&{id:string;verified:true;coverPhotoUrl?:string;media?:BusinessMediaPhoto[];requestMode?:RequestMode};
export type BusinessStatus='pending'|'approved'|'rejected'|'withdrawn';
export type BusinessRecord={id:string;status:BusinessStatus;revision:number;draft:BusinessDraft;published:PublicBusiness|null;hasDraftCover?:boolean;draftMedia?:BusinessMediaRef[];requestMode?:RequestMode;reviewNote:string;createdAt:string;updatedAt:string};
export function isNaverPlaceUrl(value:string) {
  try {
    const address=new URL(value);
    return address.protocol==='https:'&&!address.port&&!address.username&&!address.password
      &&['map.naver.com','m.map.naver.com','place.naver.com','m.place.naver.com','naver.me'].includes(address.hostname)
      &&address.pathname!=='/';
  } catch {return false;}
}
export const BUSINESS_STATUS:Record<BusinessStatus,string>={pending:'검토 중',approved:'업주 확인',rejected:'보완 필요',withdrawn:'공개 중지'};
export const businessItemLabel:Record<BusinessKind,string>={'음식점':'대표 메뉴','카페':'대표 메뉴','상점':'대표 상품','숙소':'객실','체험':'체험 프로그램','행사':'행사 회차'};
export const businessDetailText=(details:BusinessDetails|undefined)=>details?[details.visitNotes??'',details.bookingPolicy??'',...details.items.flatMap(item=>[item.name,item.note??''])]:[];
