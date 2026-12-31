import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Download,
  Heart,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { loadDecryptedMediaBlob, warmMediaCache } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyHeartbeat } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import { saveBlobToDevice } from '../lib/media';
import {
  MEMORY_PIN_REACTIONS,
  buildDateIso,
  decodeMemoryPinPayload,
  formatPinDate,
  groupPinsByCountry,
  haversineMiles,
  inferCountryAndCity,
  parseDateIsoParts,
  sortMemoryPins,
  type MemoryPinKind,
  type MemoryPinPayload,
  type MemorySortMode,
} from '../lib/memoryMap';
import {
  createMemoryPin,
  deleteMemoryPin,
  fetchMemoryPins,
  removeMemoryPinPhoto,
  updateMemoryPin,
  uploadMemoryPinPhoto,
} from '../lib/memoryMapApi';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { formatError, supabase, type Couple, type MemoryPinRow, type Profile } from '../lib/supabase';
import { useResumeRefresh } from '../lib/useResumeRefresh';
import { searchCities, type CityOption } from '../lib/weather';
import { IosSheet } from './IosSheet';
import { GlidingTabs } from './GlidingTabs';
import { MemoryMapCanvas, type DecryptedPinItem } from './MemoryMapCanvas';
import { MemoryMapGlobe } from './MemoryMapGlobe';
import { ModalHeader } from './ModalHeader';
import { Portal } from './Portal';

interface MemoryMapPanelProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  aesKey: CryptoKey;
}

const MONTH_OPTIONS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 24 }, (_, idx) => String(CURRENT_YEAR + 5 - idx));
const DAY_OPTIONS = Array.from({ length: 31 }, (_, idx) => String(idx + 1).padStart(2, '0'));

function sanitizeFilenamePart(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || 'memory';
}

function useDecryptedPinPhoto(
  payload: Pick<MemoryPinPayload, 'photoPath' | 'photoIv' | 'photoMime'>,
  aesKey: CryptoKey,
) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  const photoPath = payload.photoPath;
  const photoIv = payload.photoIv;
  const photoMime = payload.photoMime || 'image/jpeg';

  useEffect(() => {
    if (!photoPath || !photoIv) {
      setUrl(null);
      setBlob(null);
      setStatus('idle');
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setStatus('loading');
    setUrl(null);
    setBlob(null);

    void loadDecryptedMediaBlob({
      storagePath: photoPath,
      iv: photoIv,
      mimeType: photoMime,
      aesKey,
    })
      .then(({ blob: nextBlob }) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(nextBlob);
        setBlob(nextBlob);
        setUrl(createdUrl);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [photoPath, photoIv, photoMime, aesKey]);

  return { url, blob, status };
}

function PinPhotoThumb({
  payload,
  aesKey,
}: {
  payload: MemoryPinPayload;
  aesKey: CryptoKey;
}) {
  const { url, status } = useDecryptedPinPhoto(payload, aesKey);
  if (!payload.photoPath || !payload.photoIv) return null;

  return (
    <div className="map-row-thumb" aria-hidden="true">
      {status === 'ready' && url ? (
        <img src={url} alt="" />
      ) : status === 'error' ? (
        <WifiOff size={14} strokeWidth={2} />
      ) : (
        <div className="map-photo-skeleton" />
      )}
    </div>
  );
}

function PinSpotlightPhoto({
  payload,
  aesKey,
  onOpenLightbox,
  onSave,
}: {
  payload: MemoryPinPayload;
  aesKey: CryptoKey;
  onOpenLightbox: (url: string, blob: Blob) => void;
  onSave: (blob: Blob) => void;
}) {
  const { url, blob, status } = useDecryptedPinPhoto(payload, aesKey);
  if (!payload.photoPath || !payload.photoIv) return null;

  return (
    <div className="map-spotlight-photo-wrap">
      {status === 'ready' && url && blob ? (
        <>
          <button
            type="button"
            className="map-spotlight-photo-btn"
            aria-label={`View keepsake photo for ${payload.placeName}`}
            onClick={() => onOpenLightbox(url, blob)}
          >
            <img src={url} alt={`Keepsake from ${payload.placeName}`} className="map-spotlight-photo" />
          </button>
          <button
            type="button"
            className="map-photo-save-btn"
            onClick={() => onSave(blob)}
          >
            <Download size={13} strokeWidth={2.4} aria-hidden="true" />
            <span>Save</span>
          </button>
        </>
      ) : status === 'error' ? (
        <div className="map-photo-offline">
          <WifiOff size={18} strokeWidth={2} aria-hidden="true" />
          <span>Photo not cached offline</span>
        </div>
      ) : (
        <div className="map-photo-skeleton" aria-label="Loading keepsake photo" />
      )}
    </div>
  );
}

export function MemoryMapPanel({ couple, profile, partner, aesKey }: MemoryMapPanelProps) {
  const cacheKey = `memory_pins:${couple.id}`;
  const mapCardRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);

  const [rows, setRows] = useState<MemoryPinRow[]>(() =>
    readOfflineCache<MemoryPinRow[]>(cacheKey) ?? [],
  );
  const [decryptedMap, setDecryptedMap] = useState<Record<string, MemoryPinPayload>>({});
  const [loading, setLoading] = useState(() => !readOfflineCache<MemoryPinRow[]>(cacheKey));
  const [filterKind, setFilterKind] = useState<'all' | MemoryPinKind>('all');
  const [sortMode, setSortMode] = useState<MemorySortMode>('timeline');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [mapViewMode, setMapViewMode] = useState<'globe' | 'atlas'>('globe');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lon: number; key: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  // Fullscreen keepsake lightbox
  const [lightbox, setLightbox] = useState<{ url: string; blob: Blob; title: string } | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  // Add / Edit modal state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<MemoryPinRow | null>(null);
  const [editingOriginalPayload, setEditingOriginalPayload] = useState<MemoryPinPayload | null>(null);
  const [draftKind, setDraftKind] = useState<MemoryPinKind>('visited');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<CityOption[]>([]);
  const [draftLat, setDraftLat] = useState<number | null>(null);
  const [draftLon, setDraftLon] = useState<number | null>(null);
  const [draftPlaceName, setDraftPlaceName] = useState('');
  const [draftCity, setDraftCity] = useState('');
  const [draftCountry, setDraftCountry] = useState('');
  const [draftYear, setDraftYear] = useState('');
  const [draftMonth, setDraftMonth] = useState('');
  const [draftDay, setDraftDay] = useState('');
  const [legacyDateText, setLegacyDateText] = useState('');
  const [draftNote, setDraftNote] = useState('');

  // Optional 1 keepsake photo draft state
  const [draftPhotoFile, setDraftPhotoFile] = useState<File | null>(null);
  const [draftPhotoPreviewUrl, setDraftPhotoPreviewUrl] = useState<string | null>(null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);

  const [savingPin, setSavingPin] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Close sort dropdown on outside click or Escape
  useEffect(() => {
    if (!sortMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sortMenuOpen]);

  // Reset 2-tap delete confirmation whenever the user picks a different pin
  useEffect(() => {
    setConfirmDeleteId(null);
  }, [selectedPinId]);

  // Revoke draft preview object URL cleanly
  useEffect(() => {
    return () => {
      if (draftPhotoPreviewUrl) URL.revokeObjectURL(draftPhotoPreviewUrl);
    };
  }, [draftPhotoPreviewUrl]);

  const existingPhotoPreview = useDecryptedPinPhoto(
    editingOriginalPayload && !draftPhotoFile && !removeExistingPhoto
      ? editingOriginalPayload
      : {},
    aesKey,
  );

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

  useResumeRefresh(() => {
    void refreshPins();
  });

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
      rows.map((row) => ({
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

  // Best-effort offline cache warming for keepsake photos
  const photoPathsSignature = useMemo(
    () =>
      pinItems
        .map((p) => p.payload.photoPath ?? '')
        .filter(Boolean)
        .sort()
        .join('|'),
    [pinItems],
  );

  useEffect(() => {
    if (!photoPathsSignature) return;
    const paths = photoPathsSignature.split('|').filter(Boolean);
    void warmMediaCache(paths, 2);
  }, [photoPathsSignature]);

  const filteredItems = useMemo(
    () => (filterKind === 'all' ? pinItems : pinItems.filter((p) => p.row.kind === filterKind)),
    [pinItems, filterKind],
  );

  const sortedItems = useMemo(
    () => sortMemoryPins(filteredItems, sortMode, filterKind),
    [filteredItems, sortMode, filterKind],
  );

  const countryGroups = useMemo(
    () => (sortMode === 'az' ? groupPinsByCountry(sortedItems) : null),
    [sortMode, sortedItems],
  );

  const selectedItem = useMemo(
    () => (selectedPinId ? pinItems.find((p) => p.row.id === selectedPinId) ?? null : null),
    [pinItems, selectedPinId],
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

  const clearDraftPhoto = () => {
    setDraftPhotoFile(null);
    setDraftPhotoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openNewPin = () => {
    setEditingRow(null);
    setEditingOriginalPayload(null);
    setDraftKind('visited');
    setSearchQuery('');
    setSearchResults([]);
    setDraftLat(null);
    setDraftLon(null);
    setDraftPlaceName('');
    setDraftCity('');
    setDraftCountry('');
    setDraftYear('');
    setDraftMonth('');
    setDraftDay('');
    setLegacyDateText('');
    setDraftNote('');
    clearDraftPhoto();
    setRemoveExistingPhoto(false);
    setSheetError(null);
    setSheetOpen(true);
  };

  const openEditPin = (item: DecryptedPinItem) => {
    const inferred = inferCountryAndCity(item.payload);
    const dateParts = parseDateIsoParts(item.payload.dateIso, item.payload.date);
    setEditingRow(item.row);
    setEditingOriginalPayload(item.payload);
    setDraftKind(item.row.kind);
    setSearchQuery('');
    setSearchResults([]);
    setDraftLat(item.payload.lat);
    setDraftLon(item.payload.lon);
    setDraftPlaceName(item.payload.placeName);
    setDraftCity(item.payload.city || inferred.city);
    setDraftCountry(inferred.country);
    setDraftYear(dateParts.year);
    setDraftMonth(dateParts.month);
    setDraftDay(dateParts.day);
    setLegacyDateText(dateParts.year ? '' : item.payload.date ?? '');
    setDraftNote(item.payload.note ?? '');
    clearDraftPhoto();
    setRemoveExistingPhoto(false);
    setSheetError(null);
    setSheetOpen(true);
  };

  const closeSheet = () => {
    clearDraftPhoto();
    setSheetOpen(false);
  };

  const handleSelectPinFromList = (item: DecryptedPinItem) => {
    setSelectedPinId(item.row.id);
    setFocusTarget({ lat: item.payload.lat, lon: item.payload.lon, key: Date.now() });
    mapCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const handlePickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (draftPhotoPreviewUrl) URL.revokeObjectURL(draftPhotoPreviewUrl);
    setDraftPhotoFile(file);
    setDraftPhotoPreviewUrl(URL.createObjectURL(file));
    setRemoveExistingPhoto(false);
    setSheetError(null);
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

    const previousPhotoPath = editingOriginalPayload?.photoPath;
    let uploadedPhotoPath: string | undefined;

    try {
      let photoFields: Pick<MemoryPinPayload, 'photoPath' | 'photoIv' | 'photoMime'> = {};

      if (draftPhotoFile) {
        if (!isOnline) {
          setSheetError('Reconnect to upload a keepsake photo.');
          setSavingPin(false);
          return;
        }
        const uploaded = await uploadMemoryPinPhoto({
          coupleId: couple.id,
          file: draftPhotoFile,
          aesKey,
        });
        uploadedPhotoPath = uploaded.photoPath;
        photoFields = uploaded;
      } else if (!removeExistingPhoto && editingOriginalPayload?.photoPath && editingOriginalPayload?.photoIv) {
        photoFields = {
          photoPath: editingOriginalPayload.photoPath,
          photoIv: editingOriginalPayload.photoIv,
          photoMime: editingOriginalPayload.photoMime,
        };
      }

      const dateIso = buildDateIso(draftYear, draftMonth, draftDay);
      const inferred = inferCountryAndCity({
        placeName: draftPlaceName.trim(),
        city: draftCity.trim(),
        country: draftCountry.trim(),
      });

      const payload: MemoryPinPayload = {
        v: 1,
        placeName: draftPlaceName.trim(),
        city: draftCity.trim() || inferred.city,
        country: draftCountry.trim() || inferred.country || undefined,
        lat: draftLat,
        lon: draftLon,
        dateIso,
        date: dateIso ? undefined : legacyDateText.trim() || undefined,
        note: draftNote.trim() || undefined,
        ...photoFields,
      };

      if (editingRow) {
        const updated = await updateMemoryPin({
          pinId: editingRow.id,
          kind: draftKind,
          payload,
          aesKey,
        });
        // Delete previous encrypted photo only after DB update succeeds
        if (previousPhotoPath && (draftPhotoFile || removeExistingPhoto)) {
          void removeMemoryPinPhoto(previousPhotoPath);
        }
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
      clearDraftPhoto();
      setSheetOpen(false);
    } catch (err) {
      // Clean up orphaned uploaded photo if DB write fails
      if (uploadedPhotoPath) {
        void removeMemoryPinPhoto(uploadedPhotoPath);
      }
      setSheetError(formatError(err, 'Could not save pin.'));
    } finally {
      setSavingPin(false);
    }
  };

  const handleTogglePinReaction = async (item: DecryptedPinItem, emoji: string) => {
    const prevMap = item.payload.reactions ?? {};
    const nextMap: Record<string, string> = { ...prevMap };
    if (nextMap[profile.id] === emoji) {
      delete nextMap[profile.id];
    } else {
      nextMap[profile.id] = emoji;
    }
    const nextPayload: MemoryPinPayload = {
      ...item.payload,
      reactions: Object.keys(nextMap).length > 0 ? nextMap : undefined,
    };
    setError(null);
    setBusyId(item.row.id);
    try {
      const updated = await updateMemoryPin({
        pinId: item.row.id,
        kind: item.row.kind,
        payload: nextPayload,
        aesKey,
      });
      if (nextMap[profile.id]) playCozyHeartbeat();
      setDecryptedMap((prev) => ({
        ...prev,
        [`${updated.id}:${updated.payload_iv}`]: nextPayload,
      }));
      setRows((prev) => {
        const next = prev.map((r) => (r.id === updated.id ? updated : r));
        writeOfflineCache(cacheKey, next);
        return next;
      });
    } catch (err) {
      setError(formatError(err, 'Could not save reaction.'));
    } finally {
      setBusyId(null);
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

  const handleDeletePin = async (item: DecryptedPinItem) => {
    setError(null);
    setBusyId(item.row.id);
    try {
      await deleteMemoryPin(item.row.id, item.payload.photoPath);
      setRows((prev) => {
        const next = prev.filter((r) => r.id !== item.row.id);
        writeOfflineCache(cacheKey, next);
        return next;
      });
      setConfirmDeleteId(null);
      if (selectedPinId === item.row.id) setSelectedPinId(null);
    } catch (err) {
      setError(formatError(err, 'Could not delete pin.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePhoto = async (blob: Blob, placeName: string) => {
    try {
      await saveBlobToDevice(blob, `kristance-${sanitizeFilenamePart(placeName)}.jpg`);
    } catch (err) {
      setError(formatError(err, 'Could not save photo to your iPhone.'));
    }
  };

  const renderPlaceRow = (item: DecryptedPinItem) => {
    const isSelected = item.row.id === selectedPinId;
    const isVisited = item.row.kind === 'visited';
    const dateLabel = formatPinDate(item.payload);
    const { city, country } = inferCountryAndCity(item.payload);
    const locationMeta =
      sortMode === 'az'
        ? [dateLabel || (isVisited ? 'Visited' : 'Dream spot'), city !== item.payload.placeName ? city : '']
            .filter(Boolean)
            .join(' · ')
        : [country, dateLabel || (isVisited ? 'Visited' : 'Dream spot')]
            .filter(Boolean)
            .join(' · ');

    return (
      <button
        key={item.row.id}
        type="button"
        className={`map-list-row ${isSelected ? 'selected' : ''}`}
        onClick={() => handleSelectPinFromList(item)}
      >
        <span className={`map-row-icon ${isVisited ? 'visited' : 'dream'}`} aria-hidden="true">
          {isVisited ? (
            <Heart size={13} fill="currentColor" strokeWidth={2.2} />
          ) : (
            <Sparkles size={13} strokeWidth={2.2} />
          )}
        </span>
        <span className="map-row-body">
          <span className="map-row-title">{item.payload.placeName}</span>
          <span className="map-row-meta">{locationMeta}</span>
          {item.payload.note && (
            <span className="map-row-note-preview">{item.payload.note}</span>
          )}
        </span>
        <PinPhotoThumb payload={item.payload} aesKey={aesKey} />
      </button>
    );
  };

  const activePreviewUrl =
    draftPhotoPreviewUrl || (!removeExistingPhoto ? existingPhotoPreview.url : null);
  const hasExistingPhoto = Boolean(
    editingOriginalPayload?.photoPath && editingOriginalPayload?.photoIv && !removeExistingPhoto,
  );

  return (
    <>
      {error && <div className="notice notice-danger">{error}</div>}

      {/* Card 1: Map + Tap-Pin Spotlight */}
      <section ref={mapCardRef} className="card" style={{ gap: 12 }}>
        <div className="card-header" style={{ alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="card-title">Memory Map</h2>
            <p className="card-desc map-header-sub">
              {visitedCount} visited · {dreamCount} dream
              {milesApart !== null && milesApart > 0
                ? ` · ${milesApart.toLocaleString()} mi apart`
                : ''}
            </p>
          </div>
          <button
            type="button"
            className="record-pill-btn inline-icon"
            style={{ gap: 4, minHeight: 36, padding: '0 13px', fontSize: 13, flexShrink: 0 }}
            onClick={openNewPin}
          >
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
            <span>Pin</span>
          </button>
        </div>

        <div className="map-stage-host">
          <div className="map-mode-toggle hud-glass-pill" role="group" aria-label="Map view mode">
            <button
              type="button"
              className={`map-mode-btn ${mapViewMode === 'globe' ? 'active' : ''}`}
              onClick={() => setMapViewMode('globe')}
            >
              3D
            </button>
            <button
              type="button"
              className={`map-mode-btn ${mapViewMode === 'atlas' ? 'active' : ''}`}
              onClick={() => setMapViewMode('atlas')}
            >
              2D
            </button>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={mapViewMode}
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              {mapViewMode === 'globe' ? (
                <MemoryMapGlobe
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
                  onSwitchTo2d={() => setMapViewMode('atlas')}
                />
              ) : (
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
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {selectedItem && (() => {
            const isVisited = selectedItem.row.kind === 'visited';
            const dateLabel = formatPinDate(selectedItem.payload);
            const { city, country } = inferCountryAndCity(selectedItem.payload);
            const subLocation = [
              city && city.toLowerCase() !== selectedItem.payload.placeName.toLowerCase() ? city : '',
              country,
            ]
              .filter(Boolean)
              .join(', ');
            const confirmingDelete = confirmDeleteId === selectedItem.row.id;

            return (
              <motion.div
                key={selectedItem.row.id}
                className="map-spotlight"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="map-spotlight-head">
                  <div className="map-spotlight-badges">
                    <span className={`map-kind-pill ${isVisited ? 'visited' : 'dream'}`}>
                      {isVisited ? (
                        <Heart size={11} fill="currentColor" strokeWidth={2.4} aria-hidden="true" />
                      ) : (
                        <Sparkles size={11} strokeWidth={2.4} aria-hidden="true" />
                      )}
                      <span>{isVisited ? 'Visited' : 'Dream Spot'}</span>
                    </span>
                    <span className="map-date-pill">
                      {dateLabel || (isVisited ? 'Undated memory' : 'Someday')}
                    </span>
                    <span className="map-author-pill">
                      Pinned by {selectedItem.row.created_by === profile.id ? 'you' : partner?.display_name ?? 'Partner'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="map-spotlight-close"
                    aria-label="Close pin details"
                    onClick={() => setSelectedPinId(null)}
                  >
                    <X size={18} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>

                <div className="map-spotlight-title-block">
                  <h3 className="map-spotlight-title">{selectedItem.payload.placeName}</h3>
                  {subLocation && <div className="map-spotlight-location">{subLocation}</div>}
                </div>

                {/* Description / Note always appears first right below the title */}
                {selectedItem.payload.note ? (
                  <p className="map-spotlight-note">{selectedItem.payload.note}</p>
                ) : (
                  <button
                    type="button"
                    className="map-spotlight-note-empty"
                    onClick={() => openEditPin(selectedItem)}
                  >
                    Add a note about this spot...
                  </button>
                )}

                <PinSpotlightPhoto
                  payload={selectedItem.payload}
                  aesKey={aesKey}
                  onOpenLightbox={(url, blob) =>
                    setLightbox({ url, blob, title: selectedItem.payload.placeName })
                  }
                  onSave={(blob) => void handleSavePhoto(blob, selectedItem.payload.placeName)}
                />

                <div className="reaction-pill-bar" role="group" aria-label="React to this memory pin">
                  {MEMORY_PIN_REACTIONS.map((emoji) => {
                    const myRx = selectedItem.payload.reactions?.[profile.id];
                    const partnerRx = partner
                      ? selectedItem.payload.reactions?.[partner.id]
                      : undefined;
                    const active = myRx === emoji;
                    const partnerPicked = partnerRx === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        disabled={busyId === selectedItem.row.id}
                        className={`reaction-pill-btn ${active ? 'active' : ''} ${partnerPicked ? 'partner-picked' : ''}`}
                        onClick={() => void handleTogglePinReaction(selectedItem, emoji)}
                      >
                        <span>{emoji}</span>
                        {partnerPicked && (
                          <span className="reaction-partner-dot" aria-label={`${partner?.display_name ?? 'Partner'} reacted`} />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="map-spotlight-actions">
                  <div className="map-spotlight-primary-actions">
                    {!isVisited && (
                      <button
                        type="button"
                        className="map-action-pill sage"
                        disabled={busyId === selectedItem.row.id}
                        onClick={() => void handleMarkVisited(selectedItem)}
                      >
                        <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                        <span>Mark Visited</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="map-action-pill"
                      disabled={busyId === selectedItem.row.id}
                      onClick={() => openEditPin(selectedItem)}
                    >
                      <Pencil size={12} strokeWidth={2.3} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  {confirmingDelete ? (
                    <div className="map-spotlight-primary-actions">
                      <button
                        type="button"
                        className="map-action-pill"
                        disabled={busyId === selectedItem.row.id}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="map-action-pill danger"
                        disabled={busyId === selectedItem.row.id}
                        onClick={() => void handleDeletePin(selectedItem)}
                      >
                        <Trash2 size={12} strokeWidth={2.3} aria-hidden="true" />
                        <span>Confirm</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="map-delete-link"
                      disabled={busyId === selectedItem.row.id}
                      onClick={() => setConfirmDeleteId(selectedItem.row.id)}
                    >
                      <Trash2 size={13} strokeWidth={2.1} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </section>

      {/* Card 2: Organized Places Directory */}
      <section className="card" style={{ gap: 12 }}>
        <div className="map-controls-row">
          <div className="map-kind-segment" role="group" aria-label="Filter saved places">
            <button
              type="button"
              className={`map-kind-seg-btn ${filterKind === 'all' ? 'active' : ''}`}
              onClick={() => setFilterKind('all')}
            >
              All
            </button>
            <button
              type="button"
              className={`map-kind-seg-btn ${filterKind === 'visited' ? 'active' : ''}`}
              onClick={() => setFilterKind('visited')}
            >
              Visited
            </button>
            <button
              type="button"
              className={`map-kind-seg-btn ${filterKind === 'dream' ? 'active' : ''}`}
              onClick={() => setFilterKind('dream')}
            >
              Dream
            </button>
          </div>

          <div className="map-sort-dropdown" ref={sortMenuRef}>
            <button
              type="button"
              className="map-sort-trigger"
              aria-haspopup="menu"
              aria-expanded={sortMenuOpen}
              onClick={() => setSortMenuOpen((open) => !open)}
            >
              <span>
                Sort:{' '}
                {sortMode === 'timeline'
                  ? 'Timeline'
                  : sortMode === 'az'
                    ? 'A–Z'
                    : 'Recent'}
              </span>
              <ChevronDown size={13} strokeWidth={2.3} aria-hidden="true" />
            </button>
            {sortMenuOpen && (
              <div className="map-sort-menu" role="menu" aria-label="Sort saved places">
                {(
                  [
                    { value: 'timeline', label: 'Timeline' },
                    { value: 'az', label: 'A–Z' },
                    { value: 'recent', label: 'Recent' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={sortMode === opt.value}
                    className={`map-sort-menu-item ${sortMode === opt.value ? 'active' : ''}`}
                    onClick={() => {
                      setSortMode(opt.value);
                      setSortMenuOpen(false);
                    }}
                  >
                    <span>{opt.label}</span>
                    {sortMode === opt.value && (
                      <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="map-list-group" aria-label="Loading saved places">
            {[0, 1, 2].map((i) => (
              <div key={i} className="map-list-row" style={{ pointerEvents: 'none' }}>
                <span className="map-row-icon map-photo-skeleton" />
                <span className="map-row-body" style={{ gap: 6 }}>
                  <span
                    className="map-photo-skeleton"
                    style={{ height: 14, width: i === 1 ? '62%' : '48%', borderRadius: 6 }}
                  />
                  <span
                    className="map-photo-skeleton"
                    style={{ height: 11, width: '36%', borderRadius: 6 }}
                  />
                </span>
                <span className="map-row-thumb map-photo-skeleton" />
              </div>
            ))}
          </div>
        ) : sortedItems.length === 0 ? (
          <p className="helper-text" style={{ textAlign: 'center', padding: '12px 4px' }}>
            No pins here yet — tap <strong>+ Pin</strong> to mark somewhere you&apos;ve been or dream of going!
          </p>
        ) : countryGroups ? (
          <div className="map-country-sections">
            {countryGroups.map((group) => (
              <div key={group.country} className="map-country-group">
                <div className="map-country-heading">
                  <span>{group.country}</span>
                  <span className="map-country-count">{group.items.length}</span>
                </div>
                <div className="map-list-group">{group.items.map(renderPlaceRow)}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="map-list-group">{sortedItems.map(renderPlaceRow)}</div>
        )}
      </section>

      {/* Fullscreen Keepsake Photo Lightbox */}
      <AnimatePresence>
        {lightbox && (
          <Portal>
            <motion.div
              className="map-lightbox-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label={`Keepsake photo for ${lightbox.title}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
              <div className="map-lightbox-header">
                <button
                  type="button"
                  className="modal-nav-btn"
                  onClick={() => setLightbox(null)}
                >
                  <X size={18} strokeWidth={2.2} aria-hidden="true" />
                  <span>Close</span>
                </button>
                <h2 className="map-lightbox-title">{lightbox.title}</h2>
                <span aria-hidden="true" />
              </div>
              <motion.div
                className="map-lightbox-stage"
                onClick={() => setLightbox(null)}
                drag="y"
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.92 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 90 || info.velocity.y > 420) {
                    setLightbox(null);
                  }
                }}
              >
                <img
                  src={lightbox.url}
                  alt={`Keepsake from ${lightbox.title}`}
                  className="map-lightbox-img"
                  draggable={false}
                  onClick={(e) => e.stopPropagation()}
                />
              </motion.div>
              <div className="map-lightbox-footer">
                <button
                  type="button"
                  className="btn btn-primary inline-icon"
                  style={{ minWidth: 180, justifyContent: 'center' }}
                  onClick={() => void handleSavePhoto(lightbox.blob, lightbox.title)}
                >
                  <Download size={16} strokeWidth={2.3} aria-hidden="true" />
                  <span>Save to iPhone</span>
                </button>
              </div>
            </motion.div>
          </Portal>
        )}
      </AnimatePresence>

      {/* Add / Edit Pin Sheet */}
      <AnimatePresence>
        {sheetOpen && (
          <IosSheet
            ariaLabel={editingRow ? 'Edit memory pin' : 'Add memory pin'}
            onClose={closeSheet}
            header={
              <ModalHeader
                title={editingRow ? 'Edit Pin' : 'New Memory Pin'}
                subtitle="Private to the two of you · zero GPS"
                leftLabel="Cancel"
                leftIcon="close"
                onLeftClick={closeSheet}
              />
            }
          >
            <GlidingTabs
              layoutId="map-draft-kind"
              ariaLabel="Pin type"
              value={draftKind}
              onChange={setDraftKind}
              columns={2}
              options={[
                { value: 'visited', label: 'Visited' },
                { value: 'dream', label: 'Dream Spot' },
              ]}
            />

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
                disabled={searching || !isOnline}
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
                      setDraftPlaceName(city.city || city.label.split(',')[0]);
                      setDraftCity(city.city || city.label.split(',')[0]);
                      setDraftCountry(city.country || '');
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
              Place name
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. Pike Place Market"
                maxLength={80}
                value={draftPlaceName}
                onChange={(e) => setDraftPlaceName(e.target.value)}
              />
            </label>

            <label className="field-label">
              Country
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. Japan, United States"
                maxLength={60}
                value={draftCountry}
                onChange={(e) => setDraftCountry(e.target.value)}
              />
            </label>

            <div className="field-label">
              <div className="map-date-header">
                <span>
                  {draftKind === 'visited' ? 'When you visited (optional)' : 'When you plan to go (optional)'}
                </span>
                {(draftYear || draftMonth || draftDay || legacyDateText) && (
                  <button
                    type="button"
                    className="link-btn"
                    style={{ fontSize: 12, padding: 0, minHeight: 0 }}
                    onClick={() => {
                      setDraftYear('');
                      setDraftMonth('');
                      setDraftDay('');
                      setLegacyDateText('');
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="map-date-grid">
                <select
                  className="text-input-plain"
                  aria-label="Month"
                  value={draftMonth}
                  onChange={(e) => {
                    const nextMonth = e.target.value;
                    setDraftMonth(nextMonth);
                    if (!nextMonth) setDraftDay('');
                  }}
                >
                  <option value="">Month</option>
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  className="text-input-plain"
                  aria-label="Day"
                  disabled={!draftMonth}
                  value={draftDay}
                  onChange={(e) => setDraftDay(e.target.value)}
                >
                  <option value="">Day</option>
                  {DAY_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {Number(d)}
                    </option>
                  ))}
                </select>
                <select
                  className="text-input-plain"
                  aria-label="Year"
                  value={draftYear}
                  onChange={(e) => {
                    const nextYear = e.target.value;
                    setDraftYear(nextYear);
                    if (nextYear) setLegacyDateText('');
                  }}
                >
                  <option value="">Year</option>
                  {YEAR_OPTIONS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              {legacyDateText && !draftYear && (
                <span className="helper-text">
                  Keeping saved note date: &ldquo;{legacyDateText}&rdquo;
                </span>
              )}
            </div>

            <label className="field-label">
              Memory or wish note (optional)
              <textarea
                className="text-input-plain"
                rows={3}
                maxLength={240}
                placeholder="Write a favorite memory or what you want to do here..."
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
              />
            </label>

            <div className="map-photo-picker">
              <span className="field-label" style={{ gap: 2 }}>
                Keepsake photo (optional)
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="sr-only-file-input"
                onChange={handlePickPhoto}
              />

              {activePreviewUrl ? (
                <div className="map-photo-preview-card">
                  <img
                    src={activePreviewUrl}
                    alt="Keepsake preview"
                    className="map-photo-preview-img"
                  />
                  <div className="map-photo-preview-actions">
                    <button
                      type="button"
                      className="map-action-pill"
                      disabled={!isOnline}
                      onClick={() => {
                        if (fileInputRef.current) {
                          fileInputRef.current.value = '';
                          fileInputRef.current.click();
                        }
                      }}
                    >
                      <ImagePlus size={14} strokeWidth={2.2} aria-hidden="true" />
                      <span>Replace</span>
                    </button>
                    <button
                      type="button"
                      className="map-delete-link"
                      onClick={() => {
                        clearDraftPhoto();
                        if (editingOriginalPayload?.photoPath) {
                          setRemoveExistingPhoto(true);
                        }
                      }}
                    >
                      <Trash2 size={14} strokeWidth={2.1} aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : hasExistingPhoto && existingPhotoPreview.status === 'loading' ? (
                <div className="map-photo-preview-card" style={{ height: 110 }}>
                  <div className="map-photo-skeleton" />
                </div>
              ) : (
                <button
                  type="button"
                  className="map-photo-picker-btn"
                  disabled={!isOnline}
                  onClick={() => {
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                      fileInputRef.current.click();
                    }
                  }}
                >
                  <ImagePlus size={17} strokeWidth={2.2} aria-hidden="true" />
                  <span>{isOnline ? 'Add keepsake photo' : 'Reconnect to add a photo'}</span>
                </button>
              )}
              <span className="helper-text">
                Saved privately for just the two of you.
              </span>
            </div>

            {draftLat !== null && draftLon !== null && (
              <p className="helper-text">
                Location pinned — ready to save.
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
      </AnimatePresence>
    </>
  );
}
