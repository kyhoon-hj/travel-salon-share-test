import type { SpotThemeId, SpotTypeId } from '../utils/themes.ts';
import type {MarkerGrowth,RegisteredPlaceKind} from '../mobile/registeredPlaces.ts';
import type {PlaceBusiness} from '../mobile/businessTypes.ts';

export type PhotoSourceType = 'EXIF_VERIFIED' | 'MAP_PINNED';

export type PhotoVisibility = 'PUBLIC' | 'PRIVATE';

export type AppTab = 'world' | 'journal' | 'codex';

export type MapLayerStyle = 'satellite' | 'satellite-labels' | 'terrain-relief';

export type ClimateTimeMode = 'auto' | 'day' | 'sunset' | 'night';

export interface Place {
  business?: PlaceBusiness;
  id: string;
  cityId: string;
  cityName: string;
  province: string;
  country?: string;
  name: string;
  category: string;
  spotType?: SpotTypeId;
  theme?: SpotThemeId;
  pointValue?: number;
  lat: number;
  lng: number;
  specialtyMaterial: string;
  description: string;
  originStory?: string;
  eventInfo?: string;
  isFeatured: number;
  isPromoted?: boolean;
  isUserCreated?: boolean;
  createdBy?: string;
  createdAt?: string;
  photoCount?: number;
}

export interface TravelPhoto {
  id: string;
  registeredPlaceKind?: RegisteredPlaceKind;
  markerGrowth?: MarkerGrowth;
  title: string;
  memo: string;
  lat: number;
  lng: number;
  elevation: number;
  placeId: string | null;
  regionName: string;
  sourceType: PhotoSourceType;
  visibility: PhotoVisibility;
  authorName: string;
  ownerKey: string;
  photoUrl: string;
  cameraModel: string | null;
  exifIso: number | null;
  exifAperture: string | null;
  exifFocalLength: string | null;
  takenAt: string | null;
  hasExifGps: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  ratingSum?: number;
  myRating?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExplorationEntry {
  placeId: string;
  placeName: string;
  cityName: string;
  province: string;
  country: string;
  category: string;
  spotType: SpotTypeId;
  theme: SpotThemeId;
  pointValue: number;
  specialtyMaterial: string;
  description: string;
  originStory: string;
  eventInfo: string;
  lat: number;
  lng: number;
  isPromoted: boolean;
  isUserCreated: boolean;
  createdBy: string;
  discovered: boolean;
  humanVerified: boolean;
  stampedByMe: boolean;
  myPointsFromSpot: number;
  photoCount: number;
  latestPhotoUrl: string | null;
  updatedAt: string;
}

export interface SpotStampItem {
  id: string;
  placeId: string;
  placeName: string;
  stampType: 'GPS_STAMP' | 'PHOTO_SHARE' | 'SPOT_DISCOVERY' | 'RATING_BONUS';
  pointsEarned: number;
  distanceMeters: number | null;
  createdAt: string;
}

export interface TravelerRewards {
  totalPoints: number;
  stampedCount: number;
  gpsVerifiedCount: number;
  recentStamps: SpotStampItem[];
}

export interface RecognizedSpotReward {
  placeId: string;
  placeName: string;
  points: number;
  isFirstStamp: boolean;
  isGpsVerified: boolean;
  distanceMeters: number | null;
}

export interface RewardSummary {
  totalPointsEarned: number;
  recognizedSpots: RecognizedSpotReward[];
}

export interface ClimateStatus {
  phase: 'day' | 'sunset' | 'night';
  label: string;
  progress: number;
  season: string;
}

export interface TravelFeedItem {
  eventId: string;
  eventType: 'PHOTO_RECORDED' | 'SPOT_REGISTERED' | 'PHOTO_SHARED' | 'PHOTO_DELETED';
  actorName: string;
  targetTitle: string;
  regionName: string;
  occurredAt: string;
}

export interface WorldOverviewResponse {
  places: Place[];
  photos: TravelPhoto[];
  exploration: ExplorationEntry[];
  rewards: TravelerRewards;
  feed: TravelFeedItem[];
  climate: ClimateStatus;
}
