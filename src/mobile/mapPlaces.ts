import type * as gl from 'maplibre-gl';
import type {StoryPlace} from './travelPlaces';
import {G1_MAP_KINDS,MAP_MARKER_KINDS,PLACE_ORIGINS,type PlaceOrigin} from './g1MapStyle';
import {g1MapIconSvg} from './g1MapIcons';
import {placeFeatures,placeFeatureDiff,type PlaceFeature} from './mapPlaceData';

const clusterIcon='<svg xmlns="http://www.w3.org/2000/svg" width="96" height="104" viewBox="0 0 96 104"><circle cx="48" cy="58" r="35" fill="#554960" stroke="#fff8eb" stroke-width="5"/><path d="M48 38l18 13-18 13-18-13zM31 62l17 12 17-12" fill="none" stroke="#fff3dc" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function mapPlaces(map:gl.Map,latest:()=>{places:StoryPlace[];onPlace?:(place:StoryPlace)=>void}){
  let ready=false,destroyed=false,revision=0;let modeled=new Set<string>(),modeledKey:string|null=null;
  let features=new Map<string,PlaceFeature>();
  const markModeled=()=>{if(!ready)return;const ids=[...modeled].sort(),key=JSON.stringify(ids);if(key===modeledKey)return;modeledKey=key;map.setFilter('places-icons',['any',['has','point_count'],['!',['in',['get','id'],['literal',ids]]]]);map.setFilter('places-names',['all',['!',['has','point_count']],['in',['get','id'],['literal',ids]]]);};
  const update=()=>{if(!ready||destroyed)return;const next=placeFeatures(latest().places),diff=placeFeatureDiff(features,next);if(!diff)return;features=next;const request=++revision,source=map.getSource('travel-places') as gl.GeoJSONSource;
    void source.updateData(diff).catch(()=>{if(!destroyed&&request===revision)void source.setData({type:'FeatureCollection',features:[...features.values()]}).catch(()=>{map.getContainer().dataset.placeSourceError='true';});});
  };
  const load=async()=>{
    const icons=(Object.keys(PLACE_ORIGINS) as PlaceOrigin[]).flatMap(origin=>(origin==='salon'?MAP_MARKER_KINDS:G1_MAP_KINDS).map(kind=>({origin,kind})));
    const sprites=icons.map(({origin,kind})=>({id:'g1-'+origin+'-'+kind,svg:g1MapIconSvg(kind,origin)}));
    sprites.push({id:'g1-cluster',svg:clusterIcon});
    const images=await Promise.all(sprites.map(({id,svg})=>new Promise<{id:string;image:HTMLImageElement}>((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>resolve({id,image});
      image.onerror=reject;
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    })));
    if(destroyed)return;
    for(const {id,image}of images)map.addImage(id,image,{pixelRatio:1});
    map.addSource('travel-places',{type:'geojson',cluster:true,clusterRadius:58,clusterMaxZoom:12,data:{type:'FeatureCollection',features:[]}});
    const traveler:gl.ExpressionSpecification=['==',['get','origin'],'traveler'];
    const earned:gl.ExpressionSpecification=['!=',['coalesce',['get','stars'],''],''];
    const name:gl.ExpressionSpecification=['case',earned,['concat',['get','name'],'\n',['get','stars']],['get','name']];
    const count:gl.ExpressionSpecification=['concat',['get','point_count_abbreviated'],'곳'];
    const labelPaint:gl.SymbolLayerSpecification['paint']={'text-color':['case',traveler,'#53297d','#463326'],'text-halo-color':'#fffef8','text-halo-width':3};
    map.addLayer({id:'places-dots',type:'circle',source:'travel-places',paint:{'circle-radius':4,'circle-color':['case',traveler,'#6e45a5','#8e6838'],'circle-stroke-color':'#fffdf3','circle-stroke-width':3,'circle-opacity':1}});
    const sprite:gl.ExpressionSpecification=['case',['has','point_count'],'g1-cluster',['concat','g1-',['get','origin'],'-',['get','kind']]];
    map.addLayer({id:'places-icons',type:'symbol',source:'travel-places',layout:{'icon-image':sprite,'icon-size':['interpolate',['linear'],['zoom'],2,.31,10,.43,15,['case',earned,.60,.52]],'icon-anchor':'bottom','icon-offset':[0,4],'icon-pitch-alignment':'viewport','icon-rotation-alignment':'viewport','icon-allow-overlap':false,'icon-padding':5,'symbol-sort-key':['coalesce',['get','priority'],0],'text-field':['step',['zoom'],['case',['has','point_count'],count,['coalesce',['get','stars'],'']],10,['case',['has','point_count'],count,name]],'text-font':['Noto Sans Regular'],'text-size':14,'text-offset':[0,.65],'text-max-width':11,'text-optional':true,'text-padding':5},paint:labelPaint});
    map.addLayer({id:'places-label',type:'symbol',source:'travel-places',layout:{visibility:'none','text-field':''}});
    map.addLayer({id:'places-names',type:'symbol',source:'travel-places',minzoom:10,filter:['!',['has','point_count']],layout:{'text-field':name,'text-font':['Noto Sans Regular'],'text-size':14,'text-offset':[0,.7],'text-max-width':11,'text-padding':8,'symbol-sort-key':['get','priority']},paint:labelPaint});
    ready=true;update();markModeled();map.getContainer().dataset.g1MapIcons=String(G1_MAP_KINDS.length);
  };
  const modelsChanged=(event:Event)=>{modeled=new Set((event as CustomEvent<{ids:string[]}>).detail.ids);markModeled();};
  const click=async(e:gl.MapMouseEvent)=>{
    if(!ready||destroyed||!latest().onPlace)return;
    const f=map.queryRenderedFeatures(e.point,{layers:['places-icons','places-dots','places-label','places-names','photos-point','photos-clusters','cameras-point','cameras-clusters']})[0];
    if(!f||f.source!=='travel-places')return;
    if(f.properties.cluster){const at=revision;try{const zoom=await(map.getSource('travel-places') as gl.GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id);if(!destroyed&&revision===at&&latest().onPlace)map.easeTo({center:(f.geometry as GeoJSON.Point).coordinates as [number,number],zoom:Math.min(16,zoom+.2),duration:450});}catch{/* Source refreshed while opening the group. */}}
    else {const p=latest().places.find(p=>p.id===f.properties.id);if(p)latest().onPlace?.(p);}
  };
  const loadImages=()=>void load().catch(()=>{if(!destroyed)map.getContainer().dataset.placeSourceError='true';});
  map.on('load',loadImages);map.on('click',click);map.getContainer().addEventListener('g1-models-changed',modelsChanged);
  return {update,destroy(){destroyed=true;map.off('load',loadImages);map.off('click',click);map.getContainer().removeEventListener('g1-models-changed',modelsChanged);}};
}
