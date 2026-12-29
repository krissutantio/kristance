import { useState } from 'react';
import { CloudSun, MapPin, Search, X } from 'lucide-react';
import { updateMyWeatherSettings } from '../lib/pulseApi';
import { formatError, type Profile } from '../lib/supabase';
import { searchCities, type CityOption } from '../lib/weather';

interface WeatherCityCardProps {
  profile: Profile;
  onUpdated: () => void;
}

export function WeatherCityCard({ profile, onUpdated }: WeatherCityCardProps) {
  const [unit, setUnit] = useState<'F' | 'C'>(profile.temp_unit === 'C' ? 'C' : 'F');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CityOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setError(null);
    setMessage(null);
    setSearching(true);
    try {
      const found = await searchCities(query);
      setResults(found);
      if (found.length === 0) {
        setMessage('No matching cities found — try another spelling.');
      }
    } catch (err) {
      setError(formatError(err, 'Could not search cities right now.'));
    } finally {
      setSearching(false);
    }
  };

  const handlePickCity = async (city: CityOption) => {
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      await updateMyWeatherSettings({
        userId: profile.id,
        city: city.label,
        lat: city.lat,
        lon: city.lon,
        tempUnit: unit,
        timezone: city.timezone ?? null,
      });
      setResults([]);
      setQuery('');
      setMessage(`Saved ${city.label}.`);
      onUpdated();
    } catch (err) {
      setError(formatError(err, 'Could not save your city.'));
    } finally {
      setSaving(false);
    }
  };

  const handleUnitChange = async (nextUnit: 'F' | 'C') => {
    setUnit(nextUnit);
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      await updateMyWeatherSettings({
        userId: profile.id,
        city: profile.weather_city ?? null,
        lat: typeof profile.weather_lat === 'number' ? profile.weather_lat : null,
        lon: typeof profile.weather_lon === 'number' ? profile.weather_lon : null,
        tempUnit: nextUnit,
      });
      onUpdated();
    } catch (err) {
      setError(formatError(err, 'Could not update temperature unit.'));
    } finally {
      setSaving(false);
    }
  };

  const handleClearCity = async () => {
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      await updateMyWeatherSettings({
        userId: profile.id,
        city: null,
        lat: null,
        lon: null,
        tempUnit: unit,
      });
      setMessage('Cleared your city.');
      onUpdated();
    } catch (err) {
      setError(formatError(err, 'Could not clear city.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title inline-icon" style={{ gap: 7 }}>
            <CloudSun size={19} strokeWidth={2} aria-hidden="true" />
            <span>Weather &amp; City</span>
          </h2>
          <p className="card-desc">
            City-level weather only — never uses GPS or location tracking.
          </p>
        </div>
      </div>

      {error && <div className="notice notice-danger">{error}</div>}
      {message && <div className="notice notice-sage">{message}</div>}

      <div className="diag-row" style={{ paddingTop: 0 }}>
        <span className="diag-key">Your city</span>
        <span className="diag-val">{profile.weather_city || 'Not set'}</span>
      </div>
      <div className="diag-row" style={{ paddingTop: 0 }}>
        <span className="diag-key">Your time zone</span>
        <span className="diag-val">
          {profile.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}
        </span>
      </div>

      <div className="segmented" role="tablist" aria-label="Temperature unit">
        <button
          type="button"
          role="tab"
          aria-selected={unit === 'F'}
          className={`seg-btn ${unit === 'F' ? 'active' : ''}`}
          disabled={saving}
          onClick={() => void handleUnitChange('F')}
        >
          Fahrenheit (°F)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={unit === 'C'}
          className={`seg-btn ${unit === 'C' ? 'active' : ''}`}
          disabled={saving}
          onClick={() => void handleUnitChange('C')}
        >
          Celsius (°C)
        </button>
      </div>

      <form className="todo-add-row" onSubmit={(e) => void handleSearch(e)}>
        <input
          type="text"
          className="text-input-plain"
          placeholder="Search city (e.g. Seattle)..."
          value={query}
          disabled={searching || saving}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="submit"
          className="record-pill-btn inline-icon"
          disabled={searching || saving || query.trim().length < 2}
        >
          <Search size={15} strokeWidth={2.2} aria-hidden="true" />
          <span>{searching ? '...' : 'Find'}</span>
        </button>
      </form>

      {results.length > 0 && (
        <div className="city-results">
          {results.map((city) => (
            <button
              key={`${city.label}-${city.lat}-${city.lon}`}
              type="button"
              className="city-option"
              disabled={saving}
              onClick={() => void handlePickCity(city)}
            >
              <MapPin size={15} strokeWidth={2} aria-hidden="true" />
              <span>{city.label}</span>
            </button>
          ))}
        </div>
      )}

      {profile.weather_city && (
        <button
          type="button"
          className="btn btn-secondary btn-full"
          disabled={saving}
          onClick={() => void handleClearCity()}
        >
          <X size={15} strokeWidth={2.2} aria-hidden="true" />
          <span>Clear City</span>
        </button>
      )}
    </section>
  );
}
