import {useEffect,useRef,useState} from 'react';
import {Bookmark,CalendarDays,ChevronRight,MapPin,Route,Search,X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {DiaryCountryOptions,DiaryImage} from './DiaryImage';
import {diaryCountry,type DiarySummary} from './travelDiary';
import {diaryLocale} from './diaryLocale';
import {courseDayLabel,courseVisitCopy} from './courseVisitCopy';
import {TravelProp} from './TravelProp';
import type {TravelLanguage} from './travelPreferences';
import {fetchPublicCourseRoute,type DiaryMapEntry} from './savedCourses';
import {courseCopy} from './SavedCoursesPanel';

const morePlaces = {
  ko:(n:string)=>`외 ${n}곳`,
  en:(n:string)=>`+${n} more`,
  ja:(n:string)=>`ほか${n}か所`,
  'zh-Hans':(n:string)=>`另有 ${n} 处`,
  'zh-Hant':(n:string)=>`另有 ${n} 處`,
} satisfies Record<TravelLanguage,(count:string)=>string>;
const moreCourses={ko:'코스 더 보기',en:'More routes',ja:'ルートをもっと見る','zh-Hans':'查看更多路线','zh-Hant':'查看更多路線'} satisfies Record<TravelLanguage,string>;
const searchCourses={
  ko:{hint:'코스 이름이나 방문 장소',search:'코스 검색',clear:'코스 검색어 지우기',empty:'검색 조건에 맞는 코스가 없어요.'},
  en:{hint:'Route name or place',search:'Search routes',clear:'Clear route search',empty:'No routes match your search.'},
  ja:{hint:'ルート名や訪問先',search:'ルート検索',clear:'ルートの検索語を消す',empty:'検索条件に合うルートがありません。'},
  'zh-Hans':{hint:'路线名称或到访地点',search:'搜索路线',clear:'清除路线搜索',empty:'没有符合搜索条件的路线。'},
  'zh-Hant':{hint:'路線名稱或造訪地點',search:'搜尋路線',clear:'清除路線搜尋',empty:'沒有符合搜尋條件的路線。'},
} satisfies Record<TravelLanguage,Record<string,string>>;
type CoursePage={items:DiarySummary[];next:number|null};
export type WeekendCourseSort = 'recent'|'newest';
const sortCourses = {
  ko:{label:'코스 정렬',recent:'최근 방문 순',newest:'최신 등록 순'},
  en:{label:'Sort routes',recent:'Recently visited',newest:'Newest first'},
  ja:{label:'ルートの並べ替え',recent:'最近の訪問順',newest:'新着順'},
  'zh-Hans':{label:'路线排序',recent:'按最近到访',newest:'按最新发布'},
  'zh-Hant':{label:'路線排序',recent:'依最近造訪',newest:'依最新發布'},
} satisfies Record<TravelLanguage,Record<string,string>>;
const scheduleCopy={
  ko:{choose:'여행 날짜 정하기',clear:'날짜 지우기'},en:{choose:'Set trip date',clear:'Clear date'},
  ja:{choose:'旅行日を決める',clear:'日付を消す'},'zh-Hans':{choose:'设置旅行日期',clear:'清除日期'},
  'zh-Hant':{choose:'設定旅行日期',clear:'清除日期'},
} satisfies Record<TravelLanguage,Record<string,string>>;

export default function WeekendCourses({destination,country,setCountry,query,onSearch,sort,onSort,shown,onMore,owner,space,revision,language,onOpen,onReviews,onWrite,onMap,savedDay,onSave,onSaved,onSchedule,resumeId,onResume}:{
  country:string;setCountry:(country:string)=>void;onMap:(entry:DiaryMapEntry)=>void;resumeId:string|null;onResume:()=>void;
  savedDay:(id:string)=>string|undefined;onSave:(entry:DiaryMapEntry)=>void;onSaved:()=>void;onSchedule:(id:string,day:string)=>boolean;
  query:string;onSearch:(query:string)=>void;
  sort:WeekendCourseSort;onSort:(sort:WeekendCourseSort)=>void;
  shown:number;onMore:()=>void;
  destination:string;owner:string;space:string|null;revision:number;language:TravelLanguage;onOpen:(id:string)=>void;onReviews:(id:string)=>void;onWrite:(country:string)=>void;
}) {
  const copy=courseVisitCopy[language], diary=diaryLocale[language];
  const routeCopy=courseCopy[language];
  const searchCopy=searchCourses[language];
  const sortCopy=sortCourses[language];
  const schedule=scheduleCopy[language];
  const [editingDate,setEditingDate]=useState<{id:string;day:string}|null>(null);
  const editingDateId=editingDate?.id;
  const dateInput=useRef<HTMLInputElement>(null);
  const [draftQuery,setDraftQuery]=useState(query);
  const searchInput=useRef<HTMLInputElement>(null);
  const [page,setPage]=useState<(CoursePage&{key:string})|null>(null);
  const pageCache=useRef<typeof page>(null);
  const key=JSON.stringify([country,query,sort,owner,space,revision]);
  const current=page?.key===key?page:null;
  const items=current?.items;
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false),[retry,setRetry]=useState(0);
  const pending=useRef<AbortController|null>(null);
  const resumeButton=useRef<HTMLButtonElement>(null);
  const [opening,setOpening]=useState<{id:string;action:'map'|'save'}|null>(null);
  const [courseError,setCourseError]=useState<{id:string;message:string}|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[country,query,sort,owner,space]);
  useEffect(()=>{
    if(resumeId&&current&&(resumeButton.current||current.next===null||current.items.length>=shown)){resumeButton.current?.focus();onResume();}
  },[resumeId,current,shown,onResume]);
  function cancelCourse() {
    pending.current?.abort();pending.current=null;setOpening(null);setCourseError(null);setEditingDate(null);
  }
  useEffect(()=>{if(editingDateId)dateInput.current?.focus();},[editingDateId]);
  async function openCourse(id:string,action:'map'|'save') {
    cancelCourse();
    const request=new AbortController();pending.current=request;setOpening({id,action});
    try {
      const entry=await fetchPublicCourseRoute(id,owner,space,request.signal);
      if(request.signal.aborted)return;
      if(entry)(action==='map'?onMap:onSave)(entry);
      else setCourseError({id,message:routeCopy.unavailable});
    } catch {if(!request.signal.aborted)setCourseError({id,message:routeCopy.error});}
    finally {if(pending.current===request){pending.current=null;setOpening(null);}}
  }
  useEffect(()=>{
    const abort=new AbortController();
    const cached=pageCache.current?.key===key?pageCache.current:null;
    if(cached&&(cached.items.length>=shown||cached.next===null)){setLoading(false);setError(false);return;}
    setLoading(true);setError(false);
    const params=new URLSearchParams({kind:'diary',courses:'true',country,sort});
    if(query)params.set('query',query);
    async function load() {
      let items=cached?.items??[], next:number|null=cached?.next??0;
      while(items.length<shown&&next!==null&&!abort.signal.aborted){
        params.set('offset',String(next));
        const response=await apiFetch(`/api/v2/travel-diaries?${params}`,{headers:{'X-Traveler-Key':owner},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])},space);
        if(!response.ok)throw Error();
        const result:CoursePage=await response.json();
        if(abort.signal.aborted)return;
        items=[...new Map([...items,...result.items].map(item=>[item.id,item])).values()];
        next=result.next!==null&&result.next>next?result.next:null;
        pageCache.current={key,items,next};setPage(pageCache.current);
      }
    }
    void load().catch(()=>{if(!abort.signal.aborted)setError(true);}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});
    return ()=>abort.abort();
  },[country,query,sort,owner,space,key,shown,retry]);

  return <section className="weekend-courses" lang={language} aria-labelledby="weekend-courses-title">
    <header><h2 id="weekend-courses-title" tabIndex={-1}><Route size={22}/>{copy.weekend}</h2>
      <div className="weekend-course-controls">
        <select aria-label={copy.country} value={country} onChange={event=>{cancelCourse();setCountry(event.target.value);}}>
          <option value="">{copy.all}</option><DiaryCountryOptions language={language}/>
        </select>
        <select aria-label={sortCopy.label} value={sort} onChange={event=>{cancelCourse();onSort(event.target.value==='newest'?'newest':'recent');}}>
          <option value="recent">{sortCopy.recent}</option><option value="newest">{sortCopy.newest}</option>
        </select>
      </div>
    </header>
    <form className="weekend-course-search" role="search" aria-label={searchCopy.search} onSubmit={event=>{
      event.preventDefault();const value=draftQuery.trim();setDraftQuery(value);if(value!==query){cancelCourse();onSearch(value);}
    }}>
      <input ref={searchInput} type="search" maxLength={80} aria-label={searchCopy.hint} placeholder={searchCopy.hint} value={draftQuery} onChange={event=>setDraftQuery(event.target.value)}/>
      {(draftQuery||query)&&<button type="button" className="icon-button" aria-label={searchCopy.clear} onClick={()=>{cancelCourse();setDraftQuery('');if(query)onSearch('');searchInput.current?.focus();}}><X size={17} aria-hidden="true"/></button>}
      <button type="submit" className="secondary" aria-label={searchCopy.search}><Search size={18} aria-hidden="true"/></button>
    </form>
    {!items?(!error&&<p role="status">{diary.loading}</p>):!items.length?<div className="weekend-course-empty"><p role="status">{query?searchCopy.empty:copy.empty}</p>{!query&&<button type="button" className="text-button" onClick={()=>onWrite(country||destination)}>{diary.write}</button>}</div>
      :<ul>{items.slice(0,shown).map(entry=>{
        const day=savedDay(entry.id), saved=day!==undefined;
        const edit=editingDate?.id===entry.id?editingDate:null;
        return <li key={entry.id}>
        <button type="button" className="weekend-course-open" onClick={()=>{cancelCourse();onOpen(entry.id);}}>
          <span className="weekend-course-photo">{entry.cover?<DiaryImage image={entry.cover} secured={false} owner={owner} alt=""/>:<TravelProp name="map"/>}</span>
          <span className="weekend-course-text"><small><MapPin size={14}/>{entry.country==='ZZ'?diary.many:diaryCountry(entry.country,language)}</small>
            <strong>{entry.title}</strong>
            {entry.coursePreview&&<small className="weekend-course-places">
              {entry.coursePreview.places.join(' → ')}
              {entry.coursePreview.count>entry.coursePreview.places.length&&<span> {morePlaces[language]((entry.coursePreview.count-entry.coursePreview.places.length).toLocaleString(language))}</span>}
            </small>}
          </span><ChevronRight size={18} aria-hidden="true"/>
        </button>
        <div className="weekend-course-actions">
          <button type="button" className="secondary weekend-course-map" ref={resumeId===entry.id?resumeButton:undefined}
            disabled={opening?.id===entry.id} aria-busy={opening?.id===entry.id&&opening.action==='map'} onClick={()=>void openCourse(entry.id,'map')}><Route size={16} aria-hidden="true"/>{diary.follow}</button>
          <button type="button" className="secondary weekend-course-save" disabled={opening?.id===entry.id} aria-busy={opening?.id===entry.id&&opening.action==='save'}
            onClick={()=>{if(saved){cancelCourse();onSaved();}else void openCourse(entry.id,'save');}}><Bookmark size={16} aria-hidden="true" fill={saved?'currentColor':'none'}/>{saved?routeCopy.saved:routeCopy.save}</button>
        </div>
        {saved&&(edit?<form className="weekend-course-date-form" onSubmit={event=>{event.preventDefault();if(onSchedule(entry.id,edit.day))setEditingDate(null);}}>
          <label>{routeCopy.day}<input ref={dateInput} type="date" required min="0001-01-01" max="9999-12-31" value={edit.day} onChange={event=>setEditingDate({id:entry.id,day:event.target.value})}/></label>
          <div className="saved-course-actions"><button type="submit" className="primary">{routeCopy.update}</button>
            {day&&<button type="button" className="text-button" onClick={()=>{if(onSchedule(entry.id,''))setEditingDate(null);}}>{schedule.clear}</button>}
            <button type="button" className="text-button" onClick={()=>setEditingDate(null)}>{routeCopy.cancel}</button></div>
        </form>:<button type="button" className="text-button weekend-course-date" onClick={()=>{cancelCourse();setEditingDate({id:entry.id,day});}}>
          <CalendarDays size={16} aria-hidden="true"/>{day?<><span>{routeCopy.day}</span><time dateTime={day}>{courseDayLabel(day,language)}</time></>:schedule.choose}
        </button>)}
        {courseError?.id===entry.id&&<p className="inline-error" role="alert">{courseError.message}</p>}
        {entry.lastVisitDay&&<button type="button" className="weekend-course-review" onClick={()=>{cancelCourse();onReviews(entry.id);}}>
          <span><small>{copy.recent} · <time dateTime={entry.lastVisitDay}>{courseDayLabel(entry.lastVisitDay,language)}</time></small>
            {entry.latestVisitExcerpt&&<span className="weekend-course-excerpt">{entry.latestVisitExcerpt}</span>}
          </span><ChevronRight size={16} aria-hidden="true"/>
        </button>}
      </li>;})}</ul>}
    {error&&<p role="alert">{diary.loadError} <button type="button" className="text-button" onClick={()=>setRetry(n=>n+1)}>{diary.retry}</button></p>}
    {current&&(current.items.length>shown||current.next!==null)&&<button type="button" className="secondary full weekend-course-more"
      disabled={loading||error} aria-busy={loading} onClick={onMore}>{loading?diary.loading:moreCourses[language]}</button>}
  </section>;
}
