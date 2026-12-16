import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {ChevronRight} from 'lucide-react';
import {placeOrigin,placeStars} from './g1MapStyle';
import {bookingDiscoveryCopy,mapSearchCopy} from './mapSearchCopy';
import type {TravelLanguage} from './travelPreferences';
import {PlaceCardThumbnail} from './PlaceCardThumbnail';
import type {StoryPlace} from './travelPlaces';

/** Only a settled user gesture selects a map destination. */
export function PlaceCardCarousel({places,onOpen,onBrowse,language='ko',explore=false,diningCoverRevision}:{places:StoryPlace[];onBrowse:(place:StoryPlace)=>void;onOpen:(place:StoryPlace)=>void;language?:TravelLanguage;explore?:boolean;diningCoverRevision?:number}){
  const text=mapSearchCopy[language];
  const booking=bookingDiscoveryCopy[language];
  const cards=places.slice(0,12),identity=cards.map(p=>p.id).join('|');
  const track=useRef<HTMLDivElement>(null),activeId=useRef(''),gesture=useRef<{id:number;x:number;left:number;dragging:boolean}|null>(null),suppressClick=useRef(false);
  const [index,setIndex]=useState(0);
  const offset=(i:number)=>(track.current?.children[i] as HTMLElement|undefined)?.offsetLeft||0;
  const nearest=()=>{const node=track.current;if(!node)return 0;let best=0;for(let i=1;i<node.children.length;i++)if(Math.abs(offset(i)-node.scrollLeft)<Math.abs(offset(best)-node.scrollLeft))best=i;return best};
  const startId = useRef<string | null>(null);
  const held = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const browse = useRef(onBrowse);
  browse.current = onBrowse;
  const settle = () => {
    if (held.current || startId.current === null) return;
    const place = cards[nearest()];
    const previous = startId.current;
    startId.current = null;
    if (place && place.id !== previous) browse.current(place);
  };
  const scheduleSettle = () => {
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(settle, 150);
  };
  const beginBrowse = () => {
    clearTimeout(settleTimer.current);
    startId.current ??= cards[nearest()]?.id ?? null;
  };
  useEffect(() => () => {
    clearTimeout(settleTimer.current);
    startId.current = null;
    held.current = false;
  }, [identity]);
  const updateIndex=()=>{const next=nearest();setIndex(next);activeId.current=cards[next]?.id||'';if(startId.current!==null)scheduleSettle()};
  const go=(i:number,focus=false)=>{const next=Math.max(0,Math.min(cards.length-1,i));if(focus)(track.current?.children[next] as HTMLElement|undefined)?.focus({preventScroll:true});track.current?.scrollTo({left:offset(next),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})};
  useEffect(()=>{const found=cards.findIndex(p=>p.id===activeId.current),next=found>=0?found:0;track.current?.scrollTo({left:offset(next),behavior:'instant'});setIndex(next);activeId.current=cards[next]?.id||''},[identity]);
  const down=(event:PointerEvent<HTMLDivElement>)=>{event.stopPropagation();suppressClick.current=false;beginBrowse();held.current=true;if(event.isPrimary&&event.button===0)gesture.current={id:event.pointerId,x:event.clientX,left:event.currentTarget.scrollLeft,dragging:false}};
  const move=(event:PointerEvent<HTMLDivElement>)=>{event.stopPropagation();const current=gesture.current;if(!current||current.id!==event.pointerId)return;const delta=event.clientX-current.x;if(Math.abs(delta)>7)suppressClick.current=true;
    if(event.pointerType!=='mouse')return;
    if(Math.abs(delta)>7&&!current.dragging){current.dragging=true;event.currentTarget.style.scrollSnapType='none';event.currentTarget.setPointerCapture(event.pointerId)}
    if(current.dragging){event.preventDefault();event.currentTarget.scrollLeft=current.left-delta}
  };
  const end=(event:PointerEvent<HTMLDivElement>)=>{event.stopPropagation();const current=gesture.current;if(current?.dragging){event.currentTarget.style.scrollSnapType='x mandatory';if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);go(nearest())}gesture.current=null;if(event.pointerType!=='touch'){held.current=false;scheduleSettle()}};
  return <div className="place-card-carousel" data-explore={explore&&cards.length>1} role="region" aria-label={text.title} data-active-index={index}>
    <div ref={track} className="place-card-track" onScroll={updateIndex} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={event=>{event.stopPropagation();suppressClick.current=true;gesture.current=null;event.currentTarget.style.scrollSnapType='x mandatory'}} onWheel={beginBrowse} onTouchEnd={e=>{e.stopPropagation();held.current=false;scheduleSettle()}} onTouchCancel={()=>{held.current=false;scheduleSettle()}} onTouchStart={e=>e.stopPropagation()} onTouchMove={e=>e.stopPropagation()} onMouseDown={e=>e.stopPropagation()} onDragStart={e=>e.preventDefault()} onClick={e=>e.stopPropagation()} onClickCapture={e=>{if(suppressClick.current){e.preventDefault();e.stopPropagation()}}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')suppressClick.current=false;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();beginBrowse();go(index+(e.key==='ArrowRight'?1:-1),true)}}}>
      {cards.map((p,i)=>{
        const origin=placeOrigin(p),stars=placeStars(p);
        const acceptsRequests=p.business?.requestMode==='book';
        return <button type="button" className="map-place-preview" key={p.id} tabIndex={i===index?0:-1} data-place-id={p.id} data-place-origin={origin} onClick={()=>onOpen(p)} aria-label={`${p.name}, ${text[origin]}, ${acceptsRequests?booking.badge+', ':''}${i+1}/${cards.length}`}><PlaceCardThumbnail place={p} enabled={explore||acceptsRequests||!!(p.diningKind||p.business?.coverPhotoUrl)} diningCoverRevision={diningCoverRevision}/><span><small><em className="place-origin-tag" data-origin={origin}>{text[origin]}</em><b>{i+1} / {cards.length}</b></small><strong>{p.name}</strong>{acceptsRequests&&<em className="place-booking-tag">{booking.badge}</em>}<span>{[p.category,stars?`★ ${stars}`:p.cityName||p.province].filter(Boolean).join(' · ')}</span></span><ChevronRight size={20}/></button>;
      })}
    </div>
    <span className="sr-only" aria-live="polite">{index+1} / {cards.length} · {cards[index]?.name}</span>
  </div>;
}
