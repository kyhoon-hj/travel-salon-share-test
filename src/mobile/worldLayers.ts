import {addMapGlyph} from './mapGlyphs';
import type { Map, GeoJSONSource } from 'maplibre-gl';
import type { FeatureCollection, Feature, Polygon } from 'geojson';
import { SEA_CORRIDORS, nightGeoJSON, type Position, type WeatherGrid, type WorldItem } from './worldData';

const prefix='travel-world-';
export const pointLayer=prefix+'points';
export const empty:FeatureCollection={type:'FeatureCollection',features:[]};
export function createWorldLayers(map:Map){
  const sources=['points','route','stops','night','corridors','weather'];
  for(const name of sources)map.addSource(prefix+name,{type:'geojson',data:empty,...(name==='points'?{cluster:true,clusterMaxZoom:8,clusterRadius:36}:{})});
  map.addLayer({id:prefix+'night-fill',type:'fill',source:prefix+'night',paint:{'fill-color':'#101936','fill-opacity':.4}});
  map.addLayer({id:prefix+'weather-fill',type:'fill',source:prefix+'weather',paint:{'fill-color':['get','color'],'fill-opacity':['get','opacity']}});
  map.addLayer({id:prefix+'corridors-casing',type:'line',source:prefix+'corridors',paint:{'line-color':'#234660','line-width':5,'line-opacity':.85}});
  map.addLayer({id:prefix+'corridors-line',type:'line',source:prefix+'corridors',paint:{'line-color':'#a7edff','line-width':3,'line-dasharray':[2,2],'line-opacity':.85}});
  map.addLayer({id:prefix+'route-outline',type:'line',source:prefix+'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#fffdf4','line-width':10}});
  map.addLayer({id:prefix+'route-line',type:'line',source:prefix+'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#1763ae','line-width':6}});
  map.addLayer({id:prefix+'clusters',type:'circle',source:prefix+'points',filter:['has','point_count'],paint:{'circle-radius':22,'circle-color':'#476b72','circle-stroke-color':'#fffdf4','circle-stroke-width':3}});
  map.addLayer({id:prefix+'cluster-count',type:'symbol',source:prefix+'points',filter:['has','point_count'],layout:{'text-field':['get','point_count_abbreviated'],'text-font':['Noto Sans Regular'],'text-size':14,'text-allow-overlap':true},paint:{'text-color':'white'}});
  map.addLayer({id:pointLayer,type:'circle',source:prefix+'points',filter:['!',['has','point_count']],paint:{'circle-radius':14,'circle-color':['match',['get','kind'],'ship','#145f91','bus','#16705f','bus-stop','#176282','train','#714fa0','station','#55589d','earthquake','#915016','fire','#bb4033','#495b84'],'circle-stroke-color':'#fffdf4','circle-stroke-width':3}});
  map.addLayer({id:prefix+'point-labels',type:'symbol',source:prefix+'points',filter:['!',['has','point_count']],layout:{'icon-image':['match',['get','kind'],
    'ship',addMapGlyph(map,'ship'),['bus','bus-stop'],addMapGlyph(map,'bus'),'train',addMapGlyph(map,'train'),'station',addMapGlyph(map,'train'),
    'earthquake',addMapGlyph(map,'earthquake'),'fire',addMapGlyph(map,'fire'),addMapGlyph(map,'alert')],
    'icon-size':.84,'icon-allow-overlap':true}});
  map.addLayer({id:prefix+'stop-circles',type:'circle',source:prefix+'stops',paint:{'circle-radius':17,'circle-color':'#154f80','circle-stroke-color':'white','circle-stroke-width':3}});
  map.addLayer({id:prefix+'stop-numbers',type:'symbol',source:prefix+'stops',layout:{'text-field':['get','label'],'text-size':14,'text-font':['Noto Sans Regular'],'text-allow-overlap':true},paint:{'text-color':'white'}});
  function set(name:string,data:FeatureCollection){(map.getSource(prefix+name) as GeoJSONSource|undefined)?.setData(data);}
  return{
    items(items:WorldItem[]){set('points',{type:'FeatureCollection',features:items.map(p=>({type:'Feature',geometry:{type:'Point',coordinates:[p.lng,p.lat]},properties:{id:p.id,kind:p.kind}}))});},
    route(coordinates:Position[]){set('route',coordinates.length>1?{type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates}}]}:empty);},
    stops(points:(Position|null)[]){set('stops',{type:'FeatureCollection',features:points.flatMap((p,i)=>p?[{type:'Feature',properties:{label:i===0?'출':i===points.length-1?'도':String(i)},geometry:{type:'Point',coordinates:p}} as Feature]:[])});},
    night(time:number|null){set('night',time===null?empty:nightGeoJSON(time));},
    corridors(enabled:boolean){set('corridors',enabled?{type:'FeatureCollection',features:SEA_CORRIDORS.map(p=>({type:'Feature',properties:{name:p.name},geometry:{type:'LineString',coordinates:p.coordinates}}))}:empty);},
    weather(grid:WeatherGrid|null,index:number,kind:'rain'|'cloud'|null){
      if(!grid||!kind){set('weather',empty);return;}
      const dx=(grid.bounds[2]-grid.bounds[0])/4,dy=(grid.bounds[3]-grid.bounds[1])/4;
      set('weather',{type:'FeatureCollection',features:grid.cells.flatMap(c=>{
        const value=(kind==='rain'?c.rain:c.cloud)[index];
        if(value==null)return [];
        const west=Math.max(grid.bounds[0],c.lng-dx),east=Math.min(grid.bounds[2],c.lng+dx);
        const south=Math.max(grid.bounds[1],c.lat-dy),north=Math.min(grid.bounds[3],c.lat+dy);
        const opacity=kind==='rain'?Math.min(.6,value/5):grid.cloudUnit==='sky'?value===4?.52:value===3?.26:0:value/100*.45;
        return [{type:'Feature',properties:{color:kind==='rain'?'#3c9dec':'#f5fbff',opacity},geometry:{type:'Polygon',coordinates:[[[west,south],[east,south],[east,north],[west,north],[west,south]]]}} as Feature<Polygon>];
      })});
    },
    clouds(time:string|null){
      if(map.getLayer(prefix+'clouds'))map.removeLayer(prefix+'clouds');
      if(map.getSource(prefix+'clouds'))map.removeSource(prefix+'clouds');
      if(!time)return;
      const url='https://nowcoast.noaa.gov/geoserver/satellite/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=global_longwave_imagery_mosaic&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}&TIME='+encodeURIComponent(time);
      map.addSource(prefix+'clouds',{type:'raster',tiles:[url],tileSize:256,maxzoom:6,bounds:[-180,-72.7,180,72.7],attribution:'Clouds © NOAA/NESDIS GMGSI'});
      map.addLayer({id:prefix+'clouds',type:'raster',source:prefix+'clouds',paint:{'raster-opacity':.52,'raster-fade-duration':250}},prefix+'night-fill');
    },
    destroy(){const style=map.getStyle();if(!style)return;for(const l of [...style.layers].reverse())if(l.id.startsWith(prefix))map.removeLayer(l.id);for(const id of Object.keys(style.sources))if(id.startsWith(prefix))map.removeSource(id);},
  };
}

export function windCanvas(map:Map,grid:WeatherGrid,index:number){
  const canvas=document.createElement('canvas');canvas.className='world-wind-canvas';canvas.setAttribute('aria-hidden','true');map.getContainer().append(canvas);
  const ctx=canvas.getContext('2d');if(!ctx){canvas.remove();return()=>{};}
  const particles=Array.from({length:90},()=>({x:Math.random(),y:Math.random(),life:Math.random()*60}));
  let frame=0,last=0,width=0,height=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function tick(t:number){
    frame=requestAnimationFrame(tick);if(t-last<(reduced.matches?500:40))return;last=t;
    if(document.hidden||map.isMoving()){ctx!.clearRect(0,0,width,height);return;}
    const box=map.getContainer();if(width!==box.clientWidth||height!==box.clientHeight){width=box.clientWidth;height=box.clientHeight;canvas.width=width;canvas.height=height;}
    ctx!.globalCompositeOperation='destination-out';ctx!.fillStyle='rgba(0,0,0,.15)';ctx!.fillRect(0,0,width,height);ctx!.globalCompositeOperation='source-over';ctx!.lineWidth=1.8;ctx!.strokeStyle='#f7ffe8';
    for(const p of particles){if(p.life--<=0||p.x<0||p.x>1||p.y<0||p.y>1){p.x=Math.random();p.y=Math.random();p.life=35+Math.random()*40;}
      const loc=map.unproject([p.x*width,p.y*height]);if(loc.lng<grid.bounds[0]||loc.lng>grid.bounds[2]||loc.lat<grid.bounds[1]||loc.lat>grid.bounds[3]){p.life=0;continue;}
      let cell=grid.cells[0],distance=Infinity;for(const c of grid.cells){const d=(c.lng-loc.lng)**2+(c.lat-loc.lat)**2;if(d<distance){distance=d;cell=c;}}
      const direction=cell.direction[index],speed=cell.wind[index];if(direction==null||speed==null||speed<.1)continue;
      // Weather direction is where wind comes FROM. Particles show its opposite direction.
      const angle=(direction+180)*Math.PI/180,origin=map.project(loc),next=map.project([loc.lng+Math.sin(angle)*.02/Math.max(.2,Math.cos(loc.lat*Math.PI/180)),loc.lat+Math.cos(angle)*.02]);
      const length=Math.hypot(next.x-origin.x,next.y-origin.y);if(!length)continue;
      const dx=(next.x-origin.x)/length*Math.min(5,1+speed*.3),dy=(next.y-origin.y)/length*Math.min(5,1+speed*.3);
      ctx!.beginPath();ctx!.moveTo(p.x*width,p.y*height);ctx!.lineTo(p.x*width+dx*(reduced.matches?4:1),p.y*height+dy*(reduced.matches?4:1));ctx!.stroke();if(!reduced.matches){p.x+=dx/width;p.y+=dy/height;}
    }
  }
  frame=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(frame);canvas.remove();};
}
