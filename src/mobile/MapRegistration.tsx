import {TravelProp} from './TravelProp';
import {MapPin,Store,X,ChevronRight} from 'lucide-react';
import {OBJECT_KINDS,STAR_THRESHOLDS,type ObjectKind} from './communityObjects';
import {g1MapIconSvg} from './g1MapIcons';
import {mapRegistrationCopy, registeredPlaceNames} from './mapRegistrationCopy';
import {journalNavigationCopy} from './journalNavigationCopy';
import {searchCopy, type TravelLanguage} from './travelPreferences';
const icons={landmark:'museum',food:'shop',special:'place',event:'event'} as const;
export default function MapRegistration({language,onClose,onPhoto,onRegister,onPlace,onBusiness,onWallet}:{language:TravelLanguage;onClose:()=>void;onPhoto:()=>void;onRegister:()=>void;onPlace:(kind:ObjectKind)=>void;onBusiness:()=>void;onWallet:()=>void}){
  const labels=mapRegistrationCopy[language];
  const journal=journalNavigationCopy[language];
  const places=registeredPlaceNames[language];
  const names={landmark:places.sight,food:places.food,special:labels.special,event:labels.event};
  return <div className="sheet-backdrop"><section className="sheet map-registration" role="dialog" aria-modal="true" aria-label={labels.add} lang={language}>
    <header className="sheet-header"><h2>{labels.add}</h2><button className="icon-button" aria-label={searchCopy[language].close} onClick={onClose}><X/></button></header>
    <button className="registration-photo" onClick={onRegister}><MapPin size={25}/><span><strong>{labels.register}</strong><small>{labels.types}</small></span><ChevronRight size={20}/></button>
    <button className="registration-photo" onClick={onPhoto}><TravelProp name="camera"/><span><strong>{journal.record}</strong><small>{labels.photoHint}</small></span><ChevronRight size={20}/></button>
    <div className="registration-heading"><strong>{labels.build}</strong><button className="text-button" onClick={onWallet}>{labels.points}</button></div>
    <div className="registration-kinds">{(Object.entries(OBJECT_KINDS) as [ObjectKind,typeof OBJECT_KINDS[ObjectKind]][]).map(([kind,item])=><button key={kind} onClick={()=>onPlace(kind)}><img alt="" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(g1MapIconSvg(icons[kind]))}/><strong>{names[kind]}</strong><small>{item.price.toLocaleString(language)}P · {labels.objectHint}</small></button>)}</div>
    <details className="registration-balance"><summary>{labels.stars}</summary><p>{labels.starHint(STAR_THRESHOLDS.map(n=>n.toLocaleString(language)).join(' · '))}</p></details>
    <button className="registration-owner" onClick={onBusiness}><Store size={25}/><span><strong>{journal.business}</strong><small>{journal.businessDetail}</small></span><ChevronRight size={20}/></button>
  </section></div>;
}
