export const G1_MODELS=['travel-rabbit','car','airplane','collection_book','gift','map_pin'] as const;
export type G1Model=typeof G1_MODELS[number];
export const G1_LABELS:Record<G1Model,string>={'travel-rabbit':'여행토끼 모아',car:'여행 자동차',airplane:'여행 비행기',collection_book:'여행 도감',gift:'작은 선물',map_pin:'사진 핀'};
export type G1Artwork=G1Model|`shop_G${0|1|2|3}`|`place_G${0|1|2|3}`;
export function G1Illustration({name,className='',eager=false}:{name:G1Artwork;className?:string;eager?:boolean}){
  return <img className={`g1-art ${className}`} src={`/assets/g1/${name}.webp`} alt="" width="384" height="384" loading={eager?'eager':'lazy'} decoding="async" draggable={false}/>;
}
// Artwork is decorative. Server-issued votes/stars remain the source of growth status.
export function growthArtwork(kind:string,level:number):G1Artwork{return `${kind==='food'?'shop':'place'}_G${Math.min(3,Math.max(0,Math.trunc(level)))}` as G1Artwork;}
