import * as THREE from 'three';
import * as gl from 'maplibre-gl';
import type {StoryPlace} from './travelPlaces';
import {createG1MapModel} from './g1MapModels';
import {g1MapKind,G1_MODEL_MIN_ZOOM,placeOrigin,selectG1Models,type PlaceOrigin} from './g1MapStyle';

/** G1 models stay on the real coordinate; distant/flat views use matching lightweight sprites. */
export function addLandmarkTowers(map:gl.Map,latest:()=>{places:StoryPlace[];active:boolean;onPlace?:(p:StoryPlace)=>void}){
  const scene=new THREE.Scene(),camera=new THREE.Camera(),ray=new THREE.Raycaster();
  scene.add(new THREE.HemisphereLight(0xfffaec,0x617181,1.8));
  const sun=new THREE.DirectionalLight(0xfff5df,2.0);sun.position.set(-.5,-.8,1.6);scene.add(sun);
  // Instances share immutable mesh buffers across matching origins, kinds and grades.
  const templates = new Map<string, THREE.Group>();
  function instantiate(kind: ReturnType<typeof g1MapKind>, level: number, origin:PlaceOrigin) {
    const key = origin + ':' + kind + ':' + level;
    let template = templates.get(key);
    if (!template) {
      template = createG1MapModel(kind, level, origin);
      templates.set(key, template);
    }
    const instance = template.clone();
    for (const child of instance.children) {
      if (child instanceof THREE.LineSegments) child.raycast = () => {};
    }
    return instance;
  }
  const models=new Map<string,{group:THREE.Group;model:THREE.Group;place:StoryPlace;height:number;signature:string}>();
  let renderer:THREE.WebGLRenderer|undefined,hitTargets:{id:string;point:THREE.Vector2;top:THREE.Vector2}[]=[];let wasEnabled=false,publishedIds='';
  const enabled=()=>latest().active&&map.getZoom()>=G1_MODEL_MIN_ZOOM&&map.getPitch()>=20&&map.getProjection().type==='mercator';
  const dispose=(item:{group:THREE.Group;model:THREE.Group})=>{scene.remove(item.group);};
  function update(){
    wasEnabled=enabled();
    const bounds=map.getBounds(),container=map.getContainer();
    const nearby=enabled()?selectG1Models(latest().places.filter(p=>bounds.contains([p.lng,p.lat])),p=>map.project([p.lng,p.lat]),container.clientWidth,container.clientHeight,new Set(models.keys())):[];
    const ids=new Set(nearby.map(p=>p.id));
    let changed=false;
    for(const [id,item]of models)if(!ids.has(id)){dispose(item);models.delete(id);changed=true;}
    for(const place of nearby){
      const kind=g1MapKind(place),level=place.communityObject?.level||0,origin=placeOrigin(place),signature=origin+':'+kind+':'+level;
      const old=models.get(place.id);if(old?.signature===signature){changed=changed||old.place.lat!==place.lat||old.place.lng!==place.lng;old.place=place;continue;}if(old){dispose(old);models.delete(place.id);}changed=true;
      const group=new THREE.Group(),model=instantiate(kind,Math.max(0,Math.min(5,Math.trunc(level))),origin);model.rotation.x=Math.PI/2;group.add(model);group.userData.placeId=place.id;
      const height=new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3()).z;
      scene.add(group);models.set(place.id,{group,model,place,height,signature});
    }
    if(!enabled())hitTargets=[];
    container.dataset.landmarkPylons='0';container.dataset.landmarkModels=String(models.size);container.dataset.g1ModelKinds=[...new Set([...models.values()].map(m=>m.model.userData.kind))].join(',');
    const idKey=JSON.stringify([...ids].sort());if(idKey!==publishedIds){publishedIds=idKey;container.dispatchEvent(new CustomEvent('g1-models-changed',{detail:{ids:[...ids]}}));}
    if(changed)map.triggerRepaint();
  }
  const layer:gl.CustomLayerInterface={id:'g1-landmark-models',type:'custom',renderingMode:'3d',onAdd(_map,context){
    renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context,antialias:false});renderer.autoClear=false;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;update();
  },render(_context,options){
    if(!renderer||!enabled()||!models.size)return;
    const center=map.getCenter(),anchor=gl.MercatorCoordinate.fromLngLat(center),unit=anchor.meterInMercatorCoordinateUnits();
    const metersPerPixel=40075016.686*Math.cos(center.lat*Math.PI/180)/(512*Math.pow(2,map.getZoom()));
    for(const item of models.values()){
      const p=item.place,merc=gl.MercatorCoordinate.fromLngLat([p.lng,p.lat],map.queryTerrainElevation([p.lng,p.lat])||0);
      item.group.position.set((merc.x-anchor.x)/unit,(merc.y-anchor.y)/unit,merc.z/unit+.3);
      const scale=metersPerPixel*58/item.height/Math.max(.6,Math.sin(map.getPitch()*Math.PI/180));
      item.group.scale.setScalar(merc.meterInMercatorCoordinateUnits()/unit*scale);
      item.group.rotation.z=Math.PI+(item.model.userData.kind==='museum'||item.model.userData.kind==='pavilion'?0:map.getBearing()*Math.PI/180);
    }
    const matrix=new THREE.Matrix4().makeTranslation(anchor.x,anchor.y,0).scale(new THREE.Vector3(unit,unit,unit));
    camera.projectionMatrix.fromArray(options.defaultProjectionData.mainMatrix).multiply(matrix);camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    // Treat the models as map markers. The underlying city buildings keep their
    // color, while these models use depth for their own surfaces and silhouettes.
    renderer.resetState();renderer.clearDepth();renderer.render(scene,camera);
    const project=(v:THREE.Vector3)=>{const n=v.clone().applyMatrix4(camera.projectionMatrix);return new THREE.Vector2((n.x+1)*map.getContainer().clientWidth/2,(1-n.y)*map.getContainer().clientHeight/2);};
    hitTargets=[...models].map(([id,item])=>({id,point:project(item.group.position),top:project(item.group.position.clone().add(new THREE.Vector3(0,0,item.height*item.group.scale.z)))}));
  },onRemove(){for(const item of models.values())dispose(item);models.clear();for(const template of templates.values())template.userData.dispose();templates.clear();renderer?.dispose();map.getContainer().dispatchEvent(new CustomEvent('g1-models-changed',{detail:{ids:[]}}));}};
  map.addLayer(layer,map.getLayer('places-names')?'places-names':undefined);
  const click=(e:gl.MapMouseEvent)=>{
    if(!enabled())return;
    const layers=['places-icons','places-dots','places-label','places-names','photos-point','photos-clusters','cameras-point','cameras-clusters'].filter(id=>map.getLayer(id));
    if(map.queryRenderedFeatures(e.point,{layers}).length)return;
    const pointer=new THREE.Vector2(e.point.x,e.point.y);
    for(const target of hitTargets){const line=target.top.clone().sub(target.point),t=Math.max(0,Math.min(1,pointer.clone().sub(target.point).dot(line)/Math.max(.001,line.lengthSq())));if(pointer.distanceTo(target.point.clone().addScaledVector(line,t))<=24){const p=models.get(target.id)?.place;if(p){latest().onPlace?.(p);return;}}}
    const x=e.point.x/map.getContainer().clientWidth*2-1,y=1-e.point.y/map.getContainer().clientHeight*2;
    const near=new THREE.Vector3(x,y,-1).applyMatrix4(camera.projectionMatrixInverse),far=new THREE.Vector3(x,y,1).applyMatrix4(camera.projectionMatrixInverse);ray.set(near,far.sub(near).normalize());
    for(const hit of ray.intersectObjects(scene.children,true)){let o:THREE.Object3D|null=hit.object;while(o&&!o.userData.placeId)o=o.parent;const p=o&&models.get(o.userData.placeId)?.place;if(p){latest().onPlace?.(p);return;}}
  };
  const modeChanged=()=>{if(wasEnabled!==enabled())update();};
  let terrainSignature='';
  const terrainLoaded=()=>{if(!enabled())return;const bounds=map.getBounds(),signature=latest().places.filter(p=>bounds.contains([p.lng,p.lat])).map(p=>`${p.id}:${Math.round(map.queryTerrainElevation([p.lng,p.lat])||0)}`).join('|');if(signature!==terrainSignature){terrainSignature=signature;update();}};
  map.on('moveend',update);map.on('pitchend',update);map.on('rotateend',update);map.on('zoom',modeChanged);map.on('pitch',modeChanged);map.on('idle',terrainLoaded);map.on('click',click);
  return {update,destroy(){map.off('moveend',update);map.off('pitchend',update);map.off('rotateend',update);map.off('zoom',modeChanged);map.off('pitch',modeChanged);map.off('idle',terrainLoaded);map.off('click',click);if(map.getLayer(layer.id))map.removeLayer(layer.id);}};
}
