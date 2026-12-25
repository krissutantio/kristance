import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Heart,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { decryptText } from '../lib/crypto';
import {
  decodeMemoryPinPayload,
  haversineMiles,
  type MemoryPinKind,
  type MemoryPinPayload,
} from '../lib/memoryMap';
import {
  createMemoryPin,
  deleteMemoryPin,
  fetchMemoryPins,
  updateMemoryPin,
} from '../lib/memoryMapApi';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { formatError, supabase, type Couple, type MemoryPinRow, type Profile } from '../lib/supabase';
import { searchCities, type CityOption } from '../lib/weather';
import { IosSheet } from './IosSheet';
import { MemoryMapCanvas, type DecryptedPinItem } from './MemoryMapCanvas';
import { ModalHeader } from './ModalHeader';

interface MemoryMapPanelProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  aesKey: CryptoKey;
}

export function MemoryMapPanel({ couple, profile, partner, aesKey }: MemoryMapPanelProps) {
  const cacheKey = `memory_pins:${couple.id}`;
  const [rows, setRows] = useState<MemoryPinRow[]>(() =>
    readOfflineCache<MemoryPinRow[]>(cacheKey) ?? [],
  );
  const [decryptedMap, setDecryptedMap] = useState<Record<string, MemoryPinPayload>>({});
  const [loading, setLoading] = useState(() => !readOfflineCache<MemoryPinRow[]>(cacheKey));
  const [filterKind, setFilterKind] = useState<'all' | MemoryPinKind>('all');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lon: number; key: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add / Edit modal state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<MemoryPinRow | null>(null);
  const [draftKind, setDraftKind] = useState<MemoryPinKind>('visited');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<CityOption[]>([]);
  const [draftLat, setDraftLat] = useState<number | null>(null);
  const [draftLon, setDraftLon] = useState<number | null>(null);
  const [draftPlaceName, setDraftPlaceName] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const refreshPins = useCallback(async () => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const next = await fetchMemoryPins(couple.id);
      setRows(next);
      writeOfflineCache(cacheKey, next);
    } catch (err) {
      if (rows.length === 0) {
        setError(formatError(err, 'Could not load memory map pins.'));
      }
    } finally {
      setLoading(false);
    }
  }, [couple.id, cacheKey, rows.length]);

  useEffect(() => {
    void refreshPins();
    if (!supabase) return;

    const channel = supabase
      .channel(`memory-pins-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'memory_pins', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const incoming = payload.new as MemoryPinRow;
          setRows((prev) => {
            const next = [incoming, ...prev.filter((r) => r.id !== incoming.id)];
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'memory_pins', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const updated = payload.new as MemoryPinRow;
          setRows((prev) => {
            const next = prev.map((r) => (r.id === updated.id ? updated : r));
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'memory_pins', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (!id) return;
          setRows((prev) => {
            const next = prev.filter((r) => r.id !== id);
            writeOfflineCache(cacheKey, next);
            return next;
          });
          setSelectedPinId((curr) => (curr === id ? null : curr));
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple.id, cacheKey]);

  // Decrypt pin payloads (keyed by id + iv)
  useEffect(() => {
    let active = true;
    const missing = rows.filter((r) => !decryptedMap[`${r.id}:${r.payload_iv}`]);
    if (missing.length === 0) return;

    void Promise.all(
      missing.map(async (row) => {
        try {
          const raw = await decryptText(aesKey, {
            ciphertext: row.payload_ciphertext,
            iv: row.payload_iv,
          });
          return [`${row.id}:${row.payload_iv}`, decodeMemoryPinPayload(raw)] as const;
        } catch {
          const fallback: MemoryPinPayload = {
            v: 1,
            placeName: 'Locked pin',
            lat: 0,
            lon: 0,
          };
          return [`${row.id}:${row.payload_iv}`, fallback] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setDecryptedMap((prev) => {
        const next = { ...prev };
        for (const [k, v] of entries) next[k] = v;
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [rows, aesKey, decryptedMap]);

  const pinItems: DecryptedPinItem[] = useMemo(
    () =>
      rows
        .map((row) => ({
          row,
          payload: decryptedMap[`${row.id}:${row.payload_iv}`] ?? {
            v: 1 as const,
            placeName: 'Decrypting...',
            lat: 0,
            lon: 0,
          },
        })),
    [rows, decryptedMap],
  );

  const filteredItems = useMemo(
    () => (filterKind === 'all' ? pinItems : pinItems.filter((p) => p.row.kind === filterKind)),
    [pinItems, filterKind],
  );

  const visitedCount = rows.filter((r) => r.kind === 'visited').length;
  const dreamCount = rows.filter((r) => r.kind === 'dream').length;

  const myHome =
    typeof profile.weather_lat === 'number' && typeof profile.weather_lon === 'number'
      ? {
          name: profile.weather_city?.split(',')[0] || profile.display_name,
          lat: profile.weather_lat,
          lon: profile.weather_lon,
        }
      : null;

  const partnerHome =
    partner &&
    typeof partner.weather_lat === 'number' &&
    typeof partner.weather_lon === 'number'
      ? {
          name: partner.weather_city?.split(',')[0] || partner.display_name,
          lat: partner.weather_lat,
          lon: partner.weather_lon,
        }
      : null;

  const milesApart =
    myHome && partnerHome
      ? haversineMiles(myHome.lat, myHome.lon, partnerHome.lat, partnerHome.lon)
      : null;

  const openNewPin = () => {
    setEditingRow(null);
    setDraftKind('visited');
    setSearchQuery('');
    setSearchResults([]);
    setDraftLat(null);
    setDraftLon(null);
    setDraftPlaceName('');
    setDraftDate('');
    setDraftNote('');
    setSheetError(null);
    setSheetOpen(true);
  };

  const openEditPin = (item: DecryptedPinItem) => {
    setEditingRow(item.row);
    setDraftKind(item.row.kind);
    setSearchQuery('');
    setSearchResults([]);
    setDraftLat(item.payload.lat);
    setDraftLon(item.payload.lon);
    setDraftPlaceName(item.payload.placeName);
    setDraftDate(item.payload.date ?? '');
    setDraftNote(item.payload.note ?? '');
    setSheetError(null);
    setSheetOpen(true);
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSheetError(null);
    if (searchQuery.trim().length < 2) {
      setSheetError('Type at least 2 letters of a city or town.');
      return;
    }
    setSearching(true);
    try {
      const results = await searchCities(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setSheetError('No matching places found — try a nearby city name.');
      }
    } catch (err) {
      setSheetError(formatError(err, 'Could not search places right now.'));
    } finally {
      setSearching(false);
    }
  };

  const handleSavePin = async () => {
    if (draftLat === null || draftLon === null) {
      setSheetError('Search and pick a city first so we know where to place the pin.');
      return;
    }
    if (!draftPlaceName.trim()) {
      setSheetError('Enter a short name for this spot.');
      return;
    }
    setSheetError(null);
    setSavingPin(true);
    const payload: MemoryPinPayload = {
      v: 1,
      placeName: draftPlaceName.trim(),
      lat: draftLat,
      lon: draftLon,
      date: draftDate.trim() || undefined,
      note: draftNote.trim() || undefined,
    };

    try {
      if (editingRow) {
        const updated = await updateMemoryPin({
          pinId: editingRow.id,
          kind: draftKind,
          payload,
          aesKey,
        });
        setDecryptedMap((prev) => ({
          ...prev,
          [`${updated.id}:${updated.payload_iv}`]: payload,
        }));
        setRows((prev) => {
          const next = prev.map((r) => (r.id === updated.id ? updated : r));
          writeOfflineCache(cacheKey, next);
          return next;
        });
        setSelectedPinId(updated.id);
        setFocusTarget({ lat: payload.lat, lon: payload.lon, key: Date.now() });
      } else {
        const created = await createMemoryPin({
          coupleId: couple.id,
          userId: profile.id,
          kind: draftKind,
          payload,
          aesKey,
        });
        setDecryptedMap((prev) => ({
          ...prev,
          [`${created.id}:${created.payload_iv}`]: payload,
        }));
        setRows((prev) => {
          const next = [created, ...prev.filter((r) => r.id !== created.id)];
          writeOfflineCache(cacheKey, next);
          return next;
        });
        setSelectedPinId(created.id);
        setFocusTarget({ lat: payload.lat, lon: payload.lon, key: Date.now() });
        fireCozyConfetti();
      }
      setSheetOpen(false);
    } catch (err) {
      setSheetError(formatError(err, 'Could not save pin.'));
    } finally {
      setSavingPin(false);
    }
  };

  const handleMarkVisited = async (item: DecryptedPinItem) => {
    setError(null);
    setBusyId(item.row.id);
    try {
      const updated = await updateMemoryPin({
        pinId: item.row.id,
        kind: 'visited',
        payload: item.payload,
        aesKey,
      });
      setDecryptedMap((prev) => ({
        ...prev,
        [`${updated.id}:${updated.payload_iv}`]: item.payload,
      }));
      setRows((prev) => {
        const next = prev.map((r) => (r.id === updated.id ? updated : r));
        writeOfflineCache(cacheKey, next);
        return next;
      });
      fireCozyConfetti();
    } catch (err) {
      setError(formatError(err, 'Could not update pin.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePin = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      await deleteMemoryPin(id);
      setRows((prev) => {
        const next = prev.filter((r) => r.id !== id);
        writeOfflineCache(cacheKey, next);
        return next;
      });
      if (selectedPinId === id) setSelectedPinId(null);
    } catch (err) {
      setError(formatError(err, 'Could not delete pin.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      {error && <div className="notice notice-danger">{error}</div>}

      <section className="card" style={{ gap: 12 }}>
        <div className="card-header" style={{ alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="card-title">Memory Map</h2>
            <p className="card-desc">
              {visitedCount} visited · {dreamCount} dream
              {milesApart !== null && milesApart > 0
                ? ` · ${milesApart.toLocaleString()} mi apart`
                : ''}
            </p>
          </div>
          <button
            type="button"
            className="record-pill-btn inline-icon"
            style={{ gap: 4, minHeight: 36, padding: '0 12px', fontSize: 12.5 }}
            onClick={openNewPin}
          >
            <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
            <span>Pin</span>
          </button>
        </div>

        <MemoryMapCanvas
          pins={filteredItems}
          selectedPinId={selectedPinId}
          onSelectPin={(id) => {
            setSelectedPinId(id);
            const found = pinItems.find((p) => p.row.id === id);
            if (found) {
              setFocusTarget({ lat: found.payload.lat, lon: found.payload.lon, key: Date.now() });
            }
          }}
          myHome={myHome}
          partnerHome={partnerHome}
          focusTarget={focusTarget}
        />

        <div className="btn-row" style={{ gap: 6 }}>
          {(['all', 'visited', 'dream'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={`room-view-toggle ${filterKind === kind ? 'active-pill' : ''}`}
              onClick={() => setFilterKind(kind)}
            >
              {kind === 'all'
                ? `All (${rows.length})`
                : kind === 'visited'
                  ? `Visited (${visitedCount})`
                  : `Dream (${dreamCount})`}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="helper-text" style={{ textAlign: 'center', padding: '12px 0' }}>
            Loading saved places...
          </p>
        ) : filteredItems.length === 0 ? (
          <p className="helper-text" style={{ textAlign: 'center', padding: '10px 0' }}>
            No pins here yet — tap <strong>+ Pin</strong> to mark somewhere you&apos;ve been or dream of going!
          </p>
        ) : (
          <div className="map-pin-list">
            {filteredItems.map((item) => {
              const isSelected = item.row.id === selectedPinId;
              const isVisited = item.row.kind === 'visited';
              return (
                <div
                  key={item.row.id}
                  className={`map-pin-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    setSelectedPinId(item.row.id);
                    setFocusTarget({
                      lat: item.payload.lat,
                      lon: item.payload.lon,
                      key: Date.now(),
                    });
                  }}
                >
                  <div className="map-pin-head">
                    <span className={`map-pin-icon ${isVisited ? 'visited' : 'dream'}`} aria-hidden="true">
                      {isVisited ? (
                        <Heart size={13} fill="currentColor" strokeWidth={2.2} />
                      ) : (
                        <Sparkles size={13} strokeWidth={2.2} />
                      )}
                    </span>
                    <div className="map-pin-meta">
                      <div className="map-pin-name">{item.payload.placeName}</div>
                      <div className="map-pin-sub">
                        {isVisited ? 'Visited' : 'Dream Spot'}
                        {item.payload.date ? ` · ${item.payload.date}` : ''}
                      </div>
                    </div>
                  </div>

                  {item.payload.note && (
                    <p className="map-pin-note">{item.payload.note}</p>
                  )}

                  {isSelected && (
                    <div className="map-pin-actions" onClick={(e) => e.stopPropagation()}>
                      {!isVisited && (
                        <button
                          type="button"
                          className="room-view-toggle inline-icon"
                          style={{ gap: 4, color: 'var(--sage-text)', borderColor: 'var(--sage-border)', background: 'var(--sage-soft)' }}
                          disabled={busyId === item.row.id}
                          onClick={() => void handleMarkVisited(item)}
                        >
                          <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                          <span>Mark Visited</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="room-view-toggle inline-icon"
                        style={{ gap: 4 }}
                        disabled={busyId === item.row.id}
                        onClick={() => openEditPin(item)}
                      >
                        <Pencil size={11} strokeWidth={2.2} aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="room-view-toggle inline-icon"
                        style={{ gap: 4, color: 'var(--danger)' }}
                        disabled={busyId === item.row.id}
                        onClick={() => void handleDeletePin(item.row.id)}
                      >
                        <Trash2 size={11} strokeWidth={2.2} aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {sheetOpen && (
        <IosSheet
          ariaLabel={editingRow ? 'Edit memory pin' : 'Add memory pin'}
          onClose={() => setSheetOpen(false)}
          header={
            <ModalHeader
              title={editingRow ? 'Edit Pin' : 'New Memory Pin'}
              subtitle="Encrypted end to end · zero GPS"
              leftLabel="Cancel"
              leftIcon="close"
              onLeftClick={() => setSheetOpen(false)}
            />
          }
        >
          <div className="segmented" role="tablist" aria-label="Pin type">
            <button
              type="button"
              role="tab"
              aria-selected={draftKind === 'visited'}
              className={`seg-btn ${draftKind === 'visited' ? 'active' : ''}`}
              onClick={() => setDraftKind('visited')}
            >
              Visited
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={draftKind === 'dream'}
              className={`seg-btn ${draftKind === 'dream' ? 'active' : ''}`}
              onClick={() => setDraftKind('dream')}
            >
              Dream Spot
            </button>
          </div>

          {sheetError && <div className="notice notice-danger">{sheetError}</div>}

          <section className="card">
            <form className="todo-add-row" onSubmit={(e) => void handleCitySearch(e)}>
              <input
                type="text"
                className="text-input-plain"
                placeholder="Search city or town (e.g. Kyoto)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="submit"
                className="record-pill-btn inline-icon"
                disabled={searching}
              >
                <Search size={14} strokeWidth={2.3} aria-hidden="true" />
                <span>{searching ? '...' : 'Find'}</span>
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="city-results">
                {searchResults.map((city) => (
                  <button
                    key={`${city.label}-${city.lat}-${city.lon}`}
                    type="button"
                    className="city-option"
                    onClick={() => {
                      setDraftLat(city.lat);
                      setDraftLon(city.lon);
                      setDraftPlaceName(city.label);
                      setSearchResults([]);
                      setSearchQuery('');
                    }}
                  >
                    <MapPin size={15} strokeWidth={2.1} aria-hidden="true" />
                    <span>{city.label}</span>
                  </button>
                ))}
              </div>
            )}

            <label className="field-label">
              Place label (encrypted)
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. Pike Place Market, Seattle"
                maxLength={80}
                value={draftPlaceName}
                onChange={(e) => setDraftPlaceName(e.target.value)}
              />
            </label>

            <label className="field-label">
              When (optional)
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. Dec 2026 or Spring trip"
                maxLength={32}
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
              />
            </label>

            <label className="field-label">
              Memory or wish note (optional, encrypted)
              <textarea
                className="text-input-plain"
                rows={3}
                maxLength={240}
                placeholder="Write a favorite memory or what you want to do here..."
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
              />
            </label>

            {draftLat !== null && draftLon !== null && (
              <p className="helper-text">
                Pinned near {draftLat.toFixed(2)}°, {draftLon.toFixed(2)}° (stored encrypted on the server).
              </p>
            )}

            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={savingPin}
              onClick={() => void handleSavePin()}
            >
              {savingPin ? 'Saving...' : editingRow ? 'Update Pin' : 'Save Pin'}
            </button>
          </section>
        </IosSheet>
      )}
    </>
  );
}
