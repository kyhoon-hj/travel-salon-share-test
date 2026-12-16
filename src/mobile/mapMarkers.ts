import {addMapGlyph} from './mapGlyphs';
import * as gl from 'maplibre-gl';
import type { Moment, RoadCamera } from './types';
import { mapPoints } from './mapPoints';
type Item = Moment | RoadCamera;
export type MapGroup = { title: string; total: number; items: Item[]; more?: () => Promise<void> };
type Content = { photos: Moment[]; cameras: RoadCamera[]; active: boolean; selectedIds?: string[]; onSelect?: (photo: Moment) => void; onCamera?: (camera: RoadCamera) => void };
type Pin = { marker: gl.Marker; photo: Moment; image: HTMLImageElement; button: HTMLButtonElement };
type ClusterPin = { marker: gl.Marker; image: HTMLImageElement; button: HTMLButtonElement; badge: HTMLSpanElement; feature: gl.MapGeoJSONFeature };
export const remainingPhotoCount = (count: number) => `+${Math.max(0, count - 1).toLocaleString('ko-KR')}`;

/** Two clustered worker sources; DOM thumbnails are limited to 80 visible representatives and single photos. */
export function mapMarkers(map: gl.Map, latest: () => Content, setGroup: (group: MapGroup | null) => void) {
  let ready = false, revision = 0, destroyed = false, pendingSync = true;
  const pins = new Map<string, Pin>(), clusters = new Map<number, ClusterPin>();
  let representativeIds: string[] = [];
  let photos: Moment[] | undefined, cameras: RoadCamera[] | undefined;
  let photoLookup = new Map<string, Moment>(), cameraLookup = new Map<string, RoadCamera>();
  function sync() {
    if (!ready || destroyed || !latest().active) return;
    if (!map.isSourceLoaded('photos')) return;
    const keep = new Set<string>(), keepClusters = new Set<number>();
    for (const feature of map.queryRenderedFeatures({ layers: ['photos-clusters'] })) {
      const id = Number(feature.properties.cluster_id);
      if (keepClusters.has(id) || keepClusters.size >= 80) continue;
      const photo = photoLookup.get(representativeIds[Number(feature.properties.representativeIndex)]);
      if (!photo) continue;
      keepClusters.add(id);let pin = clusters.get(id);
      const coordinates = (feature.geometry as GeoJSON.Point).coordinates as [number, number];
      if (!pin) {
        const button = document.createElement('button');button.className = 'photo-cluster-pin';
        const image = document.createElement('img');image.alt = '';image.decoding = 'async';
        const badge = document.createElement('span');badge.className = 'photo-cluster-count';button.append(image, badge);
        pin = { button, image, badge, feature, marker: new gl.Marker({ element: button, anchor: 'center', offset: [28, 0] }).setLngLat(coordinates).addTo(map) };
        const current = pin;button.addEventListener('click', e => { e.stopPropagation();void activate(current.feature); });clusters.set(id, pin);
      }
      pin.feature = feature;pin.marker.setLngLat(coordinates);
      if (pin.image.getAttribute('src') !== photo.photoUrl) pin.image.src = photo.photoUrl;
      pin.badge.textContent = remainingPhotoCount(feature.properties.point_count);
      pin.button.classList.toggle('shared-pin',!photo.local||!!photo.sharedId);
      pin.button.setAttribute('aria-label', `${photo.title} 외 ${(feature.properties.point_count - 1).toLocaleString('ko-KR')}장, 사진 묶음 보기`);
    }
    for (const [id, pin] of clusters) if (!keepClusters.has(id)) { pin.marker.remove();clusters.delete(id); }
    if (map.getZoom() >= 10) for (const f of map.queryRenderedFeatures({ layers: ['photos-point'] })) {
      const photo = photoLookup.get(f.properties.id);
      if (!photo || keep.has(photo.id) || keep.size + keepClusters.size >= 80) continue;
      keep.add(photo.id);let pin = pins.get(photo.id);
      if (!pin) {
        const button = document.createElement('button');button.className = 'photo-pin';
        const image = document.createElement('img');image.alt = '';image.decoding = 'async';button.appendChild(image);
        pin = { button, image, photo, marker: new gl.Marker({ element: button, anchor: 'bottom' }).setLngLat([photo.lng!, photo.lat!]).addTo(map) };
        const current = pin;button.addEventListener('click', e => { e.stopPropagation();latest().onSelect?.(current.photo); });pins.set(photo.id, pin);
      }
      if (pin.image.getAttribute('src') !== photo.photoUrl) pin.image.src = photo.photoUrl;
      if (pin.photo.lat !== photo.lat || pin.photo.lng !== photo.lng) pin.marker.setLngLat([photo.lng!, photo.lat!]);
      pin.button.setAttribute('aria-label', `${photo.title} 사진 보기`);pin.photo = photo;
      pin.button.classList.toggle('share-selected',!!latest().selectedIds?.includes(photo.id));
      pin.button.classList.toggle('shared-pin',!photo.local||!!photo.sharedId);
    }
    for (const [id, pin] of pins) if (!keep.has(id)) { pin.marker.remove();pins.delete(id); }
  }
  function update() {
    if (!ready || destroyed) return;
    const next = latest();
    if (photos !== next.photos || cameras !== next.cameras) { revision++;setGroup(null); }
    if (photos !== next.photos) {
      pendingSync = true;
      photos = next.photos;photoLookup = new Map(photos.map(p => [p.id, p]));
      const photoColor=photos.length&&photos.every(p=>!p.local||p.sharedId)?'#8663a5':'#416c57';
      map.setPaintProperty('photos-clusters','circle-color',photoColor);map.setPaintProperty('photos-point','circle-color',photoColor);
      const data = mapPoints(photos);
      representativeIds = data.features.map(f => f.properties.id);
      const representativeData = { ...data, features: data.features.map((f, index) => ({ ...f, properties: { ...f.properties, representativeIndex: index } })) };
      (map.getSource('photos') as gl.GeoJSONSource).setData(representativeData);
      pins.forEach(p => p.marker.remove());pins.clear();clusters.forEach(p => p.marker.remove());clusters.clear();
    }
    if (cameras !== next.cameras) {
      cameras = next.cameras;cameraLookup = new Map(cameras.map(p => [p.id, p]));
      const data=mapPoints(cameras);
      (map.getSource('cameras') as gl.GeoJSONSource).setData({...data,features:data.features.map(f=>({...f,properties:{...f.properties,count:cameraLookup.get(f.properties.id)?.count||1,label:cameraLookup.get(f.properties.id)?.overview?`${cameraLookup.get(f.properties.id)!.name}\n${cameraLookup.get(f.properties.id)!.count!.toLocaleString('ko-KR')}`:'',overview:!!cameraLookup.get(f.properties.id)?.overview}}))});
    }
  }
  function load() {
    for (const id of ['cameras', 'photos']) {
      const color = id === 'photos' ? '#18595a' : '#174c80';
      map.addSource(id, { type: 'geojson', data: mapPoints([]), cluster: true, clusterRadius: 52, clusterMaxZoom: 19, maxzoom: 20, ...(id === 'photos' ? { clusterProperties: { representativeIndex: ['min', ['get', 'representativeIndex']] } } : { clusterProperties: { cameraTotal: ['+', ['get','count']] } }) });
      map.addLayer({ id: `${id}-clusters`, type: 'circle', source: id, filter: ['has', 'point_count'], paint: { 'circle-color': color, 'circle-radius': 23, 'circle-translate': id === 'photos' ? [28, 0] : [-28, 0], 'circle-translate-anchor': 'viewport', 'circle-stroke-width': 3, 'circle-stroke-color': '#fff9ec' } });
      map.addLayer({ id: `${id}-counts`, type: 'symbol', source: id, filter: ['has', 'point_count'], layout: { 'text-field': ['concat', id === 'photos' ? '사진\n' : 'CCTV\n', ['to-string', ['get', id === 'photos' ? 'point_count_abbreviated' : 'cameraTotal']]], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-allow-overlap': true }, paint: { 'text-color': '#ffffff', 'text-translate': id === 'photos' ? [28, 0] : [-28, 0], 'text-translate-anchor': 'viewport' } });
      map.addLayer({ id: `${id}-point`, type: 'circle', source: id, filter: ['!', ['has', 'point_count']], paint: { 'circle-color': color, 'circle-radius': id === 'photos' ? 9 : 15, 'circle-stroke-color': '#fff9ec', 'circle-stroke-width': 3 } });
    }
    map.addLayer({ id: 'cameras-icon', type: 'symbol', source: 'cameras', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': addMapGlyph(map,'camera'), 'icon-size':.85, 'icon-allow-overlap':true, 'text-optional':true, 'text-field': ['get','label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-allow-overlap': false, 'text-offset':['case',['get','overview'],['literal',[0,2]],['literal',[0,0]]] }, paint: { 'text-color': '#123457','text-halo-color':'#fff9ec','text-halo-width':2 } });
    ready = true;update();
  }
  async function click(e: gl.MapMouseEvent) {
    if (!ready) return;
    if (map.getLayer('places-dots') && map.queryRenderedFeatures(e.point,{layers:['places-icons','places-dots','places-label','places-names','photos-point','photos-clusters','cameras-point','cameras-clusters']})[0]?.source==='travel-places') return;
    const feature = map.queryRenderedFeatures(e.point, { layers: ['photos-clusters', 'photos-point', 'cameras-clusters', 'cameras-point'] })[0];
    if (!feature) return;
    await activate(feature);
  }
  async function activate(feature: gl.MapGeoJSONFeature) {
    const id = feature.source, props = feature.properties;
    const canOpen = () => id === 'photos' ? !!latest().onSelect : !!latest().onCamera;
    if (!canOpen()) return;
    if (props.cluster) {
      const source = map.getSource(id) as gl.GeoJSONSource, request = revision;
      try {
        const zoom = await source.getClusterExpansionZoom(props.cluster_id);
        if (request !== revision || destroyed || !canOpen()) return;
        if (zoom < 19 && map.getZoom() < 18) map.easeTo({ center: (feature.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.min(zoom + .15, 18), pitch: zoom >= 8 ? 45 : 0, duration: 450 });
        else {
          const items: Item[] = [];let offset = 0, loading = false;
          const more = async () => {
            if (loading || destroyed || request !== revision || !canOpen()) return;loading = true;
            try {
              const leaves = await source.getClusterLeaves(props.cluster_id, 50, offset);
              if (request !== revision || destroyed || !canOpen()) return;
              offset += leaves.length;
              for (const p of leaves) { const item = id === 'photos' ? photoLookup.get(p.properties?.id) : cameraLookup.get(p.properties?.id);if (item) items.push(item); }
              setGroup({ title: id === 'photos' ? '이곳의 사진' : '이곳의 CCTV', total: props.point_count, items: [...items], more: offset < props.point_count && leaves.length ? more : undefined });
            } catch { setGroup(null); } finally { loading = false; }
          };
          await more();
        }
      } catch { /* A refresh can invalidate an old cluster id. */ }
    } else if (id === 'photos') { const p = photoLookup.get(props.id);if (p) latest().onSelect?.(p); }
    else { const c = cameraLookup.get(props.id);if (c) latest().onCamera?.(c); }
  }
  const sourceChanged = (event: gl.MapSourceDataEvent) => { if (event.sourceId === 'photos') pendingSync = true; };
  const rendered = () => { if (ready && pendingSync && latest().active && map.isSourceLoaded('photos')) { pendingSync = false;sync(); } };
  map.on('load', load);map.on('click', click);map.on('moveend', sync);map.on('idle', sync);map.on('sourcedata', sourceChanged);map.on('render', rendered);
  return { update, sync, destroy() { destroyed = true;map.off('load', load);map.off('click', click);map.off('moveend', sync);map.off('idle', sync);map.off('sourcedata', sourceChanged);map.off('render', rendered);pins.forEach(p => p.marker.remove());pins.clear();clusters.forEach(p => p.marker.remove());clusters.clear(); } };
}
