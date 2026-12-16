import {MapPin,RefreshCw,Share2} from 'lucide-react';
import {PlaceRepresentativePhoto} from './PlaceRepresentativePhoto';
import {TravelProp} from './TravelProp';
import {copy,type TravelLanguage} from './travelPreferences';
import {socialCopy} from './socialShareCopy';
import type {RegionCover} from './socialCard';

export const seoulRegionCover:RegionCover={
  url:'/assets/travel-regions/seoul.jpg',
  sourceUrl:'https://commons.wikimedia.org/wiki/File:Gyeongbokgung(palace)_Geunjeongjeon(hall).jpg',
  credit:'Brady Bellini · CC0 1.0',
};

export default function TravelRegionCard({name,language,photoId,cover,loading,onRefresh,onMap,onShare}:{name:string;language:TravelLanguage;photoId?:string;cover?:RegionCover;loading:boolean;onRefresh:()=>void;onMap:()=>void;onShare:()=>void}){
  const labels=socialCopy[language];
  return <section className="travel-region-card" aria-label={labels.nearby} lang={language}>
    {cover ? <figure className="place-representative-photo"><img src={cover.url} alt={name}/><figcaption><a href={cover.sourceUrl} target="_blank" rel="noreferrer">{cover.credit}</a></figcaption></figure> : photoId ? <PlaceRepresentativePhoto key={photoId} id={photoId} name={name}/> : <div className="travel-region-art" aria-hidden="true"><TravelProp name="map"/></div>}
    <div className="travel-region-card-body">
      <div className="travel-region-heading"><h1>{copy[language].travelInfo(name)}</h1><button type="button" className="icon-button" disabled={loading} onClick={onRefresh} aria-label={language==='ko'?'주변 정보 새로고침':'Refresh nearby information'}><RefreshCw size={19} className={loading?'spin':''}/></button></div>
      <div className="travel-region-card-actions"><button type="button" className="secondary" onClick={onMap}><MapPin size={18}/>{labels.map}</button><button type="button" className="secondary" onClick={onShare}><Share2 size={18}/>{labels.share}</button></div>
    </div>
  </section>;
}
