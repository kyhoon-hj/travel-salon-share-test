import { OBJECT_KINDS,type ObjectKind } from './communityObjects';
export type PendingPurchase=import('./placeOptions').PlaceOptions & {kind:ObjectKind;name:string;description:string;lat:number;lng:number;authorName:string;requestId:string};
const storageKey=(owner:string)=>'oneworld-pending-purchase-v1:'+owner;
export function readPendingPurchase(owner:string,storage:Pick<Storage,'getItem'>=localStorage):PendingPurchase|null{
  try{
    const p=JSON.parse(storage.getItem(storageKey(owner))||'null');
    return p&&Object.hasOwn(OBJECT_KINDS,p.kind)&&typeof p.name==='string'&&typeof p.description==='string'&&typeof p.authorName==='string'&&typeof p.requestId==='string'&&p.requestId.length>=8&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=85&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180?p:null;
  }catch{return null;}
}
export function savePendingPurchase(owner:string,purchase:PendingPurchase,storage:Pick<Storage,'setItem'|'getItem'>=localStorage){
  const value=JSON.stringify(purchase);
  storage.setItem(storageKey(owner),value);
  if(storage.getItem(storageKey(owner))!==value)throw Error('구매 기록을 저장할 수 없어요. 저장 공간을 확인해 주세요.');
}
export function clearPendingPurchase(owner:string,storage:Pick<Storage,'removeItem'>=localStorage){storage.removeItem(storageKey(owner));}
