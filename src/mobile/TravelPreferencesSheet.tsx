import {Globe, MapPin, X} from 'lucide-react';
import {copy, countryLabel, destinations, languages, type Destination, type LanguagePreference, type TravelLanguage} from './travelPreferences';

type Props = {language:TravelLanguage; selectedLanguage:LanguagePreference; destination:Destination; onLanguage:(value:LanguagePreference)=>void; onDestination:(value:Destination)=>void; onClose:()=>void; onNearby:()=>void};

export default function TravelPreferencesSheet({language,selectedLanguage,destination,onLanguage,onDestination,onClose,onNearby}:Props){
  const labels=copy[language];
  return <div className="sheet-backdrop"><section className="sheet travel-preferences" role="dialog" aria-modal="true" aria-label={labels.settings} lang={language}>
    <header className="sheet-header"><h2>{labels.settings}</h2><button type="button" className="icon-button" onClick={onClose} aria-label={labels.done}><X/></button></header>
    <label><span><Globe size={19}/>{labels.language}</span><select autoFocus value={selectedLanguage} onChange={e=>onLanguage(e.target.value as LanguagePreference)}>
      <option value="auto">{labels.device}{selectedLanguage==='auto' ? ` · ${languages[language]}` : ''}</option>
      {Object.entries(languages).map(([key,name])=><option key={key} value={key} lang={key}>{name}</option>)}
    </select></label>
    <label><span><MapPin size={19}/>{labels.destination}</span><select value={destination} onChange={e=>onDestination(e.target.value as Destination)}>
      {(Object.keys(destinations) as Destination[]).map(key=><option key={key} value={key}>{countryLabel(language,key)}</option>)}
    </select></label>
    {language!=='ko'&&<small>{labels.early}</small>}
    <button type="button" className="secondary full" onClick={onNearby}>{labels.travelInfo(countryLabel(language,destination))}</button>
    <button type="button" className="primary full" onClick={onClose}>{labels.done}</button>
  </section></div>;
}
