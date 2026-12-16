import type {CourseDirections,WorldConfig,WorldKind} from './worldData';
import { lazy, Suspense, memo, useEffect, useRef, useState, type ReactNode } from 'react';
import {Layers,LocateFixed,Globe,CloudSun,Flag,X} from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Coord, Moment, RoadCamera } from './types';
import { validCoord } from './types';
import { mapMarkers, type MapGroup } from './mapMarkers';
import { koreanLabelLayers, mapLabelName } from './koreanLabels';
import {mapControlCopy,type TravelLanguage} from './travelPreferences';
import { mapPlaces } from './mapPlaces';
import type { StoryPlace } from './travelPlaces';
import type { MapBounds } from './tourismTypes';
import { mapTimeline } from './mapTimeline';
import type { TimelineData, TimelineControl } from './timeline';
import { lazyLandmarkTowers } from './lazyLandmarkTowers';
import {MAP_MARKER_KINDS,MAP_MARKER_LABELS,PLACE_ORIGINS} from './g1MapStyle';
import {g1MapIconSvg} from './g1MapIcons';
import type {MapNote} from './mapNotes';
import {mapRegistrationCopy} from './mapRegistrationCopy';
maplibregl.setWorkerUrl(maplibreWorkerUrl);
maplibregl.setWorkerCount(2);

const AircraftPanel=lazy(()=>import('./AircraftPanel'));
const WorldTools=lazy(()=>import('./WorldTools'));
const EMPTY_PHOTOS: Moment[] = [];
const EMPTY_CAMERAS: RoadCamera[] = [];
const EMPTY_PLACES: StoryPlace[] = [];
const EMPTY_IDS: string[] = [];
type Props = {
  photos?: Moment[]; cameras?: RoadCamera[]; onCamera?: (camera: RoadCamera) => void; center: Coord; selected?: Moment | null; focusKey?: number;
  onSelect?: (photo: Moment) => void; onPick?: (coord: Coord) => void; draft?: Coord | null;
  active?: boolean; compact?: boolean;
  places?: StoryPlace[]; onPlace?: (place:StoryPlace)=>void; selectedIds?: string[]; cameraScope?: string;
  mapTool?: WorldKind|'tools'|'aircraft'|null;
  onMapToolChange?: (tool: WorldKind|'tools'|'aircraft')=>void;
  onMapToolClose?: ()=>void;
  routeDestination?: StoryPlace;
  courseDirections?: CourseDirections;
  worldConfig?: WorldConfig | null;
  cardTarget?: StoryPlace; onMapNavigate?: () => void;
  onViewport?:(bounds:MapBounds)=>void; placeView?:{bounds:MapBounds;key:number}|null;
  timeline?:TimelineData|null;timelineControl?:{current:TimelineControl};
  mapActions?:ReactNode;onViewCenter?:(coord:Coord)=>void;
  flagPosition?: Coord | null; onFlagToggle?: () => void;
  notes?: MapNote[]; onNote?: (note: MapNote) => void;
  language?: TravelLanguage;
};

function TravelMap({ photos = EMPTY_PHOTOS, cameras = EMPTY_CAMERAS, onCamera, center, selected, focusKey = 0, onSelect, onPick, draft, active = true, compact = false, places = EMPTY_PLACES, onPlace, selectedIds = EMPTY_IDS, cameraScope = '', timeline = null, timelineControl,mapTool,onMapToolChange,onMapToolClose,routeDestination,courseDirections,worldConfig=null,onViewport,placeView,mapActions,onViewCenter,cardTarget,onMapNavigate,flagPosition,onFlagToggle,notes,onNote,language='ko' }: Props) {
  const controlLabels = mapControlCopy[language];
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const latest = useRef({ photos, cameras, onCamera, onSelect, onPick, active, selectedIds, places, onPlace, timeline, timelineControl });
  latest.current = { photos, cameras, onCamera, onSelect, onPick, active, selectedIds, places, onPlace, timeline, timelineControl };
  const placeMarkers = useRef<ReturnType<typeof mapPlaces> | null>(null);
  const timelineLayer = useRef<ReturnType<typeof mapTimeline> | null>(null);
  const towers = useRef<ReturnType<typeof lazyLandmarkTowers>|null>(null);
  const lastCameraScope = useRef('');
  const viewportCallback=useRef(onViewport);viewportCallback.current=onViewport;
  const centerCallback=useRef(onViewCenter);centerCallback.current=onViewCenter;
  const navigationCallback = useRef(onMapNavigate);
  navigationCallback.current = onMapNavigate;
  const lastPlaceView=useRef(0);
  const markers = useRef<ReturnType<typeof mapMarkers> | null>(null);
  const draftPin = useRef<maplibregl.Marker | null>(null);
  const flagPin = useRef<maplibregl.Marker | null>(null);
  const locationPin = useRef<maplibregl.Marker | null>(null);
  const locationRequest = useRef(0);
  const syncPins = useRef<() => void>(() => {});
  const lastCenter = useRef(`${center.lat},${center.lng}`);
  const focus = selected && validCoord(selected.lat, selected.lng) ? `${selected.id}:${selected.lat},${selected.lng}:${focusKey}` : '';
  const lastFocus = useRef(focus);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const [tilted, setTilted] = useState(true);
  const [world, setWorld] = useState(!compact && !focus);
  const [group, setGroup] = useState<MapGroup | null>(null);
  const [viewOptions,setViewOptions]=useState(false);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const showAircraft=mapTool==='aircraft';
  const canLocate = active && !compact && !timeline && !onPick && !showAircraft;
  const controls=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!viewOptions || !active)return;
    const outside=(event:PointerEvent)=>{if(!controls.current?.contains(event.target as Node))setViewOptions(false)};
    const closeMenu = (event: Event) => {
      event.preventDefault();
      setViewOptions(false);
      controls.current?.querySelector<HTMLButtonElement>('.map-tool-toggle')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('oneworld-map-menu-back', closeMenu);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('oneworld-map-menu-back', closeMenu);
    };
  }, [viewOptions, active]);
  useEffect(() => {
    if (!showAircraft || !active || viewOptions) return;
    const back = (event: Event) => { event.preventDefault();onMapToolClose?.(); };
    window.addEventListener('oneworld-map-menu-back',back);
    return () => window.removeEventListener('oneworld-map-menu-back',back);
  },[showAircraft,active,viewOptions,onMapToolClose]);
  const tilt = useRef(true), syncTerrain = useRef<() => void>(() => {});
  const worldZoom = () => Math.max(-.5, Math.min(2.3, Math.log2(Math.min((container.current?.clientWidth || 390) * .75, (container.current?.clientHeight || 650) * .68) / 160)));

  useEffect(() => {
    if (!container.current) return;
    const hasFocus = selected && validCoord(selected.lat, selected.lng);
    const initial = hasFocus ? { lat: selected.lat!, lng: selected.lng! } : center;
    const instance = new maplibregl.Map({
      container: container.current, center: compact || hasFocus ? [initial.lng, initial.lat] : [127, 22], zoom: compact || hasFocus ? 15.2 : worldZoom(),
      pitch: compact || hasFocus ? 60 : 0, bearing: compact || hasFocus ? -18 : 0, minZoom: -.5, maxZoom: 20, maxPitch: 70,
      // Bound GPU pixels and retained tiles on high-density mobile screens.
      pixelRatio: Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 1.5),
      canvasContextAttributes:{antialias:true},
      maxTileCacheSize: compact ? 48 : 96, fadeDuration: 0, trackResize: false,
      cancelPendingTileRequestsWhileZooming: true,
      localIdeographFontFamily: "'Noto Sans KR', 'Malgun Gothic', sans-serif",
      locale: { 'Map.Title': '여행 지도', 'NavigationControl.ZoomIn': '지도 확대', 'NavigationControl.ZoomOut': '지도 축소', 'NavigationControl.ResetBearing': '북쪽으로 보기', 'AttributionControl.ToggleAttribution': '지도 출처 보기' },
      style: { version: 8, projection: { type: 'globe' }, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: {
        elevation: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, encoding: 'terrarium', maxzoom: 15, attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>' },
        buildings: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © OpenMapTiles © OpenStreetMap' },
      }, layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#eae9dd' } },
        { id: 'landcover', type: 'fill', source: 'buildings', 'source-layer': 'landcover', paint: {
          'fill-color': ['match', ['get', 'class'], 'wood', '#c9dcb4', 'grass', '#dbe5bf', 'ice', '#f5fafb', '#e4e8d2'],
        } },
        { id: 'parks', type: 'fill', source: 'buildings', 'source-layer': 'park', minzoom: 8, paint: { 'fill-color': '#c7dcb0', 'fill-opacity': .7 } },
        { id: 'water', type: 'fill', source: 'buildings', 'source-layer': 'water', paint: { 'fill-color': '#a4d0df' } },
        { id: 'rivers', type: 'line', source: 'buildings', 'source-layer': 'waterway', minzoom: 8, paint: { 'line-color': '#9bcad9', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .6, 15, 3] } },
        { id: 'borders', type: 'line', source: 'buildings', 'source-layer': 'boundary', filter: ['<=', ['get', 'admin_level'], 4], paint: { 'line-color': '#aaa49a', 'line-opacity': .7, 'line-dasharray': [3, 2] } },
        { id: 'roads-major', type: 'line', source: 'buildings', 'source-layer': 'transportation', minzoom: 5,
          filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
          layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: {
            'line-color': ['match', ['get', 'class'], 'motorway', '#e7b579', 'trunk', '#eaca8d', '#fff7e4'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, .4, 11, 2.2, 16, 5],
          },
        },
        { id: 'roads-local', type: 'line', source: 'buildings', 'source-layer': 'transportation', minzoom: 11,
          filter: ['in', ['get', 'class'], ['literal', ['tertiary', 'minor', 'service', 'residential', 'path']]],
          layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#fffdf8', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, .45, 16, 3] } },
        { id: 'buildings-3d', type: 'fill-extrusion', source: 'buildings', 'source-layer': 'building', minzoom: 14, filter: ['!=', ['get', 'hide_3d'], true], paint: {
          'fill-extrusion-color': ['coalesce', ['get', 'colour'], '#dbd9c9'],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 12],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': .86, 'fill-extrusion-vertical-gradient': true,
        } },
        ...koreanLabelLayers,
      ], light: { anchor: 'viewport', color: '#fff7e4', intensity: .5 } },
      attributionControl: { compact: true },
    });
    map.current = instance;
    instance.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), 'bottom-right');
    instance.on('click', e => latest.current.onPick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    instance.on('error', () => setError(true));
    let terrain = false, closeProjection = false;
    syncTerrain.current = () => {
      const close = instance.getZoom() >= 8; setWorld(!close);
      // Globe is for the world view. Terrain needs the local Mercator projection.
      if (close !== closeProjection) {
        if (!close && terrain) { instance.setTerrain(null); terrain = false; }
        instance.setProjection({ type: close ? 'mercator' : 'globe' }); closeProjection = close;
      }
      const next = close && tilt.current && !latest.current.timeline;
      if (next !== terrain) { instance.setTerrain(next ? { source: 'elevation', exaggeration: 1.25 } : null); terrain = next; }
    };
    const reportViewport=()=>{
      const c=instance.getCenter();centerCallback.current?.({lat:c.lat,lng:c.wrap().lng});
      const b=instance.getBounds(),width=b.getEast()-b.getWest(),wrap=(n:number)=>((n+180)%360+360)%360-180;
      viewportCallback.current?.([width>=360?-180:wrap(b.getWest()),Math.max(-90,b.getSouth()),width>=360?180:wrap(b.getEast()),Math.min(90,b.getNorth())]);
    };
    instance.on('movestart', event => {
      if (!('placeCard' in event)) navigationCallback.current?.();
    });
    instance.on('moveend',reportViewport);
    instance.on('load', () => { syncTerrain.current(); setReady(true);reportViewport(); });
    instance.on('zoom', () => { if (instance.isStyleLoaded()) syncTerrain.current(); });
    instance.on('zoomend', () => syncTerrain.current());
    instance.on('idle', () => setError(false));

    markers.current = mapMarkers(instance, () => latest.current, setGroup);
    placeMarkers.current = mapPlaces(instance, () => latest.current);
    timelineLayer.current = mapTimeline(instance,()=>latest.current);
    towers.current=lazyLandmarkTowers(instance,()=>latest.current);
    syncPins.current = () => markers.current?.sync();
    const resize = new ResizeObserver(() => {
      if (latest.current.active && container.current?.clientWidth && container.current?.clientHeight) instance.resize();
    });
    resize.observe(container.current);
    const visibility = () => { if (document.hidden || !latest.current.active) instance.stop(); else instance.resize(); };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      resize.disconnect(); document.removeEventListener('visibilitychange', visibility);
      markers.current?.destroy(); markers.current = null; syncTerrain.current = () => {};
      placeMarkers.current?.destroy();placeMarkers.current=null;
      timelineLayer.current?.destroy();timelineLayer.current=null;
      towers.current?.destroy();towers.current=null;
      draftPin.current?.remove(); draftPin.current = null; syncPins.current = () => {};
      flagPin.current?.remove(); flagPin.current = null;
      locationRequest.current += 1;
      locationPin.current?.remove(); locationPin.current = null;
      instance.remove(); map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current; if (!instance) return;
    if (!active) { instance.stop(); return; }
    const frame = requestAnimationFrame(() => { instance.resize(); syncPins.current(); });
    return () => cancelAnimationFrame(frame);
  }, [active]);

  useEffect(()=>{
    const instance=map.current;
    if(!instance||!ready) return;
    const text=mapLabelName(language);
    for(const layer of koreanLabelLayers) instance.setLayoutProperty(layer.id,'text-field',text);
  },[language,ready]);

  useEffect(() => {
    const instance = map.current; if (!instance || !active) return;
    const nextCenter = `${center.lat},${center.lng}`;
    if (focus && focus !== lastFocus.current && selected) {
      instance.jumpTo({ center: [selected.lng!, selected.lat!], zoom: 15.2, pitch: tilt.current ? 60 : 0 });
      lastCenter.current = nextCenter;
    } else if (nextCenter !== lastCenter.current) {
      instance.jumpTo({ center: [center.lng, center.lat], zoom: 12.5, pitch: tilt.current ? 45 : 0 });
      lastCenter.current = nextCenter;
    }
    lastFocus.current = focus;
  }, [active, center.lat, center.lng, focus]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || !cardTarget || !validCoord(cardTarget.lat, cardTarget.lng)) return;
    instance.easeTo({
      center: [cardTarget.lng, cardTarget.lat],
      zoom: Math.max(instance.getZoom(), 14),
      duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500,
    }, {placeCard: true});
  }, [cardTarget, ready]);

  useEffect(() => { markers.current?.update(); }, [photos, cameras, ready]);
  useEffect(() => { markers.current?.sync(); }, [selectedIds]);
  useEffect(() => { placeMarkers.current?.update(); }, [places,ready]);
  useEffect(() => {
    const instance=map.current;if(!instance||!ready)return;
    syncTerrain.current();instance.setLayoutProperty('buildings-3d','visibility',timeline?'none':tilt.current?'visible':'none');
    timelineLayer.current?.update();
  }, [timeline,ready]);
  useEffect(() => { towers.current?.update(); }, [places,ready,active]);
  useEffect(()=>{
    const instance=map.current;if(!instance||!ready||!active||!placeView||lastPlaceView.current===placeView.key)return;
    lastPlaceView.current=placeView.key;
    const [west,south,east,north]=placeView.bounds;
    instance.fitBounds([[west,south],[east,north]],{padding:{top:Math.min(230,instance.getContainer().clientHeight*.28),bottom:120,left:35,right:45},maxZoom:14.8,duration:550,pitch:0,bearing:0});
  },[placeView,ready,active]);
  useEffect(() => {
    const instance=map.current;if(!instance||!ready||!active||cameraScope===lastCameraScope.current||!cameras.length)return;
    lastCameraScope.current=cameraScope;
    if(!cameraScope){instance.easeTo({center:[127,22],zoom:worldZoom(),pitch:0,duration:500});return;}
    const bounds=new maplibregl.LngLatBounds();cameras.forEach(c=>bounds.extend([c.lng,c.lat]));
    instance.fitBounds(bounds,{padding:{top:230,bottom:150,left:40,right:50},maxZoom:11,duration:500,pitch:0});
  },[cameraScope,cameras,ready,active]);
  useEffect(() => {
    const instance = map.current; if (!instance || !active) return;
    if (!draft || !validCoord(draft.lat, draft.lng)) { draftPin.current?.remove(); draftPin.current = null; return; }
    if (!draftPin.current) draftPin.current = new maplibregl.Marker({ color: '#dd5924' }).setLngLat([draft.lng, draft.lat]).addTo(instance);
    else draftPin.current.setLngLat([draft.lng, draft.lat]);
  }, [active, draft?.lat, draft?.lng]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    if (!flagPosition) {
      flagPin.current?.remove();
      flagPin.current = null;
      return;
    }
    const coords: [number, number] = [flagPosition.lng, flagPosition.lat];
    if (flagPin.current) {
      flagPin.current.getElement().setAttribute('aria-label', mapRegistrationCopy[language].pin);
      flagPin.current.setLngLat(coords);
      return;
    }
    const flag = document.createElement('div');
    flag.className = 'map-flag-pin is-draft';
    flag.textContent = '⚑';
    flag.tabIndex = 0;
    flag.setAttribute('role', 'img');
    flag.setAttribute('aria-label', mapRegistrationCopy[language].pin);
    const marker = new maplibregl.Marker({element: flag, anchor: 'bottom', draggable: true}).setLngLat(coords).addTo(instance);
    const pick = ({lng,lat}: maplibregl.LngLat) => latest.current.onPick?.({lng,lat});
    marker.on('dragend', () => pick(marker.getLngLat().wrap()));
    flag.addEventListener('keydown', event => {
      const steps: Record<string, [number, number]> = {ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12]};
      const step = steps[event.key];
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      const point = instance.project(marker.getLngLat());
      const moved = instance.unproject([point.x + step[0], point.y + step[1]]);
      pick(moved.wrap());
    });
    flagPin.current = marker;
  }, [ready, flagPosition, language]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || !notes?.length || flagPosition) return;
    const pins = notes.map(note => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `map-flag-pin is-${note.kind}`;
      if (note.registeredPlaceKind) button.dataset.placeKind = note.registeredPlaceKind;
      button.textContent = note.registeredPlaceKind ? {sight:'★',food:'🍴',event:'✦',festival:'♪',other:'•'}[note.registeredPlaceKind] : note.kind === 'story' ? '▤' : '⚑';
      button.setAttribute('aria-label', note.title);
      button.title = note.title;
      button.onclick = event => {event.stopPropagation(); onNote?.(note);};
      return new maplibregl.Marker({element: button, anchor: 'bottom'}).setLngLat([note.lng, note.lat]).addTo(instance);
    });
    return () => pins.forEach(pin => pin.remove());
  }, [ready, notes, onNote, flagPosition]);

  useEffect(() => {
    if (canLocate) return;
    locationRequest.current += 1;
    setLocating(false);
    setLocationMessage('');
    locationPin.current?.remove();
    locationPin.current = null;
  }, [canLocate]);

  const locateUser = () => {
    const instance = map.current;
    if (!instance || !ready || !canLocate || locating) return;
    if (!navigator.geolocation) {
      setLocationMessage('이 환경에서는 현재 위치를 사용할 수 없어요.');
      return;
    }

    const request = ++locationRequest.current;
    const isCurrent = () => request === locationRequest.current && instance === map.current;
    const unavailable = '현재 위치를 찾지 못했어요. 기기의 위치 설정을 확인해 주세요.';
    setLocating(true);
    setLocationMessage('현재 위치를 찾고 있어요…');
    navigator.geolocation.getCurrentPosition(({coords: {latitude, longitude}}) => {
      if (!isCurrent()) return;
      setLocating(false);
      if (!validCoord(latitude, longitude)) {
        setLocationMessage(unavailable);
        return;
      }

      const position: [number, number] = [longitude, latitude];
      if (locationPin.current) locationPin.current.setLngLat(position);
      else {
        const dot = document.createElement('div');
        dot.className = 'map-current-location';
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', '내 위치');
        locationPin.current = new maplibregl.Marker({element: dot}).setLngLat(position).addTo(instance);
      }
      setLocationMessage('');
      instance.easeTo({center: position, zoom: Math.max(instance.getZoom(), 15), pitch: tilt.current ? 55 : 0, duration: 650});
    }, error => {
      if (!isCurrent()) return;
      setLocating(false);
      if (error.code === 1) setLocationMessage('내 위치를 보려면 앱 또는 브라우저의 위치 권한을 허용해 주세요.');
      else if (error.code === 3) setLocationMessage('위치 확인에 시간이 걸려요. 내 위치 버튼을 다시 눌러 주세요.');
      else setLocationMessage(unavailable);
    }, {enableHighAccuracy: true, timeout: 12000, maximumAge: 0});
  };

  const togglePerspective = () => {
    const instance = map.current; if (!instance || !ready) return;
    const next = !tilted;
    tilt.current = next; syncTerrain.current();
    instance.setLayoutProperty('buildings-3d', 'visibility', next ? 'visible' : 'none');
    instance.easeTo({ pitch: next ? 60 : 0, duration: 300 }); setTilted(next);
  };
  return <div className={`travel-map${showAircraft&&!timeline?' aircraft-open':''}`} data-map-ready={ready} data-projection={world ? 'globe' : 'mercator'}>
    <div ref={container} className="map-canvas"/>
    {!ready && !error && <div className="map-loading" role="status">지도를 펼치고 있어요…</div>}
    {!compact&&!timeline&&<div className="map-style-switch" aria-label="지도 표현">
      <button type="button" disabled={!ready} aria-label={tilted&&!world?'2D 평면으로 보기':'3D 입체로 보기'} aria-pressed={tilted&&!world} onClick={()=>{if(world){tilt.current=true;setTilted(true);map.current?.easeTo({center:[center.lng,center.lat],zoom:14,pitch:55,duration:650})}else togglePerspective()}}>{tilted&&!world?'3D':'2D'}</button>
    </div>}
    <div ref={controls} className={`map-view-controls${viewOptions?' is-expanded':''}`}>
      <button type="button" className="map-tool-toggle" lang={language} aria-label={controlLabels.tools} aria-expanded={viewOptions} onClick={()=>setViewOptions(v=>!v)}>{viewOptions?<X size={21}/>:<Layers size={21}/>}</button>
      {canLocate && <button type="button" className="map-center-button" lang={language} disabled={!ready || locating} aria-label={controlLabels.locate} title={controlLabels.locate} aria-busy={locating} onClick={locateUser}><LocateFixed size={21}/></button>}
      {onFlagToggle && !compact && !timeline && !showAircraft && <button type="button" className="map-flag-toggle" lang={language} disabled={!ready} aria-label={controlLabels.flag} title={controlLabels.flag} aria-pressed={!!flagPosition} onClick={()=>{setViewOptions(false);onFlagToggle();}}><Flag size={22}/></button>}
      {canLocate && <div className={`map-location-notice${locationMessage ? '' : ' sr-only'}`} role="status">{locationMessage}</div>}
      {viewOptions&&<section className="map-view-options" role="dialog" aria-label="지도 도구 메뉴">
        <header><strong>지도 도구</strong><span>필요할 때 가볍게 꺼내요</span></header>
        <div className="map-tool-actions" onClick={()=>setViewOptions(false)}>{mapActions}
          {!compact&&!timeline&&onMapToolChange&&<button type="button" disabled={!ready} onClick={()=>onMapToolChange('tools')}><CloudSun size={20}/><span>날씨와 지도 정보<small>구름 · 바다 · 밤낮 · 재해</small></span></button>}
          {!compact&&!timeline&&<button type="button" disabled={!ready} onClick={()=>map.current?.easeTo(world?{center:[center.lng,center.lat],zoom:13.5,pitch:tilted?55:0,duration:650}:{center:[127,22],zoom:worldZoom(),pitch:0,bearing:0,duration:650})}><Globe size={20}/><span>{world?'지역 지도':'지구본 보기'}</span></button>}
        </div>
        <div className="map-zoom-row" aria-label="지도 크기와 방향"><button type="button" disabled={!ready} aria-label="지도 축소" onClick={()=>map.current?.zoomOut()}>−</button><button type="button" disabled={!ready} onClick={()=>map.current?.resetNorth()}>북쪽으로</button><button type="button" disabled={!ready} aria-label="지도 확대" onClick={()=>map.current?.zoomIn()}>+</button></div>
        <details className="map-marker-guide"><summary>마커 안내</summary><div className="map-origin-legend">{(['salon','traveler'] as const).map(origin=><span className="place-origin-tag" data-origin={origin} key={origin}><img alt="" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(g1MapIconSvg('place',origin))}/>{PLACE_ORIGINS[origin]}</span>)}</div><div className="g1-map-legend">{MAP_MARKER_KINDS.map(kind=><span key={kind}><img alt="" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(g1MapIconSvg(kind))}/>{MAP_MARKER_LABELS[kind]}</span>)}</div></details>
      </section>}
    </div>
    {ready&&active&&!compact&&!timeline&&!showAircraft&&mapTool&&map.current&&<Suspense fallback={<p className="map-notice">여행 도구를 열고 있어요…</p>}><WorldTools key={mapTool+":"+(routeDestination?.id||"")} map={map.current} initialTool={mapTool==='tools'?null:mapTool} destination={routeDestination} courseDirections={courseDirections} config={worldConfig} selectedCenter={[center.lng,center.lat]} onClose={()=>onMapToolClose?.()}/></Suspense>}
    {ready&&active&&showAircraft&&!timeline&&map.current&&<Suspense fallback={<p className="map-notice">비행기 메뉴를 열고 있어요…</p>}><AircraftPanel map={map.current} onClose={()=>onMapToolClose?.()}/></Suspense>}
    {group && <div className="map-group" role="dialog" aria-label="모여 있는 장소"><header><strong>{group.title} {group.total}개</strong><button type="button" onClick={() => setGroup(null)}>닫기</button></header>{group.items.map(item => <button type="button" key={item.id} onClick={() => { setGroup(null); if ('photoUrl' in item) onSelect?.(item); else onCamera?.(item); }}>{'photoUrl' in item && <img src={item.photoUrl} alt="" loading="lazy"/>}<span>{'title' in item ? item.title : item.name}</span></button>)}{group.more && <button type="button" onClick={() => void group.more?.()}>더 보기</button>}</div>}
    {error && <div className="map-notice" role="status">일부 지도 자료를 불러오지 못했어요.</div>}
  </div>;
}
export default memo(TravelMap);
