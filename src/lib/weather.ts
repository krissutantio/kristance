/**
 * Free, zero-GPS Open-Meteo geocoding & weather client for Partner Pulse.
 * No API key, no credit card, no browser geolocation permission.
 */

import { readOfflineCache, writeOfflineCache } from './offlineCache';
import { WEATHER_CACHE_FRESH_MS, WEATHER_CACHE_STALE_MS } from './pulse';

export interface CityOption {
  label: string;
  lat: number;
  lon: number;
  timezone?: string;
  city?: string;
  country?: string;
  countryCode?: string;
}

export interface CachedWeather {
  tempC: number;
  weatherCode: number;
  isDay: boolean;
  fetchedAt: number;
}

interface GeocodingResult {
  name: string;
  admin1?: string;
  country_code?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export async function searchCities(query: string): Promise<CityOption[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Reconnect to search for a city.');
  }

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Could not reach the city lookup service right now.');
  }
  const json = (await res.json()) as { results?: GeocodingResult[] };
  return (json.results ?? []).map((item) => {
    const parts = [item.name];
    if (item.admin1 && item.admin1 !== item.name) parts.push(item.admin1);
    if (item.country_code) parts.push(item.country_code);
    else if (item.country) parts.push(item.country);
    return {
      label: parts.join(', '),
      lat: Number(item.latitude.toFixed(2)),
      lon: Number(item.longitude.toFixed(2)),
      timezone: item.timezone,
      city: item.name,
      country: item.country || item.country_code,
      countryCode: item.country_code,
    };
  });
}

function weatherCacheKey(lat: number, lon: number): string {
  return `weather:${lat.toFixed(2)},${lon.toFixed(2)}`;
}

export async function fetchCurrentWeather(
  lat: number,
  lon: number,
): Promise<CachedWeather | null> {
  const key = weatherCacheKey(lat, lon);
  const cached = readOfflineCache<CachedWeather>(key);
  const now = Date.now();

  if (cached && now - cached.fetchedAt < WEATHER_CACHE_FRESH_MS) {
    return cached;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return cached && now - cached.fetchedAt < WEATHER_CACHE_STALE_MS ? cached : null;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,weather_code,is_day&temperature_unit=celsius`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Weather unavailable');
    const json = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        weather_code?: number;
        is_day?: number;
      };
    };
    const curr = json.current;
    if (!curr || typeof curr.temperature_2m !== 'number') {
      throw new Error('Malformed weather payload');
    }
    const next: CachedWeather = {
      tempC: curr.temperature_2m,
      weatherCode: typeof curr.weather_code === 'number' ? curr.weather_code : 2,
      isDay: curr.is_day !== 0,
      fetchedAt: now,
    };
    writeOfflineCache(key, next);
    return next;
  } catch {
    return cached && now - cached.fetchedAt < WEATHER_CACHE_STALE_MS ? cached : null;
  }
}
