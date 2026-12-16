import {useLayoutEffect,useRef,useState} from 'react';
import {Check,ChevronRight,Info,Route,X} from 'lucide-react';
import {courseProgressCopy} from './courseProgressCopy';
import {courseNearbyCopy,coursePlaybackCopy} from './coursePlaybackCopy';
import {courseStopPlanCopy} from './courseStopPlanCopy';
import {courseDayLabel} from './courseVisitCopy';
import {courseCopy} from './SavedCoursesPanel';
import type {CourseStopPlan} from './savedCourses';
import {searchCopy,type TravelLanguage} from './travelPreferences';
import type {Moment} from './types';
import './map-sheet.css';
import './course-stops-dialog.css';

export const courseStopsCopy={
  ko:{open:'전체 일정',visited:'방문 완료',pending:'방문 전',check:'방문 여부',next:'다음 미방문 장소'},
  en:{open:'All stops',visited:'Visited',pending:'Not yet visited',check:'Visited',next:'Next unvisited stop'},
  ja:{open:'訪問予定一覧',visited:'訪問済み',pending:'訪問前',check:'訪問状況',next:'次の未訪問地点'},
  'zh-Hans':{open:'全部行程',visited:'已到访',pending:'待到访',check:'到访状态',next:'下一个未到访地点'},
  'zh-Hant':{open:'全部行程',visited:'已造訪',pending:'待造訪',check:'造訪狀態',next:'下一個未造訪地點'},
} satisfies Record<TravelLanguage,Record<string,string>>;
const unvisitedCopy={
  ko:{filter:'미방문만 보기',empty:'모든 장소를 방문했어요.'},
  en:{filter:'Show only unvisited stops',empty:'You’ve visited every stop.'},
  ja:{filter:'未訪問の場所だけ表示',empty:'すべての場所を訪問しました。'},
  'zh-Hans':{filter:'仅显示未到访地点',empty:'所有地点都已到访。'},
  'zh-Hant':{filter:'只顯示未造訪地點',empty:'所有地點都已造訪。'},
} satisfies Record<TravelLanguage,{filter:string;empty:string}>;

export function nextUnvisitedStop(unvisited:number[],index:number) {
  return unvisited.find(position=>position>index)??unvisited.find(position=>position<index);
}

export default function CourseStopsDialog({stops,index,day,language,visited,plans,onClose,onSelect,onVisitChange,onDirections,onStopInfo,onlyUnvisited,onFilter}:{
  stops:Moment[];index:number;day?:string;language:TravelLanguage;visited?:ReadonlySet<string>;plans?:ReadonlyMap<string,CourseStopPlan>;
  onClose:()=>void;onSelect:(index:number)=>void;onVisitChange?:(stop:Moment,checked:boolean)=>boolean;
  onDirections?:(index:number)=>void;
  onStopInfo?:(index:number)=>void;
  onlyUnvisited:boolean;onFilter:(value:boolean)=>void;
}) {
  const labels=courseStopsCopy[language];
  const progress=courseProgressCopy[language];
  const dialog=useRef<HTMLDialogElement>(null);
  const current=useRef<HTMLButtonElement>(null);
  const unvisitedToggle=useRef<HTMLInputElement>(null);
  const [saveError,setSaveError]=useState(false);
  const unvisited=visited?stops.flatMap((stop,position)=>visited.has(stop.id)?[]:[position]):[];
  const nextStop=nextUnvisitedStop(unvisited,index);
  const directionsStop=nextStop??(unvisited.includes(index)?index:undefined);

  useLayoutEffect(()=>{
    const node=dialog.current;
    const trigger=document.activeElement;
    node?.showModal();
    current.current?.focus({preventScroll:true});
    current.current?.scrollIntoView({block:'nearest'});
    return ()=>{
      node?.close();
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});
    };
  },[]);
  useLayoutEffect(()=>{
    const back=(event:Event)=>{event.preventDefault();onClose();};
    window.addEventListener('oneworld-course-list-back',back);
    return ()=>window.removeEventListener('oneworld-course-list-back',back);
  },[onClose]);

  return <dialog ref={dialog} className="map-sheet course-stops-dialog" lang={language} aria-labelledby="course-stops-title"
    onKeyDown={event=>{if(event.key==='Escape')event.stopPropagation();}}
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="map-sheet-inner">
      <header className="sheet-header"><h2 id="course-stops-title">{labels.open}</h2>
        <button type="button" className="icon-button" aria-label={searchCopy[language].close} onClick={onClose}><X size={20}/></button>
      </header>
      {day&&<p className="course-stops-day"><time dateTime={day}>{courseDayLabel(day,language)}</time></p>}
      {visited&&<p className="course-stops-progress" role="status">
        {progress.count((stops.length-unvisited.length).toLocaleString(language),stops.length.toLocaleString(language))}
        {unvisited.length===0&&<strong>{progress.done}</strong>}
      </p>}
      {visited&&<label className="course-stops-filter">
        <input ref={unvisitedToggle} type="checkbox" checked={onlyUnvisited} onChange={event=>onFilter(event.target.checked)}/>
        {unvisitedCopy[language].filter}
      </label>}
      {saveError&&<p className="course-stops-error" role="alert">{courseCopy[language].writeError}</p>}
      {onlyUnvisited&&unvisited.length===0&&<p className="course-stops-filter-empty" role="status">{unvisitedCopy[language].empty}</p>}
      <ol className="course-stops-list" role="list">
        {stops.map((stop,position)=>{
          const arrival=plans?.get(stop.id)?.arrival;
          const done=visited?.has(stop.id);
          if(onlyUnvisited&&done)return null;
          return <li key={stop.id} data-current={position===index}>
            <button type="button" className="course-stops-select" ref={position===index?current:undefined} aria-current={position===index?'step':undefined} onClick={()=>onSelect(position)}>
              <span className="course-stops-number" aria-hidden="true">{(position+1).toLocaleString(language)}</span>
              <span className="course-stops-label"><strong>{stop.title}</strong>
                {arrival&&<span className="course-stops-arrival">{courseStopPlanCopy[language].arrival} <time dateTime={arrival}>{arrival}</time></span>}
                {visited&&<small className="course-stops-status" data-visited={done}>{done?labels.visited:labels.pending}</small>}
              </span>
              <ChevronRight size={17} aria-hidden="true"/>
            </button>
            {onStopInfo&&<button type="button" className="course-stops-info" aria-haspopup="dialog"
              aria-label={`${stop.title} · ${courseNearbyCopy[language].info}`} onClick={()=>onStopInfo(position)}><Info size={19} aria-hidden="true"/></button>}
            {visited&&onVisitChange&&<label className="course-stop-visit-check">
              <input type="checkbox" checked={!!done} aria-label={`${stop.title} · ${labels.check}`}
                onChange={event=>{
                  const checked=event.target.checked;
                  const saved=onVisitChange(stop,checked);
                  setSaveError(!saved);
                  if(saved&&checked&&onlyUnvisited)unvisitedToggle.current?.focus({preventScroll:true});
                }}/>
              <span aria-hidden="true">{done&&<Check size={17}/>}</span>
            </label>}
          </li>;
        })}
      </ol>
      {(nextStop!==undefined||onDirections&&directionsStop!==undefined)&&<div className="course-stops-actions">
        {nextStop!==undefined&&<button type="button" className="primary course-next-unvisited" onClick={()=>onSelect(nextStop)}>
          <span>{labels.next} <strong>{stops[nextStop].title}</strong></span><ChevronRight size={18} aria-hidden="true"/>
        </button>}
        {onDirections&&directionsStop!==undefined&&<button type="button" className="secondary course-stop-directions" onClick={()=>onDirections(directionsStop)}>
          <Route size={17} aria-hidden="true"/><span>{coursePlaybackCopy[language].directions} <strong>{stops[directionsStop].title}</strong></span>
        </button>}
      </div>}
    </div>
  </dialog>;
}
