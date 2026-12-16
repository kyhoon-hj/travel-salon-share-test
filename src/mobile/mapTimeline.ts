import * as gl from 'maplibre-gl';
import { routeProgress, timelineLabel, timelinePosition, type TimelineControl, type TimelineData, type TimelineLeg } from './timeline';
import { motionTokens } from './motionTokens';
import { vehicleMarkup } from './timelineVehicle';
import type { SeaRange } from './timelineTransport';
type State = { timeline:TimelineData|null; timelineControl?:{current:TimelineControl};active:boolean };
const empty:GeoJSON.FeatureCollection={type:'FeatureCollection',features:[]};
const color='#146a91',halo='#fffbed';
const route=(legs:TimelineLeg[]):GeoJSON.FeatureCollection=>({type:'FeatureCollection',features:legs.map(l=>({type:'Feature',properties:{to:l.to},geometry:{type:'LineString',coordinates:l.coordinates}}))});
export function mapTimeline(map:gl.Map,latest:()=>State) {
  let ready=false,data:TimelineData|null=null,frame=0,lastPaint=0,lastCursor=-1,lastIndex=-1,lastFollow=0,overview=-1;
  let legs=new Map<number,TimelineLeg>(),traveler:gl.Marker|null=null,arrival:gl.Marker|null=null;
  let seas=new Map<number,SeaRange[]>(),vehicleMode='';
  let vehicleGlyph:HTMLSpanElement|null=null;
  let travelerElement:HTMLDivElement|null=null,arrivalElement:HTMLButtonElement|null=null,arrivalImage:HTMLImageElement|null=null,arrivalDate:HTMLElement|null=null;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),container=map.getContainer();
  function fit(){
    if(!data?.photos.length)return;
    const bounds=new gl.LngLatBounds();let previous=data.photos[0].lng!;
    data.photos.forEach(p=>{const lng=previous+((p.lng!-previous+540)%360)-180;bounds.extend([lng,p.lat!]);previous=lng});
    const panel=container.closest('.map-tab')?.querySelector('.timeline-panel')?.getBoundingClientRect().height||250;
    map.fitBounds(bounds,{padding:{top:100,bottom:Math.min(panel+30,container.clientHeight*.62),left:50,right:65},maxZoom:14,pitch:0,bearing:0,duration:reduced.matches?0:motionTokens.duration.slow});
  }
  function stopFollowing(){
    const control=latest().timelineControl?.current;if(!data||!control)return;
    if(control.follow){control.follow=false;control.onManualMove?.()}
    if(map.isMoving())map.stop();
  }
  function update(){
    if(!ready)return;const next=latest().timeline;if(data===next)return;data=next;lastCursor=-1;lastIndex=-1;lastPaint=0;
    cancelAnimationFrame(frame);frame=0;legs=new Map(data?.legs.map(l=>[l.from,l])||[]);
    seas=new Map();vehicleMode='';
    if(next?.legs.some(l=>l.km>=35))void import('./timelineTransport').then(({seaRanges})=>{
      if(data!==next)return;seas=new Map(next.legs.map(l=>[l.from,seaRanges(l)]));lastCursor=-1;
    }).catch(()=>{ /* Keep car animation if optional coastline data is unavailable. */ });
    (map.getSource('timeline-route') as gl.GeoJSONSource).setData(data?route(data.legs):empty);
    for(const id of ['timeline-current-halo','timeline-current-line'])map.setFilter(id,['==',['get','to'],-1]);
    (map.getSource('timeline-stops') as gl.GeoJSONSource).setData(data?{type:'FeatureCollection',features:data.photos.map((p,index)=>({type:'Feature',properties:{index,order:String(index+1),label:data?.curated?p.title.slice(0,32):timelineLabel(p.takenAt,data!.timeZone),tone:p.category==='맛집'?'#a84b40':'#824b72'},geometry:{type:'Point',coordinates:[p.lng!,p.lat!]}}))}:empty);
    for(const id of ['timeline-complete-halo','timeline-complete'])map.setFilter(id,['<=',['get','to'],0]);
    for(const id of ['timeline-stop-dots','timeline-stop-numbers','timeline-stop-labels','timeline-stop-hit'])map.setFilter(id,['<=',['get','index'],data?.curated?data.photos.length-1:0]);
    map.setPaintProperty('timeline-stop-dots','circle-color',data?.curated?['get','tone']:color);
    map.setPaintProperty('timeline-complete','line-color',data?.curated?'#975236':color);
    if(!data?.photos.length){traveler?.remove();arrival?.remove();traveler=null;arrival=null;overview=-1;return;}
    if(!traveler){
      travelerElement=document.createElement('div');travelerElement.className='timeline-traveler';vehicleGlyph=document.createElement('span');vehicleGlyph.className='timeline-vehicle-glyph';travelerElement.append(vehicleGlyph);travelerElement.setAttribute('aria-label','자동차로 이동하는 애니메이션');
      traveler=new gl.Marker({element:travelerElement,offset:[0,-28],pitchAlignment:'viewport',rotationAlignment:'viewport'}).setLngLat([data.photos[0].lng!,data.photos[0].lat!]).addTo(map);
      arrivalElement=document.createElement('button');arrivalElement.type='button';arrivalElement.className='timeline-arrival';arrivalElement.style.setProperty('--arrival-duration',`${motionTokens.duration.normal}ms`);arrivalElement.style.setProperty('--arrival-easing',motionTokens.easing.bounce);
      const card=document.createElement('span');card.className='timeline-arrival-card';arrivalImage=document.createElement('img');arrivalImage.alt='';arrivalDate=document.createElement('strong');card.append(arrivalImage,arrivalDate);arrivalElement.append(card);
      arrivalElement.addEventListener('click',e=>{e.stopPropagation();latest().timelineControl?.current.onSeek?.(lastIndex)});
      arrival=new gl.Marker({element:arrivalElement,anchor:'bottom',offset:[0,-58],pitchAlignment:'viewport',rotationAlignment:'viewport'}).setLngLat([data.photos[0].lng!,data.photos[0].lat!]).addTo(map);
    }
    overview=latest().timelineControl?.current.overviewRequest||0;fit();frame=requestAnimationFrame(tick);
  }
  const load=()=>{
    map.addSource('timeline-route',{type:'geojson',lineMetrics:true,tolerance:0,data:empty});map.addSource('timeline-stops',{type:'geojson',data:empty});
    const layout:gl.LineLayerSpecification['layout']={'line-cap':'round','line-join':'round'};
    map.addLayer({id:'timeline-background-halo',type:'line',source:'timeline-route',layout,paint:{'line-width':9,'line-color':halo,'line-opacity':.85}});
    map.addLayer({id:'timeline-background',type:'line',source:'timeline-route',layout,paint:{'line-width':3,'line-color':'#607d75','line-opacity':.8,'line-dasharray':[1,3]}});
    for(const [id,width,ink]of [['timeline-complete-halo',14,halo],['timeline-complete',8,color]] as const)map.addLayer({id,type:'line',source:'timeline-route',layout,filter:['<=',['get','to'],0],paint:{'line-width':width,'line-color':ink}});
    for(const [id,width,ink]of [['timeline-current-halo',14,halo],['timeline-current-line',8,color]] as const)map.addLayer({id,type:'line',source:'timeline-route',layout,filter:['==',['get','to'],-1],paint:{'line-width':width,'line-gradient':['step',['line-progress'],ink,0,'rgba(0,0,0,0)']}});
    map.addLayer({id:'timeline-stop-hit',type:'circle',source:'timeline-stops',filter:['<=',['get','index'],0],paint:{'circle-radius':26,'circle-opacity':0}});
    map.addLayer({id:'timeline-stop-dots',type:'circle',source:'timeline-stops',filter:['<=',['get','index'],0],paint:{'circle-radius':['step',['get','index'],17,99,21,999,25],'circle-color':color,'circle-stroke-color':halo,'circle-stroke-width':3}});
    map.addLayer({id:'timeline-stop-numbers',type:'symbol',source:'timeline-stops',filter:['<=',['get','index'],0],layout:{'text-field':['get','order'],'text-font':['Noto Sans Regular'],'text-size':15,'text-allow-overlap':true,'text-ignore-placement':true,'symbol-sort-key':['get','index']},paint:{'text-color':'#ffffff','text-halo-color':color,'text-halo-width':1}});
    map.addLayer({id:'timeline-stop-labels',type:'symbol',source:'timeline-stops',filter:['<=',['get','index'],0],layout:{'text-field':['get','label'],'text-font':['Noto Sans Regular'],'text-size':13,'text-variable-anchor':['bottom','top','left','right'],'text-radial-offset':2,'text-padding':8,'text-allow-overlap':false,'symbol-sort-key':['get','index']},paint:{'text-color':'#174e45','text-halo-color':halo,'text-halo-width':2.5}});
    ready=true;update();
  };
  function tick(now:number){
    frame=requestAnimationFrame(tick);if(!ready||!latest().active||document.hidden||!data?.photos.length)return;
    const control=latest().timelineControl?.current;if(!control)return;
    if(overview!==(control.overviewRequest||0)){overview=control.overviewRequest||0;fit()}
    const cursor=Math.min(data.photos.length-1,Math.max(0,control.cursor)),index=Math.floor(cursor),leg=legs.get(index),amount=routeProgress(cursor-index);
    travelerElement?.classList.toggle('is-traveling',control.playing&&!reduced.matches);
    if(cursor===lastCursor || (control.playing && index===lastIndex && now-lastPaint<1000/30))return;
    const position=timelinePosition(data,index,cursor-index,leg);traveler?.setLngLat(position);
    const plane=(seas.get(index)||[]).some(([a,b])=>amount>=a&&amount<b),mode=plane?'plane':'car';
    if(vehicleGlyph&&mode!==vehicleMode){vehicleGlyph.innerHTML=vehicleMarkup(mode);vehicleMode=mode;travelerElement!.dataset.vehicle=mode;travelerElement!.setAttribute('aria-label',plane?'바다 구간을 비행기로 이동하는 애니메이션':'자동차로 이동하는 애니메이션');container.dataset.timelineVehicle=mode;}
    if(vehicleGlyph&&leg){const a=map.project(leg.coordinates[0]),b=map.project(leg.coordinates[1]);vehicleGlyph.style.transform=plane?`rotate(${Math.atan2(b.x-a.x,-(b.y-a.y))*180/Math.PI}deg)`:`scaleX(${b.x>=a.x?1:-1})`;}
    if(index!==lastIndex){
      lastIndex=index;const photo=data.photos[index];
      for(const id of ['timeline-complete-halo','timeline-complete'])map.setFilter(id,['<=',['get','to'],index]);
      for(const id of ['timeline-stop-dots','timeline-stop-numbers','timeline-stop-labels','timeline-stop-hit'])map.setFilter(id,['<=',['get','index'],data.curated?data.photos.length-1:index]);
      for(const id of ['timeline-current-halo','timeline-current-line'])map.setFilter(id,['==',['get','to'],leg?.to??-1]);
      const label=data.curated?photo.title:timelineLabel(photo.takenAt,data.timeZone);
      arrival?.setLngLat([photo.lng!,photo.lat!]);
      if(arrivalImage){arrivalImage.hidden=!photo.photoUrl;if(photo.photoUrl)arrivalImage.src=photo.photoUrl;else arrivalImage.removeAttribute('src');}
      if(arrivalDate)arrivalDate.textContent=`${index+1} · ${label}`;
      if(arrivalElement){arrivalElement.setAttribute('aria-label',`${label} · ${index+1}번째 ${data.curated?'장소':'사진'}로 이동`);const card=arrivalElement.firstElementChild;card?.classList.remove('just-arrived');requestAnimationFrame(()=>{if(!reduced.matches)card?.classList.add('just-arrived')})}
      container.dataset.timelineReached=String(index+1);clampArrival();
    }
    lastPaint=now;lastCursor=cursor;
    if(leg)for(const [id,ink]of [['timeline-current-halo',halo],['timeline-current-line',data.curated?'#975236':color]])map.setPaintProperty(id,'line-gradient',['step',['line-progress'],ink,amount,'rgba(0,0,0,0)']);
    if(control.follow&&control.playing&&now-lastFollow>motionTokens.duration.normal){lastFollow=now;map.panTo(position,{duration:reduced.matches?0:motionTokens.duration.normal,essential:false});}
  }
  const clampArrival=()=>{if(!arrival||!arrivalElement)return;const point=map.project(arrival.getLngLat()),half=arrivalElement.offsetWidth/2;
    const x=Math.max(half+12,Math.min(container.clientWidth-half-12,point.x))-point.x;
    arrival.setOffset([x,Math.max(-58,arrivalElement.offsetHeight+12-point.y)]);
  };
  map.on('move',clampArrival);
  const click=(e:gl.MapMouseEvent)=>{if(!data||!latest().active)return;const hit=map.queryRenderedFeatures(e.point,{layers:['timeline-stop-hit','timeline-stop-dots','timeline-stop-numbers','timeline-stop-labels']})[0];if(hit)latest().timelineControl?.current.onSeek?.(Number(hit.properties.index));};
  map.on('load',load);map.on('click',click);container.addEventListener('pointerdown',stopFollowing,{passive:true});container.addEventListener('wheel',stopFollowing,{passive:true});container.addEventListener('keydown',stopFollowing);
  return {update,destroy(){cancelAnimationFrame(frame);map.off('move',clampArrival);map.off('load',load);map.off('click',click);container.removeEventListener('pointerdown',stopFollowing);container.removeEventListener('wheel',stopFollowing);container.removeEventListener('keydown',stopFollowing);traveler?.remove();arrival?.remove();}};
}
