import {useEffect, useRef, useState} from 'react';
import {BookOpen, Bookmark, Camera, ChevronRight, MapPin, MessageCircle, NotebookPen, Play, Route, Share2, X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {DiaryCountryOptions, DiaryImage} from './DiaryImage';
import {DiarySharePicker,diaryShareCopy} from './DiarySharePicker';
import {DIARY_VISIT_LIMIT, diaryCountry, publicDiaryStops, type DiaryDetail, type DiaryKind, type DiaryShareSelection, type DiarySummary, type DiaryVisibility, type DiaryVisit} from './travelDiary';
import {diaryLocale,diaryTopicNames} from './diaryLocale';
import {DiaryLanguageOptions, TranslatableComment, TranslationControl, TranslationCredit, useDiaryTranslation} from './DiaryTranslation';
import {isContentLanguage, type ContentLanguage, type DiaryTranslation} from './contentTranslation';
import type {TravelLanguage} from './travelPreferences';
import {REGISTERED_PLACE_LABELS} from './registeredPlaces';
import {validCoord} from './types';
import {canSaveCourse,type DiaryMapEntry} from './savedCourses';
import {courseCopy} from './SavedCoursesPanel';
import PhotoReport from './PhotoReport';
import {courseDayLabel,courseVisitCopy,visitEditCopy,visitListCopy} from './courseVisitCopy';
import './travel-diary.css';

const ROOT='/api/v2/travel-diaries';
export type DiaryView = DiaryKind | 'mine';
export type VisitIntent = 'read'|'write';
export type DiaryMapRequest = {entry:DiaryMapEntry; position?:number; play:boolean; plan?:{day:string};returnTo?:'home'|'mine'|'diary'|'weekend'|'moa'};

export default function TravelDiaryHub({view,setView,active,onOpen,onCompose,onMap,owner,space,revision,onChanged,language,translationLanguage,isCourseSaved,onSaveCourse,visitIntent}: {
  view:DiaryView; setView:(view:DiaryView)=>void; active:string|null; onOpen:(id:string|null)=>void;
  onCompose:(kind:DiaryKind)=>void; onMap:(request:DiaryMapRequest)=>void; owner:string; space:string|null; revision:number; onChanged:()=>void; language:TravelLanguage; translationLanguage:ContentLanguage;
  isCourseSaved:(id:string)=>boolean;onSaveCourse:(entry:DiaryDetail)=>void;visitIntent?:VisitIntent;
}) {
  const copy=diaryLocale[language],topics=diaryTopicNames[language];
  const [country,setCountry]=useState(''),[topic,setTopic]=useState(''),[offset,setOffset]=useState(0);
  const [items,setItems]=useState<DiarySummary[]>([]),[next,setNext]=useState<number|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{setOffset(0);},[revision,view]);
  useEffect(()=>{
    const abort=new AbortController();setLoading(true);setError('');
    const params=new URLSearchParams({kind:view==='mine'?'all':view,mine:String(view==='mine'),country,topic,offset:String(offset)});
    void apiFetch(`${ROOT}?${params}`,{headers:{'X-Traveler-Key':owner},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])},space)
      .then(async response=>{
        const result=await response.json();
        if (!response.ok) throw Error(result.error);
        if (abort.signal.aborted) return;
        setItems(old=>offset===0?result.items:[...old,...result.items.filter((item:DiarySummary)=>!old.some(saved=>saved.id===item.id))]);
        setNext(result.next);
      }).catch(cause=>{if (!abort.signal.aborted) setError(cause instanceof Error&&cause.message.includes('로그인')?cause.message:copy.loadError);})
      .finally(()=>{if(!abort.signal.aborted)setLoading(false);});
    return ()=>abort.abort();
  },[view,country,topic,offset,owner,space,revision,retry,copy]);

  function reset() {setItems([]);setOffset(0);setNext(null);setLoading(true);}
  return <section className="diary-hub" lang={language} aria-labelledby="diary-hub-title">
    <header><div><h2 id="diary-hub-title" tabIndex={-1}><BookOpen size={24}/>{copy.hub}</h2><p>{copy.intro}</p></div>
      <button className="primary" onClick={()=>onCompose(view==='board'?'board':'diary')}><NotebookPen size={18}/>{view==='board'?copy.writePost:copy.write}</button>
    </header>
    <div role="group" className="diary-views" aria-label={copy.hub}>
      {([['diary',copy.diaries],['board',copy.board],['mine',copy.mine]] as const).map(([value,label])=><button key={value} type="button" aria-pressed={view===value} onClick={()=>{if(view!==value){reset();setView(value);}}}>{label}</button>)}
    </div>
    <div className="diary-filter-row">
      <select aria-label={language==='ko'?'글 국가':copy.country} value={country} onChange={e=>{reset();setCountry(e.target.value);}}><option value="">{copy.countries}</option><DiaryCountryOptions language={language}/></select>
      <select aria-label={language==='ko'?'글 주제':copy.topic} value={topic} onChange={e=>{reset();setTopic(e.target.value);}}><option value="">{copy.topics}</option>{Object.entries(topics).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
    </div>
    {error&&<p className="inline-error" role="alert">{error}<button className="text-button" onClick={()=>setRetry(n=>n+1)}>{copy.retry}</button></p>}
    {loading&&!items.length&&<p role="status">{copy.loading}</p>}
    {!loading&&!error&&!items.length&&<div className="diary-empty"><BookOpen size={22}/><p>{country||topic?copy.noMatch:view==='mine'?copy.noMine:view==='board'?copy.firstPost:copy.firstDiary}</p></div>}
    <div className="diary-feed" aria-busy={loading}>
      {items.map(entry=><article key={entry.id}><button type="button" className="diary-card" onClick={()=>onOpen(entry.id)}>
        {entry.cover&&<div className="diary-card-cover"><DiaryImage image={entry.cover} secured={view==='mine'} owner={owner} alt=""/></div>}
        <span className="diary-card-caption">
          <span className="diary-meta"><b>{entry.country==='ZZ'?copy.many:diaryCountry(entry.country,language)}</b>{topics[entry.topic]}{entry.own&&entry.visibility==='PRIVATE'&&<em>{copy.private}</em>}{entry.underReview&&<em>{copy.review}</em>}</span>
          <strong>{entry.title}</strong>
          {!!entry.body&&<span className="diary-excerpt">{entry.body}</span>}
          <span className="diary-card-info">{entry.day}{entry.stopCount>0&&<span><MapPin size={14}/>{language==='ko'?`기록 ${entry.stopCount}개`:`${entry.stopCount} ${copy.records}`}</span>}<span><MessageCircle size={14}/>{entry.commentCount}</span></span>
        </span><ChevronRight size={17} aria-hidden="true"/>
      </button></article>)}
    </div>
    {next!==null&&<button className="secondary full" disabled={loading} onClick={()=>setOffset(next)}>{copy.more}</button>}
    {active&&<DiaryReader key={active} id={active} onClose={()=>onOpen(null)} onMap={onMap} owner={owner} space={space} language={language} translationLanguage={translationLanguage} courseSaved={isCourseSaved(active)} onSaveCourse={onSaveCourse} visitIntent={visitIntent} onChanged={()=>{setOffset(0);onChanged();}}/>}
  </section>;
}

function DiaryReader({id,onClose,onMap,owner,space,onChanged,language,translationLanguage,courseSaved,onSaveCourse,visitIntent}: {
  id:string; onClose:()=>void; onMap:(request:DiaryMapRequest)=>void; owner:string; space:string|null; onChanged:()=>void; language:TravelLanguage; translationLanguage:ContentLanguage;
  courseSaved:boolean;onSaveCourse:(entry:DiaryDetail)=>void;visitIntent?:VisitIntent;
}) {
  const copy=diaryLocale[language],topics=diaryTopicNames[language],course=courseVisitCopy[language];
  const sharing=diaryShareCopy[language];
  const editCopy=visitEditCopy[language];
  const listCopy=visitListCopy[language];
  const now=new Date();
  const today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const [writingVisit,setWritingVisit]=useState(visitIntent==='write'),[visitDay,setVisitDay]=useState(today),[visitTip,setVisitTip]=useState('');
  const [visitError,setVisitError]=useState('');
  const [editingVisit,setEditingVisit]=useState<string|null>(null);
  const [visitsMine,setVisitsMine]=useState(false),[visitOffset,setVisitOffset]=useState(0),[visitRetry,setVisitRetry]=useState(0);
  const [visitPage,setVisitPage]=useState<{key:string;items:DiaryVisit[];next:number|null}|null>(null);
  const [visitsLoading,setVisitsLoading]=useState(false),[visitsError,setVisitsError]=useState(false);
  const dateInput=useRef<HTMLInputElement>(null);
  const visitHeading=useRef<HTMLHeadingElement>(null);
  const tipInput=useRef<HTMLTextAreaElement>(null);
  const [entry,setEntry]=useState<DiaryDetail|null>(null),[reply,setReply]=useState('');
  const [error,setError]=useState(''),[version,reload]=useState(0),[busy,setBusy]=useState(false),[shareSelection,setShareSelection]=useState<DiaryShareSelection|null>(null),[removeId,setRemoveId]=useState<string|null>(null);
  const [shareStatus,setShareStatus]=useState('');
  const visibleEntry=entry?.visibility==='PUBLIC'&&!entry.underReview&&entry.own?{...entry,stops:publicDiaryStops(entry.stops)}:entry;
  const followable=!!visibleEntry&&canSaveCourse(visibleEntry);
  const url=`${ROOT}/${encodeURIComponent(id)}`;
  const [targetChoice,setTargetChoice]=useState<ContentLanguage|null>(null),[source,setSource]=useState<ContentLanguage>();
  const translationLanguages=entry?.translationLanguages??[];
  const preferredTarget=targetChoice??translationLanguage;
  const target=translationLanguages.includes(preferredTarget)?preferredTarget:translationLanguages.includes(language)?language:translationLanguages[0]??language;
  const translation=useDiaryTranslation<DiaryTranslation>({url,owner,space,target,source,publicView:entry?.visibility==='PUBLIC'&&!entry.underReview});
  const translated=translation.result;
  const stopCopy=new Map(translated?.stops.map(stop=>[stop.position,stop]));
  const headers={'Content-Type':'application/json','X-Traveler-Key':owner};
  const refresh=()=>{setVisitOffset(0);reload(n=>n+1);};
  const visitPageKey=`${version}:${visitsMine}`;
  const visibleVisits=visitPage?.key===visitPageKey?visitPage:null;
  const nextVisitOffset=visibleVisits?.next;
  useEffect(()=>{
    if(!followable)return;
    const controller=new AbortController();
    setVisitsLoading(true);setVisitsError(false);
    const params=new URLSearchParams({mine:String(visitsMine),offset:String(visitOffset)});
    void apiFetch(`${url}/visits?${params}`,{headers:{'X-Traveler-Key':owner},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])},space)
      .then(async response=>{
        if(!response.ok)throw Error();
        const result:{items:DiaryVisit[];next:number|null}=await response.json();
        if(controller.signal.aborted)return;
        setVisitPage(previous=>({key:visitPageKey,next:result.next,items:visitOffset&&previous?.key===visitPageKey
          ?[...new Map([...previous.items,...result.items].map(visit=>[visit.id,visit])).values()]:result.items}));
      }).catch(()=>{if(!controller.signal.aborted)setVisitsError(true);})
      .finally(()=>{if(!controller.signal.aborted)setVisitsLoading(false);});
    return ()=>controller.abort();
  },[followable,url,owner,space,visitsMine,visitOffset,visitPageKey,visitRetry]);
  useEffect(()=>{if(writingVisit&&followable)(editingVisit?tipInput.current:dateInput.current)?.focus();},[writingVisit,editingVisit,followable]);
  useEffect(()=>{if(visitIntent==='read'&&followable)visitHeading.current?.focus();},[visitIntent,followable]);
  function closeVisitForm() {
    setWritingVisit(false);setEditingVisit(null);setVisitTip('');setVisitDay(today);setVisitError('');
  }
  useEffect(()=>{
    const abort=new AbortController();setError('');
    void apiFetch(url,{headers,signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])},space)
      .then(async response=>{
        if (!response.ok) throw Error();
        const detail=await response.json();if(!abort.signal.aborted)setEntry(detail);
      }).catch(()=>{if(!abort.signal.aborted){setEntry(null);setError(copy.loadError);}});
    return ()=>abort.abort();
  },[url,owner,space,version,copy]);
  async function mutate(path:string,method:string,payload?:{body:string;visitDay?:string}|{visibility:DiaryVisibility;shareSelection?:DiaryShareSelection},visitAction=false) {
    if (busy) return;
    setBusy(true);setError('');
    if(visitAction)setVisitError('');
    try {
      const response=await apiFetch(url+path,{method,headers,body:payload&&JSON.stringify(payload),signal:AbortSignal.timeout(12000)},space);
      if (!response.ok) {
        const reason=(await response.json().catch(()=>null))?.error;
        if(visitAction) throw Error(reason==='visit_exists'?course.duplicate:reason==='invalid_visit_day'?course.invalid:course.error);
        throw Error(reason||'다시 시도해 주세요.');
      }
      if (visitAction&&(method==='POST'||method==='PATCH')) closeVisitForm();
      else if (method==='POST') setReply('');
      if (path===''&&payload&&'visibility' in payload) {
        const {visibility,shareSelection}=payload;
        setEntry(current=>current&&({...current,visibility,stops:shareSelection?current.stops.map(stop=>({...stop,
          publicPhoto:shareSelection.photos.includes(stop.position),publicPlace:shareSelection.places.includes(stop.position)})):current.stops}));
      }
      setShareSelection(null);setRemoveId(null);refresh();onChanged();
    } catch(cause) {
      if(visitAction){setVisitError(cause instanceof Error&&[course.duplicate,course.invalid].includes(cause.message)?cause.message:course.error);}
      else setError(cause instanceof Error?cause.message:'다시 시도해 주세요.');
    }
    finally {setBusy(false);}
  }
  async function shareLink() {
    if (!entry || entry.visibility!=='PUBLIC' || entry.underReview) return;
    const address=new URL(window.location.href);
    address.search='';address.hash='';address.searchParams.set('diary',entry.id);
    setShareStatus('');
    try {
      if (typeof navigator.share==='function') await navigator.share({title:entry.title,url:address.href});
      else {await navigator.clipboard.writeText(address.href);setShareStatus('여행 글 링크를 복사했어요.');}
    } catch(error) {
      if (!(error instanceof DOMException && error.name==='AbortError')) setShareStatus('링크를 공유하지 못했어요.');
    }
  }
  function chooseShareItems(entry:DiaryDetail) {
    setError('');
    setShareSelection(entry.visibility==='PUBLIC'?{
      photos:entry.stops.filter(stop=>stop.imageUrl&&stop.publicPhoto!==false).map(stop=>stop.position),
      places:entry.stops.filter(stop=>validCoord(stop.lat,stop.lng)&&stop.publicPlace!==false).map(stop=>stop.position),
    }:{photos:[],places:[]});
  }
  const places=visibleEntry?.stops.filter(stop=>validCoord(stop.lat,stop.lng))??[];
  const secured=entry?.visibility==='PRIVATE'||entry?.underReview===true;
  return <div className="sheet-backdrop"><section className="sheet diary-sheet diary-reader" lang={language} role="dialog" aria-modal="true" aria-labelledby="diary-reader-title">
    <header className="sheet-header"><div>
      {entry&&<span className="diary-meta"><b>{entry.country==='ZZ'?copy.many:diaryCountry(entry.country,language)}</b>{topics[entry.topic]}{entry.visibility==='PRIVATE'&&<em>{copy.private}</em>}{entry.underReview&&<em>{copy.review}</em>}</span>}
      <h2 id="diary-reader-title" lang={translated?target:undefined}>{translated?.title??entry?.title??copy.post}</h2>
    </div><button type="button" className="icon-button" aria-label={language==='ko'?'일기 상세 닫기':copy.close} onClick={onClose}><X size={20}/></button></header>
    {!entry&&!error&&<p role="status">{copy.loading}</p>}
    {error&&<p className="inline-error" role="alert">{error}</p>}
    {entry&&<>
      <div className="diary-byline">{entry.day} · {entry.author}</div>
      {!!translationLanguages.length&&<div className="diary-translation-panel">
        <div className="diary-translation-actions">
          <TranslationControl language={language} busy={translation.status==='working'} active={!!translated} error={translation.status==='error'} unchanged={translation.unchanged} onClick={()=>void translation.toggle()}/>
          <select aria-label={copy.target} value={target} onChange={event=>{if(isContentLanguage(event.target.value))setTargetChoice(event.target.value);}}>
            <DiaryLanguageOptions languages={translationLanguages}/>
          </select>
        </div>
        <details>
          <summary>{copy.settings}</summary>
          <label>{copy.source}<select value={source??''} onChange={event=>setSource(isContentLanguage(event.target.value)?event.target.value:undefined)}>
            <option value="">{copy.automatic}</option><DiaryLanguageOptions languages={translationLanguages}/>
          </select></label>
        </details>
      </div>}
      <p className="diary-body" lang={translated?target:undefined}>{translated?.body??entry.body}</p>
      {translated&&<TranslationCredit language={language} models={translated.models}/>}
      {entry.visibility==='PUBLIC'&&!entry.underReview&&<button type="button" className="text-button diary-share-link" onClick={()=>void shareLink()}><Share2 size={17}/>{copy.share}</button>}
      {shareStatus&&<p role="status">{shareStatus}</p>}
      {entry.own&&(!entry.underReview||entry.visibility==='PUBLIC')&&<div className="diary-share-settings">
        {shareSelection?<>
          <DiarySharePicker language={language} value={shareSelection} onChange={setShareSelection} disabled={busy} items={entry.stops.flatMap(stop=>{
            const photo=stop.imageUrl?<DiaryImage image={stop.imageUrl} secured owner={owner} alt=""/>:undefined;
            const place=validCoord(stop.lat,stop.lng);
            return photo||place?[{key:stop.position,title:stop.title,photo,place}]:[];
          })}/>
          <div className="saved-course-actions"><button type="button" className="primary" disabled={busy||(!entry.body&&!shareSelection.photos.length&&!shareSelection.places.length)}
            onClick={()=>void mutate('','PATCH',{visibility:'PUBLIC',shareSelection})}>{entry.visibility==='PUBLIC'?sharing.save:sharing.publish}</button>
            <button type="button" className="text-button" disabled={busy} onClick={()=>setShareSelection(null)}>{sharing.cancel}</button></div>
        </>:<div className="saved-course-actions">
          {!entry.underReview&&(entry.kind==='diary'||entry.visibility==='PRIVATE')&&<button type="button" disabled={busy} className="secondary" onClick={()=>chooseShareItems(entry)}>{entry.visibility==='PUBLIC'?sharing.edit:entry.stops.length?sharing.choose:sharing.publish}</button>}
          {entry.visibility==='PUBLIC'&&<button type="button" disabled={busy} className="text-button" onClick={()=>void mutate('','PATCH',{visibility:'PRIVATE'})}>{sharing.makePrivate}</button>}
        </div>}
      </div>}
      {visibleEntry&&!!places.length&&<div className="diary-route-actions">
        <button className="primary" type="button" onClick={()=>onMap({entry:visibleEntry,play:false})}><Route size={18}/>{copy.follow}</button>
        {places.length>1&&<button className="secondary" type="button" onClick={()=>onMap({entry:visibleEntry,play:true})}><Play size={18}/>{copy.play}</button>}
        {followable&&<button className="secondary diary-save-course" type="button" onClick={()=>onSaveCourse(visibleEntry)}><Bookmark size={18} fill={courseSaved?'currentColor':'none'}/>{courseSaved?courseCopy[language].saved:courseCopy[language].save}</button>}
      </div>}
      {followable&&<section className="course-visits" aria-labelledby="course-visit-title">
        <header><h3 id="course-visit-title" ref={visitHeading} tabIndex={-1}>{course.visits}</h3>
          {!writingVisit&&<button className="secondary" type="button" onClick={()=>{setVisitError('');setWritingVisit(true);}}>{course.visit}</button>}
        </header>
        {writingVisit&&<form onSubmit={event=>{event.preventDefault();if(editingVisit)void mutate(`/visits/${encodeURIComponent(editingVisit)}`,'PATCH',{body:visitTip},true);else void mutate('/comments','POST',{body:visitTip,visitDay},true);}}>
          {editingVisit?<p>{course.date} <time dateTime={visitDay}>{courseDayLabel(visitDay,language)}</time></p>
            :<label>{course.date}<input ref={dateInput} type="date" required min="0001-01-01" max={today} value={visitDay} onChange={event=>setVisitDay(event.target.value)}/></label>}
          <label>{course.tip}<textarea ref={tipInput} required disabled={busy} rows={2} maxLength={DIARY_VISIT_LIMIT} placeholder={course.example} value={visitTip} onChange={event=>setVisitTip(event.target.value)}/></label>
          <small>{course.public}</small>
          <div className="saved-course-actions"><button className="primary" disabled={busy||!visitTip.trim()||!visitDay} type="submit">{editingVisit?editCopy.save:course.post}</button>
            <button className="text-button" disabled={busy} type="button" onClick={closeVisitForm}>{course.cancel}</button></div>
        </form>}
        {visitError&&<p className="inline-error" role="alert">{visitError}</p>}
        <div className="course-visit-filters" role="group" aria-label={course.visits}>
          {([false,true] as const).map(mine=><button key={String(mine)} type="button" className="secondary" aria-pressed={visitsMine===mine}
            disabled={writingVisit||busy} onClick={()=>{if(mine!==visitsMine){setVisitOffset(0);setVisitsMine(mine);}}}>{mine?listCopy.mine:listCopy.recent}</button>)}
        </div>
        {visitsLoading&&!visibleVisits&&<p role="status">{copy.loading}</p>}
        {visitsError&&<p role="alert">{copy.loadError} <button type="button" className="text-button" onClick={()=>setVisitRetry(n=>n+1)}>{copy.retry}</button></p>}
        {!visibleVisits?.items.length&&visibleVisits&&!visitsLoading&&!visitsError&&!writingVisit&&<p>{visitsMine?listCopy.empty:course.none}</p>}
        {visibleVisits?.items.map(visit=><article key={visit.id} className="diary-comment course-visit">
          <b>{visit.own?course.mine:visit.author}</b> <small><time dateTime={visit.visitDay}>{courseDayLabel(visit.visitDay,language)}</time></small>
          {translationLanguages.length?<TranslatableComment key={visit.body} body={visit.body} language={language} url={url} owner={owner} space={space} target={target} comment={visit.id}/>:<p>{visit.body}</p>}
          {visit.own?!writingVisit&&(removeId===visit.id?<div><button className="text-button" disabled={busy} onClick={()=>void mutate(`/comments/${visit.id}`,'DELETE',undefined,true)}>{course.confirm}</button><button className="text-button" onClick={()=>setRemoveId(null)}>{course.cancel}</button></div>
            :<div className="saved-course-actions"><button type="button" className="text-button" disabled={busy} onClick={()=>{setRemoveId(null);setVisitError('');setVisitDay(visit.visitDay);setVisitTip(visit.body);setEditingVisit(visit.id);setWritingVisit(true);}}>{editCopy.edit}</button>
              <button type="button" className="text-button" disabled={busy} onClick={()=>setRemoveId(visit.id)}>{course.remove}</button></div>)
            :<PhotoReport photoId={visit.id} language={language} contentName="댓글" onReported={()=>{refresh();onChanged();}}/>}
        </article>)}
        {nextVisitOffset!=null&&<button type="button" className="secondary full" disabled={visitsLoading||visitsError||busy}
          onClick={()=>setVisitOffset(nextVisitOffset)}>{listCopy.more}</button>}
      </section>}
      {visibleEntry&&!!visibleEntry.stops.length&&<ol className="diary-stops" aria-label="일기에 담은 기록">
        {visibleEntry.stops.map(stop=><li key={stop.position}><b>{validCoord(stop.lat,stop.lng)?places.findIndex(place=>place.position===stop.position)+1:<Camera size={15} aria-hidden="true"/>}</b><div>
          <h3 lang={translated&&stop.title?target:undefined}>{stop.title?(stopCopy.get(stop.position)?.title||stop.title):sharing.photoOnly}</h3>{stop.title&&<span className="diary-byline">{stopCopy.get(stop.position)?.title&&stopCopy.get(stop.position)?.title!==stop.title?stop.title:stop.placeKind?REGISTERED_PLACE_LABELS[stop.placeKind]:stop.category}</span>}
          {stop.imageUrl&&<DiaryImage image={stop.imageUrl} secured={secured} owner={owner} alt={stop.title||sharing.photoOnly}/>}
          {stop.memo&&<p lang={translated?target:undefined}>{stopCopy.get(stop.position)?.memo??stop.memo}</p>}
          {validCoord(stop.lat,stop.lng)&&<button className="text-button" type="button" onClick={()=>onMap({entry:visibleEntry,position:stop.position,play:false})}><MapPin size={16}/>{copy.map}</button>}
        </div></li>)}
      </ol>}
      {entry.visibility==='PUBLIC'&&!entry.underReview&&<section className="diary-comment-section" aria-label={copy.comments}>
        <h3>{copy.comments} {entry.commentCount}</h3>
        <form onSubmit={event=>{event.preventDefault();void mutate('/comments','POST',{body:reply});}}>
          <input aria-label={copy.reply} placeholder={copy.reply} maxLength={500} value={reply} onChange={e=>setReply(e.target.value)}/>
          <button className="secondary" disabled={busy||!reply.trim()}>{copy.postReply}</button>
        </form>
        {entry.comments.map(comment=><article key={comment.id} className="diary-comment">
          <b>{comment.own?'나':comment.author}</b><small>{comment.createdAt.slice(0,10)}</small>
          {translationLanguages.length?<TranslatableComment body={comment.body} language={language} url={url} owner={owner} space={space} target={target} comment={comment.id}/>:<p>{comment.body}</p>}
          {comment.own?removeId===comment.id?<div><button className="text-button" disabled={busy} onClick={()=>void mutate(`/comments/${comment.id}`,'DELETE')}>댓글 삭제 확인</button><button className="text-button" onClick={()=>setRemoveId(null)}>취소</button></div>
            :<button className="text-button" onClick={()=>setRemoveId(comment.id)}>댓글 삭제</button>
            :<PhotoReport photoId={comment.id} language={language} contentName="댓글" onReported={()=>{refresh();onChanged();}}/>}
        </article>)}
        {!entry.own&&<PhotoReport photoId={entry.id} language={language} contentName="글" onReported={()=>{refresh();onChanged();}}/>}
      </section>}
    </>}
  </section></div>;
}
