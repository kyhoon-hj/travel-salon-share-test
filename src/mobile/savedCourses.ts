import {useEffect,useState} from 'react';
import {apiFetch} from '../utils/api';
import {DIARY_ID,MAX_DIARY_STOPS,type DiaryDetail,type DiaryStop} from './travelDiary';
import {validCoord,type Category} from './types';
import {photoDay} from './timeline';

type CourseProgress = {visited:number[];total:number};
export type PersonalCourseStop = {position:number;title:string;lat:number;lng:number;category:Category;address?:string;country?:string};
export type CourseStopPlan = {position:number;arrival:string;note:string};
export type CourseItinerary = {added:PersonalCourseStop[];order:number[];stopPlans?:CourseStopPlan[]};
export type SavedCourse = {id:string;title:string;day:string;note:string;progress?:CourseProgress;itinerary?:CourseItinerary};
export const completedCourse=(course:SavedCourse)=>!!course.progress&&course.progress.visited.length===course.progress.total;

export function upcomingSavedCourses(courses:readonly SavedCourse[],today:string) {
  return courses.filter(course=>course.day&&course.day>=today)
    .sort((a,b)=>a.day.localeCompare(b.day)||Number(completedCourse(a))-Number(completedCourse(b)));
}
export function nextScheduledCourse(courses:readonly SavedCourse[],today:string) {
  return upcomingSavedCourses(courses,today)[0];
}
const localCourseDay=()=>photoDay(new Date().toISOString());
export function useLocalCourseDay() {
  const [today,setToday]=useState(localCourseDay);
  useEffect(()=>{
    const sync=()=>setToday(localCourseDay());
    const timer=window.setInterval(sync,60000);
    document.addEventListener('visibilitychange',sync);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',sync);};
  },[]);
  return today;
}
export type DiaryMapEntry = Pick<DiaryDetail,'id'|'kind'|'title'|'day'|'country'|'author'|'visibility'|'underReview'|'stops'>;
export const COURSE_NOTE_LIMIT=240;
export const MAX_PERSONAL_STOPS=8;
const maxSavedStops=MAX_DIARY_STOPS+MAX_PERSONAL_STOPS;
const sourcePosition=(value:number)=>Number.isInteger(value)&&value>=0&&value<MAX_DIARY_STOPS;
export const savedCourseKey=(space:string|null)=>`oneworld-saved-courses-v1:${space??'device'}`;

function isCourseDay(value:string) {
  if(value==='')return true;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return false;
  const time=Date.parse(value);
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}

function isSavedCourse(value:unknown):value is SavedCourse {
  if(!value||typeof value!=='object')return false;
  const item=value as Partial<SavedCourse>;
  return typeof item.id==='string'&&DIARY_ID.test(item.id)&&typeof item.title==='string'&&!!item.title.trim()&&
    typeof item.day==='string'&&isCourseDay(item.day)&&typeof item.note==='string'&&item.note.length<=COURSE_NOTE_LIMIT;
}

function readItinerary(value:unknown):CourseItinerary|undefined {
  if(!value||typeof value!=='object')return undefined;
  const item=value as Partial<CourseItinerary>;
  if(!Array.isArray(item.added)||!Array.isArray(item.order)||item.added.length>MAX_PERSONAL_STOPS||item.order.length>maxSavedStops)return undefined;
  const added=item.added.filter(stop=>stop&&Number.isSafeInteger(stop.position)&&stop.position>=MAX_DIARY_STOPS&&
    typeof stop.title==='string'&&!!stop.title.trim()&&stop.title.length<=160&&validCoord(stop.lat,stop.lng)&&
    ['여행','맛집','사진'].includes(stop.category)).map(({position,title,lat,lng,category,address,country})=>({
      position,title,lat,lng,category,...(typeof address==='string'&&address.length<=240?{address}:{}),
      ...(typeof country==='string'&&country.length<=60?{country}:{}),
    }));
  const unique=[...new Map(added.map(stop=>[stop.position,stop])).values()];
  const order=[...new Set(item.order.filter(position=>sourcePosition(position)||unique.some(stop=>stop.position===position)))];
  const planned=new Map<number,CourseStopPlan>();
  if(Array.isArray(item.stopPlans)&&item.stopPlans.length<=maxSavedStops) {
    for(const stop of item.stopPlans) {
      if(!stop||!order.includes(stop.position))continue;
      const arrival=typeof stop.arrival==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(stop.arrival)?stop.arrival:'';
      const note=typeof stop.note==='string'?stop.note.trim().slice(0,COURSE_NOTE_LIMIT):'';
      if(arrival||note)planned.set(stop.position,{position:stop.position,arrival,note});
    }
  }
  return {added:unique,order,...(planned.size?{stopPlans:[...planned.values()]}:{})};
}

export function readSavedCourses(key:string):SavedCourse[] {
  try {
    const items:unknown=JSON.parse(localStorage.getItem(key)??'[]');
    if(!Array.isArray(items))return [];
    return [...new Map(items.filter(isSavedCourse).map(item=>{
      const {id,title,day,note,progress}=item;
      const itinerary=readItinerary(item.itinerary);
      const validProgress=progress&&Number.isInteger(progress.total)&&progress.total>0&&progress.total<=maxSavedStops&&
        Array.isArray(progress.visited)&&progress.visited.length<=progress.total;
      const visited=validProgress?[...new Set(progress.visited.filter(position=>sourcePosition(position)||itinerary?.added.some(stop=>stop.position===position)))]:[];
      return [id,{id,title,day,note,...(itinerary?{itinerary}:{}),...(validProgress?{progress:{total:progress.total,visited}}:{})}] as const;
    })).values()];
  } catch {return [];}
}

export function writeSavedCourse(key:string,course:SavedCourse,remove=false) {
  if(!isSavedCourse(course))throw Error('Invalid saved course');
  const courses=readSavedCourses(key);
  const previous=courses.find(saved=>saved.id===course.id);
  const itinerary=readItinerary(course.itinerary);
  const item={...previous,id:course.id,title:course.title,day:course.day,note:course.note.trim(),...(itinerary?{itinerary}:{})};
  if(itinerary&&previous?.progress&&itinerary.order.length&&JSON.stringify(itinerary.order)!==JSON.stringify(previous.itinerary?.order)) {
    const positions=new Set([...itinerary.order,...itinerary.added.map(stop=>stop.position)]);
    item.progress={total:positions.size,visited:previous.progress.visited.filter(position=>positions.has(position))};
  }
  const next=remove?courses.filter(saved=>saved.id!==item.id)
    :previous?courses.map(saved=>saved.id===item.id?item:saved):[item,...courses];
  localStorage.setItem(key,JSON.stringify(next));
  return next;
}

export function writeCourseVisit(key:string,id:string,positions:number[],position:number,visited:boolean) {
  if (!positions.includes(position)) return false;
  const courses=readSavedCourses(key);
  const course=courses.find(item=>item.id===id);
  if (!course) return false;
  const added=course.itinerary?.added.map(stop=>stop.position)??[];
  if(!sourcePosition(position)&&!added.includes(position))return false;
  const current=[...new Set([...positions.filter(stop=>sourcePosition(stop)||added.includes(stop)),...added])];
  const before=course.progress?.visited??[];
  const checked=current.filter(stop=>stop===position?visited:before.includes(stop));
  localStorage.setItem(key,JSON.stringify(courses.map(item=>item.id===id?{...item,progress:{visited:checked,total:current.length}}:item)));
  return true;
}

export function canSaveCourse(entry:DiaryMapEntry) {
  return entry.kind==='diary'&&entry.visibility==='PUBLIC'&&!entry.underReview&&entry.stops.some(stop=>stop.publicPlace!==false&&validCoord(stop.lat,stop.lng));
}

export function orderedCourseStops(source:DiaryStop[],itinerary?:CourseItinerary) {
  const added:DiaryStop[]=itinerary?.added.map(({position,title,lat,lng,category,address})=>({
    position,title,lat,lng,category,takenAt:null,memo:address??'',
  }))??[];
  const stops=new Map([...source,...added].map(stop=>[stop.position,stop]));
  const order=[...new Set([...(itinerary?.order??[]),...stops.keys()])];
  return order.flatMap(position=>{const stop=stops.get(position);return stop?[stop]:[];});
}

export function savedCourseMapEntry(entry:DiaryMapEntry,course:SavedCourse):DiaryMapEntry|null {
  if(entry.id!==course.id||!canSaveCourse(entry))return null;
  const day=course.day||entry.day;
  const stops=entry.stops.filter(stop=>stop.publicPlace!==false&&validCoord(stop.lat,stop.lng)).sort((a,b)=>a.position-b.position)
    .map(({position,title,lat,lng,category,placeKind})=>({position,title,lat,lng,category,placeKind,takenAt:null,memo:''}));
  return {id:entry.id,kind:entry.kind,title:entry.title,day,country:entry.country,author:'',visibility:'PUBLIC',stops:orderedCourseStops(stops,course.itinerary)};
}

export async function fetchPublicCourseRoute(id:string,owner:string,space:string|null,signal:AbortSignal) {
  const response=await apiFetch(`/api/v2/travel-diaries/${encodeURIComponent(id)}?view=public`,{
    headers:{'X-Traveler-Key':owner},signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),
  },space);
  if(response.status===404)return null;
  if(!response.ok)throw Error('Could not load the course');
  const entry:DiaryDetail=await response.json();
  return entry.id===id&&canSaveCourse(entry)?entry:null;
}

export async function fetchSavedCourseRoute(course:SavedCourse,owner:string,space:string|null,signal:AbortSignal) {
  const entry=await fetchPublicCourseRoute(course.id,owner,space,signal);
  return entry?savedCourseMapEntry(entry,course):null;
}
