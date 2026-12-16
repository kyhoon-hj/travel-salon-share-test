import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Bookmark, Check, ChevronDown, ChevronRight, ChevronUp, MapPin, NotebookPen, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { Moment } from './types';
import { buildTimeline, formatDistance, parseDateQuestion, photoDay, timelineDays, routeProgress, TIMELINE_SPEEDS, type TimelineControl, type TimelineData } from './timeline';
import {courseNearbyCopy,coursePlaybackCopy} from './coursePlaybackCopy';
import {courseProgressCopy} from './courseProgressCopy';
import {courseDayLabel} from './courseVisitCopy';
import {courseStopPlanCopy} from './courseStopPlanCopy';
import {courseDiaryCopy} from './courseDiaryCopy';
import CourseStopsDialog,{courseStopsCopy,nextUnvisitedStop} from './CourseStopsDialog';
import type {CourseStopPlan} from './savedCourses';
import type {TravelLanguage} from './travelPreferences';
export type DiaryPlayback = {title:string; day:string; index:number; play:boolean; plan?:{day:string}};
type CourseChecklist = {visited:ReadonlySet<string>;onChange:(point:Moment,checked:boolean)=>boolean;onReview:()=>void;onWriteDiary:()=>void};
type CoursePlanAction = {label:string;onSelect:(point:Moment)=>void};
export default function TimelinePanel({photos,control,onData,onClose,onPhoto,active,suspended,initialDay,diary,stopPlans,onLocate,onDirections,onNearby,onStopInfo,stopInfoOpen,onWriteDiary,checklist,planAction,language='ko'}:{photos:Moment[];control:MutableRefObject<TimelineControl>;onData:(data:TimelineData)=>void;onClose:()=>void;onPhoto:(p:Moment)=>void;active:boolean;suspended?:boolean;initialDay?:string;diary?:DiaryPlayback;stopPlans?:ReadonlyMap<string,CourseStopPlan>;onLocate?:(p:Moment)=>void;onDirections?:(p:Moment,previous?:Moment)=>void;onNearby?:(p:Moment)=>void;onStopInfo?:(p:Moment)=>void;stopInfoOpen?:boolean;onWriteDiary?:(day:string)=>void;checklist?:CourseChecklist;planAction?:CoursePlanAction;language?:TravelLanguage}) {
  const locale=diary?language:'ko';
  const copy=coursePlaybackCopy[locale];
  const progressCopy=courseProgressCopy[locale];
  const dates=useMemo(()=>timelineDays(photos),[photos]);
  const playable=dates.find(d=>d.playable)?.day;
  const latest=playable||dates[0]?.day||photoDay(new Date().toISOString());
  const [from,setFrom]=useState(initialDay || latest),[to,setTo]=useState(initialDay || latest),[range,setRange]=useState(false),[question,setQuestion]=useState(''),[questionError,setQuestionError]=useState('');
  const touched=useRef(Boolean(initialDay));
  useEffect(()=>{if(!touched.current){setFrom(latest);setTo(latest)}},[latest]);
  const data=useMemo(()=>diary?buildTimeline(photos,diary.day,diary.day,undefined,true):buildTimeline(photos,from,range?to:from),[photos,from,to,range,diary]);
  const [cursor,setCursor]=useState(0),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1),[follow,setFollow]=useState(false);
  const [collapsed,setCollapsed]=useState(false),[searchResult,setSearchResult]=useState('');
  const [stopListOpen,setStopListOpen]=useState(false);
  const [onlyUnvisited,setOnlyUnvisited]=useState(false);
  const closeStopList=useCallback(()=>setStopListOpen(false),[]);
  const cursorRef=useRef(0), max=Math.max(0,data.photos.length-1);
  function seek(next:number){const value=Math.min(max,Math.max(0,next));cursorRef.current=value;control.current.cursor=value;setCursor(value);}
  function focusStop(next:number) {
    const stop=data.photos[next];
    if(!stop)return;
    setPlaying(false);
    seek(next);
    onLocate?.(stop);
  }
  useEffect(()=>{setPlaying(Boolean(diary?.play&&max));seek(diary?.index??0);onData(data)},[data,onData,diary]);
  useEffect(()=>{control.current.follow=follow;control.current.playing=playing},[follow,playing,control]);
  useEffect(()=>{control.current.onManualMove=()=>setFollow(false);control.current.onSeek=(index)=>{setPlaying(false);seek(index)};return()=>{delete control.current.onManualMove;delete control.current.onSeek}},[control,max]);
  useEffect(()=>{if(!active){setPlaying(false);if(!stopInfoOpen)setStopListOpen(false);}},[active,stopInfoOpen]);
  useEffect(()=>{const hide=()=>{if(document.hidden)setPlaying(false)};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide)},[]);
  useEffect(()=>{
    if(!playing||!active||!max)return;let frame=0,last=performance.now(),paint=0;
    const tick=(now:number)=>{const elapsed=Math.min(250,now-last);last=now;const next=Math.min(max,cursorRef.current+elapsed/TIMELINE_SPEEDS[speed].ms);cursorRef.current=next;control.current.cursor=next;
      if(now-paint>=90||next===max){paint=now;setCursor(next)}
      if(next>=max){setPlaying(false);return;}frame=requestAnimationFrame(tick);
    };frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[playing,active,max,speed,control]);
  const index=Math.min(max,Math.floor(cursor)), current=data.photos[index];
  const currentPlan=current&&stopPlans?.get(current.id);
  const checked=current&&checklist?.visited.has(current.id);
  const visitButton=useRef<HTMLButtonElement>(null);
  const unvisited=checklist?data.photos.flatMap((point,position)=>checklist.visited.has(point.id)?[]:[position]):[];
  const visitedCount=checklist?data.photos.length-unvisited.length:0;
  const nextStop=nextUnvisitedStop(unvisited,index);
  const complete=visitedCount>0&&visitedCount===data.photos.length;
  const travelled=data.legs.reduce((sum,l)=>sum+l.km*(cursor>=l.to?1:cursor>=l.from?routeProgress(cursor-l.from):0),0);
  const overview=()=>{setFollow(false);control.current.follow=false;control.current.overviewRequest=(control.current.overviewRequest||0)+1};
  function selectDay(day:string){
    touched.current=true;setFrom(day);setTo(day);setRange(false);
    setQuestionError('');setSearchResult('');setPlaying(false);seek(0);overview();
  }
  const questionSubmit=()=>{const day=parseDateQuestion(question);setPlaying(false);setCollapsed(false);if(!day){setQuestionError('연도와 날짜를 함께 입력해 주세요. 예: 2025년 1월 10일');setSearchResult('');return;}touched.current=true;const found=buildTimeline(photos,day,day);setFrom(day);setTo(day);setRange(false);setQuestionError('');seek(0);overview();setSearchResult(found.datedCount?`${day} · 사진 ${found.datedCount.toLocaleString()}장, 위치 ${found.photos.length.toLocaleString()}곳을 찾았어요.`:`${day}에는 등록된 사진이 없어요. 다른 날짜를 선택해 주세요.`);};
  const routeDay=diary?.plan?diary.plan.day:diary?.day;
  if(suspended)return null;
  return <section className={`timeline-panel ${playing?'is-playing':''} ${collapsed?'is-collapsed':''}`} lang={locale} aria-label={copy.heading}>
    <header><div><strong>{diary?.title??'그날의 나를 따라가요'}</strong><small>{diary?[diary.plan?copy.saved:copy.diary,routeDay&&courseDayLabel(routeDay,locale)].filter(Boolean).join(' · '):`${from}${range&&to!==from?` ~ ${to}`:''} · 내 사진 기록`}</small></div><div className="timeline-header-actions"><button className="icon-button" aria-label={collapsed?copy.expand:copy.collapse} onClick={()=>setCollapsed(v=>!v)}>{collapsed?<ChevronUp size={19}/>:<ChevronDown size={19}/>}</button><button className="icon-button" aria-label={copy.close} onClick={onClose}><X size={19}/></button></div></header>
    {!diary&&!playing&&!collapsed&&<div className="timeline-date-controls"><div className="timeline-date-row"><input type="date" aria-label="타임라인 시작 날짜" value={from} onChange={e=>{touched.current=true;setPlaying(false);setSearchResult('');setFrom(e.target.value);if(!range)setTo(e.target.value)}}/>{range&&<><span>~</span><input type="date" aria-label="타임라인 종료 날짜" value={to} onChange={e=>{touched.current=true;setSearchResult('');setTo(e.target.value)}}/></>}<button className={range?'selected':''} aria-pressed={range} onClick={()=>{setRange(v=>!v);if(to<from)setTo(from)}}>기간</button></div>
      {dates.length>0&&<label>기록 날짜 <select aria-label="기록 날짜" value={dates.some(d=>d.day===from)?from:''} onChange={e=>selectDay(e.target.value)}><option value="" disabled>날짜 선택</option>{dates.map(d=><option key={d.day} value={d.day}>{d.day} · 위치 사진 {d.located}장</option>)}</select></label>}
      {playable&&(from!==playable||range)&&<button onClick={()=>selectDay(playable)}>최근 재생 가능한 날</button>}
      <form className="timeline-question" onSubmit={e=>{e.preventDefault();questionSubmit()}}><input aria-label="날짜 질문" placeholder="2025년 1월 10일 뭐 했지?" value={question} onChange={e=>setQuestion(e.target.value)}/><button type="submit">찾기</button></form>{questionError&&<small role="alert">{questionError}</small>}
    </div>}
    {searchResult&&!playing&&!collapsed&&<p className="timeline-search-result" role="status">{searchResult}</p>}
    {!diary&&from>(range?to:from)?<p role="alert">종료 날짜를 시작 날짜 이후로 골라 주세요.</p>:!data.datedCount?<p className="timeline-empty">{diary?copy.empty:'이 날짜에는 등록된 사진이 없어요.'}</p>:<>
      <div className="timeline-stats"><span>{diary?copy.stops(data.photos.length.toLocaleString(locale)):`사진 ${data.datedCount.toLocaleString()}장 · 위치 ${data.photos.length.toLocaleString()}곳`}</span><strong>{formatDistance(travelled)} / {formatDistance(data.totalKm)}</strong></div>
      {current?!collapsed&&<button className="timeline-moment" onClick={()=>{setPlaying(false);onPhoto(current)}}>
        {current.photoUrl?<img src={current.photoUrl} alt=""/>:<MapPin className="timeline-place-illustration" size={22}/>}
        <span>
          <strong>{diary?current.title:new Intl.DateTimeFormat('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(current.takenAt))}</strong>
          {currentPlan?.arrival&&<small className="timeline-stop-arrival">{courseStopPlanCopy[locale].arrival} <time dateTime={currentPlan.arrival}>{currentPlan.arrival}</time></small>}
          <small>{(index>0&&data.legs[index-1]?.km===0?`${copy.same} · `:'')+(currentPlan?.note||current.memo||current.title)}</small>
        </span><b>{index+1} / {data.photos.length}</b>
      </button>:<p className="timeline-empty">{diary?copy.empty:'사진에 위치 정보가 없어 선을 그릴 수 없어요.'}</p>}
      {!diary&&data.photos.length>1&&data.totalKm===0&&<p className="timeline-empty">모두 같은 위치에서 찍은 사진이에요. 이동 거리는 0m예요.</p>}
      {!diary&&data.photos.length===1&&<p className="timeline-empty">위치가 있는 사진이 한 장이에요. 서로 다른 두 지점이 있으면 경로가 보여요.</p>}
      {diary&&current&&!collapsed&&<div className="timeline-diary-nav">
        <button className="secondary" disabled={index===0} onClick={()=>focusStop(index-1)}>{copy.previous}</button>
        <button type="button" className="secondary timeline-open-stop-list" aria-haspopup="dialog" onClick={()=>{setPlaying(false);setOnlyUnvisited(false);setStopListOpen(true);}}>{courseStopsCopy[locale].open}</button>
        <button className="secondary" disabled={index===max} onClick={()=>focusStop(index+1)}>{copy.next}</button>
        {onDirections&&<button type="button" className="secondary timeline-course-directions" onClick={()=>{setPlaying(false);seek(index);onDirections(current,data.photos[index-1]);}}>{copy.directions}</button>}
      </div>}
      {diary&&current&&!collapsed&&(onNearby||onStopInfo)&&<div className="timeline-stop-tools">
        {onStopInfo&&<button type="button" className="secondary timeline-stop-info" onClick={()=>{setPlaying(false);seek(index);onStopInfo(current);}}>{courseNearbyCopy[locale].info}</button>}
        {onNearby&&<button type="button" className="secondary timeline-course-nearby" aria-haspopup="dialog" onClick={()=>{setPlaying(false);onNearby(current);}}>{courseNearbyCopy[locale].open}</button>}
      </div>}
      {planAction&&current&&!collapsed&&<button type="button" className="secondary full timeline-course-plan" onClick={()=>{setPlaying(false);seek(index);planAction.onSelect(current);}}>
        <Bookmark size={17} aria-hidden="true"/>{planAction.label}
      </button>}
      {checklist&&current&&!collapsed&&<div className="timeline-course-progress">
        <div role="status"><span>{progressCopy.count(visitedCount.toLocaleString(locale),data.photos.length.toLocaleString(locale))}</span>
          {complete&&<strong>{progressCopy.done}</strong>}
        </div>
        <button ref={visitButton} type="button" className="secondary timeline-visit-check" onClick={()=>{setPlaying(false);seek(index);checklist.onChange(current,!checked);}}>
          <Check size={17}/>{checked?progressCopy.undo:progressCopy.check}
        </button>
        {nextStop!==undefined&&<button type="button" className="primary timeline-next-unvisited" aria-label={`${courseStopsCopy[locale].next} ${data.photos[nextStop].title}`}
          onClick={()=>{focusStop(nextStop);visitButton.current?.focus({preventScroll:true});}}>
          <span>{courseStopsCopy[locale].next}<strong>{data.photos[nextStop].title}</strong></span><ChevronRight size={18} aria-hidden="true"/>
        </button>}
        {complete&&<button type="button" className="primary" onClick={checklist.onReview}>{progressCopy.review}</button>}
        {visitedCount>0&&<button type="button" className="secondary timeline-write-course-diary" aria-haspopup="dialog"
          onClick={()=>{setPlaying(false);checklist.onWriteDiary();}}><NotebookPen size={17}/>{courseDiaryCopy[locale].write}</button>}
      </div>}
      <input className="timeline-scrubber" type="range" aria-label={copy.position} min={0} max={max} step={.01} value={cursor} disabled={!max} onChange={e=>{setPlaying(false);seek(Number(e.target.value))}}/>
      <div className="timeline-play-controls"><button className="primary" disabled={!max} aria-label={locale==='ko'?(playing?'타임라인 일시정지':'타임라인 재생'):(playing?copy.pause:copy.play)} onClick={()=>{if(cursor>=max)seek(0);setPlaying(v=>!v)}}>{playing?<Pause size={18}/>:<Play size={18}/>} {playing?copy.pause:copy.play}</button><button className="timeline-reset" aria-label={copy.reset} onClick={()=>{setPlaying(false);seek(0)}}><RotateCcw size={18}/></button><select aria-label={copy.speed} value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{TIMELINE_SPEEDS.map((s,i)=><option key={s.label} value={i}>{copy.speeds[i]}</option>)}</select><label><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/>{copy.follow}</label></div>
      <div className="timeline-map-actions"><button onClick={overview}>{copy.overview}</button>{!diary&&onWriteDiary&&!playing&&<button onClick={()=>onWriteDiary(from)}>이 날짜로 일기 쓰기</button>}<small>{follow?copy.unfollow:copy.hint}</small></div>
    </>}
    {active&&stopListOpen&&diary&&current&&<CourseStopsDialog stops={data.photos} index={index} day={routeDay} language={locale}
      visited={checklist?.visited} onVisitChange={checklist?.onChange} plans={stopPlans} onClose={closeStopList}
      onlyUnvisited={onlyUnvisited} onFilter={setOnlyUnvisited}
      onDirections={onDirections?(next)=>{focusStop(next);closeStopList();onDirections(data.photos[next],data.photos[next-1]);}:undefined}
      onStopInfo={onStopInfo?(next)=>{focusStop(next);onStopInfo(data.photos[next]);}:undefined}
      onSelect={next=>{focusStop(next);closeStopList();}}/>}
    {!collapsed&&<p className="timeline-footnote">{diary?copy.distance:'사진 지점 간 직선거리 · 자동차·비행기는 연출용이에요.'}{data.missingGps>0&&` ${copy.missing(data.missingGps.toLocaleString(locale))}`} {!diary&&'촬영 순서대로 위치가 있는 지점을 연결해요.'} <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">{copy.credit}: Natural Earth</a></p>}
  </section>;
}
