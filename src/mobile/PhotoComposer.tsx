import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {pickTossPhotos, takeTossPhoto, TossAlbumError} from './tossAlbum';
import { Camera, Check, ChevronRight, Images, LoaderCircle, MapPin, X } from 'lucide-react';
import { PhotoCamera } from './PhotoCamera';
import { parsePhotoExif, findNearestPlace } from '../utils/exif';
import type { Place } from '../types/world';
import { saveMoment } from './storage';
import { validCoord, type Category, type Coord, type StoredMoment } from './types';
import { loadTravelMap } from './mapLoader';
import {photoComposerCopy} from './photoComposerCopy';
import {photoCategoryNames,photoLocationText} from './photoDetailsCopy';
import {searchCopy,type TravelLanguage} from './travelPreferences';
const TravelMap = lazy(loadTravelMap);
type Draft = { id: string; blob: Blob; url: string; coord: Coord | null; gps: boolean; date: string; location: string; title: string; memo: string; category: Category };
type LocationDraft = { center: Coord; point: Coord | null };

async function preview(file: File) {
  if (file.size > 20 * 1024 * 1024) throw Error('Photo exceeds the size limit');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d'); if (!ctx) throw Error('Photo preview unavailable');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error('Photo preview unavailable')), 'image/jpeg', .85));
  } finally { bitmap.close(); }
}
export function PhotoComposer({ photoSpace, places, initialCenter, onClose, onSaved, onBrowseGallery,language }: { photoSpace:string|null; places: Place[]; initialCenter: Coord; onClose: () => void; onSaved: (count: number, firstId: string) => void; onBrowseGallery?: () => void;language:TravelLanguage }) {
  const copy=photoComposerCopy[language];
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Draft[]>([]), [index, setIndex] = useState(0);
  const [busy, setBusy] = useState<'preparing'|'saving'|null>(null), [error, setError] = useState('');
  const [locationDraft, setLocationDraft] = useState<LocationDraft | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const urls = useRef(new Set<string>()),active=useRef(true);
  useEffect(() => {
    active.current=true;
    return ()=>{active.current=false;urls.current.forEach(URL.revokeObjectURL);urls.current.clear();};
  }, []);
  function releasePreviews(drafts:Draft[]) {
    for(const {url} of drafts){URL.revokeObjectURL(url);urls.current.delete(url);}
  }
  const [confirmClose,setConfirmClose] = useState(false);
  function requestClose() {
    if (busy) return;
    if (confirmClose) setConfirmClose(false);
    else if (locationDraft) setLocationDraft(null);
    else if (cameraOpen) setCameraOpen(false);
    else if (items.length) setConfirmClose(true);
    else onClose();
  }
  useEffect(() => {
    window.addEventListener('oneworld-composer-back', requestClose);
    return () => window.removeEventListener('oneworld-composer-back', requestClose);
  });
  const current = items[index];
  const patch = (p: Partial<Draft>) => setItems(all => all.map((d, i) => i === index ? { ...d, ...p } : d));
  async function select(files: FileList | File[] | null) {
    if (!files?.length) return;
    setBusy('preparing');setError('');
    try {
      const drafts: Draft[] = [];
      let skipped=0;
      for (const file of Array.from(files).slice(0, 10)) {
        try {
          const blob=await preview(file),exif=await parsePhotoExif(file);
          if(!active.current)return;
          const coord=validCoord(exif.lat,exif.lng)?{lat:exif.lat!,lng:exif.lng!}:null;
          const nearest=coord?findNearestPlace(coord.lat,coord.lng,places):null;
          const id=crypto.randomUUID(),date=exif.takenAt||new Date(file.lastModified).toISOString();
          const url=URL.createObjectURL(blob);urls.current.add(url);
          drafts.push({id,blob,url,coord,gps:!!coord,date,location:nearest&&nearest.distanceKm<10?`${nearest.place.name} 근처`:coord?'사진 촬영 장소':'',title:'',memo:'',category:'여행'});
        } catch {skipped++;}
      }
      if(!active.current)return;
      if(!drafts.length){setError(copy.unreadable);return;}
      releasePreviews(items);setItems(drafts);setIndex(0);
      setError([files.length>10&&copy.limit,skipped>0&&copy.partial(skipped.toLocaleString(language))].filter(Boolean).join(' '));
    } finally {if(active.current)setBusy(null);}
  }
  function loadInput(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    void select(files);
  }
  async function openCamera() {
    setError('');
    if (photoSpace === null) {
      const usesNativeCamera = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (usesNativeCamera) cameraInput.current?.click();
      else setCameraOpen(true);
      return;
    }
    setBusy('preparing');
    try {
      const file = await takeTossPhoto();
      if (file === undefined) cameraInput.current?.click();
      else if (file) await select([file]);
    } catch(error) {
      const code=(error as {code?:string}|null)?.code;
      setError(code==='NOT_ALLOWED'||code==='PERMISSION_DENIED'||error instanceof DOMException&&error.name==='NotAllowedError'?copy.cameraPermission:copy.cameraError);
    } finally { setBusy(null); }
  }
  async function browse() {
    if(onBrowseGallery&&!current){onBrowseGallery();return;}
    if(photoSpace===null){fileInput.current?.click();return;}
    setBusy('preparing');setError('');
    try{const files=await pickTossPhotos(10);if(files.length)await select(files);}
    catch(error){setError(error instanceof TossAlbumError&&error.reason==='permission'?copy.albumPermission:copy.albumError);}
    finally{setBusy(null);}
  }
  async function save() {
    if(!items.length||busy)return;
    setBusy('saving');setError('');let saved=0;
    try {
      // Keep the gallery on this device. Sharing is a separate, explicit action in the detail sheet.
      for (const d of items) {
        const title=d.title.trim()||d.memo.trim().split('\n')[0]?.slice(0,45);
        const moment: StoredMoment = {id:d.id,blob:d.blob,title:title||'여행의 한 순간',...(!title?{automaticTitle:true as const}:{}),memo:d.memo.trim(),category:d.category,
          lat:d.coord?.lat??null,lng:d.coord?.lng??null,gps:d.gps,takenAt:d.date,location:d.location,local:true,author:'나'};
        await saveMoment(photoSpace,moment); saved++;
      }
      onSaved(saved, items.find(d => d.coord)?.id || items[0].id);
    } catch {
      releasePreviews(items.slice(0,saved));setItems(all=>all.slice(saved));setIndex(0);
      setError([saved>0&&copy.partSaved(saved.toLocaleString(language)),copy.saveError].filter(Boolean).join(' '));
    } finally {setBusy(null);}
  }
  return <div className="sheet-backdrop"><section className="composer sheet" role="dialog" aria-modal="true" lang={language} aria-labelledby="photo-composer-title">
    <div className="sheet-handle"/><header className="sheet-header"><h2 id="photo-composer-title">{locationDraft?copy.location:cameraOpen?copy.camera:copy.heading}</h2><button className="icon-button" onClick={requestClose} disabled={!!busy} aria-label={searchCopy[language].close}><X/></button></header>
    {confirmClose && <div className="confirmation" role="alertdialog" aria-label={copy.discardTitle}>
      <p>{copy.discardPrompt}</p>
      <button autoFocus className="primary" onClick={()=>setConfirmClose(false)}>{copy.keepEditing}</button>
      <button className="text-button" onClick={onClose}>{copy.discard}</button>
    </div>}
    <fieldset disabled={confirmClose} style={{border:0,padding:0,margin:0,minWidth:0}}>
    <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={e => loadInput(e.currentTarget)}/>
    <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={e => loadInput(e.currentTarget)}/>
    {locationDraft ? <>
      <p className="muted">{copy.mapHint}</p>
      <div className="pick-map"><Suspense fallback={<p role="status">{copy.mapLoading}</p>}>
        <TravelMap compact language={language} center={locationDraft.center} draft={locationDraft.point}
          onPick={point => setLocationDraft(draft => draft && {...draft, point})}/>
      </Suspense></div>
      <button className="primary full" disabled={!locationDraft.point} onClick={() => {
        const {point} = locationDraft;
        if (point && (point.lat !== current.coord?.lat || point.lng !== current.coord?.lng)) {
          patch({coord: point, gps: false, location: '지도에서 고른 장소'});
        }
        setLocationDraft(null);
      }}><Check size={18}/>{copy.usePosition}</button>
    </> : cameraOpen ? <PhotoCamera language={language} onCapture={file => { setCameraOpen(false); void select([file]); }}/>
      : <>
      {!current ? <>
        <div className="photo-source-actions">
          <button className="primary" onClick={()=>void openCamera()} disabled={!!busy}><Camera size={22}/>{copy.camera}</button>
          <button className="secondary" onClick={()=>void browse()} disabled={!!busy}><Images size={22}/>{copy.album}</button>
        </div>
        {busy && <p className="privacy-note" role="status">{copy.preparing}</p>}
      </> : <>
        <div className="draft-photo"><img src={current.url} alt={copy.photo}/><button onClick={()=>void browse()} disabled={!!busy}>{copy.chooseAgain}</button></div>
        {items.length>1&&<div className="draft-strip">{items.map((d,i)=><button key={d.id} aria-label={copy.editPhoto((i+1).toLocaleString(language))} aria-pressed={i===index} disabled={!!busy} onClick={()=>setIndex(i)}><img src={d.url} alt=""/></button>)}</div>}
        <div className="chips">{(['여행','맛집','사진'] as const).map(c=><button key={c} className={current.category===c?'active':''} aria-pressed={current.category===c} disabled={!!busy} onClick={()=>patch({category:c})}>{photoCategoryNames[language][c]}</button>)}</div>
        <input className="title-input" aria-label={copy.title} placeholder={copy.titleHint} disabled={!!busy} maxLength={80} value={current.title} onChange={e=>patch({title:e.target.value})}/>
        <textarea aria-label={copy.memo} placeholder={copy.memoHint} disabled={!!busy} maxLength={1000} rows={3} value={current.memo} onChange={e=>patch({memo:e.target.value})}/>
        <button className="location-row" disabled={!!busy} onClick={()=>setLocationDraft({center:current.coord||initialCenter,point:current.coord})}><MapPin size={19}/><span><strong>{photoLocationText(current.location,language)||copy.selectLocation}</strong>{current.gps?<small>{copy.exifFound}</small>:!current.coord&&<small>{copy.noLocation}</small>}</span><ChevronRight size={18}/></button>
        {current.coord&&<div className="photo-map-preview"><Suspense fallback={<p role="status">{copy.mapLoading}</p>}><TravelMap compact language={language} center={current.coord} draft={current.coord}/></Suspense><span>{copy.location}</span></div>}
        <button className="primary full" disabled={!!busy} onClick={save}>{busy==='saving'?<LoaderCircle className="spin" size={18}/>:<Check size={18}/>} {busy==='saving'?copy.saving:copy.save(items.length.toLocaleString(language),items.length===1)}</button>
        {busy==='preparing'&&<p role="status" className="privacy-note">{copy.preparing}</p>}
        <p className="privacy-note">{copy.privacy}</p>
      </>}
      {photoSpace!==null&&<button className="text-button" disabled={!!busy} onClick={()=>fileInput.current?.click()}>{copy.fromFile}</button>}
    </>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </fieldset></section></div>;
}
