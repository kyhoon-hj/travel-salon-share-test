import {useEffect, useState} from 'react';
import {BusFront, ChevronRight, MapPin, TrainFront} from 'lucide-react';
import {apiFetch} from '../utils/api';
import type {Coord} from './types';
import type {WorldItem, WorldResult} from './worldData';
import {haversineDistanceKm} from '../utils/geo';
import {copy, unavailableTransit, type TravelLanguage} from './travelPreferences';
import {nearbyDataCopy} from './nearbyDataCopy';

const sources = [
  {id: 'korea-bus-stops', label: 'bus', Icon: BusFront, empty: 'emptyBus'},
  {id: 'capital-subway-stations', label: 'rail', Icon: TrainFront, empty: 'emptyRail'},
] as const;
type Transit = {results: (WorldResult | null)[]; pending: boolean};

export default function NearbyTransit({point, onLocate, onOpenMap, heading, language='ko'}: {point: Coord; onLocate?: (item: WorldItem) => void; onOpenMap?: () => void;heading?:string;language?:TravelLanguage}) {
  const [state, setState] = useState<Transit>({results: [], pending: true});
  const [retry, setRetry] = useState(0);
  const text=nearbyDataCopy[language];
  const {lat, lng} = point;
  const supported = lng >= 124 && lng <= 132 && lat >= 32 && lat <= 39;
  useEffect(() => {
    if (!supported) return;
    const abort = new AbortController();
    setState({results: [], pending: true});
    const bbox = [lng-.025, lat-.02, lng+.025, lat+.02].map(value=>value.toFixed(4)).join(',');
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]);
    void Promise.all(sources.map(async source => {
      try {
        const response = await apiFetch(`/api/v2/world/transit?region=${source.id}&bbox=${bbox}`, {signal});
        if (response.ok) return await response.json() as WorldResult;
      } catch { /* The other source can still display its results. */ }
      return null;
    })).then(results => {
      if (!abort.signal.aborted) setState({results, pending: false});
    });
    return () => abort.abort();
  }, [lat, lng, retry, supported]);

  const distance = (item: WorldItem) => haversineDistanceKm(lat, lng, item.lat, item.lng);
  const title=heading??copy[language].trafficHeading;
  return <section className="nearby-transit-card" id={onOpenMap?'nearby-transit':undefined} lang={language} aria-label={title} aria-busy={supported && state.pending}>
    <div className="section-heading"><h2>{title}</h2>{supported&&onOpenMap&&<button type="button" className="text-button" onClick={onOpenMap}>{text.trafficMap} <ChevronRight size={15}/></button>}</div>
    {!supported ? <p className="muted">{unavailableTransit[language]}</p> : <>
      <p className="nearby-data-caption"><strong>{text.positions}</strong><small>{text.arrivalNote}</small></p>
      {state.pending?<p role="status" className="muted">{text.transitLoading}</p>:<>
      {sources.map(({id, label, Icon, empty}, index) => {
        const result = state.results[index];
        const seen = new Set<string>();
        const items = result?.items.slice().sort((a,b) => distance(a)-distance(b)).filter(item=>{
          if (seen.has(item.name)) return false;
          seen.add(item.name);
          return true;
        }).slice(0,2) ?? [];
        return <div className="nearby-transit-group" key={id}>
          <h3><Icon size={18}/> {text[label]}</h3>
          {items.length ? <ul>{items.map(item => {
            const description=<span><strong lang="ko">{item.name}</strong><small>{language==='ko'&&item.detail&&`${item.detail} · `}{Math.round(distance(item)*1000).toLocaleString(language)} m</small></span>;
            return <li key={item.id}>{onLocate?<button type="button" onClick={()=>onLocate(item)}>{description}<MapPin size={17} aria-hidden="true"/></button>
              : <div className="transit-stop-summary">{description}</div>}</li>;
          })}</ul>
            : <p className="muted">{result ? text[empty] : text.transitError}</p>}
          {result && <p className="nearby-data-caption"><a className="nearby-data-credit" href={result.sourceUrl} target="_blank" rel="noreferrer" lang="ko">{result.source}</a>
            {result.sourceDate&&<small>{text.datasetDate} <time dateTime={result.sourceDate}>{result.sourceDate}</time></small>}</p>}
        </div>;
      })}
      {state.results.some(result=>!result) && <button type="button" className="secondary" onClick={()=>setRetry(n=>n+1)}>{text.retry}</button>}
      </>}
    </>}
  </section>;
}
