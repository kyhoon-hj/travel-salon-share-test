import {useState} from 'react';
import {CalendarDays, ChevronRight, CloudSun, MapPin, Share2, X} from 'lucide-react';
import {validCoord, type TravelEvent} from './types';
import {nearbyDataCopy,travelDataTime} from './nearbyDataCopy';
import {searchCopy,type TravelLanguage} from './travelPreferences';
import {courseNearbyCopy} from './coursePlaybackCopy';

function FestivalPhoto({event, detail = false}: {event: TravelEvent; detail?: boolean}) {
  const [failed, setFailed] = useState(false);
  const image = !!event.imageUrl && !failed;
  return (image || !detail) && <div className={`festival-photo${detail ? ' is-detail' : ''}`}>
    {image ? <img src={detail ? event.imageUrl : event.thumbnailUrl || event.imageUrl} alt={detail ? event.title : ''} loading={detail ? undefined : 'lazy'} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/> : <CalendarDays aria-hidden="true" size={27}/>}
  </div>;
}

export function FestivalCard({event, today, onOpen,language}: {event: TravelEvent; today: string; onOpen: () => void;language:TravelLanguage}) {
  const ongoing = event.startDate <= today&&today<=event.endDate;
  const copy=nearbyDataCopy[language];
  return <article className="festival-card"><button type="button" onClick={onOpen}>
    <FestivalPhoto key={event.imageUrl} event={event}/>
    <span className="festival-card-copy"><strong lang="ko">{event.title}</strong><small>{ongoing ? `${copy.today} · ` : ''}{event.startDate.slice(5).replace('-', '.')}{event.startDate!==event.endDate&&` – ${event.endDate.slice(5).replace('-', '.')}`}</small><small lang="ko">{event.place}</small>{event.imageCredit && <small className="festival-photo-credit">{copy.image} {event.imageCredit}</small>}</span>
    <ChevronRight size={18} aria-hidden="true"/>
  </button></article>;
}

type FestivalInfoProps={event:TravelEvent;onLocate?:()=>void;onShare?:()=>void;shareLabel?:string;language:TravelLanguage;receivedAt?:string;stale:boolean};

export function FestivalDetail({onClose,onConditions,...info}:FestivalInfoProps&{onClose:()=>void;onConditions?:()=>void}) {
  const {event,language}=info;
  const copy=nearbyDataCopy[language];
  return <div className="sheet-backdrop"><section className="sheet festival-detail" role="dialog" aria-modal="true" lang={language} aria-label={copy.eventDetail}>
    <header className="sheet-header"><h2 lang="ko">{event.title}</h2><button type="button" className="icon-button" aria-label={`${copy.eventDetail} · ${searchCopy[language].close}`} onClick={onClose}><X/></button></header>
    <FestivalInfo {...info}/>
    {onConditions&&<button type="button" className="secondary full" aria-haspopup="dialog" onClick={onConditions}><CloudSun size={18}/>{courseNearbyCopy[language].open}</button>}
  </section></div>;
}

export function FestivalInfo({event,onLocate,onShare,shareLabel,language,receivedAt,stale}:FestivalInfoProps) {
  const copy=nearbyDataCopy[language];
  return <>
    <FestivalPhoto key={event.imageUrl} event={event} detail/>
    {event.imageCredit && <a className="nearby-data-credit" href={event.imageLicenseUrl} target="_blank" rel="noreferrer">{copy.image} {event.imageCredit}</a>}
    <dl><div><dt>{copy.eventDate}</dt><dd><time dateTime={event.startDate}>{event.startDate}</time>{event.startDate!==event.endDate&&<> – <time dateTime={event.endDate}>{event.endDate}</time></>}</dd></div>
      <div><dt>{copy.eventPlace}</dt><dd lang={event.place?'ko':language}>{event.place || copy.eventPlaceMissing}</dd></div></dl>
    <p className="festival-description" lang={event.description?'ko':language}>{event.description || copy.eventDescriptionMissing}</p>
    {onLocate&&validCoord(event.lat,event.lng) && <button type="button" className="primary full" onClick={onLocate}><MapPin size={18}/>{copy.eventMap}</button>}
    {onShare && <button type="button" className="secondary full" onClick={onShare}><Share2 size={18}/>{shareLabel}</button>}
    {(event.source||receivedAt)&&<p className="nearby-data-caption">
      {event.source&&<small>{copy.source} {event.url?<a href={event.url} target="_blank" rel="noreferrer" lang="ko">{event.source}</a>:<span lang="ko">{event.source}</span>}</small>}
      {receivedAt&&<small>{copy.eventReceived} <time dateTime={receivedAt}>{travelDataTime(receivedAt,language,'Asia/Seoul')}</time></small>}
      {stale&&<small>{copy.eventStale}</small>}
    </p>}
  </>;
}

