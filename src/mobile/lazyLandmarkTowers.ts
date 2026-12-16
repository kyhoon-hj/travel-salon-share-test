import type * as gl from 'maplibre-gl';
import type { StoryPlace } from './travelPlaces';
import {G1_MODEL_MIN_ZOOM} from './g1MapStyle';
type Props={places:StoryPlace[];active:boolean;onPlace?:(p:StoryPlace)=>void};
export function lazyLandmarkTowers(map:gl.Map,latest:()=>Props){
  let disposed=false,loading=false,layer:ReturnType<typeof import('./landmarkTowers').addLandmarkTowers>|undefined;
  const update=()=>{
    if(disposed)return;if(layer){layer.update();return;}
    if(loading||!latest().active||!latest().places.length||map.getZoom()<G1_MODEL_MIN_ZOOM||map.getPitch()<20||!map.isStyleLoaded())return;
    loading=true;import('./landmarkTowers').then(module=>{if(!disposed)layer=module.addLandmarkTowers(map,latest)}).catch(()=>{loading=false;if(!disposed)map.getContainer().dataset.landmarkError='true'});
  };
  const idle=()=>{if(!layer)update()};
  map.on('load',update);map.on('moveend',update);map.on('idle',idle);
  return {update,destroy(){disposed=true;map.off('load',update);map.off('moveend',update);map.off('idle',idle);layer?.destroy()}};
}
