import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  ClimateTimeMode,
  MapLayerStyle,
  Place,
  TravelPhoto,
} from '../types/world';
import {
  createBuildingMaterialSet,
  createMapLibreFacadeImageData,
  type BuildingMaterialSet,
} from '../utils/buildingTextures';
import {
  buildProceduralBuildingsForViewport,
  createKoreanLandmarks3D,
  type LandmarkInstanceRef,
  type ProceduralBuildingBatch,
} from '../utils/koreaLandmarks3D';
import { getSpotTypeMeta, inferSpotType } from '../utils/themes';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

export type SelectedEntity =
  | { type: 'photo'; data: TravelPhoto }
  | { type: 'place'; data: Place }
  | null;

export interface CameraTargetRequest {
  lng: number;
  lat: number;
  zoom?: number;
  pitch?: number;
  bearing?: number;
  nonce: number;
}

interface Korea3DMapProps {
  places: Place[];
  photos: TravelPhoto[];
  routePhotos: TravelPhoto[];
  activeTimelineIndex: number | null;
  viewerKey: string;
  selected: SelectedEntity;
  layerStyle: MapLayerStyle;
  climateMode: ClimateTimeMode;
  autoPhase: 'day' | 'sunset' | 'night';
  showMyPhotos: boolean;
  showSharedPhotos: boolean;
  showPlaceMarkers: boolean;
  show3DBuildings: boolean;
  showTravelRoute: boolean;
  isPickingLocation: boolean;
  pickedDraftCoord: { lng: number; lat: number } | null;
  cameraRequest: CameraTargetRequest | null;
  onSelectEntity: (entity: SelectedEntity) => void;
  onPickLocation: (coord: { lng: number; lat: number; elevation: number }) => void;
  onCancelPickLocation: () => void;
}

interface MarkerVisualRef {
  id: string;
  kind: 'photo' | 'place';
  lng: number;
  lat: number;
  headingGroup: THREE.Group;
  innerGroup: THREE.Group;
  orbitRing?: THREE.Mesh;
  baseHeightMeters: number;
  elevation: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getEffectiveSkyColors(mode: ClimateTimeMode, autoPhase: 'day' | 'sunset' | 'night') {
  const active = mode === 'auto' ? autoPhase : mode;
  if (active === 'night') {
    return {
      skyColor: '#070D17',
      horizonColor: '#17253B',
      fogColor: '#0E1726',
      keyColor: 0x93c5fd,
      keyIntensity: 0.75,
      hemiSky: 0x3b82f6,
      hemiGround: 0x0f172a,
      hemiIntensity: 0.55,
      rasterBrightnessMax: 0.58,
      rasterSaturation: -0.25,
      buildingColor: '#334155',
      roadGlowOpacity: 0.52,
    };
  }
  if (active === 'sunset') {
    return {
      skyColor: '#1E293B',
      horizonColor: '#D97736',
      fogColor: '#4B3635',
      keyColor: 0xffb36b,
      keyIntensity: 1.45,
      hemiSky: 0xfdba74,
      hemiGround: 0x1e293b,
      hemiIntensity: 0.65,
      rasterBrightnessMax: 0.92,
      rasterSaturation: 0.08,
      buildingColor: '#D6B89C',
      roadGlowOpacity: 0.24,
    };
  }
  return {
    skyColor: '#386FA4',
    horizonColor: '#B8D4E8',
    fogColor: '#8FB2CC',
    keyColor: 0xfff3db,
    keyIntensity: 1.35,
    hemiSky: 0x93c5fd,
    hemiGround: 0x263238,
    hemiIntensity: 0.7,
    rasterBrightnessMax: 1.0,
    rasterSaturation: 0.04,
    buildingColor: '#CBD5E1',
    roadGlowOpacity: 0.0,
  };
}

export function Korea3DMap({
  places,
  photos,
  routePhotos,
  activeTimelineIndex,
  viewerKey,
  selected,
  layerStyle,
  climateMode,
  autoPhase,
  showMyPhotos,
  showSharedPhotos,
  showPlaceMarkers,
  show3DBuildings,
  showTravelRoute,
  isPickingLocation,
  pickedDraftCoord,
  cameraRequest,
  onSelectEntity,
  onPickLocation,
  onCancelPickLocation,
}: Korea3DMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [hoveredInfo, setHoveredInfo] = useState<{
    x: number;
    y: number;
    title: string;
    subtitle: string;
    kind: 'my-photo' | 'shared-photo' | 'user-spot' | 'place';
  } | null>(null);

  const propsRef = useRef({
    places,
    photos,
    routePhotos,
    activeTimelineIndex,
    viewerKey,
    selected,
    showMyPhotos,
    showSharedPhotos,
    showPlaceMarkers,
    show3DBuildings,
    isPickingLocation,
    pickedDraftCoord,
    climateMode,
    autoPhase,
    onSelectEntity,
    onPickLocation,
  });
  propsRef.current = {
    places,
    photos,
    routePhotos,
    activeTimelineIndex,
    viewerKey,
    selected,
    showMyPhotos,
    showSharedPhotos,
    showPlaceMarkers,
    show3DBuildings,
    isPickingLocation,
    pickedDraftCoord,
    climateMode,
    autoPhase,
    onSelectEntity,
    onPickLocation,
  };

  const threeStateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.Camera;
    renderer: THREE.WebGLRenderer | null;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    buildingMaterials: BuildingMaterialSet;
    textureLoader: THREE.TextureLoader;
    textureCache: Map<string, THREE.Texture>;
    markers: MarkerVisualRef[];
    draftPin: MarkerVisualRef | null;
    rebuildMarkers: () => void;
    rebuildBuildings: () => void;
    dispose: () => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const skyCfg = getEffectiveSkyColors(propsRef.current.climateMode, propsRef.current.autoPhase);

    const map = new maplibregl.Map({
      container,
      center: [127.65, 36.45],
      zoom: 6.75,
      pitch: 48,
      bearing: -8,
      maxPitch: 78,
      minZoom: 1.6,
      maxZoom: 18.0,
      attributionControl: false,
      canvasContextAttributes: {
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      },
      style: {
        version: 8,
        sources: {
          'esri-imagery': {
            type: 'raster',
            tiles: [
              'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 18,
            attribution: 'Esri, Maxar, Earthstar Geographics',
          },
          'esri-topo': {
            type: 'raster',
            tiles: [
              'https://services.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 12,
            attribution: 'Esri Physical',
          },
          'carto-labels': {
            type: 'raster',
            tiles: ['https://basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}@2x.png'],
            tileSize: 256,
            maxzoom: 18,
            attribution: 'CARTO',
          },
          'terrain-dem': {
            type: 'raster-dem',
            tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
            tileSize: 256,
            encoding: 'terrarium',
            maxzoom: 15,
          },
          openmaptiles: {
            type: 'vector',
            url: 'https://tiles.openfreemap.org/planet',
          },
          'human-travel-route-src': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          'human-travel-route-active-src': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          'travel-route-stops-src': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
        },
        layers: [
          {
            id: 'satellite-base',
            type: 'raster',
            source: 'esri-imagery',
            paint: {
              'raster-brightness-max': skyCfg.rasterBrightnessMax,
              'raster-saturation': skyCfg.rasterSaturation,
            },
          },
          {
            id: 'terrain-relief-base',
            type: 'raster',
            source: 'esri-topo',
            layout: { visibility: 'none' },
            paint: {
              'raster-opacity': 0.9,
            },
          },
          {
            id: 'korea-hillshade',
            type: 'hillshade',
            source: 'terrain-dem',
            paint: {
              'hillshade-exaggeration': 0.35,
              'hillshade-shadow-color': '#09111E',
              'hillshade-highlight-color': '#FFF8EB',
              'hillshade-accent-color': '#1E293B',
            },
          },
          {
            id: 'kr-admin-borders',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'boundary',
            filter: ['in', ['get', 'admin_level'], ['literal', [2, 4]]],
            paint: {
              'line-color': 'rgba(226, 232, 240, 0.35)',
              'line-width': ['case', ['==', ['get', 'admin_level'], 2], 1.6, 0.9],
              'line-dasharray': [3, 2],
            },
          },
          {
            id: 'night-roads-glow',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'transportation',
            minzoom: 8,
            filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
            paint: {
              'line-color': ['match', ['get', 'class'], 'motorway', '#F59E0B', 'trunk', '#FBBF24', '#38BDF8'],
              'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 14, 2.6],
              'line-opacity': skyCfg.roadGlowOpacity,
            },
          },
          {
            id: '3d-buildings',
            type: 'fill-extrusion',
            source: 'openmaptiles',
            'source-layer': 'building',
            minzoom: 13,
            filter: ['!=', ['get', 'hide_3d'], true],
            layout: {
              visibility: show3DBuildings ? 'visible' : 'none',
            },
            paint: {
              'fill-extrusion-color': ['coalesce', ['get', 'colour'], skyCfg.buildingColor],
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 12],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-vertical-gradient': true,
              'fill-extrusion-opacity': [
                'interpolate',
                ['linear'],
                ['zoom'],
                13.8,
                0.86,
                14.2,
                0.28,
                14.5,
                0.0,
              ],
            },
          },
          {
            id: 'human-travel-route-casing',
            type: 'line',
            source: 'human-travel-route-src',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: showTravelRoute ? 'visible' : 'none',
            },
            paint: {
              'line-color': 'rgba(11, 17, 23, 0.78)',
              'line-width': 6,
            },
          },
          {
            id: 'human-travel-route',
            type: 'line',
            source: 'human-travel-route-src',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: showTravelRoute ? 'visible' : 'none',
            },
            paint: {
              'line-color': '#F59E0B',
              'line-width': 2.5,
              'line-dasharray': [2, 1.5],
              'line-opacity': 0.72,
            },
          },
          {
            id: 'human-travel-route-active',
            type: 'line',
            source: 'human-travel-route-active-src',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: showTravelRoute ? 'visible' : 'none',
            },
            paint: {
              'line-color': '#FDE047',
              'line-width': 4.0,
              'line-opacity': 0.98,
            },
          },
          {
            id: 'travel-route-stops',
            type: 'circle',
            source: 'travel-route-stops-src',
            layout: {
              visibility: showTravelRoute ? 'visible' : 'none',
            },
            paint: {
              'circle-radius': ['case', ['==', ['get', 'isActive'], true], 8, 5.5],
              'circle-color': ['case', ['==', ['get', 'isActive'], true], '#FDE047', '#F59E0B'],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#0B1117',
            },
          },
          {
            id: 'place-labels-overlay',
            type: 'raster',
            source: 'carto-labels',
            layout: { visibility: 'visible' },
            paint: {
              'raster-opacity': 0.86,
            },
          },
        ],
        terrain: {
          source: 'terrain-dem',
          exaggeration: 1.45,
        },
      },
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    mapRef.current = map;

    const canvas = map.getCanvas();
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const camera = new THREE.Camera();
    const keyLight = new THREE.DirectionalLight(skyCfg.keyColor, skyCfg.keyIntensity);
    keyLight.position.set(1.2, -0.8, 2.0).normalize();
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(skyCfg.hemiSky, skyCfg.hemiGround, skyCfg.hemiIntensity);
    scene.add(hemiLight);

    const initialPhase =
      propsRef.current.climateMode === 'auto'
        ? propsRef.current.autoPhase
        : propsRef.current.climateMode;
    const buildingMaterials = createBuildingMaterialSet(initialPhase);
    const textureLoader = new THREE.TextureLoader();
    const textureCache = new Map<string, THREE.Texture>();
    const markers: MarkerVisualRef[] = [];
    const landmarks: LandmarkInstanceRef[] = [];
    let buildingBatch: ProceduralBuildingBatch | null = null;
    let buildingRebuildTimer: number | null = null;
    let draftPin: MarkerVisualRef | null = null;

    const stemGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.0, 12);
    const ringGeo = new THREE.TorusGeometry(0.95, 0.11, 10, 28);
    const discGeo = new THREE.CircleGeometry(1.1, 24);
    const frameBackGeo = new THREE.BoxGeometry(2.6, 2.05, 0.18);
    const photoPlaneGeo = new THREE.PlaneGeometry(2.3, 1.75);
    const pylonBaseGeo = new THREE.CylinderGeometry(0.45, 0.65, 0.4, 8);
    const pylonSpireGeo = new THREE.ConeGeometry(0.28, 1.5, 8);
    const pylonGemGeo = new THREE.OctahedronGeometry(0.38, 0);

    const getTexture = (url: string): THREE.Texture => {
      const existing = textureCache.get(url);
      if (existing) return existing;
      const tex = textureLoader.load(url, () => {
        map.triggerRepaint();
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(url, tex);
      return tex;
    };

    const clearBuildingBatch = () => {
      if (buildingBatch) {
        scene.remove(buildingBatch.group);
        buildingBatch.dispose();
        buildingBatch = null;
      }
    };

    const clearLandmarks = () => {
      for (const lm of landmarks) {
        scene.remove(lm.group);
        lm.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((mat) => mat.dispose());
            else obj.material.dispose();
          }
        });
      }
      landmarks.length = 0;
    };

    const rebuildBuildings = () => {
      if (!propsRef.current.show3DBuildings || map.getZoom() < 14.2) {
        if (buildingBatch) {
          clearBuildingBatch();
          map.triggerRepaint();
        }
        return;
      }
      const nextBatch = buildProceduralBuildingsForViewport(
        map,
        buildingMaterials,
        isSoftwareGl ? 200 : 520,
      );
      clearBuildingBatch();
      if (nextBatch) {
        buildingBatch = nextBatch;
        scene.add(nextBatch.group);
      }
      map.triggerRepaint();
    };

    const scheduleBuildingRebuild = (delayMs = 180) => {
      if (buildingRebuildTimer !== null) {
        window.clearTimeout(buildingRebuildTimer);
      }
      buildingRebuildTimer = window.setTimeout(() => {
        buildingRebuildTimer = null;
        rebuildBuildings();
      }, delayMs);
    };

    const clearMarkers = () => {
      for (const m of markers) {
        scene.remove(m.headingGroup);
        m.headingGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            if (Array.isArray(obj.material)) obj.material.forEach((mat) => mat.dispose());
            else obj.material.dispose();
          }
        });
      }
      markers.length = 0;

      if (draftPin) {
        scene.remove(draftPin.headingGroup);
        draftPin.headingGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            if (Array.isArray(obj.material)) obj.material.forEach((mat) => mat.dispose());
            else obj.material.dispose();
          }
        });
        draftPin = null;
      }
    };

    const createPhotoBeacon = (
      photo: TravelPhoto,
      isMine: boolean,
      isSelected: boolean,
      isTimelineActive: boolean,
    ): MarkerVisualRef => {
      const headingGroup = new THREE.Group();
      const innerGroup = new THREE.Group();
      innerGroup.rotation.x = Math.PI / 2;
      headingGroup.add(innerGroup);

      // Amber for my own phone photos, Sky/Cyan for community shared photos
      const accentHex = isTimelineActive ? 0xfde047 : isMine ? 0xf59e0b : 0x38bdf8;

      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x050911,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const shadowDisc = new THREE.Mesh(discGeo, shadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.02;
      innerGroup.add(shadowDisc);

      const ringMat = new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: isSelected || isTimelineActive ? 0.95 : 0.42,
        roughness: 0.25,
        metalness: 0.75,
      });
      const baseRing = new THREE.Mesh(ringGeo, ringMat);
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.08;
      innerGroup.add(baseRing);

      const stemMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.22,
        metalness: 0.88,
      });
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.scale.y = 2.6;
      stem.position.y = 1.3;
      innerGroup.add(stem);

      const frameMat = new THREE.MeshStandardMaterial({
        color: isSelected || isTimelineActive ? accentHex : 0x16202e,
        roughness: 0.35,
        metalness: 0.65,
      });
      const frameBox = new THREE.Mesh(frameBackGeo, frameMat);
      frameBox.position.y = 3.55;
      innerGroup.add(frameBox);

      const topTrimMat = new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.8,
      });
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.14, 0.24), topTrimMat);
      topTrim.position.y = 4.6;
      innerGroup.add(topTrim);

      const photoTex = getTexture(photo.photoUrl);
      const photoMat = new THREE.MeshBasicMaterial({
        map: photoTex,
        side: THREE.DoubleSide,
      });
      const photoMesh = new THREE.Mesh(photoPlaneGeo, photoMat);
      photoMesh.position.set(0, 3.55, -0.11);
      innerGroup.add(photoMesh);

      scene.add(headingGroup);
      return {
        id: photo.id,
        kind: 'photo',
        lng: photo.lng,
        lat: photo.lat,
        headingGroup,
        innerGroup,
        baseHeightMeters: isSelected || isTimelineActive ? 1.32 : 1.0,
        elevation: map.queryTerrainElevation([photo.lng, photo.lat]) ?? photo.elevation ?? 0,
      };
    };

    const createPlacePylon = (place: Place, isSelected: boolean): MarkerVisualRef => {
      const headingGroup = new THREE.Group();
      const innerGroup = new THREE.Group();
      innerGroup.rotation.x = Math.PI / 2;
      headingGroup.add(innerGroup);

      const typeMeta = getSpotTypeMeta(
        place.spotType || inferSpotType(place.category, place.name, place.isUserCreated),
      );
      const accent = place.isPromoted || place.isUserCreated ? 0x34d399 : place.isFeatured ? 0xe2e8f0 : 0x94a3b8;
      const gemColor = isSelected ? 0xfbbf24 : typeMeta.markerHex;

      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.4,
        metalness: 0.7,
      });
      const baseMesh = new THREE.Mesh(pylonBaseGeo, baseMat);
      baseMesh.position.y = 0.2;
      innerGroup.add(baseMesh);

      const spireMat = new THREE.MeshStandardMaterial({
        color: accent,
        roughness: 0.28,
        metalness: 0.82,
      });
      const spireMesh = new THREE.Mesh(pylonSpireGeo, spireMat);
      spireMesh.position.y = 1.15;
      innerGroup.add(spireMesh);

      const gemMat = new THREE.MeshStandardMaterial({
        color: gemColor,
        emissive: gemColor,
        emissiveIntensity: isSelected ? 0.95 : place.isUserCreated ? 0.6 : 0.45,
        roughness: 0.15,
        metalness: 0.6,
      });
      const gemMesh = new THREE.Mesh(pylonGemGeo, gemMat);
      gemMesh.position.y = 2.35;
      innerGroup.add(gemMesh);

      scene.add(headingGroup);
      return {
        id: place.id,
        kind: 'place',
        lng: place.lng,
        lat: place.lat,
        headingGroup,
        innerGroup,
        orbitRing: gemMesh,
        baseHeightMeters: isSelected ? 1.18 : place.isUserCreated ? 0.85 : place.isFeatured ? 0.72 : 0.54,
        elevation: map.queryTerrainElevation([place.lng, place.lat]) ?? 0,
      };
    };

    const rebuildMarkers = () => {
      clearMarkers();
      const p = propsRef.current;
      const activePhotoId =
        p.activeTimelineIndex !== null && p.routePhotos[p.activeTimelineIndex]
          ? p.routePhotos[p.activeTimelineIndex].id
          : null;

      if (p.showPlaceMarkers) {
        for (const place of p.places) {
          const isSel = p.selected?.type === 'place' && p.selected.data.id === place.id;
          markers.push(createPlacePylon(place, isSel));
        }
      }

      for (const photo of p.photos) {
        const isMine = photo.ownerKey === p.viewerKey;
        if (isMine && !p.showMyPhotos) continue;
        if (!isMine && !p.showSharedPhotos) continue;
        const isSel = p.selected?.type === 'photo' && p.selected.data.id === photo.id;
        const isTimelineActive = activePhotoId === photo.id;
        markers.push(createPhotoBeacon(photo, isMine, isSel, isTimelineActive));
      }

      if (p.pickedDraftCoord) {
        const headingGroup = new THREE.Group();
        const innerGroup = new THREE.Group();
        innerGroup.rotation.x = Math.PI / 2;
        headingGroup.add(innerGroup);
        const pinMat = new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xf97316,
          emissiveIntensity: 0.85,
          roughness: 0.2,
          metalness: 0.6,
        });
        const spire = new THREE.Mesh(pylonSpireGeo, pinMat);
        spire.position.y = 1.1;
        innerGroup.add(spire);
        const gem = new THREE.Mesh(pylonGemGeo, pinMat.clone());
        gem.position.y = 2.4;
        innerGroup.add(gem);
        scene.add(headingGroup);
        draftPin = {
          id: 'draft-pin',
          kind: 'photo',
          lng: p.pickedDraftCoord.lng,
          lat: p.pickedDraftCoord.lat,
          headingGroup,
          innerGroup,
          baseHeightMeters: 1.25,
          elevation: map.queryTerrainElevation([p.pickedDraftCoord.lng, p.pickedDraftCoord.lat]) ?? 0,
        };
      }

      map.triggerRepaint();
    };

    const pmremRefs: { renderer: THREE.WebGLRenderer | null; envTex: THREE.Texture | null } = {
      renderer: null,
      envTex: null,
    };

    const customLayer: maplibregl.CustomLayerInterface = {
      id: 'threejs-korea-markers',
      type: 'custom',
      renderingMode: '3d',
      onAdd(_mapInstance, gl) {
        const renderer = new THREE.WebGLRenderer({
          canvas: map.getCanvas(),
          context: gl,
          antialias: !isSoftwareGl,
        });
        renderer.autoClear = false;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;

        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        pmremGenerator.dispose();

        pmremRefs.renderer = renderer;
        pmremRefs.envTex = envTex;
        if (threeStateRef.current) {
          threeStateRef.current.renderer = renderer;
        }
        clearLandmarks();
        landmarks.push(...createKoreanLandmarks3D(scene, map, buildingMaterials));
        rebuildMarkers();
        rebuildBuildings();
      },
      render(_gl, options) {
        const renderer = pmremRefs.renderer;
        if (!renderer) return;

        const zoom = map.getZoom();
        const bearingRad = (map.getBearing() * Math.PI) / 180;
        const nowSec = performance.now() * 0.001;
        const zoomScaleMeters = Math.min(180000, Math.max(45, 9200 * Math.pow(0.54, zoom - 6)));

        const updateMarkerTransform = (m: MarkerVisualRef) => {
          const sampledElev = map.queryTerrainElevation([m.lng, m.lat]);
          if (sampledElev !== null && Number.isFinite(sampledElev)) {
            m.elevation = sampledElev;
          }
          const merc = maplibregl.MercatorCoordinate.fromLngLat([m.lng, m.lat], m.elevation);
          const meterUnits = merc.meterInMercatorCoordinateUnits();
          const finalScale = meterUnits * zoomScaleMeters * m.baseHeightMeters;

          m.headingGroup.position.set(merc.x, merc.y, merc.z);
          m.headingGroup.scale.set(finalScale, finalScale, finalScale);
          m.headingGroup.rotation.z = bearingRad;

          if (m.kind === 'place' && m.orbitRing) {
            m.orbitRing.rotation.y = nowSec * 0.9;
          }
        };

        for (const m of markers) {
          updateMarkerTransform(m);
        }
        if (draftPin) {
          updateMarkerTransform(draftPin);
        }

        const showBuildings = propsRef.current.show3DBuildings;
        for (const lm of landmarks) {
          lm.group.visible = showBuildings;
          if (!showBuildings) continue;
          const sampledElev = map.queryTerrainElevation([lm.def.lng, lm.def.lat]);
          if (sampledElev !== null && Number.isFinite(sampledElev)) {
            lm.elevation = sampledElev;
          }
          const lmMerc = maplibregl.MercatorCoordinate.fromLngLat([lm.def.lng, lm.def.lat], lm.elevation);
          const lmUnits = lmMerc.meterInMercatorCoordinateUnits();
          lm.group.position.set(lmMerc.x, lmMerc.y, lmMerc.z);
          lm.group.scale.set(lmUnits, lmUnits, lmUnits);
        }
        if (buildingBatch) {
          buildingBatch.group.visible = showBuildings;
        }

        camera.projectionMatrix.fromArray(options.defaultProjectionData.mainMatrix as unknown as number[]);
        renderer.resetState();
        renderer.render(scene, camera);

        if (!isSoftwareGl) {
          map.triggerRepaint();
        }
      },
      onRemove() {
        clearMarkers();
        clearBuildingBatch();
        clearLandmarks();
        pmremRefs.envTex?.dispose();
        pmremRefs.renderer?.dispose();
      },
    };

    threeStateRef.current = {
      scene,
      camera,
      renderer: null,
      keyLight,
      hemiLight,
      buildingMaterials,
      textureLoader,
      textureCache,
      markers,
      draftPin,
      rebuildMarkers,
      rebuildBuildings,
      dispose: () => {
        if (buildingRebuildTimer !== null) {
          window.clearTimeout(buildingRebuildTimer);
          buildingRebuildTimer = null;
        }
        clearMarkers();
        clearBuildingBatch();
        clearLandmarks();
        buildingMaterials.dispose();
        stemGeo.dispose();
        ringGeo.dispose();
        discGeo.dispose();
        frameBackGeo.dispose();
        photoPlaneGeo.dispose();
        pylonBaseGeo.dispose();
        pylonSpireGeo.dispose();
        pylonGemGeo.dispose();
        textureCache.forEach((t) => t.dispose());
        textureCache.clear();
      },
    };

    map.on('load', () => {
      try {
        if (!map.hasImage('korea-facade-pattern')) {
          map.addImage('korea-facade-pattern', createMapLibreFacadeImageData(), { pixelRatio: 2 });
        }
        if (map.getLayer('3d-buildings')) {
          map.setPaintProperty('3d-buildings', 'fill-extrusion-pattern', 'korea-facade-pattern');
        }
      } catch {
        // Ignore pattern registration failures
      }
      try {
        if (typeof map.setSky === 'function') {
          map.setSky({
            'sky-color': skyCfg.skyColor,
            'horizon-color': skyCfg.horizonColor,
            'fog-color': skyCfg.fogColor,
            'sky-horizon-blend': 0.55,
            'horizon-fog-blend': 0.7,
            'fog-ground-blend': 0.45,
          });
        }
      } catch {
        // Ignore if sky not supported
      }
      if (!map.getLayer('threejs-korea-markers')) {
        map.addLayer(customLayer);
      }
      setMapReady(true);
    });

    map.on('moveend', () => {
      scheduleBuildingRebuild(140);
    });

    map.on('sourcedata', (ev: maplibregl.MapSourceDataEvent) => {
      if (
        ev.sourceId === 'openmaptiles' &&
        ev.isSourceLoaded &&
        propsRef.current.show3DBuildings &&
        map.getZoom() >= 14.2
      ) {
        scheduleBuildingRebuild(280);
      }
    });

    const hitTestMarkers = (point: { x: number; y: number }): SelectedEntity | null => {
      const p = propsRef.current;
      let bestEntity: SelectedEntity = null;
      let bestDist = 36;

      for (const photo of p.photos) {
        const isMine = photo.ownerKey === p.viewerKey;
        if (isMine && !p.showMyPhotos) continue;
        if (!isMine && !p.showSharedPhotos) continue;
        const sp = map.project([photo.lng, photo.lat]);
        const dist = Math.hypot(sp.x - point.x, sp.y - point.y - 18);
        if (dist < bestDist + 8) {
          bestDist = dist;
          bestEntity = { type: 'photo', data: photo };
        }
      }

      if (p.showPlaceMarkers) {
        for (const place of p.places) {
          const sp = map.project([place.lng, place.lat]);
          const dist = Math.hypot(sp.x - point.x, sp.y - point.y - 10);
          if (dist < bestDist) {
            bestDist = dist;
            bestEntity = { type: 'place', data: place };
          }
        }
      }

      return bestEntity;
    };

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const p = propsRef.current;
      if (p.isPickingLocation) {
        const elev = map.queryTerrainElevation(e.lngLat) ?? 0;
        p.onPickLocation({
          lng: Number(e.lngLat.lng.toFixed(6)),
          lat: Number(e.lngLat.lat.toFixed(6)),
          elevation: Math.max(0, Math.round(elev)),
        });
        return;
      }

      const hit = hitTestMarkers(e.point);
      if (hit) {
        p.onSelectEntity(hit);
      } else {
        p.onSelectEntity(null);
      }
    });

    let lastHover = 0;
    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      const now = performance.now();
      if (now - lastHover < 45) return;
      lastHover = now;

      if (propsRef.current.isPickingLocation) {
        map.getCanvas().style.cursor = 'crosshair';
        setHoveredInfo(null);
        return;
      }

      const hit = hitTestMarkers(e.point);
      if (hit) {
        map.getCanvas().style.cursor = 'pointer';
        if (hit.type === 'photo') {
          const isMine = hit.data.ownerKey === propsRef.current.viewerKey;
          setHoveredInfo({
            x: e.point.x,
            y: e.point.y,
            title: hit.data.title,
            subtitle: `${hit.data.regionName} · ${isMine ? '내 사진' : `공유: ${hit.data.authorName}`}`,
            kind: isMine ? 'my-photo' : 'shared-photo',
          });
        } else {
          const typeMeta = getSpotTypeMeta(
            hit.data.spotType || inferSpotType(hit.data.category, hit.data.name, hit.data.isUserCreated),
          );
          setHoveredInfo({
            x: e.point.x,
            y: e.point.y,
            title: hit.data.name,
            subtitle: hit.data.isPromoted || hit.data.isUserCreated
              ? `${typeMeta.shortLabel} (${hit.data.createdBy}) · 사진 ${hit.data.photoCount ?? 0}장`
              : `${hit.data.country && hit.data.country !== '대한민국' ? `${hit.data.country} · ` : ''}${hit.data.cityName} · ${typeMeta.shortLabel}${hit.data.photoCount ? ` · 사진 ${hit.data.photoCount}장` : ''}`,
            kind: hit.data.isPromoted || hit.data.isUserCreated ? 'user-spot' : 'place',
          });
        }
      } else {
        map.getCanvas().style.cursor = 'grab';
        setHoveredInfo(null);
      }
    });

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      threeStateRef.current?.dispose();
      threeStateRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapReady && threeStateRef.current) {
      threeStateRef.current.rebuildMarkers();
    }
  }, [
    mapReady,
    places,
    photos,
    routePhotos,
    activeTimelineIndex,
    viewerKey,
    selected,
    showMyPhotos,
    showSharedPhotos,
    showPlaceMarkers,
    pickedDraftCoord,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('satellite-base')) {
      map.setLayoutProperty(
        'satellite-base',
        'visibility',
        layerStyle === 'terrain-relief' ? 'none' : 'visible',
      );
    }
    if (map.getLayer('terrain-relief-base')) {
      map.setLayoutProperty(
        'terrain-relief-base',
        'visibility',
        layerStyle === 'terrain-relief' ? 'visible' : 'none',
      );
    }
    if (map.getLayer('place-labels-overlay')) {
      map.setLayoutProperty(
        'place-labels-overlay',
        'visibility',
        layerStyle === 'satellite' ? 'none' : 'visible',
      );
    }
    if (map.getLayer('korea-hillshade')) {
      map.setPaintProperty(
        'korea-hillshade',
        'hillshade-exaggeration',
        layerStyle === 'terrain-relief' ? 0.65 : 0.35,
      );
    }
  }, [layerStyle, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    const threeState = threeStateRef.current;
    if (!map || !mapReady) return;
    const cfg = getEffectiveSkyColors(climateMode, autoPhase);

    if (map.getLayer('satellite-base')) {
      map.setPaintProperty('satellite-base', 'raster-brightness-max', cfg.rasterBrightnessMax);
      map.setPaintProperty('satellite-base', 'raster-saturation', cfg.rasterSaturation);
    }
    if (map.getLayer('night-roads-glow')) {
      map.setPaintProperty('night-roads-glow', 'line-opacity', cfg.roadGlowOpacity);
    }
    if (map.getLayer('3d-buildings')) {
      map.setPaintProperty('3d-buildings', 'fill-extrusion-color', ['coalesce', ['get', 'colour'], cfg.buildingColor]);
    }
    try {
      if (typeof map.setSky === 'function') {
        map.setSky({
          'sky-color': cfg.skyColor,
          'horizon-color': cfg.horizonColor,
          'fog-color': cfg.fogColor,
          'sky-horizon-blend': 0.55,
          'horizon-fog-blend': 0.7,
          'fog-ground-blend': 0.45,
        });
      }
    } catch {
      // ignore
    }
    if (threeState) {
      const activePhase = climateMode === 'auto' ? autoPhase : climateMode;
      threeState.keyLight.color.setHex(cfg.keyColor);
      threeState.keyLight.intensity = cfg.keyIntensity;
      threeState.hemiLight.color.setHex(cfg.hemiSky);
      threeState.hemiLight.groundColor.setHex(cfg.hemiGround);
      threeState.hemiLight.intensity = cfg.hemiIntensity;
      threeState.buildingMaterials.updateLighting(activePhase);
      map.triggerRepaint();
    }
  }, [climateMode, autoPhase, mapReady]);

  // Sync 3D Buildings & Chronological Travel Route GeoJSON layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (map.getLayer('3d-buildings')) {
      map.setLayoutProperty('3d-buildings', 'visibility', show3DBuildings ? 'visible' : 'none');
    }
    threeStateRef.current?.rebuildBuildings();

    for (const lid of [
      'human-travel-route',
      'human-travel-route-casing',
      'human-travel-route-active',
      'travel-route-stops',
    ]) {
      if (map.getLayer(lid)) {
        map.setLayoutProperty(lid, 'visibility', showTravelRoute ? 'visible' : 'none');
      }
    }

    const fullSrc = map.getSource('human-travel-route-src') as maplibregl.GeoJSONSource | undefined;
    const activeSrc = map.getSource('human-travel-route-active-src') as maplibregl.GeoJSONSource | undefined;
    const stopsSrc = map.getSource('travel-route-stops-src') as maplibregl.GeoJSONSource | undefined;

    if (fullSrc) {
      if (routePhotos.length >= 2) {
        fullSrc.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: routePhotos.map((ev) => [ev.lng, ev.lat]),
              },
            },
          ],
        });
      } else {
        fullSrc.setData({ type: 'FeatureCollection', features: [] });
      }
    }

    if (activeSrc) {
      if (activeTimelineIndex !== null && activeTimelineIndex >= 1 && routePhotos.length >= 2) {
        const slice = routePhotos.slice(0, activeTimelineIndex + 1);
        activeSrc.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: slice.map((ev) => [ev.lng, ev.lat]),
              },
            },
          ],
        });
      } else {
        activeSrc.setData({ type: 'FeatureCollection', features: [] });
      }
    }

    if (stopsSrc) {
      stopsSrc.setData({
        type: 'FeatureCollection',
        features: routePhotos.map((ev, idx) => ({
          type: 'Feature',
          properties: {
            step: idx + 1,
            isActive: activeTimelineIndex === idx,
          },
          geometry: {
            type: 'Point',
            coordinates: [ev.lng, ev.lat],
          },
        })),
      });
    }
  }, [mapReady, routePhotos, activeTimelineIndex, show3DBuildings, showTravelRoute]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraRequest) return;
    map.flyTo({
      center: [cameraRequest.lng, cameraRequest.lat],
      zoom: cameraRequest.zoom ?? 12.2,
      pitch: cameraRequest.pitch ?? 60,
      bearing: cameraRequest.bearing ?? -12,
      duration: 1300,
      essential: true,
    });
  }, [cameraRequest]);

  return (
    <div className="relative w-full h-full bg-[#0B1117]">
      <div
        ref={containerRef}
        className={`w-full h-full ${isPickingLocation ? 'cursor-crosshair' : ''}`}
      />

      {!mapReady && !webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1117]/90 pointer-events-none z-10">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-2 border-sky-400/30 border-t-sky-400 rounded-full animate-spin mx-auto" />
            <p className="text-sm text-slate-300 font-medium">전세계 3D 지형 및 사진 지도 불러오는 중...</p>
          </div>
        </div>
      )}

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1117]/95 z-20 p-6">
          <div className="max-w-md border border-white/10 bg-[#141C24] rounded-xl p-6 text-center space-y-3">
            <h3 className="text-lg font-display font-semibold text-slate-100">3D WebGL 컨텍스트 일시 중단</h3>
            <p className="text-sm text-slate-400">
              브라우저 GPU 리소스가 재설정되었습니다. 페이지를 새로고침하면 3D 실사 지도가 복구됩니다.
            </p>
          </div>
        </div>
      )}

      {isPickingLocation && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 flex items-center gap-4 bg-[#141C24]/95 border border-amber-400/50 text-slate-100 px-5 py-2.5 rounded-xl shadow-2xl">
          <span className="text-sm font-medium text-amber-300">
            3D 지도 위에서 등록할 위치를 직접 클릭하세요
          </span>
          <button
            type="button"
            onClick={onCancelPickLocation}
            className="text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            위치 지정 취소
          </button>
        </div>
      )}

      {hoveredInfo && !isPickingLocation && (
        <div
          className="pointer-events-none fixed z-30 bg-[#0F1722]/95 border border-white/15 rounded-lg px-3 py-2 shadow-xl max-w-xs"
          style={{
            left: Math.min(window.innerWidth - 260, hoveredInfo.x + 14),
            top: Math.max(64, hoveredInfo.y - 44),
          }}
        >
          <div className="text-xs font-semibold text-slate-100 truncate">{hoveredInfo.title}</div>
          <div
            className={`text-[11px] truncate mt-0.5 ${
              hoveredInfo.kind === 'my-photo'
                ? 'text-amber-300'
                : hoveredInfo.kind === 'shared-photo'
                  ? 'text-sky-300'
                  : hoveredInfo.kind === 'user-spot'
                    ? 'text-emerald-300'
                    : 'text-slate-300'
            }`}
          >
            {hoveredInfo.subtitle}
          </div>
        </div>
      )}
    </div>
  );
}
