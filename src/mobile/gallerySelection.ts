import type {Moment} from './types';

export type GallerySelection = {all:boolean;ids:string[]};
export const GALLERY_SELECTION_KEY='one-world-device-photo-selection-v1';

export function readGallerySelection():GallerySelection {
  try {
    const selection=JSON.parse(localStorage.getItem(GALLERY_SELECTION_KEY)??'null');
    if(selection&&typeof selection.all==='boolean'&&Array.isArray(selection.ids)&&selection.ids.every((id:unknown)=>typeof id==='string'))return selection;
  } catch { /* A browser can disallow local storage. */ }
  return {all:false,ids:[]};
}

export function selectedGalleryPhotos(photos:Moment[],selection:GallerySelection) {
  if(selection.all)return photos;
  const ids=new Set(selection.ids);
  return photos.filter(photo=>ids.has(photo.id));
}
