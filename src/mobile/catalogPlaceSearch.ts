import {apiFetch} from '../utils/api';
import type {TourismResult} from './tourismTypes';
import {validCoord} from './types';

export async function searchCatalogPlaces(term:string,signal:AbortSignal) {
  const params=new URLSearchParams({area:'all',facility:'include',query:term});
  const response=await apiFetch('/api/v2/tourism/places?'+params,{signal});
  if(!response.ok)throw Error('Place search failed');
  const {items}:TourismResult=await response.json();
  return items.filter(place=>validCoord(place.lat,place.lng)).slice(0,8);
}
