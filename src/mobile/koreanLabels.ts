import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import type {TravelLanguage} from './travelPreferences';

// OpenFreeMap's place/transportation_name layers include OSM multilingual names.
// Use the original local name when a Korean translation is not provided.
export const koreanName: ExpressionSpecification = ['case',
  ['!=', ['coalesce', ['get', 'name:ko'], ''], ''], ['get', 'name:ko'],
  ['!=', ['coalesce', ['get', 'name_ko'], ''], ''], ['get', 'name_ko'],
  ['coalesce', ['get', 'name'], ['get', 'name:en'], ['get', 'name_en'], ''],
];
export function mapLabelName(language:TravelLanguage):ExpressionSpecification {
  if(language==='ko') return koreanName;
  const keys = {
    en:['name:en','name_en'], ja:['name:ja','name_ja'],
    'zh-Hans':['name:zh-Hans','name:zh-CN','name:zh'],
    'zh-Hant':['name:zh-Hant','name:zh-TW','name:zh'],
  }[language];
  return keys.reduceRight<ExpressionSpecification>((fallback,key)=>['case',
    ['!=',['coalesce',['get',key],''],''],['get',key],fallback,
  ],['coalesce',['get','name'],['get','name:en'],['get','name_en'],'']);
}
export const koreanLabelLayers: LayerSpecification[] = [
  { id: 'labels-country-ko', type: 'symbol', source: 'buildings', 'source-layer': 'place', maxzoom: 9,
    filter: ['==', ['get', 'class'], 'country'], layout: {
      'text-field': koreanName, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 0, 11, 4, 17],
      'text-max-width': 8, 'text-padding': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    }, paint: { 'text-color': '#344e3d', 'text-halo-color': '#fffbed', 'text-halo-width': 1.7 } },
  { id: 'labels-city-ko', type: 'symbol', source: 'buildings', 'source-layer': 'place', minzoom: 3,
    filter: ['in', ['get', 'class'], ['literal', ['city', 'state', 'province']]], layout: {
      'text-field': koreanName, 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 11, 9, 15],
      'text-max-width': 9, 'text-padding': 6, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    }, paint: { 'text-color': '#344e3d', 'text-halo-color': '#fffbed', 'text-halo-width': 1.6 } },
  { id: 'labels-local-ko', type: 'symbol', source: 'buildings', 'source-layer': 'place', minzoom: 9,
    filter: ['in', ['get', 'class'], ['literal', ['town', 'village', 'borough', 'suburb', 'quarter', 'neighbourhood', 'island']]], layout: {
      'text-field': koreanName, 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 15, 14],
      'text-max-width': 9, 'text-padding': 7, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    }, paint: { 'text-color': '#344e3d', 'text-halo-color': '#fffbed', 'text-halo-width': 1.5 } },
  { id: 'labels-road-ko', type: 'symbol', source: 'buildings', 'source-layer': 'transportation_name', minzoom: 14,
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 400, 'text-field': koreanName, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-padding': 5 },
    paint: { 'text-color': '#4b594b', 'text-halo-color': '#fffbed', 'text-halo-width': 1.5 } },
];
