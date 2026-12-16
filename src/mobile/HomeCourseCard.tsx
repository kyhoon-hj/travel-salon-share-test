import {useEffect,useRef,useState} from 'react';
import {CalendarDays,ChevronRight} from 'lucide-react';
import {courseDayLabel} from './courseVisitCopy';
import {courseProgressCopy} from './courseProgressCopy';
import {courseCopy} from './SavedCoursesPanel';
import {completedCourse,fetchSavedCourseRoute,nextScheduledCourse,useLocalCourseDay,type DiaryMapEntry,type SavedCourse} from './savedCourses';
import type {TravelLanguage} from './travelPreferences';
import './home-course-card.css';

const headings={
  ko:{today:'오늘의 여행 일정',upcoming:'다가오는 여행 일정'},
  en:{today:'Today’s trip',upcoming:'Upcoming trip'},
  ja:{today:'今日の旅行予定',upcoming:'次の旅行予定'},
  'zh-Hans':{today:'今天的旅行行程',upcoming:'接下来的旅行'},
  'zh-Hant':{today:'今天的旅行行程',upcoming:'接下來的旅行'},
} satisfies Record<TravelLanguage,{today:string;upcoming:string}>;

type Actions={
  language:TravelLanguage;owner:string;space:string|null;
  onOpen:(entry:DiaryMapEntry,day:string)=>void;onList:()=>void;
};
export default function HomeCourseCard({courses,...actions}:Actions&{courses:SavedCourse[]}) {
  const today=useLocalCourseDay();
  const course=nextScheduledCourse(courses,today);
  return course?<ScheduledCourse key={`${course.id}:${course.day}`} course={course} today={course.day===today} {...actions}/>:null;
}

function ScheduledCourse({course,today,language,owner,space,onOpen,onList}:Actions&{course:SavedCourse;today:boolean}) {
  const labels=courseCopy[language];
  const progressCopy=courseProgressCopy[language];
  const [state,setState]=useState<'idle'|'loading'|'unavailable'|'error'>('idle');
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);

  async function open() {
    if(request.current)return;
    const controller=new AbortController();
    request.current=controller;
    setState('loading');
    try {
      const route=await fetchSavedCourseRoute(course,owner,space,controller.signal);
      if(controller.signal.aborted)return;
      if(route){setState('idle');onOpen(route,course.day);}
      else setState('unavailable');
    } catch {
      if(!controller.signal.aborted)setState('error');
    } finally {
      request.current=null;
    }
  }

  const progress=course.progress;
  const resume=progress&&progress.visited.length>0&&!completedCourse(course);
  return <section className="home-course-card" lang={language} aria-labelledby="home-course-heading">
    <h2 id="home-course-heading"><CalendarDays size={19} aria-hidden="true"/>{today?headings[language].today:headings[language].upcoming}</h2>
    <div className="home-course-summary">
      <time dateTime={course.day}>{courseDayLabel(course.day,language)}</time>
      <h3>{course.title}</h3>
      {progress&&<p>{completedCourse(course)?progressCopy.done:progressCopy.count(progress.visited.length.toLocaleString(language),progress.total.toLocaleString(language))}</p>}
    </div>
    <div className="home-course-actions">
      <button type="button" className="primary home-course-open" disabled={state==='loading'} aria-busy={state==='loading'}
        onClick={()=>void open()}>{resume?progressCopy.resume:labels.map}<ChevronRight size={17} aria-hidden="true"/></button>
      <button type="button" className="text-button" onClick={onList}>{labels.saved}</button>
    </div>
    {(state==='unavailable'||state==='error')&&<p className="home-course-status" role="status">{state==='unavailable'?labels.unavailable:labels.error}</p>}
  </section>;
}
