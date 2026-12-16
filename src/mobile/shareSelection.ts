import { apiFetch } from '../utils/api';
import { validCoord, type Moment, type StoredMoment } from './types';
import { listMoments, saveMoment } from './storage';
import { deviceImageUrl } from './useDeviceGallery';
export const MAX_SHARE_SELECTION = 20;
export function selectedForSharing(photos: Moment[], ids: readonly string[]) {
  const wanted = new Set(ids);
  return photos.filter(p=>wanted.has(p.id)&&p.local&&!p.sharedId&&validCoord(p.lat,p.lng)).slice(0,MAX_SHARE_SELECTION);
}
export async function shareImage(blob: Blob, maxEdge=1600, quality=.85) {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1,maxEdge/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('사진을 준비하지 못했어요.');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('사진을 준비하지 못했어요.')),'image/jpeg',quality));
  } finally { bitmap.close(); }
}
export async function publishChosenPhotos(photos: Moment[], ids: readonly string[], ownerKey: string, photoSpace:string|null, onProgress:(done:number)=>void) {
  // Freeze this explicit selection. Gallery scans and new photos cannot expand the upload list.
  const chosen=selectedForSharing(photos,ids), saved=new Map((await listMoments(photoSpace)).map(p=>[p.id,p]));
  const done:string[]=[], failed:string[]=[];
  for (const photo of chosen) {
    try {
      const localId=photo.deviceMediaId?`saved-device-${photo.deviceMediaId}`:photo.id;
      let record=saved.get(localId);
      if(record?.sharedId){done.push(photo.id);onProgress(done.length);continue;}
      if(!record){
        if(!photo.deviceMediaId)throw Error('사진을 찾지 못했어요.');
        const response=await fetch(deviceImageUrl(photo.deviceMediaId,true));if(!response.ok)throw Error('사진을 읽지 못했어요.');
        const blob=await response.blob();if(!blob.type.startsWith('image/'))throw Error('사진 형식을 확인해 주세요.');
        const {photoUrl,deviceMediaId,...metadata}=photo;
        record={...metadata,id:localId,blob} as StoredMoment;await saveMoment(photoSpace,record);
      }
      const form=new FormData();form.append('photo',await shareImage(record.blob),'travel.jpg');
      Object.entries({clientRecordId:record.id,title:record.title,memo:`[${record.category}] ${record.memo}`,lat:String(record.lat),lng:String(record.lng),hasExifGps:String(record.gps),takenAt:record.takenAt,regionName:record.location,visibility:'PUBLIC',authorName:record.author||'여행자',ownerKey}).forEach(([key,value])=>form.append(key,value));
      const response=await apiFetch('/api/v2/photos',{method:'POST',body:form,headers:{'X-Photo-Record':encodeURIComponent(record.id),'X-Traveler-Key':ownerKey},signal:AbortSignal.timeout(60000)},photoSpace);const value=await response.json();
      if(!response.ok||!value.photo?.id)throw Error('공유하지 못했어요.');
      await saveMoment(photoSpace,{...record,sharedId:value.photo.id});done.push(photo.id);onProgress(done.length);
    }catch{failed.push(photo.id);}
  }
  return {done,failed};
}
