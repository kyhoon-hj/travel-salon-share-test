import MyShares,{changeShare} from './MyShares';
import { TossAccountButton } from './TossAccount';
import { apiFetch,apiAssetUrl } from '../utils/api';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Globe, History, Camera, Check, ChevronLeft, ChevronRight, Cloud, CloudRain, CloudSun, Compass, Flag, Images, MapPin, Plus, Send, Share2, Snowflake, Sun, Trash2, Utensils, X, Search, CalendarDays, Plane, Route, BusFront, Store, ChevronDown, Building2, Info, Landmark } from 'lucide-react';
import type { Place, TravelPhoto } from '../types/world';
import { getTravelerKey } from '../utils/traveler';
import { haversineDistanceKm } from '../utils/geo';
import { loadTravelMap, preloadTravelMap } from './mapLoader';
import { deleteMoment, deleteNotePhoto, listMoments, saveMoment, saveNotePhoto } from './storage';
import { REGIONS, validCoord, type Category, type Coord, type DiscoverData, type Moment, type StoredMoment, type TravelEvent } from './types';
import { useDeviceGallery, deviceImageUrl } from './useDeviceGallery';
import {readGallerySelection,selectedGalleryPhotos} from './gallerySelection';
import type { RoadCamera } from './types';
import { useCameraCatalog } from './useCameraCatalog';
import { useViewportPlaces } from './useViewportPlaces';
import {FacilityEmpty, RegionalTravelSafety, VisitorFacilityDetail, VisitorFacilityTabs, facilitySharePlace} from './VisitorFacilityPanel';
import {facilityCopy,isFacilityKind,type FacilityKind} from './visitorFacilities';
import { CAMPUS_PLACES, matchesPlaceCategory, placeCategory, type PlaceFilter, type StoryPlace } from './travelPlaces';
import { MAX_SHARE_SELECTION, selectedForSharing, publishChosenPhotos } from './shareSelection';
import {photoDay,type TimelineControl,type TimelineData} from './timeline';
import {validPosition,type CourseDirections,type WorldConfig,type WorldKind} from './worldData';
import type { TourismSelection } from './PlaceBrowser';
import { facilityDefaultScope, withinTourismBounds, DEFAULT_TOURISM_SCOPE, tourismParams, type MapBounds, type TourismScope, type TourismResult } from './tourismTypes';
import {bookingDiscoveryCopy,mapSearchCopy,placeActionCopy,themeLabel} from './mapSearchCopy';
import { OBJECT_KINDS,type ObjectKind } from './communityObjects';
import ObjectGrowth,{MarkerRecommendation} from './ObjectGrowth';
import PhotoReport from './PhotoReport';
import {G1Illustration,type G1Model} from './G1Illustration';
import MoaGuide,{moaGuideCopy} from './MoaGuide';
import {PlaceRepresentativePhoto} from './PlaceRepresentativePhoto';
import {g1MapKind,placeOrigin,placeStars,type PlaceOrigin} from './g1MapStyle';
import {g1MapIconSvg} from './g1MapIcons';
import {PlaceCardCarousel} from './PlaceCardCarousel';
import {PlaceCardThumbnail} from './PlaceCardThumbnail';
import {TravelBook} from './TravelBook';
import {travelBookProgress,travelPhotoTitle} from './travelBookData';
import './mobile.css';
import './map-gallery.css';
import './app-sizing.css';
import './g1-design.css';
import './map-explore.css';
import './map-registration.css';
import './travel-journal.css';
import './travel-salon.css';
import './map-notes.css';
import './travel-preferences.css';
import './social-share.css';
import {TravelProp} from './TravelProp';
import {readMapNotes, updateMapNote, type MapNote} from './mapNotes';
import {REGISTERED_PLACE_LABELS, type MarkerGrowth,type RegisteredPlaceKind} from './registeredPlaces';
import {mapRegistrationCopy, registeredPlaceNames} from './mapRegistrationCopy';
import {FestivalDetail} from './FestivalCards';
import NearbyEvents from './NearbyEvents';
import {forecastCountryTimeZone,forecastTimeZone,nearbyDataCopy} from './nearbyDataCopy';
import TravelPreferencesSheet from './TravelPreferencesSheet';
import TravelRegionCard, {seoulRegionCover} from './TravelRegionCard';
import SocialShareSheet from './SocialShareSheet';
import {socialCopy} from './socialShareCopy';
import type {SocialPlace} from './socialCard';
import {copy, destinationSearchScope, destinations, regionLabel, searchCopy, useTravelPreferences, type Destination,type TravelLanguage} from './travelPreferences';
import type {WeatherPlace} from './NearbyWeather';
import PlaceConditions,{type ConditionsPlace} from './PlaceConditions';
import TravelDiaryHub, {type DiaryMapRequest, type DiaryView, type VisitIntent} from './TravelDiaryHub';
import {DIARY_ID, type CourseDiaryDraft, type DiaryKind} from './travelDiary';
import {diaryLocale} from './diaryLocale';
import {journalNavigationCopy} from './journalNavigationCopy';
import {photoCategoryNames,photoDetailsCopy,photoLocationText} from './photoDetailsCopy';
import type {DiaryPlayback} from './TimelinePanel';
import {BookOpen, NotebookPen,Sparkles} from 'lucide-react';
import {matchesPlaceTheme,themeAreaBounds} from './placeThemes';
import {TranslatablePlaceText} from './DiaryTranslation';
import {CafeVisitDetails} from './CafeVisitDetails';
import SavedCoursesPanel,{courseCopy,type SavedCourseFilter} from './SavedCoursesPanel';
import WeekendCourses, {type WeekendCourseSort} from './WeekendCourses';
import {courseVisitCopy} from './courseVisitCopy';
import {courseNearbyCopy} from './coursePlaybackCopy';
import {canSaveCourse,readSavedCourses,savedCourseKey,savedCourseMapEntry,writeCourseVisit,writeSavedCourse,type DiaryMapEntry,type SavedCourse} from './savedCourses';
import {businessRequestCopy} from './businessRequestCopy';
import type {RequestSheetMode} from './BusinessRequestSheet';
import type {BookingNotification} from './businessRequestTypes';
import {BookingBell,BookingNotificationPreview,BookingNotificationSheet,useBookingNotifications} from './BookingNotifications';
import './business-requests.css';
const G1ModelViewer=lazy(()=>import('./G1ModelViewer'));
const ObjectShop=lazy(()=>import('./ObjectShop'));
const MapRegistration=lazy(()=>import('./MapRegistration'));
const MapNoteSheet=lazy(()=>import('./MapNoteSheet'));
const BusinessCenter=lazy(()=>import('./BusinessCenter'));
const BusinessRequestSheet=lazy(()=>import('./BusinessRequestSheet'));
const TravelMap = lazy(loadTravelMap);
const ShareSheet = lazy(() => import('./ShareSheet'));
const PlaceBrowser = lazy(() => import('./PlaceBrowser'));
const PlaceCommunity = lazy(() => import('./PlaceCommunity'));
const TimelinePanel = lazy(() => import('./TimelinePanel'));
const CourseStopInfo = lazy(() => import('./CourseStopInfo'));
const HomeCourseCard = lazy(() => import('./HomeCourseCard'));
const DiaryComposer = lazy(() => import('./DiaryComposer'));
const CctvPlayer = lazy(() => import('./CctvPlayer'));
const NearbyWeather=lazy(()=>import('./NearbyWeather'));
const NearbyTransit=lazy(()=>import('./NearbyTransit'));
const GalleryPanel=lazy(()=>import('./GalleryPanel'));
const GalleryPicker=lazy(()=>import('./GalleryPicker'));
const PhotoComposer = lazy(() => import('./PhotoComposer').then(module => ({ default: module.PhotoComposer })));
type Tab = 'home' | 'map' | 'nearby' | 'mine';
const tabs = [{ id: 'home', art: 'camera' }, { id: 'map', art: 'map' }, { id: 'nearby', art: 'binoculars' }, { id: 'mine', art: 'album' }] as const;
const regionPhotoIds:Record<string,string>={busan:'tour-kr-6f3545a7dbb9892a78c7',jeju:'tour-kr-7858fe930f7208ac10ea',JP:'tour-wd-Q183536',TW:'tour-wd-Q83101'};
const date = (v:string,language:TravelLanguage) => Number.isFinite(Date.parse(v)) ? new Intl.DateTimeFormat(language,{month:'short',day:'numeric'}).format(new Date(v)) : photoDetailsCopy[language].noDate;
const stamp = (v: string) => new Intl.DateTimeFormat('ko', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(v));
const fromPhoto = (p: TravelPhoto): Moment => ({ id: p.id, title: p.title, memo: p.registeredPlaceKind ? p.memo : p.memo.replace(/^\[(여행|맛집|사진)\]\s*/, ''), category: p.registeredPlaceKind==='food' || p.memo.startsWith('[맛집]') ? '맛집' : p.memo.startsWith('[사진]') ? '사진' : '여행', registeredPlaceKind:p.registeredPlaceKind, markerGrowth:p.markerGrowth, ownsShare:!!p.ownerKey, photoUrl: apiAssetUrl(p.photoUrl), lat: p.lat, lng: p.lng, location: p.regionName, takenAt: p.takenAt || p.createdAt, gps: p.hasExifGps, local: false, author: p.authorName });
const placeFilterKind = (kind?:RegisteredPlaceKind) => kind==='event'||kind==='festival' ? 'event' : kind==='sight' ? 'sights' : kind;

export default function MobileApp({photoSpace}:{photoSpace:string|null}) {
  const {preferences,language,translationLanguage,setPreferences} = useTravelPreferences();
  const labels = copy[language];
  const registrationLabels = mapRegistrationCopy[language];
  const courseLabels = courseVisitCopy[language];
  const registeredNames = registeredPlaceNames[language];
  const nearbyLabels = nearbyDataCopy[language];
  const journalLabels = journalNavigationCopy[language];
  const photoLabels=photoDetailsCopy[language];
  const photoCategories=photoCategoryNames[language];
  const socialLabels = socialCopy[language];
  const requestLabels = businessRequestCopy[language];
  const [requestSheet,setRequestSheet]=useState<RequestSheetMode|null>(null);
  const [bookingNotificationsOpen,setBookingNotificationsOpen]=useState(false);
  const bookingBellTrigger=useRef<HTMLElement|null>(null);
  const [socialPlace,setSocialPlace] = useState<SocialPlace|null>(null);
  const socialTrigger=useRef<HTMLElement|null>(null);
  function openSocial(place:SocialPlace){
    if(!validCoord(place.lat,place.lng)) return;
    socialTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setSocialPlace(place);
  }
  const closeSocial=useCallback(()=>{
    setSocialPlace(null);
    requestAnimationFrame(()=>socialTrigger.current?.focus({preventScroll:true}));
  },[]);
  const destination = destinations[preferences.destination];
  const searchScope = destinationSearchScope(preferences.destination);
  const [settingsOpen,setSettingsOpen] = useState(false);
  useEffect(()=>{
    document.documentElement.lang=language;
    document.title=labels.brand;
  },[language,labels.brand]);
  const contentRef = useRef<HTMLElement>(null);
  const [artViewer,setArtViewer]=useState<G1Model|null>(null);
  const [moaGuide,setMoaGuide]=useState(false);
  const moa=moaGuideCopy[language];
  const [tab, setTab] = useState<Tab>(() => tabs.find(item => '#'+item.id === window.location.hash)?.id ?? 'home'), [filter, setFilter] = useState<Category | '전체'>('전체');
  const [region, setRegion] = useState<string>('seoul');
  const domesticCenter = REGIONS.find(r => r.id === region) || REGIONS[0];
  const center = preferences.destination==='KR'
    ? {...domesticCenter,name:regionLabel(domesticCenter,language)}
    : {id:'destination',lat:destination.lat,lng:destination.lng,name:destination.city[language]};
  const discoverQuery=preferences.destination==='KR'?domesticCenter.id:`map&lat=${center.lat.toFixed(1)}&lng=${center.lng.toFixed(1)}`;
  const [weatherStops,setWeatherStops] = useState<WeatherPlace[]>([]);
  const regionPhotoId=regionPhotoIds[preferences.destination==='KR'?center.id:preferences.destination];
  const regionCover=center.id==='seoul'?seoulRegionCover:undefined;
  const [conditions,setConditions]=useState<ConditionsPlace|null>(null);
  function showPlaceConditions(point:{lat:number|null;lng:number|null},name:string,options?:Partial<Pick<ConditionsPlace,'timeZone'|'plannedDay'|'plannedArrival'|'suggestedOrigin'>>){
    if(point.lat===null||point.lng===null||!validCoord(point.lat,point.lng))return;
    const coords={lat:point.lat,lng:point.lng};
    setConditions({...coords,name,...options,timeZone:options?.timeZone??forecastTimeZone(coords)});
  }
  const [objects,setObjects]=useState<StoryPlace[]>([]),[objectShop,setObjectShop]=useState(false);
  const [places, setPlaces] = useState<Place[]>([]), [shared, setShared] = useState<Moment[]>([]), [local, setLocal] = useState<Moment[]>([]);
  const [sharedLoading,setSharedLoading]=useState(true),[sharedError,setSharedError]=useState('');
  const [discover, setDiscover] = useState<DiscoverData | null>(null), [loading, setLoading] = useState(false), [dataError, setDataError] = useState(false);
  const [composer, setComposer] = useState(false), [selected, setSelected] = useState<Moment | null>(null), [mapSelected, setMapSelected] = useState<Moment | null>(()=>preferences.destination==='KR'?null:{id:'destination-'+preferences.destination,lat:center.lat,lng:center.lng} as Moment);
  const [toast, setToast] = useState(''), [action, setAction] = useState(false), [confirmShare, setConfirmShare] = useState(false), [confirmDelete, setConfirmDelete] = useState(false);
  const [mapVisited, setMapVisited] = useState(() => window.location.hash === '#map');
  const [mapFocus, setMapFocus] = useState(0);
  const [mapScope, setMapScope] = useState<'mine' | 'shared'>('mine');
  const [mapTool,setMapTool]=useState<WorldKind|'tools'|'aircraft'|null>(null);
  const [worldConfig,setWorldConfig]=useState<WorldConfig|null>(null);
  useEffect(()=>{
    if(!mapVisited)return;
    const controller=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]);
    void apiFetch('/api/v2/world/config',{signal}).then(async response=>{
      if(response.ok){const config:WorldConfig=await response.json();if(!signal.aborted)setWorldConfig(config);}
    }).catch(()=>{});
    return()=>controller.abort();
  },[mapVisited]);
  const [routeTarget,setRouteTarget]=useState<{destination:StoryPlace;course?:CourseDirections}>();
  const openMapTool=(tool:NonNullable<typeof mapTool>, destination?:StoryPlace,course?:CourseDirections)=>{
    setRouteTarget(destination?{destination,course}:undefined);
    setMapTool(tool);
  };
  const [quickCategory,setQuickCategory]=useState<'all'|'sights'|'food'|'event'|'other'|'bookable'|FacilityKind>('all');
  const [originFilter,setOriginFilter]=useState<PlaceOrigin|'all'>('all');
  const originRequest=useRef<AbortController|null>(null);
  const facilityKind=isFacilityKind(quickCategory)?quickCategory:null;
  const facilityLabels=facilityCopy[language];
  const bookingDiscovery=bookingDiscoveryCopy[language];
  function selectMapCategory(category:typeof quickCategory){
    if(category==='bookable'||tourismSelection?.scope.bookable){
      originRequest.current?.abort();
      setTourismSelection(null);
      setPlaceFilter('전체');
    }
    setCardBrowse(null);
    setQuickCategory(category);
    setShowPlaces(true);
    setMapTool(null);
    setRouteTarget(undefined);
    if(((isFacilityKind(category)&&!facilityKind&&preferences.destination==='KR')||category==='food')&&mapBounds&&mapBounds[2]-mapBounds[0]>12){
      // At globe scale the grouped pins are hard to browse. Keep an already local view in place.
      const {lat,lng}=center;
      setPlaceView(previous=>({bounds:[lng-.27,lat-.16,lng+.27,lat+.16],key:(previous?.key||0)+1}));
    }
  }
  const [registration,setRegistration]=useState(false),[businessCenter,setBusinessCenter]=useState(false),[objectStartKind,setObjectStartKind]=useState<ObjectKind>();
  const [mapViewCenter,setMapViewCenter]=useState<{lat:number;lng:number}|null>(null);
  const [flagPosition, setFlagPosition] = useState<Coord | null>(null);
  const [lookupPin, setLookupPin] = useState<Coord | null>(null);
  const [mapNotes, setMapNotes] = useState<MapNote[]>(() => {
    try {return readMapNotes(photoSpace);} catch {return [];}
  });
  const [noteSheet, setNoteSheet] = useState<{note: MapNote; editing: boolean} | null>(null);
  const [festivalDetail, setFestivalDetail] = useState<{event:TravelEvent;receivedAt?:string;stale:boolean}|null>(null);
  const openMapNote = useCallback((note: MapNote) => {
    const publicRecord = shared.find(record=>record.id===note.id);
    if (publicRecord) setSelected(publicRecord);
    else setNoteSheet({note, editing: false});
  }, [shared]);
  useEffect(() => {
    if (tab !== 'map') {setFlagPosition(null);setNoteSheet(null);}
  }, [tab]);
  useEffect(() => {
    setNoteSheet(null);
    setFlagPosition(null);
    try {setMapNotes(readMapNotes(photoSpace));} catch {setMapNotes([]);}
  }, [photoSpace]);
  function toggleFlag() {
    if (flagPosition) {setFlagPosition(null);return;}
    setMapTool(null);
    setRouteTarget(undefined);
    setLookupPin(null);
    setCardBrowse(null);
    setFlagPosition({lat: registrationCenter.lat, lng: registrationCenter.lng});
    if (registrationCenter === center) {
      setMapSelected({id:'place-flag',lat:center.lat,lng:center.lng} as Moment);
      setMapFocus(value=>value+1);
    }
  }
  function startMapNote() {
    if (!flagPosition) return;
    setNoteSheet({editing: true, note: {...flagPosition, id: crypto.randomUUID(), kind:'marker', title: '', body: ''}});
  }
  async function saveMapNote(note: MapNote, photo: Blob|null, share: boolean) {
    if (share) {
      const body = new FormData();
      if (photo) body.append('photo',photo,'marker.jpg');
      if (note.registeredPlaceKind) body.append('registeredPlaceKind',note.registeredPlaceKind);
      Object.entries({requestId:note.id,title:note.title,memo:note.body,lat:String(note.lat),lng:String(note.lng)}).forEach(([field,value])=>body.append(field,value));
      const response = await apiFetch('/api/v2/marker-shares',{method:'POST',body,headers:{'X-Traveler-Key':viewer.current},signal:AbortSignal.timeout(60000)},photoSpace).catch(()=>null);
      if (response?.status===402) throw Error(registrationLabels.low);
      const result = response?.ok ? await response.json().catch(()=>null) as {photo?:TravelPhoto}|null : null;
      if (!result?.photo?.id) throw Error(registrationLabels.shareError);
      const marker = fromPhoto(result.photo);
      setShared(old=>[marker,...old.filter(p=>p.id!==marker.id)]);
      setMapScope('shared');
      void refreshShared();
      notice(registrationLabels.published);
    } else {
      try {
        if (photo) await saveNotePhoto(photoSpace,note.id,photo);
        setMapNotes(updateMapNote(photoSpace,note.id,note));
      } catch {
        if (photo) await deleteNotePhoto(photoSpace,note.id).catch(()=>{});
        throw Error(registrationLabels.saveError);
      }
      setMapScope('mine');
      notice(registrationLabels.saved);
    }
    originRequest.current?.abort();
    setTourismSelection(null);
    setPlaceFilter('전체');
    setOriginFilter('all');
    setQuickCategory(placeFilterKind(note.registeredPlaceKind) ?? 'all');
    setNoteSheet(null);
    setFlagPosition(null);
  }
  function deleteMapNote(id: string) {
    try {
      setMapNotes(updateMapNote(photoSpace,id));
      void deleteNotePhoto(photoSpace,id).catch(()=>{});
      setNoteSheet(null);
      notice(registrationLabels.deleted);
    } catch {notice(registrationLabels.deleteError);}
  }
  function focusNearby(point: Coord, id: string, transit = false) {
    setTimelineOpen(false);
    setTimelineData(null);
    setDiaryRoute(null);
    setShareMode(false);
    setLookupPin(transit ? null : point);
    setMapSelected({id,lat:point.lat,lng:point.lng} as Moment);
    setMapFocus(value=>value+1);
    setMapTool(transit ? 'transit' : null);
    setRouteTarget(undefined);
    setFestivalDetail(null);
    setTab('map');
  }
  const gallery = useDeviceGallery(photoSpace===null);
  const [galleryPicker, setGalleryPicker] = useState(false), [gallerySelection, setGallerySelection] = useState(()=>photoSpace===null?readGallerySelection():{all:false,ids:[] as string[]});
  const galleryChosen = useMemo(() => selectedGalleryPhotos(gallery.photos, gallerySelection), [gallery.photos, gallerySelection]);
  const [showCameras, setShowCameras] = useState(true), [camera, setCamera] = useState<RoadCamera | null>(null);
  const catalog = useCameraCatalog((mapVisited || tab === 'map') && showCameras);
  const cameras = catalog.cameras;
  const [placeFilter,setPlaceFilter] = useState<PlaceFilter>('전체'),[showPlaces,setShowPlaces]=useState(true),[placeList,setPlaceList]=useState(false),[placeDetail,setPlaceDetail]=useState<StoryPlace|null>(null);
  const [directoryScope,setDirectoryScope]=useState<TourismScope|null>(null);
  const [themeBrowsing,setThemeBrowsing]=useState(false);
  const directionsPlace = mapTool === 'directions' ? routeTarget?.destination : undefined;
  const directionsInCourse=mapTool==='directions'?routeTarget?.course:undefined;
  const placeBrowserCovered = Boolean(placeDetail || directionsPlace || selected);
  const placeBrowserVisible = placeList && !placeBrowserCovered;
  const closeMapTool = useCallback(() => {
    setMapTool(null);
    setRouteTarget(undefined);
    if (directionsInCourse) requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.timeline-course-directions')?.focus({preventScroll:true}));
    else if (directionsPlace) setPlaceDetail(directionsPlace);
  }, [directionsPlace,directionsInCourse]);
  const openPlaceBrowser = () => {
    setMapTool(null);
    setRouteTarget(undefined);
    setDirectoryScope(null);
    setThemeBrowsing(false);
    setPlaceList(true);
  };
  function openDirectory(scope:TourismScope){
    setMapTool(null);
    setRouteTarget(undefined);
    setPlaceDetail(null);
    setDirectoryScope(scope);
    setThemeBrowsing(false);
    setPlaceList(true);
  }
  function openVisitorFacility(kind:FacilityKind){
    const scope=facilityDefaultScope(kind);
    const area=preferences.destination==='KR'?'domestic':'overseas';
    setTab('map');
    openDirectory({...scope,area,country:destination.country});
  }
  function openThemeBrowser(){
    openDirectory({...DEFAULT_TOURISM_SCOPE,area:'all',country:'',explore:'1',bbox:themeAreaBounds(center)});
    setThemeBrowsing(true);
  }
  function locatePlace(place:StoryPlace){
    setPlaceDetail(null);
    setPlaceList(false);
    setShowPlaces(true);
    setMapSelected({id:place.id,lat:place.lat,lng:place.lng} as Moment);
    setMapFocus(n=>n+1);
    setTab('map');
  }
  function routeToPlace(place:StoryPlace){
    openMapTool('directions',place);
    setPlaceDetail(null);
    setTab('map');
  }
  const storyPlaces=useMemo<StoryPlace[]>(()=>[...places,...CAMPUS_PLACES],[places]);
  const [tourismSelection,setTourismSelection]=useState<TourismSelection|null>(null),[mapBounds,setMapBounds]=useState<MapBounds|null>(null),[placeView,setPlaceView]=useState<{bounds:MapBounds;key:number}|null>(null);
  function chooseDestination(next:Destination){
    if(next===preferences.destination) return;
    const location=next==='KR'?domesticCenter:destinations[next];
    setPreferences(previous=>({...previous,destination:next}));
    setPlaceList(false);
    setPlaceDetail(null);
    setTourismSelection(null);
    setPlaceFilter('전체');
    setQuickCategory('all');
    setMapTool(null);
    setRouteTarget(undefined);
    setMapSelected({id:'destination-'+next,lat:location.lat,lng:location.lng} as Moment);
    setMapFocus(value=>value+1);
  }
  const registrationCenter=mapViewCenter&&mapBounds&&mapBounds[2]>mapBounds[0]&&mapBounds[2]-mapBounds[0]<10?mapViewCenter:center;
  const [shareMode,setShareMode]=useState(false),[shareIds,setShareIds]=useState<string[]>([]),[shareSheet,setShareSheet]=useState(false),[shareBusy,setShareBusy]=useState(false),[shareProgress,setShareProgress]=useState(0);
  const [cameraLimit,setCameraLimit]=useState(60);
  const [placeBusy,setPlaceBusy]=useState(false);
  const [timelineOpen,setTimelineOpen]=useState(false),[timelineData,setTimelineData]=useState<TimelineData|null>(null);
  const [timelineLaunch,setTimelineLaunch]=useState<{day?:string;sequence:number}>({sequence:0});
  const [diaryView,setDiaryView]=useState<DiaryView>('diary');
  const showMyDiaries=useRef(false);
  const [diaryEntry,setDiaryEntry]=useState<string|null>(()=>{
    const id=new URLSearchParams(window.location.search).get('diary');
    return id&&DIARY_ID.test(id)?id:null;
  });
  const [diaryRevision,setDiaryRevision]=useState(0),[diaryCompose,setDiaryCompose]=useState<{kind:DiaryKind;day?:string;country?:string;course?:CourseDiaryDraft}|null>(null);
  const courseDiaryOpen=!!diaryCompose?.course;
  const [visitIntent,setVisitIntent]=useState<VisitIntent>();
  const [savedCourseFilter,setSavedCourseFilter]=useState<SavedCourseFilter>('all');
  const [savedCourseSearch,setSavedCourseSearch]=useState('');
  const [weekendFilter,setWeekendFilter]=useState<{destination:string;country:string;shown:number;query:string;sort:WeekendCourseSort}>();
  const weekendList:NonNullable<typeof weekendFilter> = weekendFilter?.destination===preferences.destination?weekendFilter:{destination:preferences.destination,country:preferences.destination,shown:3,query:'',sort:'recent'};
  const [weekendResumeId,setWeekendResumeId]=useState<string|null>(null);
  const [diaryRoute,setDiaryRoute]=useState<{id:string; country:string; photos:Moment[]; positions:number[]; playback:DiaryPlayback; urls:string[];returnTo:NonNullable<DiaryMapRequest['returnTo']>; source?:DiaryMapEntry}|null>(null);
  const [courseStopInfo,setCourseStopInfo]=useState<Moment|null>(null);
  const closeCourseStopInfo=useCallback(()=>{
    setCourseStopInfo(null);
    requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.timeline-stop-info')?.focus({preventScroll:true}));
  },[]);
  const [travelSection,setTravelSection]=useState<'courses'|'places'|null>(null),[coursesRevision,setCoursesRevision]=useState(0);
  const courseStorageKey=savedCourseKey(photoSpace);
  useEffect(()=>{setSavedCourseFilter('all');setSavedCourseSearch('');},[courseStorageKey]);
  const savedCourses=useMemo(()=>readSavedCourses(courseStorageKey),[courseStorageKey,coursesRevision]);
  const activeCourse=diaryRoute?.playback.plan?savedCourses.find(course=>course.id===diaryRoute.id):undefined;
  const activeStopPlans=useMemo(()=>activeCourse?.itinerary?.stopPlans?.length
    ?new Map(activeCourse.itinerary.stopPlans.map(plan=>[`${activeCourse.id}-${plan.position}`,plan]))
    :undefined,[activeCourse]);
  useEffect(()=>{
    const sync=(event:StorageEvent)=>{if(event.key===courseStorageKey||event.key===null)setCoursesRevision(v=>v+1);};
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[courseStorageKey]);
  const diaryMapRequest=useRef<AbortController|null>(null);
  useEffect(()=>()=>{diaryRoute?.urls.forEach(URL.revokeObjectURL);},[diaryRoute]);
  useEffect(()=>()=>diaryMapRequest.current?.abort(),[photoSpace]);
  const [bookIntent,setBookIntent]=useState<'stamps'|'draw'|null>(null);
  function startTimeline(day?:string){
    setBookIntent(null);setMapTool(null);setShareMode(false);setMapScope('mine');setQuickCategory('all');
    setDiaryRoute(null);setTimelineData(null);setTimelineLaunch(previous=>({day,sequence:previous.sequence+1}));
    setTimelineOpen(true);setTab('map');
  }
  function writeDiary(kind:DiaryKind, day?:string, country?:string) {
    setDiaryEntry(null);setTimelineOpen(false);setTimelineData(null);setDiaryRoute(null);
    setTab('home');setDiaryCompose({kind,day,country});
  }
  const closeTimeline=useCallback(()=>{
    setTimelineOpen(false);setTimelineData(null);
    if (diaryRoute) {
      if(diaryRoute.returnTo==='diary')setDiaryEntry(diaryRoute.id);
      if(diaryRoute.returnTo==='home')requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.home-course-open')?.focus({preventScroll:true}));
      if(diaryRoute.returnTo==='weekend')setWeekendResumeId(diaryRoute.id);
      if(diaryRoute.returnTo==='moa')setMoaGuide(true);
      setDiaryRoute(null);setTab(diaryRoute.returnTo==='mine'?'mine':'home');
    }
  },[diaryRoute]);
  const openDiaryEntry=useCallback((id:string|null,intent?:VisitIntent)=>{
    diaryMapRequest.current?.abort();setVisitIntent(intent);setDiaryEntry(id);
    if (!id) {
      const page=new URL(window.location.href);
      if(page.searchParams.has('diary')) {page.searchParams.delete('diary');window.history.replaceState(null,'',page);}
    }
  },[]);
  function updateSavedCourse(course:SavedCourse,remove=false) {
    try {writeSavedCourse(courseStorageKey,course,remove);setCoursesRevision(v=>v+1);return true;}
    catch {notice(courseCopy[language].writeError);return false;}
  }
  function markCourseStop(point:Moment,checked:boolean) {
    if(!diaryRoute||!activeCourse)return false;
    const position=diaryRoute.positions.find(item=>point.id===`${diaryRoute.id}-${item}`);
    if(position===undefined)return false;
    try {
      const saved=writeCourseVisit(courseStorageKey,diaryRoute.id,diaryRoute.positions,position,checked);
      if(saved)setCoursesRevision(value=>value+1);
      return saved;
    } catch {notice(courseCopy[language].writeError);return false;}
  }
  function openCourseVisit(id:string) {
    if(timelineOpen)closeTimeline();
    openDiaryEntry(id,'write');setTab('home');
  }
  function writeCourseDiary() {
    if(!diaryRoute||!activeCourse?.progress)return;
    const visited=new Set(activeCourse.progress.visited.map(position=>`${activeCourse.id}-${position}`));
    const stops=diaryRoute.photos.filter(stop=>visited.has(stop.id)&&validCoord(stop.lat,stop.lng))
      .map(({id,title,lat,lng,category,registeredPlaceKind})=>({id:`course:${id}`,title,lat,lng,category,placeKind:registeredPlaceKind}));
    if(!stops.length)return;
    setDiaryCompose({kind:'diary',day:photoDay(new Date().toISOString()),country:diaryRoute.country,course:{title:diaryRoute.playback.title,stops}});
  }
  function saveDiaryCourse(entry:DiaryMapEntry) {
    if(!canSaveCourse(entry))return;
    if(!readSavedCourses(courseStorageKey).some(course=>course.id===entry.id)) {
      if(updateSavedCourse({id:entry.id,title:entry.title,day:'',note:''}))notice(courseLabels.later);
      return;
    }
    openSavedCourses();
  }
  function openSavedCourses() {
    openDiaryEntry(null);setTravelSection('courses');setTab('mine');
  }
  function changeWeekendCourseDay(id:string,day:string) {
    const saved=readSavedCourses(courseStorageKey).find(course=>course.id===id);
    return saved?updateSavedCourse({...saved,day}):false;
  }
  function openMyDiaries() {
    openDiaryEntry(null);setDiaryView('mine');showMyDiaries.current=true;setTab('home');
  }
  async function showDiaryOnMap({entry,position,play,plan,returnTo=plan?'mine':'diary'}:DiaryMapRequest) {
    diaryMapRequest.current?.abort();
    const request=new AbortController();diaryMapRequest.current=request;
    const urls:string[]=[];
    const records=await Promise.all(entry.stops.map(async (stop):Promise<Moment>=>{
      let photoUrl='';
      if (stop.imageUrl) {
        if (entry.visibility==='PUBLIC'&&!entry.underReview) photoUrl=apiAssetUrl(stop.imageUrl);
        else try {
          const response=await apiFetch(stop.imageUrl,{headers:{'X-Traveler-Key':viewer.current},signal:AbortSignal.any([request.signal,AbortSignal.timeout(8000)])},photoSpace);
          if (response.ok&&!request.signal.aborted) {photoUrl=URL.createObjectURL(await response.blob());urls.push(photoUrl);}
        } catch { /* The stop still has a name and a location. */ }
      }
      return {id:`${entry.id}-${stop.position}`,title:stop.title,memo:stop.memo,photoUrl,lat:stop.lat,lng:stop.lng,
        category:stop.category,registeredPlaceKind:stop.placeKind,takenAt:stop.takenAt??entry.day,location:'',gps:false,local:false,author:entry.author};
    }));
    if (request.signal.aborted) {urls.forEach(URL.revokeObjectURL);return;}
    const positions=entry.stops.filter(stop=>validCoord(stop.lat,stop.lng)).map(stop=>stop.position);
    const visited=plan?readSavedCourses(courseStorageKey).find(course=>course.id===entry.id)?.progress?.visited??[]:[];
    const next=position??positions.find(stop=>!visited.includes(stop))??positions.at(-1);
    const index=Math.max(0,next===undefined?-1:positions.indexOf(next));
    const source=!plan&&canSaveCourse(entry)?entry:undefined;
    setDiaryRoute({id:entry.id,country:entry.country,photos:records,positions,playback:{title:entry.title,day:entry.day,index,play,plan},urls,returnTo,source});
    setVisitIntent(undefined);setDiaryEntry(null);setMapScope('shared');setQuickCategory('all');setMapTool(null);setShareMode(false);setFlagPosition(null);
    setTimelineData(null);setTimelineLaunch(previous=>({sequence:previous.sequence+1}));setTimelineOpen(true);setTab('map');
    return true;
  }
  async function startCourseOnMap(point:Moment) {
    if(!diaryRoute?.source)return;
    const {source,positions,returnTo}=diaryRoute;
    const saved=readSavedCourses(courseStorageKey).find(course=>course.id===source.id);
    const course=saved??{id:source.id,title:source.title,day:'',note:''};
    const entry=savedCourseMapEntry(source,course);
    if(!entry||(!saved&&!updateSavedCourse(course)))return;
    const position=positions.find(position=>`${source.id}-${position}`===point.id);
    if(await showDiaryOnMap({entry,position,play:false,plan:{day:course.day},returnTo})) {
      requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.timeline-visit-check')?.focus({preventScroll:true}));
    }
  }
  function focusDiaryStop(point:Moment) {
    setMapSelected(point);setMapFocus(value=>value+1);
  }
  function showDiaryStopNearby(point:Moment) {
    if (point.lat===null||point.lng===null) return;
    const country=diaryRoute?.country;
    const added=activeCourse?.itinerary?.added.find(stop=>point.id===`${activeCourse.id}-${stop.position}`);
    const timeZone=added?forecastCountryTimeZone(added.country):country==='KR'||country==='JP'||country==='TW'?destinations[country].timeZone:undefined;
    const stops=diaryRoute?.photos.filter(stop=>validCoord(stop.lat,stop.lng))??[];
    const index=stops.findIndex(stop=>stop.id===point.id);
    const previous=index>0?stops[index-1]:undefined;
    const suggestedOrigin=previous&&previous.lat!==null&&previous.lng!==null?{lat:previous.lat,lng:previous.lng,name:previous.title}:undefined;
    showPlaceConditions(point,point.title,{timeZone,plannedDay:diaryRoute?.playback.plan?.day||undefined,
      plannedArrival:activeStopPlans?.get(point.id)?.arrival||undefined,suggestedOrigin});
  }
  function routeToDiaryStop(point:Moment,previous?:Moment) {
    if (point.lat===null||point.lng===null) return;
    const position=previous?[previous.lng,previous.lat]:undefined;
    const origin=previous&&validPosition(position)&&(position[0]!==point.lng||position[1]!==point.lat)
      ?{position,label:previous.title}:undefined;
    openMapTool('directions',{id:point.id,name:point.title,lat:point.lat,lng:point.lng,cityId:'',cityName:'',province:'',
      description:point.memo,category:point.category,specialtyMaterial:'',isFeatured:0},{origin,backLabel:courseNearbyCopy[language].back});
  }
  const viewportScope=useMemo(()=>{
    const applied=tourismSelection?.scope;
    if(facilityKind) return applied?.facility===facilityKind?applied:facilityDefaultScope(facilityKind);
    const scope=applied&&!applied.facility?applied:{...DEFAULT_TOURISM_SCOPE,area:'all' as const,country:''};
    return {...scope,category:quickCategory==='event'?'행사':scope.category,facility:'exclude' as const,
      ...(quickCategory==='food'?{theme:'food' as const}:{}),
      ...(quickCategory==='bookable'?{bookable:'1' as const}:{})};
  },[quickCategory,facilityKind,tourismSelection]);
  const bookingFilter=!facilityKind&&viewportScope.bookable==='1';
  const initialSearchScope:TourismScope=quickCategory==='bookable'
    ?{...DEFAULT_TOURISM_SCOPE,area:'all',country:'',bookable:'1',explore:'1',bbox:mapBounds??themeAreaBounds(center),origin:originFilter==='all'?undefined:originFilter}
    :searchScope;
  const exploreSelection=!facilityKind&&tourismSelection?.scope.explore==='1'?tourismSelection:null;
  const viewportPlaces=useViewportPlaces(tab==='map'&&showPlaces&&!timelineOpen&&!placeBrowserVisible&&!exploreSelection,mapBounds,viewportScope);
  const visiblePlaces=useMemo(()=>{
    if(!showPlaces)return [];
    if(exploreSelection)return exploreSelection.result.markers;
    const selectionMatches=(tourismSelection?.scope.facility??null)===facilityKind;
    const current=viewportPlaces.result?.markers??(selectionMatches&&tourismSelection?tourismSelection.result.markers:facilityKind?[]:storyPlaces);
    return current.filter(p=>(facilityKind?p.visitorFacility?.kind===facilityKind:!p.visitorFacility&&matchesPlaceCategory(p,placeFilter))&&(!mapBounds||withinTourismBounds(p,mapBounds)));
  },[storyPlaces,tourismSelection,placeFilter,showPlaces,viewportPlaces.result,mapBounds,facilityKind,exploreSelection]);
  const registeredPlaces=useMemo<StoryPlace[]>(()=>shared.flatMap(p=>{
    if(!p.registeredPlaceKind||!validCoord(p.lat,p.lng))return [];
    return [{id:p.id,name:p.title,description:p.memo,lat:p.lat!,lng:p.lng!,cityId:'',cityName:'',province:'',
      category:REGISTERED_PLACE_LABELS[p.registeredPlaceKind],specialtyMaterial:'',isFeatured:0,registeredMarker:p}];
  }),[shared]);
  const mapPlaces=useMemo(()=>{
    if(facilityKind)return visiblePlaces;
    const candidatePlaces=exploreSelection?visiblePlaces:[...visiblePlaces,...objects,...(shareMode||flagPosition?[]:registeredPlaces)];
    const sharedMarkers=new Map(registeredPlaces.map(p=>[p.id,p.registeredMarker]));
    const sharedObjects=new Map(objects.map(p=>[p.id,p.communityObject]));
    return candidatePlaces.filter(p=>{
    if(exploreSelection&&p.registeredMarker&&!sharedLoading&&!sharedError&&!sharedMarkers.has(p.id))return false;
    if(originFilter!=='all'&&placeOrigin(p)!==originFilter)return false;
    if(!exploreSelection&&p.registeredMarker&&mapBounds&&!withinTourismBounds(p,mapBounds))return false;
    if(bookingFilter&&p.business?.requestMode!=='book')return false;
    if (quickCategory==='all'||quickCategory==='bookable') return true;
    if (quickCategory==='food') return matchesPlaceTheme(p,'food');
    if(p.registeredMarker)return quickCategory===placeFilterKind(p.registeredMarker.registeredPlaceKind);
    const kind = g1MapKind(p);
    if (quickCategory==='sights') return kind!=='shop'&&kind!=='event';
    return quickCategory==='event' && kind==='event';
    }).map(p=>exploreSelection&&p.registeredMarker?{...p,registeredMarker:sharedMarkers.get(p.id)??p.registeredMarker}
      :exploreSelection&&p.communityObject?{...p,communityObject:sharedObjects.get(p.id)??p.communityObject}:p);
  },[visiblePlaces,objects,registeredPlaces,quickCategory,facilityKind,originFilter,mapBounds,flagPosition,shareMode,exploreSelection,sharedLoading,sharedError,bookingFilter]);
  const facilityEmpty=facilityKind&&!viewportPlaces.loading&&viewportPlaces.result&&<FacilityEmpty language={language} kind={facilityKind} nearest={viewportPlaces.result.nearest} onBrowse={()=>openDirectory(facilityDefaultScope(facilityKind))} onNearest={p=>{
    setMapSelected({id:p.id,lat:p.lat,lng:p.lng} as Moment);
    setMapFocus(n=>n+1);
  }}/>;
  const [cardBrowse, setCardBrowse] = useState<{deck: StoryPlace[]; target: StoryPlace} | null>(null);
  const carouselPlaces = cardBrowse?.deck.map(p=>mapPlaces.find(current=>current.id===p.id)??p) ?? mapPlaces;
  const browseCard = (target: StoryPlace) => {
    setCardBrowse(previous => ({deck: previous?.deck ?? mapPlaces.slice(0, 12), target}));
  };
  useEffect(() => { setCardBrowse(null); }, [tab, quickCategory, mapScope, tourismSelection, placeFilter, showPlaces, timelineOpen, shareMode,originFilter]);

  const timelineControl=useRef<TimelineControl>({cursor:0,follow:false,playing:false});
  const [cameraQuery, setCameraQuery] = useState('');
  const [cameraList, setCameraList] = useState(false);
  const [photoLimit, setPhotoLimit] = useState(40);
  const myPhotos = useMemo(() => {
    const kept = new Set(local.filter(p => p.id.startsWith('saved-device-')).map(p => p.id.replace('saved-', '')));
    return [...local, ...galleryChosen.filter(p => !kept.has(p.id))].sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  }, [local, galleryChosen]);
  const bookProgress=useMemo(()=>travelBookProgress(myPhotos),[myPhotos]);
  const mapCameras = useMemo(() => showCameras ? cameras : [], [showCameras, cameras]);
  useEffect(() => { setPhotoLimit(40); }, [tab, filter]);
  const [manageShares,setManageShares]=useState(false),[syncLocation,setSyncLocation]=useState(false);
  const [editLocation, setEditLocation] = useState(false), [draftLocation, setDraftLocation] = useState<{ lat: number; lng: number } | null>(null);
  const localStore = useRef<StoredMoment[]>([]), urls = useRef<string[]>([]), toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const viewer = useRef(getTravelerKey());
  const bookingFeed=useBookingNotifications(viewer.current,photoSpace);
  function showBookingNotifications(){
    bookingBellTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setBookingNotificationsOpen(true);bookingFeed.dismiss();void bookingFeed.refresh();
  }
  function closeBookingNotifications(){
    setBookingNotificationsOpen(false);
    const trigger=bookingBellTrigger.current;
    if(trigger)requestAnimationFrame(()=>{if(trigger.isConnected)trigger.focus({preventScroll:true});});
  }
  async function openBookingNotification(item:BookingNotification){
    const notice=await bookingFeed.read(item.id);
    if(!notice){setBookingNotificationsOpen(true);return;}
    bookingFeed.dismiss();setBookingNotificationsOpen(false);
    setRequestSheet({role:notice.role,requestId:notice.requestId,notificationId:notice.id});
  }
  const notice = useCallback((text: string) => { setToast(text); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 4000); }, []);
  const bookmarkKey='oneworld-wishlist-v1:'+ (photoSpace??'device');
  type SavedPlace=Pick<StoryPlace,'id'|'name'>;
  const [bookmarks,setBookmarks]=useState<SavedPlace[]>(()=>{
    try{
      const entries:unknown=JSON.parse(localStorage.getItem(bookmarkKey)||'[]');
      return Array.isArray(entries)?entries.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'):[];
    }catch{return []}
  });
  function toggleBookmark(place:SavedPlace){
    const exists=bookmarks.some(p=>p.id===place.id);
    const next=exists?bookmarks.filter(p=>p.id!==place.id):[{id:place.id,name:place.name},...bookmarks];
    try{localStorage.setItem(bookmarkKey,JSON.stringify(next));setBookmarks(next);notice(exists?journalLabels.placeRemoved:journalLabels.placeAdded)}
    catch{notice(journalLabels.placeError)}
  }
  const [placePhotoRevision,setPlacePhotoRevision]=useState(0);
  const placeRequest=useRef(0);
  const openPlace=useCallback(async(p:Pick<StoryPlace,'id'> & Partial<StoryPlace>)=>{
    const version=++placeRequest.current;
    if(p.registeredMarker){setSelected({...p.registeredMarker,photoUrl:apiAssetUrl(p.registeredMarker.photoUrl)});return;}
    if(p.id.startsWith('object-')){
      try{
        const response=await apiFetch('/api/v2/objects/'+encodeURIComponent(p.id),{headers:{'X-Traveler-Key':viewer.current}});
        if(!response.ok)throw Error();
        const {place}=await response.json();
        if(version===placeRequest.current)setPlaceDetail(place);
      }catch{notice('장소의 최신 정보를 불러오지 못했어요. 다시 눌러 주세요.')}
      return;
    }
    if(p.description){setPlaceDetail(p as StoryPlace);return;}
    try{const response=await apiFetch(`/api/v2/tourism/places/${encodeURIComponent(p.id)}`);if(!response.ok)throw Error();const data=await response.json();if(version===placeRequest.current)setPlaceDetail(data.place);}
    catch{notice('명소 설명을 불러오지 못했어요. 다시 눌러 주세요.');}
  },[notice]);
  const applyTourism=(selection:TourismSelection,fit=true)=>{
    const {facility}=selection.scope;
    originRequest.current?.abort();
    setQuickCategory(facility&&isFacilityKind(facility)?facility:'all');setTourismSelection(selection);setPlaceFilter(selection.scope.category as PlaceFilter);setShowPlaces(true);
    if(selection.scope.explore)setOriginFilter(selection.scope.origin??'all');
    if(fit){setPlaceList(false);setMapTool(null);if(selection.result.bounds&&(!selection.scope.bbox||selection.scope.explore))setPlaceView(v=>({bounds:selection.result.bounds!,key:(v?.key||0)+1}));}
  };
  async function changePlaceOrigin(origin:PlaceOrigin|'all') {
    originRequest.current?.abort();
    if(!exploreSelection){setOriginFilter(origin);return;}
    const filter=origin==='all'?undefined:origin;
    if(filter===exploreSelection.scope.origin){setOriginFilter(origin);return;}
    const request=new AbortController();originRequest.current=request;
    const scope={...exploreSelection.scope,origin:filter};
    try {
      const response=await apiFetch(`/api/v2/tourism/places?${tourismParams(scope)}&thumbnails=1`,{
        headers:{'X-Traveler-Key':viewer.current},signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)]),cache:'no-cache',
      });
      if(!response.ok)throw Error();
      const result:TourismResult=await response.json();
      if(!request.signal.aborted&&originRequest.current===request){
        setTourismSelection(current=>current===exploreSelection?{scope,result}:current);
        setOriginFilter(origin);
      }
    }catch{if(!request.signal.aborted)notice(mapSearchCopy[language].error);}
  }
  const refreshLocal = useCallback(async () => {
    const records = await listMoments(photoSpace); localStore.current = records;
    const old = urls.current; urls.current = [];
    const next = records.sort((a, b) => b.takenAt.localeCompare(a.takenAt)).map(record => { const photoUrl = URL.createObjectURL(record.blob); urls.current.push(photoUrl); return { ...record, photoUrl }; });
    setLocal(next);
    old.forEach(URL.revokeObjectURL);
    return next;
  }, [photoSpace]);
  const feedVersion=useRef(0);
  const applyMarkerGrowth=(id:string,markerGrowth:MarkerGrowth)=>{
    setShared(old=>old.map(p=>p.id===id?{...p,markerGrowth}:p));
    setSelected(current=>current?.id===id?{...current,markerGrowth}:current);
  };
  const refreshShared = useCallback(async () => {
    const version=++feedVersion.current;
    try {
      const r=await apiFetch(`/api/v2/world/overview?viewerKey=${encodeURIComponent(viewer.current)}`,{signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw Error();
      const data=await r.json();
      if(version!==feedVersion.current)return;
      const next=(data.photos as TravelPhoto[]).filter(p=>p.visibility==='PUBLIC').map(fromPhoto);
      setPlaces(data.places);setShared(next);setSharedError('');
      setSelected(current=>{
        if(!current||current.local)return current;
        const updated=next.find(p=>p.id===current.id);
        return updated?.registeredPlaceKind?updated:updated?current:null;
      });
    }
    catch { if(version===feedVersion.current)setSharedError('공유한 여행 이야기를 불러오지 못했어요.'); }
    finally {if(version===feedVersion.current)setSharedLoading(false);}
  }, [notice]);
  const objectRequest=useRef<AbortController|null>(null);
  const refreshObjects=useCallback(async()=>{
    objectRequest.current?.abort();const request=new AbortController();objectRequest.current=request;
    const bbox=mapBounds?'?bbox='+mapBounds.join(','):'';
    const r=await apiFetch('/api/v2/objects'+bbox,{headers:{'X-Traveler-Key':viewer.current},signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)])});if(!r.ok)throw Error();
    const data=await r.json();if(request.signal.aborted)return;setObjects(data.places);setPlaceDetail(p=>p?.communityObject?data.places.find((o:StoryPlace)=>o.id===p.id)||p:p);
  },[mapBounds]);
  useEffect(()=>{if(!mapVisited)return;const timeout=setTimeout(()=>void refreshObjects().catch(()=>{}),350);const timer=setInterval(()=>{if(!document.hidden)void refreshObjects().catch(()=>{})},30000);return()=>{clearTimeout(timeout);clearInterval(timer);objectRequest.current?.abort()}},[refreshObjects,mapVisited]);
  useEffect(()=>{const timer=setInterval(()=>{if(!document.hidden)void refreshShared()},30000);const focus=()=>void refreshShared();window.addEventListener('focus',focus);return()=>{clearInterval(timer);window.removeEventListener('focus',focus)}},[refreshShared]);
  const requestVersion = useRef(0);
  const refreshDiscover = useCallback(async () => {
    const version = ++requestVersion.current; setLoading(true); setDataError(false);
    try { const r = await apiFetch(`/api/v2/discover?region=${discoverQuery}`, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw Error(); const value = await r.json(); if (requestVersion.current === version) setDiscover(value); }
    catch { if (requestVersion.current === version) { setDiscover(null); setDataError(true); } }
    finally { if (requestVersion.current === version) setLoading(false); }
  }, [discoverQuery]);
  useEffect(() => { refreshLocal().catch(() => notice('내 사진 저장 공간을 열지 못했어요.')); refreshShared(); return () => { urls.current.forEach(URL.revokeObjectURL); clearTimeout(toastTimer.current); }; }, []);
  useEffect(() => { setDiscover(null); refreshDiscover(); }, [refreshDiscover]);
  useEffect(() => { setConfirmShare(false); setConfirmDelete(false); setEditLocation(false); setSyncLocation(false); setDraftLocation(null); }, [selected?.id]);
  useEffect(() => {
    const back = () => {
      const photoGallery=document.querySelector<HTMLDialogElement>('.place-photo-viewer[open]');
      if(photoGallery){photoGallery.close();return true;}
      if(conditions){setConditions(null);return true;}
      if (!window.dispatchEvent(new Event('oneworld-course-list-back',{cancelable:true})))return true;
      if(bookingNotificationsOpen){document.querySelector<HTMLButtonElement>('.booking-notification-sheet .sheet-header button')?.click();return true;}
      if(socialPlace){closeSocial();return true;}
      if(requestSheet){document.querySelector<HTMLButtonElement>('.business-requests .sheet-header button')?.click();return true;}
      if(settingsOpen){setSettingsOpen(false);return true;}
      if(diaryCompose){window.dispatchEvent(new Event('oneworld-diary-compose-back'));return true;}
      if(diaryEntry&&tab==='home'){openDiaryEntry(null);return true;}
      if(bookIntent){setBookIntent(null);return true;}
      if(manageShares){window.dispatchEvent(new Event('oneworld-shares-back',{cancelable:true}));return true;}
      if(action)return true;
      if (composer) { window.dispatchEvent(new Event('oneworld-composer-back')); return true; }
      if (noteSheet) {window.dispatchEvent(new Event('oneworld-map-note-back'));return true;}
      if (festivalDetail) {setFestivalDetail(null);return true;}
      if (courseStopInfo) {closeCourseStopInfo();return true;}
      if (flagPosition) {setFlagPosition(null);return true;}
      if (!window.dispatchEvent(new Event('oneworld-map-menu-back', { cancelable: true }))) return true;
      if (moaGuide) {setMoaGuide(false);return true;}
      if (artViewer) { setArtViewer(null); return true; }
      if (businessCenter) {
        document.querySelector<HTMLButtonElement>('[aria-label="매장 관리 닫기"]')?.click();
        return true;
      }
      if (registration) { setRegistration(false); return true; }
      if(objectShop){setObjectShop(false);return true;}if(shareBusy||placeBusy)return true;if(shareSheet){setShareSheet(false);return true;}if(placeDetail){setPlaceDetail(null);return true;}if(placeBrowserVisible){setPlaceList(false);return true;}if(directionsPlace){closeMapTool();return true;}if(shareMode){setShareMode(false);return true;}if (!window.dispatchEvent(new Event('oneworld-video-back', { cancelable: true }))) return true; if (galleryPicker) { setGalleryPicker(false); return true; } if (camera) { setCamera(null); return true; } if (cameraList) { setCameraList(false); return true; }  if (selected) { setSelected(null); return true; } 
      if(timelineOpen){closeTimeline();return true;} if (tab !== 'home') { setTab('home'); return true; } return false; };
    (window as any).oneTossBack = back;
    const keyboard = (e: KeyboardEvent) => { if (e.key === 'Escape'&&!bookIntent&&!conditions) back(); }; window.addEventListener('keydown', keyboard);
    return () => { delete (window as any).oneTossBack; window.removeEventListener('keydown', keyboard); };
  }, [diaryCompose, diaryEntry, openDiaryEntry, closeTimeline, bookIntent, manageShares, action, artViewer, moaGuide, bookingNotificationsOpen, requestSheet, businessCenter, registration, objectShop, composer, selected, tab, camera, cameraList, galleryPicker, shareBusy, placeBusy, shareSheet, shareMode, placeDetail, placeBrowserVisible, timelineOpen, conditions, courseStopInfo, closeCourseStopInfo, directionsPlace, closeMapTool, noteSheet, flagPosition, festivalDetail, settingsOpen, socialPlace, closeSocial]);
  const visible = (tab === 'mine' ? myPhotos : shared).filter(p => filter === '전체' || p.category === filter);
  const mapPhotos = useMemo(() => (mapScope === 'mine' ? myPhotos : shared).filter(p=>!p.registeredPlaceKind&&(quickCategory==='all'||quickCategory==='food'&&p.category==='맛집')), [mapScope,myPhotos,shared,quickCategory]);
  const visibleMapNotes = useMemo(() => {
    if (timelineOpen || shareMode || facilityKind || mapScope!=='mine' || originFilter!=='all') return undefined;
    return mapNotes.filter(note=>quickCategory==='all'||placeFilterKind(note.registeredPlaceKind)===quickCategory);
  },[timelineOpen,shareMode,facilityKind,mapScope,mapNotes,quickCategory,originFilter]);
  const toggleShare = (photo:Moment) => {
    if(!photo.local||photo.sharedId||!validCoord(photo.lat,photo.lng)){notice('아직 공유하지 않은 내 사진을 골라 주세요.');return;}
    if(!shareIds.includes(photo.id)&&shareIds.length>=MAX_SHARE_SELECTION){notice('한 번에 20개까지 공유할 수 있어요.');return;}
    setShareIds(ids=>ids.includes(photo.id)?ids.filter(id=>id!==photo.id):[...ids,photo.id]);
  };
  async function publishSelection(){
    if(shareBusy)return;setShareBusy(true);setShareProgress(0);
    try { const result=await publishChosenPhotos(myPhotos,shareIds,viewer.current,photoSpace,setShareProgress);const refreshed=await refreshLocal();await refreshShared();setShareIds(result.failed.map(id=>refreshed.find(p=>p.id===`saved-${id}`)?.id||id));
      if(!result.failed.length){setShareSheet(false);setShareMode(false);setMapScope('shared');}notice(result.failed.length ? result.done.length+'개 공유 · '+result.failed.length+'개는 다시 시도해 주세요.' : result.done.length+'개 마커를 공유했어요.');
    } catch {notice('공유를 마치지 못했어요. 선택한 사진을 확인해 주세요.');}finally{setShareBusy(false);}
  }
  const openCamera = (item:RoadCamera) => {if(item.overview){setCameraList(false);catalog.chooseCountry(item.country||'');if(item.pack)catalog.chooseRegion(item.pack);}else setCamera(item);};
  useEffect(()=>{setCameraLimit(60);setCameraQuery('');},[catalog.country,catalog.region]);
  useEffect(()=>{setCameraLimit(60);},[cameraQuery]);
  useEffect(() => {
    contentRef.current?.scrollTo(0, 0);
    if(tab==='home'&&showMyDiaries.current){
      showMyDiaries.current=false;
      const title=contentRef.current?.querySelector<HTMLElement>('#diary-hub-title');
      title?.scrollIntoView({block:'start'});title?.focus({preventScroll:true});
    }
    if (tab === 'map') setMapVisited(true);
    window.history.replaceState(null, '', window.location.pathname + window.location.search + (tab === 'home' ? '' : '#' + tab));
  }, [tab]);
  const goMap = (photo: Moment) => {
    if (photo.registeredPlaceKind) {
      setOriginFilter('all');
      setMapScope('shared');
      setQuickCategory(placeFilterKind(photo.registeredPlaceKind) ?? 'all');
      setShareMode(false);
    }
    setSelected(null); setPlaceList(false); setMapSelected(photo); setMapFocus(n => n + 1); setTab('map');
  };
  const originControls=!facilityKind&&<div className="map-origin-controls" role="group" aria-label={mapSearchCopy[language].source}>
    <button type="button" aria-pressed={originFilter==='all'} onClick={()=>void changePlaceOrigin('all')}>{mapSearchCopy[language].all}</button>
    {(['salon','traveler'] as const).map(origin=><button key={origin} type="button" data-origin={origin} aria-pressed={originFilter===origin} onClick={()=>void changePlaceOrigin(origin)}>
      <img alt="" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(g1MapIconSvg('place',origin))}/>{mapSearchCopy[language][origin]}
    </button>)}
  </div>;
  const exploreLabel=exploreSelection&&[exploreSelection.scope.theme&&themeLabel(exploreSelection.scope.theme,language),exploreSelection.scope.query,bookingFilter&&bookingDiscovery.badge].filter(Boolean).join(' · ');
  const exploreCount=exploreSelection&&(quickCategory!=='all'?mapPlaces.length:originFilter==='all'?exploreSelection.result.total
    :exploreSelection.result.originCounts?.[originFilter]??mapPlaces.length);
  const exploreBanner=exploreSelection&&<div className="map-explore-result">
    <span><Sparkles size={15}/><strong>{exploreLabel||mapSearchCopy[language].title}</strong><small>{exploreCount?.toLocaleString(language)}{language==='ko'?'곳':''}</small></span>
    <button type="button" aria-label={language==='ko'?'탐색 조건 지우기':searchCopy[language].close} onClick={()=>{originRequest.current?.abort();setTourismSelection(null);setOriginFilter('all');setPlaceFilter('전체')}}><X size={18}/></button>
  </div>;
  async function publish() {
    if (!selected || !validCoord(selected.lat, selected.lng)) return;
    const record = localStore.current.find(r => r.id === selected.id); if (!record || record.sharedId) return;
    setAction(true);
    try {
      const form = new FormData(); form.append('photo', record.blob, 'travel.jpg');
      Object.entries({ clientRecordId: record.id, title: record.title, memo: `[${record.category}] ${record.memo}`, lat: String(record.lat), lng: String(record.lng), hasExifGps: String(record.gps), takenAt: record.takenAt, regionName: record.location, visibility: 'PUBLIC', authorName: '여행자', ownerKey: viewer.current }).forEach(([k, v]) => form.append(k, v));
      const r = await apiFetch('/api/v2/photos', { method: 'POST', headers:{'X-Traveler-Key':viewer.current,'X-Photo-Record':encodeURIComponent(record.id)},body: form },photoSpace); const result = await r.json(); if (!r.ok || !result.photo?.id) throw Error();
      const next = { ...record, sharedId: result.photo.id }; await saveMoment(photoSpace,next); await refreshLocal(); await refreshShared(); setSelected(null); notice(result.photo.visibility==='PRIVATE'?photoLabels.withdrawn:photoLabels.published);
    } catch { notice(photoLabels.publishError); }
    finally { setAction(false); }
  }
  async function remove() {
    if (!selected?.local) return; setAction(true);
    try { await deleteMoment(photoSpace,selected.id); setSelected(null); await refreshLocal(); notice(photoLabels.deleted); }
    catch { notice(photoLabels.deleteError); }
    finally { setAction(false); }
  }
  async function keepDevicePhoto() {
    if (!selected?.deviceMediaId) return;
    setAction(true);
    try {
      const response = await fetch(deviceImageUrl(selected.deviceMediaId, true)); if (!response.ok) throw Error();
      const blob = await response.blob(); if (!blob.type.startsWith('image/')) throw Error();
      const { photoUrl, deviceMediaId, ...metadata } = selected;
      const record = { ...metadata, id: `saved-device-${deviceMediaId}`, blob };
      const existing = localStore.current.find(item => item.id === record.id);
      if (!existing) await saveMoment(photoSpace,record);
      const next = await refreshLocal(); setSelected(next.find(item => item.id === record.id) || null); notice(photoLabels.gallerySaved);
    } catch { notice(photoLabels.galleryError); }
    finally { setAction(false); }
  }
  const cityAliases: Record<string, string> = { '서울': 'seoul', '안산': 'ansan', '부산': 'busan', '인천': 'incheon', '대구': 'daegu', '울산': 'ulsan', '광주': 'gwangju', '고양': 'goyang', '창원': 'changwon', '포항': 'pohang', '원주': 'wonju' };
  const cameraSearch = (cityAliases[cameraQuery.trim()] || cameraQuery.trim()).toLowerCase();
  const visibleCameras = cameras.filter(c => !cameraSearch || `${c.place} ${c.name} ${c.sourceName || ''} ${c.sourcePlace || ''}`.toLowerCase().includes(cameraSearch));
  const weather = discover?.weather;
  const sky=weather?.sky||'';
  const WeatherIcon=sky.includes('눈')?Snowflake:/비|소나기/.test(sky)?CloudRain:sky==='맑음'?Sun:/구름 많음|흐림/.test(sky)?Cloud:CloudSun;
  const selectedHasLocation=!!selected&&validCoord(selected.lat,selected.lng);
  async function updateLocation() {
    const record = localStore.current.find(r => r.id === selected?.id); if (!record || !draftLocation) return;
    setAction(true);
    try {
      if(syncLocation && record.sharedId){await changeShare(record.sharedId,'location',photoSpace,draftLocation);void refreshShared();}
      await saveMoment(photoSpace,{ ...record, ...draftLocation, gps: false, location: '지도에서 고른 장소' }); setSelected(null); await refreshLocal(); notice(photoLabels.locationSaved); }
    catch { notice(photoLabels.locationError); } finally { setAction(false); }
  }
  async function finishPhotoSave(count:number,firstId:string) {
    setComposer(false);setFilter('전체');
    const photos=await refreshLocal().catch(()=>[]);
    const first=photos.find(photo=>photo.id===firstId);
    const onMap=first&&validCoord(first.lat,first.lng);
    if(onMap){setMapScope('mine');setMapSelected(first);setMapFocus(n=>n+1);}
    setTab(onMap?'map':'mine');
    if(language==='ko')notice(onMap?`${count}장의 순간을 지도에 담았어요.`:`${count}장의 순간을 담았어요.`);
    else notice(onMap?photoLabels.pinSaved:photoLabels.photoSaved);
  }
  return <div className={`mobile-app${tab==='map'?' is-map':''}`}>
    <header className="app-header" lang={language} inert={!!courseStopInfo||courseDiaryOpen}>
      <button className="brand" onClick={()=>setTab('home')} aria-label={labels.brand}><span className="brand-mark"><G1Illustration name="travel-rabbit" eager/></span><span>{labels.brand}</span></button>
      <div className="travel-header-controls">
        <label className="region-select"><MapPin size={14}/><select aria-label={labels.city} value={center.id} onChange={event=>{if(preferences.destination==='KR')setRegion(event.target.value)}}>{preferences.destination==='KR'?REGIONS.map(item=><option key={item.id} value={item.id}>{regionLabel(item,language)}</option>):<option value="destination">{center.name}</option>}</select></label>
        <BookingBell language={language} unread={bookingFeed.unread} onClick={showBookingNotifications}/>
        <button type="button" className="travel-settings-launch" aria-label={labels.settings} title={labels.settings} onClick={()=>setSettingsOpen(true)}><Globe size={21}/></button>
      </div>
    </header>
    <main ref={contentRef} className={`app-content ${tab === 'map' ? 'map-page' : ''}`} inert={!!courseStopInfo||courseDiaryOpen}>
      {(tab === 'home' || tab === 'mine') && <div className={`page-inner travel-journal journal-${tab}`}>
        <section className="journal-cover">
          <div className="intro g1-intro">
            <div>
              <h1 lang={language}>{tab === 'mine' ? labels.album : labels.journal}</h1>
              <p lang={language}>{tab === 'mine' ? labels.albumText : labels.journalText}</p>
            </div>
            {tab==='mine'?<button type="button" className="g1-hero-art" aria-haspopup="dialog" aria-label="여행 도감 3D로 둘러보기" onClick={()=>setArtViewer('collection_book')}><G1Illustration name="collection_book" eager/><span>3D로 보기</span></button>
              :<button type="button" className="g1-hero-art moa-guide-trigger" lang={language} aria-haspopup="dialog" onClick={()=>setMoaGuide(true)}>
                <G1Illustration name="travel-rabbit" eager/><strong>{moa.name}</strong><span>{moa.open}</span>
              </button>}
          </div>
          <div className="g1-main-actions">
            {tab==='mine'?<>
              <button className="primary" onClick={()=>setComposer(true)}><TravelProp name="camera"/>{journalLabels.addPhoto}</button>
              <button className="secondary" onClick={()=>startTimeline()}><TravelProp name="album"/>{journalLabels.memories}</button>
            </>:<>
              <button className="primary" onClick={()=>{setTimelineOpen(false);setTimelineData(null);setMapTool(null);setMapScope('mine');setTab('map')}}><TravelProp name="map"/>{journalLabels.explore}</button>
              <button className="secondary" onClick={()=>setComposer(true)}><TravelProp name="camera"/>{journalLabels.record}</button>
            </>}
          </div>
        </section>
        {tab==='home'&&<>
          {savedCourses.some(course=>course.day)&&<Suspense fallback={null}>
            <HomeCourseCard key={courseStorageKey} courses={savedCourses} language={language} owner={viewer.current} space={photoSpace} onList={openSavedCourses}
              onOpen={(entry,day)=>void showDiaryOnMap({entry,play:false,plan:{day},returnTo:'home'})}/>
          </Suspense>}
          <WeekendCourses key={preferences.destination} destination={preferences.destination}
            country={weekendList.country} shown={weekendList.shown} onMore={()=>setWeekendFilter({...weekendList,shown:weekendList.shown+3})}
            setCountry={country=>setWeekendFilter({...weekendList,country,shown:3})}
            query={weekendList.query} onSearch={query=>setWeekendFilter({...weekendList,query,shown:3})}
            sort={weekendList.sort} onSort={sort=>setWeekendFilter({...weekendList,sort,shown:3})}
            owner={viewer.current} space={photoSpace} revision={diaryRevision} language={language}
            savedDay={id=>savedCourses.find(course=>course.id===id)?.day} onSave={saveDiaryCourse} onSaved={openSavedCourses} onSchedule={changeWeekendCourseDay}
            onOpen={openDiaryEntry} onReviews={id=>openDiaryEntry(id,'read')} onWrite={country=>writeDiary('diary',undefined,country)}
            onMap={entry=>void showDiaryOnMap({entry,play:false,returnTo:'weekend'})} resumeId={weekendResumeId} onResume={()=>setWeekendResumeId(null)}/>
          <section className="visitor-shortcuts" lang={language} aria-labelledby="visitor-shortcuts-title">
            <h2 id="visitor-shortcuts-title">{courseLabels.essentials}</h2>
            <div>
              <button type="button" onClick={()=>setTab('nearby')}><WeatherIcon size={21}/>{preferences.destination==='KR'?courseLabels.nearby:labels.weather}</button>
              {preferences.destination==='KR'&&<>
                <button type="button" onClick={()=>openVisitorFacility('airport')}><Plane size={20}/>{facilityLabels.airport}</button>
                <button type="button" onClick={()=>openVisitorFacility('touristInfo')}><Info size={20}/>{facilityLabels.touristInfo}</button>
                <button type="button" onClick={()=>openVisitorFacility('foreignHelp')}><MapPin size={20}/>{facilityLabels.foreignHelp}</button>
              </>}
              <button type="button" onClick={()=>openVisitorFacility('diplomatic')}><Landmark size={20}/>{facilityLabels.diplomatic}</button>
              <button type="button" onClick={()=>setSettingsOpen(true)}><Globe size={20}/>{courseLabels.settings}</button>
            </div>
            <RegionalTravelSafety language={language} country={destination.country}/>
          </section>
        </>}
        {tab==='mine'&&<div className="journal-dashboard" lang={language}>
          <section className="my-travel" aria-labelledby="my-travel-title">
            <h2 id="my-travel-title">{journalLabels.manage}</h2>
            <div className="my-travel-actions">
              <button type="button" onClick={()=>setRequestSheet({role:'traveler'})}><CalendarDays size={20}/><span>{requestLabels.mine}</span></button>
              <button type="button" aria-expanded={travelSection==='courses'} aria-controls={travelSection==='courses'?'saved-course-list':undefined}
                onClick={()=>setTravelSection(section=>section==='courses'?null:'courses')}><Route size={20}/><span>{courseCopy[language].list}</span><b>{savedCourses.length.toLocaleString(language)}</b></button>
              <button type="button" aria-expanded={travelSection==='places'} aria-controls={travelSection==='places'?'saved-places-list':undefined}
                onClick={()=>setTravelSection(section=>section==='places'?null:'places')}><MapPin size={20}/><span>{journalLabels.places}</span><b>{bookmarks.length.toLocaleString(language)}</b></button>
              <button type="button" onClick={openMyDiaries}><BookOpen size={20}/><span>{diaryLocale[language].mine}</span></button>
            </div>
            {travelSection==='courses'&&<SavedCoursesPanel key={courseStorageKey} courses={savedCourses} filter={savedCourseFilter} onFilter={setSavedCourseFilter} query={savedCourseSearch} onQuery={setSavedCourseSearch} owner={viewer.current} space={photoSpace}
              language={language} onChange={updateSavedCourse} onMap={(entry,day)=>void showDiaryOnMap({entry,play:false,plan:{day}})}
              onVisit={openCourseVisit}/>}
            {travelSection==='places'&&<div id="saved-places-list" className="wish-list">
              {bookmarks.length===0?<p>{journalLabels.placesEmpty}</p>:<>
                {bookmarks.map(place=><div key={place.id}><button type="button" onClick={()=>void openPlace(place)}>{place.name}</button>
                  <button type="button" className="text-button" aria-label={`${place.name} · ${journalLabels.remove}`} onClick={()=>toggleBookmark(place)}>{journalLabels.remove}</button></div>)}
                <small>{journalLabels.localPlaces}</small>
              </>}
            </div>}
          </section>
          <button className="g1-feature-row business-center-quick" type="button" onClick={()=>setBusinessCenter(true)}>
            <G1Illustration name="shop_G1"/><span><strong>{journalLabels.business}</strong><small>{journalLabels.businessDetail}</small></span><ChevronRight size={20}/>
          </button>
        </div>}
        <div className="journal-quick-actions" aria-label={tab==='mine'?'내 사진 도구':'여행 바로가기'}>
          <button className="journal-quick book-quick" onClick={()=>setBookIntent(tab==='home'&&myPhotos.length?'draw':'stamps')}>
            <G1Illustration name="collection_book"/><span><strong>{tab==='home'&&myPhotos.length?'추억 뽑기':'여행 도감'}</strong><small>{tab==='mine'?`도장 ${bookProgress.earned} / ${bookProgress.stamps.length}`:'도장 모으기'}</small></span><ChevronRight size={16}/>
          </button>
          {tab==='mine'&&<details className="journal-management">
            <summary>{journalLabels.photosAccount} <ChevronDown size={18}/></summary>
            <div className="journal-management-actions">
              <button className="secondary full" onClick={()=>setManageShares(true)}><Send size={18}/>{journalLabels.shares}</button>
              <TossAccountButton/>
            </div>
          </details>}
          {tab==='mine'&&(gallery.available||photoSpace!==null)&&<Suspense fallback={null}>
            <GalleryPanel language={language} gallery={gallery} onPick={()=>setComposer(true)} onBrowse={()=>setGalleryPicker(true)}
              registered={galleryChosen.length} located={galleryChosen.filter(photo=>validCoord(photo.lat,photo.lng)).length}/>
          </Suspense>}
          {tab==='mine'&&<button type="button" className="secondary full journal-write-photo" onClick={()=>writeDiary('diary')}><NotebookPen size={18}/>{journalLabels.writeFromPhotos}</button>}
        </div>
        {tab==='home'&&<TravelDiaryHub language={language} translationLanguage={translationLanguage} view={diaryView} setView={setDiaryView} active={diaryEntry} onOpen={openDiaryEntry}
          onCompose={writeDiary} onMap={showDiaryOnMap} owner={viewer.current} space={photoSpace} revision={diaryRevision} onChanged={()=>setDiaryRevision(n=>n+1)}
          isCourseSaved={id=>savedCourses.some(course=>course.id===id)} onSaveCourse={saveDiaryCourse} visitIntent={visitIntent}/>}
        <section className="journal-feed"><div className="section-heading"><h2>{tab==='mine'?`${language==='ko'?'나의 사진':labels.mine} ${myPhotos.length.toLocaleString(language)}`:'함께 나누는 여행'}</h2>{tab==='mine'&&<button className="text-button" onClick={()=>{setMapScope('mine');setTab('map');}}>{placeActionCopy[language].map} <ArrowUpRight size={14}/></button>}</div>
        <div className="chips feed-chips">{(['전체','여행','맛집','사진'] as const).map(c=><button key={c} className={filter===c?'active':''} aria-pressed={filter===c} onClick={()=>setFilter(c)}>{c==='여행'&&<Compass size={14}/>} {c==='맛집'&&<Utensils size={14}/>} {c==='사진'&&<Camera size={14}/>} {c==='전체'?searchCopy[language].all:photoCategories[c]}</button>)}</div>
        {tab==='home'&&sharedError&&<p role="alert" className="inline-error">{sharedError}<button className="text-button" onClick={()=>void refreshShared()}>다시 불러오기</button></p>}
        {tab==='home'&&sharedLoading&&!shared.length?<p role="status">공유한 여행 이야기를 불러오고 있어요…</p>:tab==='home'&&sharedError&&!shared.length?null:
          visible.length>0?<div className="photo-feed">{visible.slice(0,photoLimit).map((photo,i)=><article className={`moment-card ${tab==='home'&&i===0?'featured':''}`} key={photo.id}>
            <button onClick={()=>setSelected(photo)} className="moment-open">
              {photo.photoUrl && <div className="moment-image"><img src={photo.photoUrl} alt="" decoding="async" loading={i>1?'lazy':'eager'}/><span className="image-tag">{photo.registeredPlaceKind ? registeredNames[photo.registeredPlaceKind] : photoCategories[photo.category]}</span></div>}
              <div className="moment-caption">
                {!photo.photoUrl && photo.registeredPlaceKind && <span className="detail-category">{registeredNames[photo.registeredPlaceKind]}</span>}
                {photo.location&&<span className="place-label"><MapPin size={12}/>{photo.local&&!photo.registeredPlaceKind?photoLocationText(photo.location,language):photo.location}</span>}
                <h3>{travelPhotoTitle(photo,language)}</h3>
                {photo.memo&&<p>{photo.memo}</p>}
                <div className="card-byline">{tab==='home'&&<span>{photo.author}</span>}<span>{date(photo.takenAt,language)}</span></div>
              </div>
            </button>
          </article>)}</div>:<div className="empty-state">
            <TravelProp name="album"/>
            <h3>{filter!=='전체'?'이 분류에 담긴 사진이 없어요':tab==='mine'?'첫 번째 순간을 담아볼까요?':'아직 공유된 여행 이야기가 없어요'}</h3>
            {filter!=='전체'?<button className="secondary" onClick={()=>setFilter('전체')}>전체 사진 보기</button>:
              tab==='home'?<><p>나누고 싶은 여행 사진을 골라 보세요.</p><button className="secondary" onClick={()=>setTab('mine')}><Images size={18}/>내 사진에서 고르기</button></>:
              <p>사진을 담으면 여행 도감에서 다시 만날 수 있어요.</p>}
          </div>}
        {visible.length > photoLimit && <button className="secondary full" onClick={() => setPhotoLimit(n => n + 40)}>사진 더 보기 ({photoLimit.toLocaleString()} / {visible.length.toLocaleString()})</button>}
        </section>
        <aside className="journal-tools" aria-label="여행 관리">
          <button className="g1-feature-row wallet-entry" onClick={()=>setObjectShop(true)}><G1Illustration name="shop_G1"/><span><strong>여행 포인트 · 나의 건물</strong><small>장소를 세우고 추천으로 키워요.</small></span><ChevronRight size={20}/></button>
        </aside>
      </div>}
      {(mapVisited || tab === 'map') && <section className={"map-tab"+(timelineOpen?" timeline-open":"")+(timelineOpen&&diaryRoute?" is-diary-route":"")+(flagPosition?" flag-placing":"")+(facilityKind?" facility-active":"")} hidden={tab !== 'map'} aria-label="여행 지도">
        <Suspense fallback={<div className="empty-state">여행 지도를 펼치고 있어요.</div>}><TravelMap language={language} worldConfig={worldConfig} mapActions={<>
          <button type="button" lang={language} onClick={()=>setSettingsOpen(true)}><Globe size={20}/>{labels.settings}</button>
          <button type="button" aria-haspopup="dialog" disabled={!mapViewCenter} onClick={event=>{event.stopPropagation();if(mapViewCenter)showPlaceConditions(mapViewCenter,labels.mapLocation);}}><Compass size={17}/>{courseNearbyCopy[language].open}</button>
          <button onClick={()=>setRegistration(true)}><Store size={20}/><span>{registrationLabels.entry}</span></button>
          <button onClick={()=>{setQuickCategory('all');setMapScope('mine');setShareMode(true);setShareSheet(true)}}><Send size={20}/><span>마커 공유<small>고른 사진만 공개해요</small></span></button>
          <button onClick={()=>{setDiaryView('diary');setTab('home')}}><BookOpen size={20}/><span>여행 일기장</span></button>
          <button onClick={()=>startTimeline()}><History size={20}/><span>추억 재생<small>날짜별 여행 타임라인</small></span></button>
        </>} flagPosition={flagPosition} onFlagToggle={timelineOpen || shareMode ? undefined : toggleFlag} onPick={flagPosition ? point=>{if(validCoord(point.lat,point.lng))setFlagPosition(point)} : undefined} notes={exploreSelection?undefined:visibleMapNotes} onNote={openMapNote} draft={flagPosition?null:lookupPin}
          mapTool={(timelineOpen&&!directionsInCourse)||shareMode||flagPosition?null:mapTool} onMapToolChange={directionsInCourse?undefined:openMapTool} onMapToolClose={closeMapTool} routeDestination={directionsPlace}
          courseDirections={directionsInCourse} timeline={directionsInCourse?null:timelineData} timelineControl={timelineControl} photos={timelineOpen||exploreSelection&&!shareMode ? [] : mapPhotos} cameras={timelineOpen||mapTool||facilityKind||exploreSelection ? [] : mapCameras} cameraScope={[catalog.country,catalog.region].filter(Boolean).join('/')} onCamera={flagPosition ? undefined : openCamera} places={timelineOpen ? [] : mapPlaces} onPlace={flagPosition ? undefined : openPlace} cardTarget={cardBrowse?.target} onMapNavigate={()=>setCardBrowse(null)} onViewport={setMapBounds} onViewCenter={setMapViewCenter} placeView={placeView} selectedIds={shareIds} center={center} selected={mapSelected} focusKey={mapFocus} onSelect={flagPosition ? undefined : shareMode?toggleShare:setSelected} active={tab === 'map' && !noteSheet && !composer && !selected && !camera && !cameraList && !galleryPicker && !placeBrowserVisible && !placeDetail && !shareSheet && !objectShop && !artViewer && !registration && !businessCenter && !conditions}/></Suspense>
        {flagPosition && <section className="flag-placement" aria-label={registrationLabels.choose}>
          <header><strong>{registrationLabels.choose}</strong><button type="button" className="text-button" onClick={()=>setFlagPosition(null)}>{registrationLabels.cancel}</button></header>
          <p>{registrationLabels.pinHint}</p>
          <div className="flag-placement-actions">
            <button type="button" className="primary" onClick={startMapNote}>{registrationLabels.confirm}</button>
          </div>
        </section>}
        <div className="map-top map-explore-top">
          <div className="map-title map-accessible-summary"><h1>{shareMode?'나누고 싶은 순간을 골라요':'여행 지도'}</h1><p>{mapScope==='mine'?'내 사진':'공유 사진'} {mapPhotos.filter(p=>validCoord(p.lat,p.lng)).length.toLocaleString()} · 명소 {mapPlaces.length.toLocaleString()} · CCTV {catalog.total.toLocaleString()}</p></div>
          <div className="map-search-row"><button className="map-search-launch" aria-label={labels.find} onClick={openPlaceBrowser}><TravelProp name="map"/><span lang={language}>{mapSearchCopy[language].input}</span></button><label className="map-scope-select"><span className="sr-only">{registrationLabels.scope}</span><select value={mapScope} onChange={e=>{setMapScope(e.target.value as 'mine'|'shared');setShareMode(false)}}><option value="mine">{registrationLabels.mine}</option><option value="shared">{registrationLabels.shared}</option></select><ChevronDown size={15}/></label><BookingBell className="map-booking-bell" language={language} unread={bookingFeed.unread} onClick={showBookingNotifications}/></div>
          {!timelineOpen&&!shareMode&&!facilityKind&&<div className="map-shortcuts" aria-label="지도 바로가기">
            <button type="button" aria-pressed={mapTool==='weather'} onClick={()=>openMapTool('weather')}><CloudSun size={18}/>{labels.weather}</button>
            <button type="button" aria-pressed={mapTool==='transit'} onClick={()=>openMapTool('transit')}><BusFront size={18}/>{labels.traffic}</button>
            {worldConfig?.routingConfigured&&<button type="button" aria-pressed={mapTool==='directions'} onClick={()=>openMapTool('directions')}><Route size={18}/>길찾기</button>}
            <button type="button" data-tool="aircraft" aria-pressed={mapTool==='aircraft'} onClick={()=>openMapTool('aircraft')}><Plane size={18}/>비행기</button>
            <button type="button" data-tool="cctv" onClick={()=>setCameraList(true)}><Camera size={18}/>CCTV</button>
          </div>}
          {!timelineOpen&&!shareMode&&<><div className="map-category-row" role="group" aria-label="장소 종류">
            <button type="button" aria-pressed={quickCategory==='all'&&!bookingFilter} onClick={()=>selectMapCategory('all')}>전체</button>
            <button type="button" aria-pressed={quickCategory==='sights'} onClick={()=>selectMapCategory('sights')}><MapPin size={17}/>명소</button>
            <button type="button" aria-pressed={quickCategory==='food'} onClick={()=>selectMapCategory('food')}><Utensils size={17}/>맛집</button>
            <button type="button" aria-pressed={quickCategory==='event'} onClick={()=>selectMapCategory('event')}><CalendarDays size={17}/>행사·이벤트</button>
            <button type="button" aria-pressed={quickCategory==='other'} onClick={()=>selectMapCategory('other')}>기타</button>
            <button type="button" className="booking-map-filter" lang={language} aria-pressed={bookingFilter} onClick={()=>selectMapCategory(bookingFilter?'all':'bookable')}><CalendarDays size={17}/>{bookingDiscovery.filter}</button>
            <button type="button" className="map-theme-launch" aria-label={mapSearchCopy[language].theme} aria-expanded={placeList&&themeBrowsing} onClick={openThemeBrowser}><Sparkles size={17}/>{language==='ko'?'테마':mapSearchCopy[language].theme}</button>
            <button type="button" className="facility-toggle" lang={language} aria-pressed={facilityKind!==null} onClick={()=>selectMapCategory(facilityKind?'all':'airport')}><Building2 size={17}/>{facilityLabels.heading}</button>
          </div>
          {facilityKind&&<VisitorFacilityTabs language={language} kind={facilityKind} onSelect={selectMapCategory}/>}</>}
          {showPlaces&&viewportPlaces.loading&&<p className="map-catalog-status" role="status">{facilityKind?facilityLabels[facilityKind]+" · …":"주변 명소를 찾고 있어요"}</p>}{showPlaces&&viewportPlaces.error&&<button className="camera-retry" onClick={viewportPlaces.reload}>{facilityKind?facilityLabels[facilityKind]+" · 다시 불러오기":"명소 다시 불러오기"}</button>}
          {catalog.error&&showCameras&&!facilityKind&&<button className="camera-retry" onClick={catalog.reload}>CCTV 다시 불러오기</button>}
        </div>
        {!timelineOpen&&!shareMode&&!mapTool&&<aside className="map-desktop-list" aria-label="지도 주변 장소 목록"><header><h2>지도에서 발견한 곳</h2>{exploreBanner}{originControls}</header><div className="map-desktop-list-heading"><strong>{facilityKind?facilityLabels[facilityKind]:bookingFilter?bookingDiscovery.badge:"이 화면의 명소"} <span>{mapPlaces.length.toLocaleString()}</span></strong></div><div className="map-desktop-list-items">{mapPlaces.slice(0,12).map(p=><button key={p.id} onClick={()=>void openPlace(p)}><PlaceCardThumbnail place={p} enabled={!!(p.diningKind||p.business?.coverPhotoUrl)} diningCoverRevision={placePhotoRevision}/><span><em className="place-origin-tag" data-origin={placeOrigin(p)}>{mapSearchCopy[language][placeOrigin(p)]}</em><strong>{p.name}</strong>{p.business?.requestMode==='book'&&<em className="place-booking-tag">{bookingDiscovery.badge}</em>}<small>{[p.category,placeStars(p)?`별 ${placeStars(p)}개`:p.cityName||p.province].filter(Boolean).join(' · ')}</small></span><ChevronRight size={17}/></button>)}{!mapPlaces.length&&(facilityKind?facilityEmpty:bookingFilter?<p className="desktop-map-empty">{bookingDiscovery.empty}<br/>{bookingDiscovery.mapEmpty}</p>:<p className="desktop-map-empty">이 화면에 등록된 장소가 없어요.<br/>지도를 옮기거나 다른 종류를 골라 보세요.</p>)}</div><footer><MapPin size={15}/>지도를 움직이면 목록도 함께 바뀌어요.</footer></aside>}
        {!timelineOpen&&(shareMode?<div className="map-bottom-actions is-sharing"><button className="secondary" onClick={()=>setShareMode(false)}>선택 끝내기</button><button className="primary" onClick={()=>setShareSheet(true)}>공유할 마커 {selectedForSharing(myPhotos,shareIds).length}개 확인</button></div>:!mapTool&&<div className="map-peek">
          {exploreBanner}
          {originControls}
          {carouselPlaces.length>0?<PlaceCardCarousel language={language} diningCoverRevision={placePhotoRevision} places={carouselPlaces} explore={!!exploreSelection} onBrowse={browseCard} onOpen={p=>void openPlace(p)}/>:facilityKind?facilityEmpty:<div className="map-place-preview is-empty"><MapPin size={28}/><span><strong>{bookingFilter?bookingDiscovery.empty:originFilter==='traveler'?'이 화면에 여행자가 올린 장소가 없어요':quickCategory==='food'?'이 주변의 맛집을 기다려요':quickCategory==='event'?'이 화면에 등록된 이벤트가 없어요':'여행할 곳을 찾아볼까요?'}</strong><span>{bookingFilter?bookingDiscovery.mapEmpty:quickCategory==='food'?'맛집 사진과 추천 장소가 여기에 모여요':'지도를 움직이거나 명소를 검색해 보세요.'}</span></span></div>}
        </div>)}
        {timelineOpen&&<Suspense fallback={<p role="status">추억을 모으고 있어요…</p>}><TimelinePanel key={timelineLaunch.sequence} initialDay={timelineLaunch.day} photos={diaryRoute?.photos??myPhotos}
          diary={diaryRoute?.playback} stopPlans={activeStopPlans} language={language} control={timelineControl} onData={setTimelineData} onClose={closeTimeline}
          planAction={diaryRoute?.source?{label:savedCourses.some(course=>course.id===diaryRoute.id)?courseCopy[language].saved:courseCopy[language].save,onSelect:startCourseOnMap}:undefined}
          checklist={activeCourse?{visited:new Set(activeCourse.progress?.visited.map(position=>`${activeCourse.id}-${position}`)),onChange:markCourseStop,
            onReview:()=>openCourseVisit(activeCourse.id),onWriteDiary:writeCourseDiary}:undefined}
          onLocate={focusDiaryStop} onDirections={diaryRoute&&worldConfig?.routingConfigured?routeToDiaryStop:undefined}
          onNearby={diaryRoute?showDiaryStopNearby:undefined} onStopInfo={diaryRoute?setCourseStopInfo:undefined} stopInfoOpen={!!courseStopInfo}
          onWriteDiary={day=>writeDiary('diary',day)} onPhoto={diaryRoute?.playback.plan?setCourseStopInfo:diaryRoute?closeTimeline:setSelected}
          suspended={!!directionsInCourse} active={tab==='map'&&!selected&&!composer&&!courseStopInfo&&!conditions&&!courseDiaryOpen&&!directionsInCourse}/></Suspense>}
      </section>}
      {tab === 'nearby' && <div className="page-inner nearby-page">
        <TravelRegionCard name={center.name} language={language} photoId={regionPhotoId} cover={regionCover} loading={loading} onRefresh={refreshDiscover}
          onMap={()=>focusNearby(center,'nearby-region-card')}
          onShare={()=>openSocial({title:center.name,lat:center.lat,lng:center.lng,cover:regionCover})}/>
        <div className="nearby-layout">
          <Suspense fallback={<p className="weather-card travel-weather" role="status">{labels.weather}…</p>}><NearbyWeather key={discoverQuery} language={language} base={{...center,timeZone:destination.timeZone}}
            fallback={loading?null:weather??null} stops={weatherStops} onStops={setWeatherStops}/></Suspense>
          <div className="nearby-shortcuts" aria-label="주변 바로가기">
            <button type="button" onClick={()=>document.getElementById('nearby-transit')?.scrollIntoView({block:'start'})}><BusFront size={19}/>{language==='ko'?'교통 보기':labels.traffic}</button>
            <button type="button" onClick={()=>document.getElementById('nearby-events-title')?.scrollIntoView({block:'start'})}><CalendarDays size={19}/>{language==='ko'?'행사 보기':labels.events}</button>
          </div>
          <Suspense fallback={<p className="nearby-transit-card" id="nearby-transit" role="status">{nearbyLabels.transitLoading}</p>}><NearbyTransit language={language} point={center} onLocate={item=>focusNearby(item,item.id)}
            onOpenMap={()=>focusNearby(center,'nearby-transit',true)}/></Suspense>
          <RegionalTravelSafety language={language} country={destination.country}/>
          <NearbyEvents key={discoverQuery} headingId="nearby-events-title" language={language} point={center} discover={discover} loading={loading} error={dataError} onRefresh={refreshDiscover} allowCountry
            onOpen={event=>setFestivalDetail({event,receivedAt:discover?.scheduleSnapshotAt,stale:discover?.eventStatus==='stale'})}/>
          {!!discover?.roads.length && <details className="nearby-roads" key={discover.region} open={discover.roads.some(road=>!road.stale) || undefined}>
            <summary>도로 속도 · {discover.roads.every(road=>road.stale)?'과거 수신 자료':'최근 수신 구간'}</summary>
            <div className="roads">{discover.roads.map(road=><div className="road" key={road.id}><span><strong>{road.name}</strong><small>{road.time&&Number.isFinite(Date.parse(road.time))?stamp(road.time):'기준시각 미제공'} · {road.stale?'과거 자료':'최근 수신'}</small></span><span>{road.speed===null?'미제공':`${road.speed} km/h`}</span></div>)}</div>
          </details>}
        </div>
      </div>}
    </main>
    {courseStopInfo&&<Suspense fallback={<div className="sheet-backdrop"><section className="sheet" role="status">{labels.find}…</section></div>}>
      <CourseStopInfo key={courseStopInfo.id} stop={courseStopInfo} plan={activeStopPlans?.get(courseStopInfo.id)} language={language} onClose={closeCourseStopInfo} onConditions={()=>showDiaryStopNearby(courseStopInfo)}/>
    </Suspense>}
    <nav className="bottom-nav" aria-label={labels.nav} lang={language} inert={!!courseStopInfo||courseDiaryOpen}>{tabs.map(item => <button key={item.id} className={tab === item.id ? 'active' : ''} aria-current={tab === item.id ? 'page' : undefined} onPointerDown={item.id === 'map' ? preloadTravelMap : undefined} onFocus={item.id === 'map' ? preloadTravelMap : undefined} onClick={() => { setTab(item.id); setFilter('전체'); }}><TravelProp name={item.art}/><span>{labels[item.id]}</span></button>)}</nav>
    {diaryCompose&&<Suspense fallback={<div className="sheet-backdrop"><section className="sheet" role="status">여행 일기를 펼치고 있어요…</section></div>}>
      <DiaryComposer language={language} kind={diaryCompose.kind} day={diaryCompose.day} course={diaryCompose.course}
        country={diaryCompose.country??preferences.destination} owner={viewer.current} space={photoSpace}
        photos={myPhotos} notes={mapNotes} sharedMarkers={shared.filter(p=>p.registeredPlaceKind&&p.ownsShare)} onClose={()=>{
          setDiaryCompose(null);
          if(courseDiaryOpen)requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.timeline-write-course-diary')?.focus({preventScroll:true}));
        }} onSave={(id,visibility)=>{
          if(courseDiaryOpen){setTimelineOpen(false);setTimelineData(null);setDiaryRoute(null);setTab('home');}
          setDiaryCompose(null);setDiaryView('mine');setDiaryRevision(n=>n+1);openDiaryEntry(id);
          notice(visibility==='PUBLIC'?'여행 글을 공개했어요.':'내 일기에 저장했어요.');
        }}/>
    </Suspense>}
    {bookIntent&&<TravelBook photos={myPhotos} progress={bookProgress} drawOnOpen={bookIntent==='draw'} onClose={()=>setBookIntent(null)}
      onAdd={()=>{setBookIntent(null);setComposer(true)}} onPhoto={photo=>{setBookIntent(null);setSelected(photo)}} onDay={startTimeline}/>}
    {manageShares&&<MyShares space={photoSpace} language={language} onClose={()=>setManageShares(false)} onChanged={()=>void refreshShared()}/>}
    {settingsOpen && <TravelPreferencesSheet onNearby={()=>{setSettingsOpen(false);setTab('nearby');}} language={language} selectedLanguage={preferences.language} destination={preferences.destination} onLanguage={value=>setPreferences(previous=>({...previous,language:value}))} onDestination={chooseDestination} onClose={()=>setSettingsOpen(false)}/>}
    {festivalDetail && <FestivalDetail key={festivalDetail.event.id} event={festivalDetail.event} language={language} receivedAt={festivalDetail.receivedAt} stale={festivalDetail.stale}
      onClose={()=>setFestivalDetail(null)} onLocate={()=>focusNearby({lat:festivalDetail.event.lat!,lng:festivalDetail.event.lng!},festivalDetail.event.id)}
      shareLabel={socialLabels.share}
      onConditions={validCoord(festivalDetail.event.lat,festivalDetail.event.lng)?()=>showPlaceConditions(festivalDetail.event,festivalDetail.event.title):undefined}
      onShare={validCoord(festivalDetail.event.lat,festivalDetail.event.lng)?()=>openSocial({title:festivalDetail.event.title,lat:festivalDetail.event.lat!,lng:festivalDetail.event.lng!}):undefined}/>}
    {noteSheet && <Suspense fallback={<div className="sheet-backdrop"><section className="sheet" role="status">{registrationLabels.register}…</section></div>}><MapNoteSheet key={noteSheet.note.id} note={noteSheet.note} editing={noteSheet.editing} owner={viewer.current} photoSpace={photoSpace} language={language} onSave={saveMapNote} onDelete={()=>deleteMapNote(noteSheet.note.id)} onClose={()=>setNoteSheet(null)}
      onConditions={()=>showPlaceConditions(noteSheet.note,noteSheet.note.title)}
      shareLabel={socialLabels.share} onSocialShare={photo=>openSocial({title:noteSheet.note.title,lat:noteSheet.note.lat,lng:noteSheet.note.lng,privateRecord:true,loadPhoto:photo?async()=>photo:undefined})}/></Suspense>}
    {composer&&<Suspense fallback={<div className="sheet-backdrop"><section className="sheet" role="status">{journalLabels.record}…</section></div>}>
      <PhotoComposer photoSpace={photoSpace} language={language} places={places} initialCenter={tab==='map'?registrationCenter:center}
        onBrowseGallery={gallery.available?()=>{setComposer(false);setGalleryPicker(true);}:undefined} onClose={()=>setComposer(false)} onSaved={finishPhotoSave}/>
    </Suspense>}
    {selected&&<div className="sheet-backdrop"><section className="detail-sheet sheet" role="dialog" aria-modal="true" lang={language}
      aria-label={selected.registeredPlaceKind?photoLabels.place:photoLabels.details}>
      <div className="sheet-handle"/>
      <header className="sheet-header">
        <div className="place-detail-labels">
          {selected.registeredPlaceKind&&!selected.local&&<em className="place-origin-tag" data-origin="traveler">{mapSearchCopy[language].traveler}</em>}
          <span className="detail-category">{selected.registeredPlaceKind?registeredNames[selected.registeredPlaceKind]:photoCategories[selected.category]} · {selected.local?photoLabels.local:selected.author}</span>
        </div>
        <button type="button" className="icon-button" disabled={action} onClick={()=>setSelected(null)} aria-label={searchCopy[language].close}><X/></button>
      </header>
      {selected.photoUrl&&<img className="detail-image" src={selected.deviceMediaId?deviceImageUrl(selected.deviceMediaId,true):selected.photoUrl} alt={travelPhotoTitle(selected,language)}/>}
      <div className="detail-copy">
        <span className="place-label"><MapPin size={14}/>{(selected.local&&!selected.registeredPlaceKind?photoLocationText(selected.location,language):selected.location)||photoLabels.noLocation}</span>
        {selected.registeredPlaceKind&&!selected.local
          ?<TranslatablePlaceText key={selected.id} id={selected.id} title={travelPhotoTitle(selected,language)} description={selected.memo} date={date(selected.takenAt,language)} owner={viewer.current} target={translationLanguage} language={language}/>
          :<><h2>{travelPhotoTitle(selected,language)}</h2>{selected.memo&&<p>{selected.memo}</p>}<small>{date(selected.takenAt,language)}</small></>}
      </div>
      {selected.registeredPlaceKind&&selected.markerGrowth&&!selected.local&&<MarkerRecommendation key={selected.id} id={selected.id}
        growth={selected.markerGrowth} category={REGISTERED_PLACE_LABELS[selected.registeredPlaceKind]} mine={!!selected.ownsShare}
        onChanged={growth=>{applyMarkerGrowth(selected.id,growth);void refreshShared();}}/>}
      {selectedHasLocation&&<>
        <button type="button" className="secondary full" aria-haspopup="dialog" onClick={()=>showPlaceConditions(selected,travelPhotoTitle(selected,language))}><CloudSun size={18}/>{courseNearbyCopy[language].open}</button>
        <button type="button" className="secondary full" onClick={()=>goMap(selected)}><MapPin size={18}/>{placeActionCopy[language].map}</button>
        <button type="button" className="secondary full" onClick={()=>openSocial({title:travelPhotoTitle(selected,language),lat:selected.lat!,lng:selected.lng!,privateRecord:selected.local,
          loadPhoto:selected.local?async()=>{
            const picture=await fetch(selected.deviceMediaId?deviceImageUrl(selected.deviceMediaId,true):selected.photoUrl);
            if(!picture.ok)throw Error('Unable to read photo');
            return picture.blob();
          }:undefined})}><Share2 size={18}/>{socialLabels.share}</button>
      </>}
      {!selected.local&&<PhotoReport photoId={selected.id} language={language} contentName={selected.registeredPlaceKind?'장소':'사진'}
        onReported={message=>{setSelected(null);notice(message);void refreshShared();}}/>}
      {selected.local&&!selected.sharedId&&selectedHasLocation&&<button type="button" className="secondary full"
        onClick={()=>{toggleShare(selected);setSelected(null);setShareMode(true);setMapScope('mine');setTab('map');}}>
        {shareIds.includes(selected.id)?photoLabels.unselectPin:photoLabels.selectPin}
      </button>}
      {selected.deviceMediaId&&<>
        <p className="privacy-note">{photoLabels.galleryOriginal}</p>
        <button type="button" className="primary full" disabled={action} onClick={keepDevicePhoto}>{action?photoLabels.saving:photoLabels.keepRecord}</button>
      </>}
      {selected.local&&!selected.deviceMediaId&&<>
        <button type="button" className="secondary full" disabled={action} onClick={()=>setEditLocation(value=>!value)}><MapPin size={18}/>{selectedHasLocation?photoLabels.editLocation:photoLabels.addLocation}</button>
        {editLocation&&<>
          <p className="muted">{photoLabels.locationHint}</p>
          <div className="pick-map"><Suspense fallback={<p role="status">{photoLabels.showMap}</p>}>
            <TravelMap compact language={language} center={selectedHasLocation?{lat:selected.lat!,lng:selected.lng!}:center} draft={draftLocation} onPick={setDraftLocation}/>
          </Suspense></div>
          {selected.sharedId&&<label><input type="checkbox" checked={syncLocation} onChange={e=>setSyncLocation(e.target.checked)}/> {photoLabels.syncLocation}</label>}
          <button type="button" className="primary full" disabled={action||!draftLocation} onClick={updateLocation}>{photoLabels.saveLocation}</button>
        </>}
        <button type="button" className="primary full" disabled={action||(!selected.sharedId&&!selectedHasLocation)}
          onClick={()=>{if(selected.sharedId){setSelected(null);setManageShares(true);}else setConfirmShare(true);}}>
          {selected.sharedId?<Check size={18}/>:<Send size={18}/>} {selected.sharedId?photoLabels.manage:photoLabels.sharePhoto}
        </button>
        {!selectedHasLocation&&<p className="privacy-note">{photoLabels.needsLocation}</p>}
        {confirmShare&&<div className="confirmation">
          <p>{photoLabels.confirmShare}</p>
          <button type="button" className="primary" disabled={action} onClick={publish}>{action?photoLabels.saving:photoLabels.publish}</button>
          <button type="button" className="text-button" disabled={action} onClick={()=>setConfirmShare(false)}>{photoLabels.cancel}</button>
        </div>}
        <button type="button" className="delete-button" onClick={()=>setConfirmDelete(true)} disabled={action}><Trash2 size={15}/>{photoLabels.delete}</button>
        {confirmDelete&&<div className="confirmation">
          <p>{photoLabels.confirmDelete}{selected.sharedId&&' '+photoLabels.sharedStays}</p>
          <button type="button" className="secondary" disabled={action} onClick={remove}>{photoLabels.deleteConfirm}</button>
          <button type="button" className="text-button" disabled={action} onClick={()=>setConfirmDelete(false)}>{photoLabels.cancel}</button>
        </div>}
      </>}
    </section></div>}
    {galleryPicker&&<Suspense fallback={<div className="sheet-backdrop"><section className="sheet" role="status">{journalLabels.addPhoto}…</section></div>}>
      <GalleryPicker language={language} gallery={gallery} initial={gallerySelection} onClose={()=>setGalleryPicker(false)} onRegister={(selection,summary)=>{
      setGallerySelection(selection);setGalleryPicker(false);setMapScope('mine');setFilter('전체');
      const chosen = selectedGalleryPhotos(gallery.photos, selection), located = chosen.filter(p => validCoord(p.lat, p.lng));
      if (located.length) { setMapSelected(located[0]);setMapFocus(n => n + 1);setTab('map'); } else setTab('mine');
      notice(summary);
    }}/></Suspense>}
    {cameraList && <div className="sheet-backdrop"><section className="sheet" role="dialog" aria-modal="true" aria-label="CCTV 위치 목록"><header className="sheet-header"><h2>CCTV 위치 {catalog.total.toLocaleString()}곳</h2><button className="icon-button" onClick={() => setCameraList(false)} aria-label="닫기"><X/></button></header><label className="layer-toggle"><input type="checkbox" checked={showCameras} onChange={e=>setShowCameras(e.target.checked)}/>지도에 CCTV 표시</label><div className="camera-scope-fields"><label>국가<select aria-label="CCTV 국가" value={catalog.country} onChange={e=>{catalog.chooseCountry(e.target.value);setShowCameras(true)}}><option value="">제공 국가 전체</option>{catalog.countries.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>{catalog.regions.length>1&&<label>지역<select aria-label="CCTV 주 또는 지역" value={catalog.region} onChange={e=>catalog.chooseRegion(e.target.value)}><option value="">전체 지역</option>{catalog.regions.map(r=><option key={r.code} value={r.code}>{r.name}</option>)}</select></label>}</div><button className="primary full" onClick={()=>{setShowCameras(true);setCameraList(false)}}>선택 지역을 지도에서 보기</button><p className="muted">{catalog.overview?'국가·지역을 선택하면 개별 CCTV가 나타나요.':'현재 선택 지역의 공개 CCTV 목록 · 재생 상태는 연결할 때 확인해요.'}</p>{catalog.notice&&<p className="privacy-note">{catalog.notice}</p>}<input className="camera-search" aria-label="CCTV 지역 또는 이름 검색" placeholder="지역 또는 CCTV 이름" value={cameraQuery} onChange={e => setCameraQuery(e.target.value)}/><div className="chips camera-regions">{['전체'].map(city => <button key={city} onClick={() => setCameraQuery(city === '전체' ? '' : city)}>{city}</button>)}</div><div className="camera-list">{[...visibleCameras].sort((a,b) => haversineDistanceKm(center.lat, center.lng, a.lat, a.lng) - haversineDistanceKm(center.lat, center.lng, b.lat, b.lng)).slice(0,cameraLimit).map(c => <button key={c.id} onClick={() => { setCameraList(false); openCamera(c); }}><strong>{c.name}</strong><small>{c.place}{c.overview?` · ${c.count?.toLocaleString()}곳`:c.mediaType==='image'?' · 사진형 CCTV':''}</small></button>)}</div>{visibleCameras.length>cameraLimit&&<button className="secondary full" onClick={()=>setCameraLimit(n=>n+60)}>CCTV 더 보기</button>}</section></div>}
    {camera && <div className="sheet-backdrop"><section className="sheet camera-detail" role="dialog" aria-modal="true" aria-label="CCTV 안내"><header className="sheet-header"><span className="detail-category">CCTV · {camera.place}</span><button className="icon-button" onClick={() => setCamera(null)} aria-label="닫기"><X/></button></header><h2>{camera.name}</h2><Suspense fallback={<p role="status">영상 플레이어를 열고 있어요…</p>}><CctvPlayer cameraId={camera.id}/></Suspense><button className="secondary full" onClick={() => { setShowCameras(true); setMapSelected({ id: camera.id, lat: camera.lat, lng: camera.lng } as Moment); setMapFocus(n => n + 1); setCamera(null); setTab('map'); }}>주변을 3D로 보기</button><small>{camera.attribution}{camera.licenseUrl&&<> · <a href={camera.licenseUrl} target="_blank" rel="noreferrer">이용 조건</a></>}</small></section></div>}
    {registration&&<Suspense fallback={<p role="status">{registrationLabels.add}…</p>}><MapRegistration language={language} onClose={()=>setRegistration(false)} onPhoto={()=>{setRegistration(false);setComposer(true)}} onRegister={()=>{setRegistration(false);if(!flagPosition)toggleFlag()}} onPlace={kind=>{setRegistration(false);setObjectStartKind(kind);setObjectShop(true)}} onBusiness={()=>{setRegistration(false);setBusinessCenter(true)}} onWallet={()=>{setRegistration(false);setObjectStartKind(undefined);setObjectShop(true)}}/></Suspense>}
    {businessCenter&&!requestSheet&&<Suspense fallback={<p role="status">매장 관리를 여는 중…</p>}><BusinessCenter center={registrationCenter} country={destinations[preferences.destination].country} timeZone={destinations[preferences.destination].timeZone} currency={({KR:'KRW',JP:'JPY',TW:'TWD'} as const)[preferences.destination]} photoSpace={photoSpace} onRequests={()=>setRequestSheet({role:'owner'})} onClose={()=>setBusinessCenter(false)} onChanged={()=>{void refreshShared();viewportPlaces.reload()}}/></Suspense>}
    {objectShop&&<Suspense fallback={<p role="status">건물 상점을 열고 있어요…</p>}><ObjectShop center={registrationCenter} initialKind={objectStartKind} onClose={()=>{setObjectShop(false);setObjectStartKind(undefined)}} onPlaced={p=>{setObjectShop(false);setObjectStartKind(undefined);setOriginFilter('all');setQuickCategory('all');setObjects(old=>[p,...old.filter(o=>o.id!==p.id)]);setPlaceDetail(p);setMapSelected({id:p.id,lat:p.lat,lng:p.lng} as Moment);setMapFocus(n=>n+1);setTab('map');void refreshShared()}}/></Suspense>}
    {shareSheet&&<Suspense fallback={<p role="status">공유 선택 화면을 열고 있어요…</p>}><ShareSheet photos={myPhotos} ids={shareIds} onToggle={toggleShare} onClose={()=>setShareSheet(false)} onPublish={publishSelection} busy={shareBusy} progress={shareProgress}/></Suspense>}
    {placeList&&<Suspense fallback={<p role="status">명소를 찾고 있어요…</p>}><PlaceBrowser key={directoryScope?JSON.stringify(directoryScope):'map-search'} language={language} initialScope={directoryScope??initialSearchScope} themeRegion={themeBrowsing?regionLabel(center,language):undefined} naturalEntry={!directoryScope?{label:regionLabel(center,language),bounds:themeAreaBounds(center)}:undefined} covered={placeBrowserCovered} onClear={()=>{setTourismSelection(null);setPlaceFilter('전체');setShowPlaces(true);setPlaceList(false);}} selection={!directoryScope&&!tourismSelection?.scope.theme&&(tourismSelection?.scope.facility??null)===facilityKind?tourismSelection:null} bounds={mapBounds} visible={showPlaces} setVisible={setShowPlaces} onClose={()=>setPlaceList(false)} onApply={applyTourism} onSelect={(p,selection)=>{const markers=selection.result.markers.some(m=>m.id===p.id)?selection.result.markers:[...selection.result.markers.slice(0,599),p];applyTourism({...selection,result:{...selection.result,markers}},false);if(p.registeredMarker)setSelected({...p.registeredMarker,photoUrl:apiAssetUrl(p.registeredMarker.photoUrl)});else setPlaceDetail(p)}}/></Suspense>}
    {placeDetail?.visitorFacility&&<VisitorFacilityDetail place={placeDetail} language={language} onConditions={validCoord(placeDetail.lat,placeDetail.lng)?()=>showPlaceConditions(placeDetail,placeDetail.name):undefined} onClose={()=>setPlaceDetail(null)} onShare={()=>openSocial(facilitySharePlace(placeDetail))} onLocate={()=>locatePlace(placeDetail)} onDirections={worldConfig?.routingConfigured?()=>routeToPlace(placeDetail):undefined} onPassportOffices={()=>openDirectory({...DEFAULT_TOURISM_SCOPE,facility:'diplomatic',query:'여권'})}/>}
    {placeDetail&&!placeDetail.visitorFacility&&<div className="sheet-backdrop" inert={!!requestSheet} aria-hidden={requestSheet?true:undefined}><section className="sheet place-story" role="dialog" aria-modal="true" aria-label={placeActionCopy[language].details}><header className="sheet-header"><div className="place-detail-labels"><em className="place-origin-tag" data-origin={placeOrigin(placeDetail)}>{mapSearchCopy[language][placeOrigin(placeDetail)]}</em><span className="detail-category">{placeDetail.communityObject?OBJECT_KINDS[placeDetail.communityObject.kind].name:placeCategory(placeDetail)} · {placeDetail.communityObject?'함께 키우는 장소':placeDetail.country||'대한민국'}</span></div><button className="icon-button" aria-label={placeList ? placeActionCopy[language].back : searchCopy[language].close} autoFocus disabled={placeBusy} onClick={()=>setPlaceDetail(null)}>{placeList ? <ChevronLeft/> : <X/>}</button></header><TranslatablePlaceText key={placeDetail.id} id={placeDetail.id} title={placeDetail.name} description={placeDetail.description} business={placeDetail.business} story={placeDetail.originStory} tip={placeDetail.photoTip} owner={viewer.current} target={translationLanguage} language={language}><PlaceRepresentativePhoto key={placeDetail.id} id={placeDetail.id} name={placeDetail.name} businessPhoto={placeDetail.business?.coverPhotoUrl} community={!!placeDetail.communityObject||!!placeDetail.business} dining={!!placeDetail.diningKind} revision={placeDetail.diningKind?placePhotoRevision:0}/>{placeDetail.business?.requestMode&&placeDetail.business.requestMode!=='off'&&
        <button type="button" className="primary full business-request-entry" onClick={()=>{if(placeDetail.business)setRequestSheet({venue:placeDetail.business,name:placeDetail.name,startKind:bookingFilter?'booking':undefined});}}><CalendarDays size={18}/>{placeDetail.business.requestMode==='book'?(bookingFilter?bookingDiscovery.filter:requestLabels.entry):requestLabels.question}</button>}</TranslatablePlaceText>{placeDetail.cafeVisitInfo&&<CafeVisitDetails info={placeDetail.cafeVisitInfo} language={language}/>}
      {validCoord(placeDetail.lat,placeDetail.lng)&&<button type="button" className="secondary full" onClick={()=>openSocial({title:placeDetail.name,lat:placeDetail.lat,lng:placeDetail.lng})}><Share2 size={18}/>{socialLabels.share}</button>}{placeDetail.address&&<p className="place-label"><MapPin size={14}/>{placeDetail.address}</p>}<button className="secondary full" aria-pressed={bookmarks.some(p=>p.id===placeDetail.id)} onClick={()=>toggleBookmark(placeDetail)}>{bookmarks.some(p=>p.id===placeDetail.id)?placeActionCopy[language].unbookmark:placeActionCopy[language].bookmark}</button>{validCoord(placeDetail.lat,placeDetail.lng)&&<button type="button" className="secondary full" aria-haspopup="dialog" disabled={placeBusy} onClick={()=>showPlaceConditions(placeDetail,placeDetail.name)}><CloudSun size={18}/>{courseNearbyCopy[language].open}</button>}{placeDetail.communityObject&&<ObjectGrowth id={placeDetail.id} object={placeDetail.communityObject} onChanged={async()=>{await refreshObjects();const r=await apiFetch(`/api/v2/objects/${encodeURIComponent(placeDetail.id)}`,{headers:{'X-Traveler-Key':viewer.current}});if(!r.ok)throw Error('추천 결과를 다시 불러와 주세요.');const d=await r.json();setPlaceDetail(p=>p?.id===d.place.id?d.place:p)}}/>}{placeDetail.communityObject?<small>여행자가 설치한 공유 장소 · {placeDetail.createdBy}</small>:placeDetail.sourceName?<small>{placeDetail.sourceName}</small>:<small>기존 여행 소개 자료 · 운영 정보는 방문 전 확인해 주세요.</small>}{placeDetail.sourceDate&&<small className="tourism-detail-source">자료 기준 {placeDetail.sourceDate} · 방문 가능 여부는 제공처에서 확인해 주세요.</small>}<button className="secondary full" disabled={placeBusy} onClick={()=>locatePlace(placeDetail)}><MapPin size={17}/>{placeActionCopy[language].map3d}</button>{worldConfig?.routingConfigured&&<button type="button" className="secondary full" disabled={placeBusy}
      onClick={()=>routeToPlace(placeDetail)}><Route size={17}/>{placeActionCopy[language].route}</button>}<Suspense fallback={<p>사진 이야기를 열고 있어요…</p>}><PlaceCommunity key={placeDetail.id} place={placeDetail} photoSpace={photoSpace} language={language} translationLanguage={translationLanguage} onPublished={()=>{if(placeDetail.diningKind)setPlacePhotoRevision(revision=>revision+1);void refreshShared();}} onBusy={setPlaceBusy}/></Suspense></section></div>}
    {requestSheet&&<Suspense fallback={<p role="status">{requestLabels.loading}</p>}><BusinessRequestSheet key={'role' in requestSheet?requestSheet.notificationId??requestSheet.role:requestSheet.venue.id} initial={requestSheet} language={language} target={translationLanguage} ownerKey={viewer.current} space={photoSpace} onClose={()=>setRequestSheet(null)}/></Suspense>}
    {bookingNotificationsOpen&&<BookingNotificationSheet feed={bookingFeed} language={language} onClose={closeBookingNotifications} onOpen={item=>void openBookingNotification(item)}/>}
    {bookingFeed.preview&&!bookingNotificationsOpen&&!requestSheet&&!businessCenter&&!placeList&&!placeDetail&&!selected&&!composer&&!settingsOpen&&!registration&&!socialPlace&&!objectShop&&!galleryPicker&&!shareSheet&&!diaryCompose&&!noteSheet&&!camera&&!cameraList&&!timelineOpen&&!artViewer&&
      <BookingNotificationPreview item={bookingFeed.preview} language={language} busy={bookingFeed.reading} onClose={bookingFeed.dismiss} onOpen={()=>{if(bookingFeed.preview)void openBookingNotification(bookingFeed.preview);}}/>}
    {socialPlace && <SocialShareSheet place={socialPlace} language={language} toss={photoSpace!==null} onClose={closeSocial} onLocate={()=>{setSocialPlace(null);setSelected(null);setPlaceDetail(null);setPlaceList(false);setNoteSheet(null);focusNearby(socialPlace,'shared-place-preview');}}/>}
    {conditions&&<PlaceConditions place={conditions} language={language} onClose={()=>setConditions(null)}/>}
    {toast && <div className="toast" role="status">{toast}</div>}
    {moaGuide&&<MoaGuide language={language} courses={savedCourses} owner={viewer.current} space={photoSpace} onClose={()=>setMoaGuide(false)}
      onCourses={()=>{setMoaGuide(false);requestAnimationFrame(()=>document.getElementById('weekend-courses-title')?.focus());}}
      onCamera={()=>{setMoaGuide(false);setComposer(true);}}
      onTrips={()=>{setMoaGuide(false);openSavedCourses();}}
      onMap={(entry,day)=>{setMoaGuide(false);void showDiaryOnMap({entry,play:false,plan:{day},returnTo:'moa'});}}
      onModel={()=>{setMoaGuide(false);setArtViewer('travel-rabbit');}}/>}
    {artViewer&&<Suspense fallback={<div className="sheet-backdrop"><section className="sheet" role="status">여행 친구를 불러오고 있어요…</section></div>}><G1ModelViewer initial={artViewer} onClose={()=>setArtViewer(null)}/></Suspense>}
  </div>;
}
