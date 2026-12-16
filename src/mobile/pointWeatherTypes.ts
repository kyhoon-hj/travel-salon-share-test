import type {DiscoverData} from './types.ts';

export type PointWeatherHour = NonNullable<DiscoverData['weather']> & {
  wind: number | null;
  rain: number | null;
  rainHours: number;
};
