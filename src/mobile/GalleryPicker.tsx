import {useEffect,useMemo,useRef,useState} from 'react';
import {Check,MapPin,X} from 'lucide-react';
import type {Moment} from './types';
import {validCoord} from './types';
import {photoDay} from './timeline';
import type {useDeviceGallery} from './useDeviceGallery';
import {GALLERY_SELECTION_KEY,selectedGalleryPhotos,type GallerySelection} from './gallerySelection';
import {galleryText} from './galleryCopy';
import {searchCopy,type TravelLanguage} from './travelPreferences';

const pageSize=90;

export default function GalleryPicker({gallery,initial,onClose,onRegister,language}:{
  gallery:ReturnType<typeof useDeviceGallery>;initial:GallerySelection;onClose:()=>void;onRegister:(selection:GallerySelection,summary:string)=>void;language:TravelLanguage;
}) {
  const text=galleryText(language);
  const [selection,setSelection]=useState(initial),[limit,setLimit]=useState(pageSize);
  const [view,setView]=useState<'all'|'gps'|'selected'>('all'),[month,setMonth]=useState('');
  const [registering,setRegistering]=useState(false),[error,setError]=useState('');
  const initialScan=useRef(false);
  const {photos,status,reading,scan}=gallery;
  const busy=status.state==='scanning'||reading;
  const selected=useMemo(()=>selectedGalleryPhotos(photos,selection),[photos,selection]);
  const selectedIds=useMemo(()=>new Set(selected.map(photo=>photo.id)),[selected]);
  const located=useMemo(()=>selected.filter(photo=>validCoord(photo.lat,photo.lng)).length,[selected]);
  const dated=useMemo(()=>photos.map(photo=>({photo,day:photoDay(photo.takenAt)||''}))
    .sort((a,b)=>b.day.localeCompare(a.day)||b.photo.takenAt.localeCompare(a.photo.takenAt)),[photos]);
  const months=useMemo(()=>[...new Set(dated.flatMap(({day})=>day?[day.slice(0,7)]:[]))],[dated]);
  const filtered=useMemo(()=>dated.filter(({photo,day})=>(!month||day.startsWith(month))&&
    (view==='all'||view==='gps'&&validCoord(photo.lat,photo.lng)||view==='selected'&&selectedIds.has(photo.id))),[dated,month,view,selectedIds]);
  const groups=useMemo(()=>{
    const result:{day:string;photos:Moment[];allIds:string[]}[]=[];
    for(const [index,{photo,day}] of filtered.entries()){
      let group=result.at(-1);
      if(group?.day!==day){
        if(index>=limit)break;
        group={day,photos:[],allIds:[]};result.push(group);
      }
      group.allIds.push(photo.id);
      if(index<limit)group.photos.push(photo);
    }
    return result;
  },[filtered,limit]);

  useEffect(()=>{
    if(initialScan.current)return;
    initialScan.current=true;
    if(status.state==='idle')scan();
  },[status.state,scan]);
  const formatDay=new Intl.DateTimeFormat(language,{year:'numeric',month:'long',day:'numeric',weekday:'short',timeZone:'UTC'});
  const formatMonth=new Intl.DateTimeFormat(language,{year:'numeric',month:'long',timeZone:'UTC'});
  const dayLabel=(day:string)=>day?formatDay.format(new Date(day)):text.noDate;

  function toggle(ids:string[]) {
    const next=new Set(selectedIds),remove=ids.every(id=>next.has(id));
    for(const id of ids){if(remove)next.delete(id);else next.add(id);}
    setSelection({all:false,ids:[...next]});
  }
  function register() {
    if(busy||!selected.length||registering)return;
    setRegistering(true);setError('');
    try {localStorage.setItem(GALLERY_SELECTION_KEY,JSON.stringify(selection));}
    catch {setError(text.saveError);setRegistering(false);return;}
    onRegister(selection,`${text.selected} ${text.photos(selected.length)} · ${text.located} ${text.photos(located)}`);
  }

  return <div className="sheet-backdrop"><section className="sheet gallery-picker" role="dialog" aria-modal="true" lang={language} aria-labelledby="gallery-picker-title">
    <header className="sheet-header"><div><h2 id="gallery-picker-title">{text.picker}</h2><p>{text.available} {text.photos(photos.length)}</p></div>
      <button type="button" className="icon-button" onClick={onClose} aria-label={searchCopy[language].close}><X/></button>
    </header>
    <div className="gallery-pick-toolbar">
      <button type="button" className="primary" aria-label={text.allGallery} disabled={busy||!photos.length} onClick={()=>setSelection({all:true,ids:[]})}><Check size={17}/>{text.all}</button>
      <button type="button" className="text-button" disabled={busy||!selected.length} onClick={()=>setSelection({all:false,ids:[]})}>{text.clear}</button>
      <span aria-live="polite">{text.selected} · {text.photos(selected.length)}</span>
    </div>
    <div className="gallery-view-filters"><div role="group" aria-label={text.filters}>
      {([['all',text.showAll],['gps',text.showGps],['selected',text.selected]] as const).map(([id,label])=>
        <button type="button" key={id} aria-pressed={view===id} onClick={()=>{setView(id);setLimit(pageSize);}}>{label}</button>)}
      </div>
      <select aria-label={text.month} value={month} onChange={event=>{setMonth(event.target.value);setLimit(pageSize);}}>
        <option value="">{text.allDates}</option>{months.map(value=><option key={value} value={value}>{formatMonth.format(new Date(value+'-01'))}</option>)}
      </select>
    </div>
    <div className="gallery-photo-scroll">
      {busy?<div className="gallery-loading" role="status"><p>{text.scanning}</p>
        <strong>{text.number(status.processed)} / {text.number(status.total)}</strong>
        <progress value={status.processed} max={Math.max(1,status.total)} aria-label={text.scanning}/>
        {status.state==='scanning'&&<button type="button" className="text-button" onClick={gallery.cancel}>{text.stop}</button>}
      </div>:<>
        {status.state==='cancelled'&&<p className="privacy-note">{text.cancelled}</p>}
        {!status.fullAccess&&status.state!=='idle'&&<p className="privacy-note">{status.state==='permission'?text.permission:text.restricted}</p>}
        {!status.locationAccess&&status.state!=='idle'&&status.state!=='permission'&&<p className="privacy-note">{text.locationPermission}</p>}
        {status.state==='error'&&<p role="alert">{text.error}</p>}
        <div className="gallery-picker-actions">
          {(!status.fullAccess||!status.locationAccess)&&<button type="button" className="text-button" onClick={gallery.settings}>{text.settings}</button>}
          <button type="button" className="text-button" onClick={scan}>{text.refresh}</button>
        </div>
        {groups.map(group=><section className="gallery-day" key={group.day}>
          <header><h3>{dayLabel(group.day)}</h3>
            <button type="button" aria-label={text.toggleDay(dayLabel(group.day))} aria-pressed={group.allIds.every(id=>selectedIds.has(id))} onClick={()=>toggle(group.allIds)}>
              <Check size={16}/><span>{text.photos(group.allIds.length)}</span>
            </button>
          </header>
          <div className="gallery-day-grid">{group.photos.map(photo=><button type="button" className="gallery-photo" key={photo.id} aria-label={text.togglePhoto(photo.title)}
            aria-pressed={selectedIds.has(photo.id)} onClick={()=>toggle([photo.id])}>
            <img src={photo.photoUrl} alt="" loading="lazy" decoding="async"/>
            <span className="gallery-check">{selectedIds.has(photo.id)&&<Check size={15}/>}</span>
            {validCoord(photo.lat,photo.lng)&&<span className="gallery-gps"><MapPin size={12}/></span>}
          </button>)}</div>
        </section>)}
        {filtered.length>limit&&<button type="button" className="secondary full gallery-load-more" onClick={()=>setLimit(value=>value+pageSize)}>
          {text.more} ({text.number(limit)} / {text.number(filtered.length)})
        </button>}
        {!photos.length&&status.state!=='permission'&&status.state!=='error'&&<p className="empty-state">{text.empty}</p>}
        {!!photos.length&&!filtered.length&&<p className="empty-state">{text.filteredEmpty}</p>}
      </>}
    </div>
    <footer className="gallery-pick-footer">
      <p>{text.located} · {text.photos(located)}{selected.length>located&&<> · {text.noLocation} · {text.photos(selected.length-located)}</>}</p>
      <button type="button" className="primary full" disabled={busy||!selected.length||registering} onClick={register}>{text.register}</button>
      <small>{text.privacy}</small>{error&&<p role="alert">{error}</p>}
    </footer>
  </section></div>;
}
