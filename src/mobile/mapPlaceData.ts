import type {GeoJSONSourceDiff} from 'maplibre-gl';
import type {StoryPlace} from './travelPlaces';
import {mapMarkerKind,placeOrigin,placeStars,type PlaceOrigin} from './g1MapStyle';
export type PlaceFeature=GeoJSON.Feature<GeoJSON.Point,{id:string;name:string;kind:string;origin:PlaceOrigin;stars:string;priority:number}>&{id:string};
export function placeFeatures(places:StoryPlace[]):Map<string,PlaceFeature>{
  return new Map(places.map(p=>{
    const level=placeStars(p),origin=placeOrigin(p);
    return [p.id,{type:'Feature',id:p.id,geometry:{type:'Point',coordinates:[p.lng,p.lat]},
      properties:{id:p.id,name:p.name,kind:mapMarkerKind(p),origin,stars:'★'.repeat(level),priority:origin==='traveler'?-2000-level:p.isFeatured?-1000:-(p.catalogRank||50)}}];
  }));
}
/** Stable IDs let the worker retain unchanged features instead of replacing every marker. */
export function placeFeatureDiff(previous:Map<string,PlaceFeature>,next:Map<string,PlaceFeature>):GeoJSONSourceDiff|null{
  const remove=[...previous.keys()].filter(id=>!next.has(id)),add:PlaceFeature[]=[],update:NonNullable<GeoJSONSourceDiff['update']>=[];
  for(const [id,feature]of next){const old=previous.get(id);if(!old){add.push(feature);continue;}
    const moved=old.geometry.coordinates[0]!==feature.geometry.coordinates[0]||old.geometry.coordinates[1]!==feature.geometry.coordinates[1];
    const props=(Object.keys(feature.properties) as (keyof PlaceFeature['properties'])[]).filter(k=>old.properties[k]!==feature.properties[k]).map(key=>({key,value:feature.properties[key]}));
    if(moved||props.length)update.push({id,...(moved?{newGeometry:feature.geometry}:{}),...(props.length?{addOrUpdateProperties:props}:{})});
  }
  return remove.length||add.length||update.length?{remove,add,update}:null;
}
