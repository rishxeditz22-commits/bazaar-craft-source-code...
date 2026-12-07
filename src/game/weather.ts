import { getHallBounds, getStorageRoomBounds } from './placement';
import type { WeatherType } from './types';

export const WEATHER_SEQUENCE: readonly WeatherType[] = ['clear', 'overcast', 'rainy'];

export interface WeatherProfile {
  id: WeatherType;
  label: string;
  shortLabel: string;
  pedestrianDensityMultiplier: number;
  pedestrianWalkSpeedMultiplier: number;
  shelterSeekChance: number;
  entranceTrafficMultiplier: number;
  customerCapDelta: number;
  rainIntensity: number;
  overcastFactor: number;
  windFactor: number;
}

const WEATHER_PROFILES: Record<WeatherType, WeatherProfile> = {
  clear: {
    id: 'clear',
    label: 'Clear Sky',
    shortLabel: 'Clear',
    pedestrianDensityMultiplier: 1.0,
    pedestrianWalkSpeedMultiplier: 1.0,
    shelterSeekChance: 0,
    entranceTrafficMultiplier: 1.0,
    customerCapDelta: 0,
    rainIntensity: 0,
    overcastFactor: 0,
    windFactor: 1.0,
  },
  overcast: {
    id: 'overcast',
    label: 'Overcast',
    shortLabel: 'Overcast',
    pedestrianDensityMultiplier: 0.85,
    pedestrianWalkSpeedMultiplier: 1.12,
    shelterSeekChance: 0.08,
    entranceTrafficMultiplier: 0.84,
    customerCapDelta: -1,
    rainIntensity: 0,
    overcastFactor: 1.0,
    windFactor: 1.45,
  },
  rainy: {
    id: 'rainy',
    label: 'Rainy Day',
    shortLabel: 'Rainy',
    pedestrianDensityMultiplier: 0.54,
    pedestrianWalkSpeedMultiplier: 1.46,
    shelterSeekChance: 0.55,
    entranceTrafficMultiplier: 0.56,
    customerCapDelta: -2,
    rainIntensity: 1.0,
    overcastFactor: 1.0,
    windFactor: 1.95,
  },
};

export function normalizeWeather(value: unknown): WeatherType {
  if (value === 'clear' || value === 'overcast' || value === 'rainy') {
    return value;
  }
  return 'clear';
}

export function getWeatherProfile(weather: WeatherType): WeatherProfile {
  return WEATHER_PROFILES[weather] ?? WEATHER_PROFILES.clear;
}

export function getNextWeather(current: WeatherType): WeatherType {
  const idx = WEATHER_SEQUENCE.indexOf(current);
  return WEATHER_SEQUENCE[(idx + 1) % WEATHER_SEQUENCE.length];
}

export function pickDailyWeather(dayNumber: number, previousWeather?: WeatherType): WeatherType {
  const safeDay = Math.max(1, Math.trunc(dayNumber));
  if (safeDay === 1 && !previousWeather) return 'clear';
  const pattern: WeatherType[] = ['clear', 'overcast', 'clear', 'rainy', 'overcast', 'rainy', 'clear'];
  let candidate = pattern[(safeDay - 1) % pattern.length];
  if (previousWeather && candidate === previousWeather) {
    candidate = getNextWeather(candidate);
  }
  return candidate;
}

export function computeWeatherPedestrianCount(baseCount: number, weather: WeatherType): number {
  const profile = getWeatherProfile(weather);
  return Math.max(4, Math.round(baseCount * profile.pedestrianDensityMultiplier));
}

export function computeWeatherEntranceSpawnInterval(
  baseMinSec: number,
  baseJitterSec: number,
  weather: WeatherType,
  randomFn: () => number = Math.random,
): number {
  const profile = getWeatherProfile(weather);
  const raw = baseMinSec + randomFn() * baseJitterSec;
  return raw / Math.max(0.25, profile.entranceTrafficMultiplier);
}

export function computeEffectiveCustomerCap(baseCap: number, weather: WeatherType): number {
  const profile = getWeatherProfile(weather);
  return Math.max(2, baseCap + profile.customerCapDelta);
}

export function isPointUnderStoreCanopyOrRoof(
  x: number,
  z: number,
  hallTier: number,
  storageTier = 1,
): boolean {
  const hall = getHallBounds(hallTier);
  const pad = 0.25;
  if (
    x >= hall.minX - pad &&
    x <= hall.maxX + pad &&
    z >= hall.minZ - pad &&
    z <= hall.maxZ + pad
  ) {
    return true;
  }
  const storage = getStorageRoomBounds(hallTier, storageTier);
  if (
    x >= storage.minX - pad &&
    x <= storage.maxX + pad &&
    z >= storage.minZ - pad &&
    z <= storage.maxZ + pad
  ) {
    return true;
  }
  // Storefront awning / canopy overhang (z = 4.0 .. 5.15 across storefront width)
  if (x >= hall.minX - 0.15 && x <= hall.maxX + 0.15 && z >= hall.maxZ && z <= 5.15) {
    return true;
  }
  return false;
}
