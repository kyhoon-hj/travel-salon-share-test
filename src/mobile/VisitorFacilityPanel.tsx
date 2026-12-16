import {Building2, BusFront, CircleHelp, Globe, Hospital, Info, Landmark, LocateFixed, MapPin, Phone, Plane, Route, Shield, TrainFront, TramFront, X} from 'lucide-react';
import {socialCopy} from './socialShareCopy';
import {courseNearbyCopy} from './coursePlaybackCopy';
import type {StoryPlace} from './travelPlaces';
import {countryLabel,destinations,type Destination,type TravelLanguage} from './travelPreferences';
import {emergencyDirectoryEntry,travelSafetyGuide} from './travelSafetyGuide';
import {consularHelpNumber,FACILITY_KINDS,facilityCopy,hasInternationalFacilities,isFacilityKind,isTravelSafetyFacility,safetyFacilityCopy,visitorHelpCopy,type FacilityKind} from './visitorFacilities';

const icons={airport:Plane,terminal:BusFront,rail:TrainFront,metro:TramFront,cityHall:Landmark,diplomatic:Globe,residentCenter:Building2,foreignHelp:CircleHelp,touristInfo:Info,police:Shield,hospital:Hospital};

export function facilityLabel(facility:NonNullable<StoryPlace['visitorFacility']>,language:TravelLanguage){
  if(facility.kind==='hospital'){
    const labels=safetyFacilityCopy[language];
    return facility.emergencyCare?labels.emergency:labels.hospital;
  }
  return facilityCopy[language][facility.kind];
}

function LocalEmergencyNumbers({language,country,kind}:{language:TravelLanguage;country:string;kind?:'police'|'hospital'}){
  const guide=travelSafetyGuide[language];
  const local=emergencyDirectoryEntry(country);
  if(!local)return null;
  const key=(Object.keys(destinations) as Destination[]).find(id=>destinations[id].country===country);
  return <p className="facility-local-number">
    <strong>{key?countryLabel(language,key):country} · {guide.local}</strong>
    {kind!=='hospital'&&<span>{guide.police} {local.police}</span>}
    {kind!=='police'&&<span>{guide.medical} {local.medical}</span>}
    <small>{local.source}</small>
  </p>;
}

export function RegionalTravelSafety({language,country}:{language:TravelLanguage;country:string}){
  const guide=travelSafetyGuide[language];
  const labels=safetyFacilityCopy[language];
  if(country!=='대한민국'&&!emergencyDirectoryEntry(country))return null;
  return <details className="facility-guide" lang={language}><summary>{guide.more}</summary>
    {country==='대한민국'?<div className="facility-help">
      <a className="text-button" href="tel:112"><Phone size={16}/>{labels.policeCall}</a>
      <a className="text-button" href="tel:119"><Phone size={16}/>{labels.medicalCall}</a>
    </div>:<LocalEmergencyNumbers language={language} country={country}/>}
  </details>;
}

export function TravelSafetyHelp({language,kind,country='',detail=false}:{language:TravelLanguage;kind:'police'|'hospital';country?:string;detail?:boolean}){
  const labels=safetyFacilityCopy[language];
  const guide=travelSafetyGuide[language];
  const emergency=kind==='hospital';
  return <div className="facility-help" lang={language}>
    {detail&&emergency&&<small>{labels.availability}</small>}
    {country==='대한민국'&&<a className="text-button" href={emergency?'tel:119':'tel:112'}><Phone size={16}/>{emergency?labels.medicalCall:labels.policeCall}</a>}
    <LocalEmergencyNumbers language={language} country={country} kind={kind}/>
    <details className="facility-guide"><summary>{guide.more}</summary><p>{emergency?guide.medicalSteps:guide.policeSteps}</p>{emergency&&<small>{guide.medicalSource}</small>}</details>
  </div>;
}

export function DiplomaticHelp({language,detail=false}:{language:TravelLanguage;detail?:boolean}){
  const labels=visitorHelpCopy[language];
  const guide=travelSafetyGuide[language];
  return <div className="facility-help" lang={language}>
    {detail&&<small>{labels.visit}</small>}
    <a className="text-button" href={`tel:${consularHelpNumber}`}><Phone size={16}/>{labels.hotline} {consularHelpNumber}</a>
    <details className="facility-guide"><summary>{guide.passportTitle}</summary><ol>{guide.passportSteps.map(step=><li key={step}>{step}</li>)}</ol><p>{guide.consular}</p><small>{guide.passportSource}</small></details>
  </div>;
}

export function facilitySharePlace(place:StoryPlace) {
  // Route to the named facility for entrances that may differ from the catalogue pin.
  const kind=place.visitorFacility?.kind;
  const locationQuery=(kind==='airport'||isTravelSafetyFacility(kind))&&place.address?`${place.name}, ${place.address}`:undefined;
  return {title:place.name,lat:place.lat,lng:place.lng,locationQuery};
}

export function VisitorFacilityTabs({language,kind,onSelect}:{language:TravelLanguage;kind:FacilityKind;onSelect:(kind:FacilityKind)=>void}){
  const labels=facilityCopy[language];
  const Icon=icons[kind];
  return <label className="facility-categories" lang={language}>
    <Icon size={17} aria-hidden="true"/>
    <select aria-label={labels.heading} value={kind} onChange={event=>{const next=event.target.value;if(isFacilityKind(next))onSelect(next);}}>
      {FACILITY_KINDS.map(value=><option key={value} value={value}>{labels[value]}</option>)}
    </select>
  </label>;
}

export function FacilityEmpty({language,kind,nearest,onNearest,onBrowse}:{language:TravelLanguage;kind:FacilityKind;nearest?:StoryPlace;onNearest:(place:StoryPlace)=>void;onBrowse:()=>void}){
  const labels=facilityCopy[language];
  return <div className="facility-empty" lang={language}>
    <strong>{labels.empty(labels[kind])}</strong>
    {nearest?<button type="button" className="secondary" onClick={()=>onNearest(nearest)}><MapPin size={16}/>{labels.near}</button>:<small>{hasInternationalFacilities(kind)?visitorHelpCopy[language].coverage:labels.area} {labels.move}</small>}
    {!nearest&&<button type="button" className="text-button" onClick={onBrowse}>{travelSafetyGuide[language].browse}</button>}
  </div>;
}

export function VisitorFacilityDetail({place,language,onClose,onShare,onLocate,onDirections,onPassportOffices,onConditions}:{place:StoryPlace;language:TravelLanguage;onClose:()=>void;onShare:()=>void;onLocate:()=>void;onDirections?:()=>void;onPassportOffices:()=>void;onConditions?:()=>void}){
  const facility=place.visitorFacility!;
  const labels=facilityCopy[language], share=socialCopy[language];
  const Icon=icons[facility.kind], phone=facility.phone?.replace(/[^\d+]/g,'');
  return <div className="sheet-backdrop"><section className="sheet place-story facility-detail" role="dialog" aria-modal="true" aria-label={place.name} lang={language}>
    <header className="sheet-header"><span className="detail-category"><Icon size={17}/>{facilityLabel(facility,language)}</span><button type="button" className="icon-button" aria-label={labels.close} autoFocus onClick={onClose}><X/></button></header>
    <h2>{place.name}</h2>
    {place.address&&<p className="place-label"><MapPin size={17}/>{place.address}</p>}
    {place.description&&<p>{place.description}</p>}
    {facility.languages?.length? <p><strong>{labels.languages}</strong> · {facility.languages.join(' · ')}</p>:null}
    <button type="button" className="primary full" onClick={onLocate}><LocateFixed size={18}/>{labels.locate}</button>
    {onConditions&&<button type="button" className="secondary full" aria-haspopup="dialog" onClick={onConditions}>{courseNearbyCopy[language].open}</button>}
    {(onDirections||phone)&&<div className="social-location-actions facility-actions">
      {onDirections&&<button type="button" className="secondary" onClick={onDirections}><Route size={18}/>{share.directions}</button>}
      {phone&&<a className="secondary" href={`tel:${phone}`}><Phone size={17}/><span className="facility-phone">{labels.call}<span>{facility.phone}</span></span></a>}
    </div>}
    {facility.kind==='diplomatic'&&<DiplomaticHelp language={language} detail/>}
    {isTravelSafetyFacility(facility.kind)&&<TravelSafetyHelp language={language} kind={facility.kind} country={place.country} detail/>}
    {facility.kind==='cityHall'&&place.country==='대한민국'&&<button type="button" className="text-button" onClick={onPassportOffices}>{travelSafetyGuide[language].passportOffice}</button>}
    <button type="button" className="text-button" onClick={onShare}>{labels.share}</button>
    {place.sourceName&&<div className="facility-sources"><small>{place.sourceName}{place.sourceDate&&` · ${place.sourceDate}`}</small></div>}
  </section></div>;
}
