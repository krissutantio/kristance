import { useEffect, useMemo, useState } from 'react';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { ensurePetState, feedPetCrew, updatePetLook } from '../lib/petApi';
import {
  PET_OUTFITS,
  PLUSHIE_ROSTER,
  computePetMood,
  getOutfitInfo,
  getPlushieInfo,
  getPlushieOutfit,
  type PlushieId,
} from '../lib/petLogic';
import { formatError, supabase, type Couple, type PetStateRow } from '../lib/supabase';
import { PlushieArt, SuitcaseArt } from './PlushieArt';

interface PetsScreenProps {
  couple: Couple;
}

export function PetsScreen({ couple }: PetsScreenProps) {
  const cacheKey = `pet_state:${couple.id}`;
  const [petState, setPetState] = useState<PetStateRow | null>(() =>
    readOfflineCache<PetStateRow>(cacheKey),
  );
  const [loading, setLoading] = useState(() => !readOfflineCache<PetStateRow>(cacheKey));
  const [busy, setBusy] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const cached = readOfflineCache<PetStateRow>(cacheKey);
    if (cached) {
      setPetState(cached);
      setLoading(false);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }

    setError(null);

    ensurePetState(couple.id)
      .then((row) => {
        if (!active) return;
        setPetState(row);
        writeOfflineCache(cacheKey, row);
      })
      .catch((err) => {
        if (active && !cached) {
          setError(formatError(err, 'Could not load your plushie crew.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (!supabase) return;

    const channel = supabase
      .channel(`pet-state-${couple.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pet_state', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          if (payload.new) {
            const next = payload.new as PetStateRow;
            setPetState(next);
            writeOfflineCache(cacheKey, next);
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, cacheKey]);

  const moodInfo = useMemo(
    () =>
      computePetMood({
        lastActivityAt: petState?.last_activity_at ?? null,
        nextVisitAt: couple.next_visit_at ?? null,
      }),
    [petState?.last_activity_at, couple.next_visit_at],
  );

  const handleFeed = async () => {
    if (!petState || petState.food_count <= 0) return;
    setError(null);
    setBusy(true);
    try {
      const updated = await feedPetCrew(couple.id, petState);
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
      setHeartPop(true);
      setTimeout(() => setHeartPop(false), 900);
    } catch (err) {
      setError(formatError(err, 'Could not feed the crew.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectPlushie = async (id: PlushieId) => {
    if (!petState || petState.featured_plushie === id) return;
    setError(null);
    try {
      const updated = await updatePetLook(couple.id, { featured_plushie: id });
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
    } catch (err) {
      setError(formatError(err, 'Could not switch spotlight plushie.'));
    }
  };

  const handleEquipOutfit = async (outfitId: string) => {
    if (!petState) return;
    if (!petState.unlocked_outfits.includes(outfitId)) return;

    const featuredId = getPlushieInfo(petState.featured_plushie).id;
    const currentForKid = getPlushieOutfit(petState, featuredId);
    if (currentForKid === outfitId) return;

    const nextMap: Record<string, string> = {
      ...(petState.plushie_outfits ?? {}),
      [featuredId]: outfitId,
    };

    setError(null);
    try {
      const updated = await updatePetLook(couple.id, {
        equipped_outfit: outfitId,
        plushie_outfits: nextMap,
      });
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
    } catch (err) {
      setError(formatError(err, 'Could not change outfit.'));
    }
  };

  if (loading) {
    return (
      <section className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
        Waking up the plushie crew...
      </section>
    );
  }

  if (!petState) {
    return (
      <section className="card">
        <h2 className="card-title">Plushie room unavailable offline</h2>
        {error && <div className="notice notice-danger">{error}</div>}
        <p className="helper-text">
          Reconnect once to load your plushie room, or confirm <code>006_step5_pet.sql</code> and <code>007_step6_pet_upgrades.sql</code> have been run in Supabase SQL Editor.
        </p>
      </section>
    );
  }

  const featured = getPlushieInfo(petState.featured_plushie);
  const featuredOutfitId = getPlushieOutfit(petState, featured.id);
  const currentOutfit = getOutfitInfo(featuredOutfitId);
  const unlockedSet = new Set(['none', ...(petState.unlocked_outfits ?? [])]);

  return (
    <>
      {error && <div className="notice notice-danger">{error}</div>}

      <section className="card pet-stage-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{featured.name} &amp; Friends</h2>
            <p className="card-desc">{featured.species} · {currentOutfit.label}</p>
          </div>
          <span
            className={`badge ${
              moodInfo.mood === 'napping'
                ? 'badge-soft'
                : moodInfo.mood === 'packing'
                  ? 'badge-amber'
                  : 'badge-sage'
            }`}
          >
            {moodInfo.statusLabel}
          </span>
        </div>

        <div className={`pet-room ${moodInfo.mood === 'napping' ? 'napping' : ''}`}>
          {heartPop && <span className="heart-pop" aria-hidden="true">❤️</span>}
          {moodInfo.mood === 'napping' && <span className="zzz-float" aria-hidden="true">z z</span>}

          <div className={`pet-spotlight ${moodInfo.mood === 'napping' ? 'asleep' : 'alive'}`}>
            <PlushieArt
              id={featured.id}
              size={146}
              sleeping={moodInfo.mood === 'napping'}
              outfitId={featuredOutfitId}
            />
          </div>

          {moodInfo.packingStage > 0 && (
            <div className="suitcase-wrap">
              <SuitcaseArt stage={moodInfo.packingStage as 1 | 2 | 3} />
            </div>
          )}
        </div>

        <p className="helper-text" style={{ textAlign: 'center' }}>
          {moodInfo.statusMessage}
        </p>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={busy || petState.food_count <= 0}
          onClick={() => void handleFeed()}
        >
          {petState.food_count > 0
            ? `Feed Snack (${petState.food_count} left)`
            : 'No snacks yet — post a clip or OOTD!'}
        </button>

        <div className="pet-stats-row">
          <span>Fed together: <strong>{petState.total_fed}×</strong></span>
          <span>Outfits: <strong>{unlockedSet.size} / {PET_OUTFITS.length}</strong></span>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">All 10 Kids</h2>
            <p className="card-desc">Each plushie wears their own outfit — tap to spotlight &amp; dress them.</p>
          </div>
        </div>

        <div className="plushie-grid">
          {PLUSHIE_ROSTER.map((kid) => {
            const active = kid.id === featured.id;
            const kidOutfit = getPlushieOutfit(petState, kid.id);
            return (
              <button
                key={kid.id}
                type="button"
                className={`plushie-tile ${active ? 'active' : ''}`}
                onClick={() => void handleSelectPlushie(kid.id)}
              >
                <PlushieArt
                  id={kid.id}
                  size={46}
                  sleeping={moodInfo.mood === 'napping'}
                  outfitId={kidOutfit}
                />
                <span className="plushie-name">{kid.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Wardrobe for {featured.name}</h2>
            <p className="card-desc">Earn outfits by posting new clips, daily OOTDs &amp; both posting together.</p>
          </div>
        </div>

        <div className="wardrobe-grid">
          {PET_OUTFITS.map((item) => {
            const unlocked = unlockedSet.has(item.id);
            const equipped = featuredOutfitId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`wardrobe-chip ${equipped ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
                disabled={!unlocked}
                onClick={() => void handleEquipOutfit(item.id)}
              >
                <span>{unlocked ? item.icon : '🔒'}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}
