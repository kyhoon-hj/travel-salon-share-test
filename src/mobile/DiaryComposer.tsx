import {useEffect, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, Camera, Check, MapPin, X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {photoDay} from './timeline';
import {readNotePhoto} from './storage';
import {shareImage} from './shareSelection';
import {deviceImageUrl} from './useDeviceGallery';
import {REGISTERED_PLACE_LABELS} from './registeredPlaces';
import {MAX_DIARY_STOPS, type CourseDiaryDraft, type DiaryKind, type DiaryStop, type DiaryTopic, type DiaryVisibility} from './travelDiary';
import {diaryLocale, diaryTopicNames, diaryWriterCopy} from './diaryLocale';
import {courseDiaryCopy} from './courseDiaryCopy';
import type {TravelLanguage} from './travelPreferences';
import {DiaryCountryOptions} from './DiaryImage';
import {DiarySharePicker,type DiaryShareChoices} from './DiarySharePicker';
import {validCoord} from './types';
import type {MapNote} from './mapNotes';
import type {Moment} from './types';

type Choice = Omit<DiaryStop,'position'|'imageUrl'> & {id:string; thumbnail?:string; deviceMediaId?:string; noteId?:string};
const fromPhoto = (p:Moment):Choice => ({id:p.id,title:p.title, memo:p.memo, lat:p.lat,lng:p.lng,category:p.category,takenAt:p.takenAt,
  thumbnail:p.photoUrl,deviceMediaId:p.deviceMediaId,placeKind:p.registeredPlaceKind});
const fromNote = (p:MapNote):Choice => ({id:p.id,title:p.title,memo:p.body,lat:p.lat,lng:p.lng,takenAt:null,
  noteId:p.hasPhoto?p.id:undefined,placeKind:p.registeredPlaceKind,category:p.registeredPlaceKind==='food'?'맛집':'여행'});

function NoteThumbnail({id,space}:{id:string;space:string|null}) {
  const [src,setSrc]=useState('');
  useEffect(()=>{
    let active=true,url='';
    void readNotePhoto(space,id).then(photo=>{
      if (photo&&active) {url=URL.createObjectURL(photo);setSrc(url);}
    }).catch(()=>{});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[id,space]);
  return src?<img src={src} alt="" loading="lazy"/>:<Camera aria-hidden="true" size={20}/>;
}

async function diaryPhoto(choice:Choice, space:string|null) {
  let file:Blob|undefined;
  if (choice.noteId) file=await readNotePhoto(space,choice.noteId);
  else if (choice.thumbnail) {
    const response=await fetch(choice.deviceMediaId?deviceImageUrl(choice.deviceMediaId,true):choice.thumbnail,{signal:AbortSignal.timeout(12000)});
    if (response.ok) file=await response.blob();
  } else return undefined;
  if (!file) throw Error('선택한 사진을 열지 못했어요.');
  const jpeg=await shareImage(file,900,.78);
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(Error('사진을 준비하지 못했어요.'));reader.readAsDataURL(jpeg);
  });
}

export default function DiaryComposer({kind, day, country, course, photos, notes, sharedMarkers, owner, space, onClose, onSave,language}: {
  kind:DiaryKind; day?:string; country:string; course?:CourseDiaryDraft; photos:Moment[]; notes:MapNote[]; sharedMarkers:Moment[]; owner:string; space:string|null;
  onClose:()=>void; onSave:(id:string,visibility:DiaryVisibility)=>void; language:TravelLanguage;
}) {
  const copy=diaryLocale[language], labels=diaryWriterCopy[language];
  const courseLabels=courseDiaryCopy[language];
  const [courseChoices]=useState<Choice[]>(()=>course?.stops.map(stop=>({...stop,memo:'',takenAt:null}))??[]);
  const [title,setTitle]=useState(()=>course?.title.slice(0,80)??''),[body,setBody]=useState(''),[selectedCountry,setCountry]=useState(country),[topic,setTopic]=useState<DiaryTopic>(kind==='diary'?'course':'tips');
  const [date,setDate]=useState(day||photoDay(new Date().toISOString())),[visibility,setVisibility]=useState<DiaryVisibility>(kind==='diary'?'PRIVATE':'PUBLIC');
  const [addSource,setSource]=useState<'photos'|'pins'|'course'|null>(null),[query,setQuery]=useState(''),[limit,setLimit]=useState(18),[onlyDay,setOnlyDay]=useState(!!day);
  const [choices,setChoices]=useState<Choice[]>(()=>courseChoices.slice(0,MAX_DIARY_STOPS)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[closing,setClosing]=useState(false);
  const [shareItems,setShareItems]=useState<DiaryShareChoices<string>>({photos:[],places:[]});
  const shareSelection={photos:choices.flatMap((item,index)=>shareItems.photos.includes(item.id)?[index]:[]),
    places:choices.flatMap((item,index)=>shareItems.places.includes(item.id)?[index]:[])};
  const canSave=!!title.trim()&&!!date&&(!!body.trim()||(visibility==='PUBLIC'?shareSelection.photos.length+shareSelection.places.length>0:choices.length>0));
  const requestId=useRef<string|null>(null);
  const dirty=title.trim()||body.trim()||choices.length>0;
  function close() {
    if (busy) return;
    if (closing) setClosing(false);
    else if (dirty) setClosing(true);
    else onClose();
  }
  useEffect(()=>{
    const back=()=>close();
    window.addEventListener('oneworld-diary-compose-back',back);
    return ()=>window.removeEventListener('oneworld-diary-compose-back',back);
  });
  const search=query.trim().toLocaleLowerCase();
  const match=(title:string,memo:string)=>!search||`${title} ${memo}`.toLocaleLowerCase().includes(search);
  const pool = addSource==='pins' ? [...notes.filter(p=>match(p.title,p.body)).slice(0,limit+1).map(fromNote), ...sharedMarkers.filter(p=>match(p.title,p.memo)).slice(0,limit+1).map(p=>({...fromPhoto(p),takenAt:null}))]
    : addSource==='photos' ? photos.filter(p=>(!onlyDay||photoDay(p.takenAt)===date)&&match(p.title,p.memo)).slice(0,limit+1).map(fromPhoto)
    : addSource==='course' ? courseChoices.filter(p=>match(p.title,'')) : [];
  function toggle(choice:Choice) {
    setError('');
    if (choices.some(item=>item.id===choice.id)) {
      setShareItems(old=>({photos:old.photos.filter(id=>id!==choice.id),places:old.places.filter(id=>id!==choice.id)}));
      return setChoices(old=>old.filter(item=>item.id!==choice.id));
    }
    if (choices.length>=MAX_DIARY_STOPS) return setError(`한 일기에 기록을 ${MAX_DIARY_STOPS}개까지 담을 수 있어요.`);
    setChoices(old=>[...old,choice]);
  }
  function move(index:number,delta:number) {
    setChoices(old=>{
      const next=[...old];const target=index+delta;
      [next[index],next[target]]=[next[target],next[index]];return next;
    });
  }
  async function save() {
    if (busy||!canSave) return;
    setBusy(true);setError('');
    try {
      requestId.current??=crypto.randomUUID();
      const stops=[];
      for (const entry of choices) {
        const {title,memo,takenAt,lat,lng,category,placeKind}=entry;
        stops.push({title:title.trim().slice(0,80)||labels.untitled,memo:memo.slice(0,1000),takenAt,lat,lng,category,placeKind,image:await diaryPhoto(entry,space)});
      }
      const response=await apiFetch('/api/v2/travel-diaries',{method:'POST',headers:{'Content-Type':'application/json','X-Traveler-Key':owner},
        body:JSON.stringify({requestId:requestId.current,kind,title,body,country:selectedCountry,topic,day:date,visibility,stops,
          ...(kind==='diary'&&visibility==='PUBLIC'?{shareSelection}:{})}),signal:AbortSignal.timeout(30000)},space);
      const result=await response.json().catch(()=>null);
      if (!response.ok||!result?.id) throw Error(result?.error||labels.saveError);
      onSave(result.id,visibility);
    } catch(error) {setError(error instanceof Error?error.message:labels.saveError);}
    finally {setBusy(false);}
  }
  return <div className="sheet-backdrop"><section className="sheet diary-sheet" lang={language} role="dialog" aria-modal="true" aria-labelledby="diary-compose-title">
    <header className="sheet-header"><h2 id="diary-compose-title">{kind==='diary'?labels.heading:copy.writePost}</h2><button type="button" className="icon-button" aria-label={language==='ko'?'작성 창 닫기':copy.close} disabled={busy} onClick={close}><X size={20}/></button></header>
    {closing && <div className="confirmation" role="alertdialog" aria-label="작성 취소 확인"><p>{labels.cancelDraft}</p><button className="secondary" onClick={()=>setClosing(false)}>{labels.continue}</button><button className="text-button" onClick={onClose}>{labels.discard}</button></div>}
    <form onSubmit={event=>{event.preventDefault();void save();}}>
      <fieldset className="diary-form" disabled={busy||closing}>
        <div className="diary-fields">
          <label>{copy.country}<select value={selectedCountry} onChange={e=>setCountry(e.target.value)}><DiaryCountryOptions language={language}/></select></label>
          <label>{copy.topic}<select value={topic} onChange={e=>setTopic(e.target.value as DiaryTopic)}>{Object.entries(diaryTopicNames[language]).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
          {kind==='diary' && <label>{labels.date}<input type="date" value={date} required onChange={e=>setDate(e.target.value)}/></label>}
        </div>
        <label>{labels.title}<input autoFocus required maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder={language==='ko'?(kind==='diary'?'잊고 싶지 않은 하루의 제목':'어떤 정보를 나눌까요?'):labels.title}/></label>
        <label>{kind==='diary'?labels.body:labels.info}<textarea required={kind==='board'} rows={4} maxLength={3000} value={body} onChange={e=>setBody(e.target.value)} placeholder={language==='ko'?(kind==='diary'?'무엇을 보고, 먹고, 느꼈나요?':'유용한 정보나 여행 질문을 남겨요.'):(kind==='diary'?labels.body:labels.info)}/></label>
        {kind==='diary' && <section className="diary-attachments" aria-label={labels.attachments}>
          <div className="diary-attachment-heading"><h3>{labels.attachments}</h3><span>{choices.length} / {MAX_DIARY_STOPS}</span></div>
          {!!courseChoices.length&&<p className="diary-course-import">{courseChoices.length>MAX_DIARY_STOPS
            ?courseLabels.partial(MAX_DIARY_STOPS,courseChoices.length):courseLabels.imported(courseChoices.length)}</p>}
          <div className="diary-source-buttons">
            <button className="secondary" type="button" aria-expanded={addSource==='photos'} onClick={()=>{setSource(addSource==='photos'?null:'photos');setQuery('');setLimit(18);}}><Camera size={17}/>{labels.photos}</button>
            <button className="secondary" type="button" aria-expanded={addSource==='pins'} onClick={()=>{setSource(addSource==='pins'?null:'pins');setQuery('');setLimit(18);}}><MapPin size={17}/>{labels.pins}</button>
            {!!courseChoices.length&&<button className="secondary diary-course-source" type="button" aria-expanded={addSource==='course'} onClick={()=>{setSource(addSource==='course'?null:'course');setQuery('');setLimit(18);}}>
              <MapPin size={17}/>{courseLabels.source}</button>}
          </div>
          {addSource && <div className="diary-picker">
            <input type="search" aria-label={labels.search} placeholder={labels.search} value={query} onChange={e=>{setQuery(e.target.value);setLimit(18);}}/>
            {addSource==='photos'&&<label className="diary-day-toggle"><input type="checkbox" checked={onlyDay} onChange={event=>{setOnlyDay(event.target.checked);setLimit(18);}}/> {labels.dayOnly}</label>}
            <div className="diary-picker-grid">{pool.slice(0,limit).map(choice=>{
              const index=choices.findIndex(item=>item.id===choice.id);
              return <button type="button" key={choice.id} aria-pressed={index>=0} onClick={()=>toggle(choice)}>
                {choice.thumbnail?<img src={choice.thumbnail} alt="" loading="lazy"/>:<MapPin size={22}/>}
                <span>{choice.title}</span>{index>=0&&<b>{index+1}</b>}
              </button>;
            })}</div>
            {!pool.length&&<p>{labels.empty}</p>}
            {pool.length>limit&&<button type="button" className="text-button" onClick={()=>setLimit(n=>n+18)}>{copy.more}</button>}
          </div>}
          {!!choices.length && <ol className="diary-chosen">
            {choices.map((choice,index)=><li key={choice.id}><b>{index+1}</b><span>{choice.title}<small>{choice.placeKind?REGISTERED_PLACE_LABELS[choice.placeKind]:choice.category}{choice.lat===null?` · ${labels.onlyLocationMissing}`:''}</small></span>
              <button type="button" className="icon-button" disabled={index===0} aria-label={`${choice.title} ${labels.moveUp}`} onClick={()=>move(index,-1)}><ArrowUp size={16}/></button>
              <button type="button" className="icon-button" disabled={index===choices.length-1} aria-label={`${choice.title} ${labels.moveDown}`} onClick={()=>move(index,1)}><ArrowDown size={16}/></button>
              <button type="button" className="icon-button" aria-label={`${choice.title} ${labels.remove}`} onClick={()=>toggle(choice)}><X size={16}/></button></li>)}
          </ol>}
          <fieldset className="diary-visibility"><legend>{labels.visibility}</legend>
            <label><input type="radio" name="diary-visibility" checked={visibility==='PRIVATE'} onChange={()=>setVisibility('PRIVATE')}/>{copy.private}</label>
            <label><input type="radio" name="diary-visibility" checked={visibility==='PUBLIC'} onChange={()=>setVisibility('PUBLIC')}/>{labels.publish}</label>
          </fieldset>
          {visibility==='PUBLIC'&&<DiarySharePicker language={language} value={shareItems} onChange={setShareItems} items={choices.flatMap(choice=>{
            const photo=choice.thumbnail?<img src={choice.thumbnail} alt="" loading="lazy"/>:choice.noteId?<NoteThumbnail id={choice.noteId} space={space}/>:undefined;
            const place=validCoord(choice.lat,choice.lng);
            return photo||place?[{key:choice.id,title:choice.title,photo,place}]:[];
          })}/>}
        </section>}
        <button className="primary full" type="submit" disabled={!canSave}><Check size={18}/>{kind==='board'?labels.board:visibility==='PUBLIC'?labels.share:labels.save}</button>
      </fieldset>
    </form>
    {busy&&<p role="status">{labels.saving}</p>}
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section></div>;
}
