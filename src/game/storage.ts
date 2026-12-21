import { INITIAL_SAVE } from './constants';
import { SaveData } from './types';

const STORAGE_KEY = 'brambledeep_save_v1';

export function hasSavedGame(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(INITIAL_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...structuredClone(INITIAL_SAVE),
      ...parsed,
      plots:
        Array.isArray(parsed.plots) && parsed.plots.length === 4
          ? parsed.plots
          : structuredClone(INITIAL_SAVE.plots),
      unlockedCheckpoints: Array.isArray(parsed.unlockedCheckpoints) && parsed.unlockedCheckpoints.length > 0
        ? parsed.unlockedCheckpoints
        : [1],
      perks: Array.isArray(parsed.perks) ? parsed.perks : [],
      bossesDefeated: Array.isArray(parsed.bossesDefeated) ? parsed.bossesDefeated : [],
      relicsOwned: Array.isArray(parsed.relicsOwned) ? parsed.relicsOwned : [],
      equippedRelics: Array.isArray(parsed.equippedRelics) ? parsed.equippedRelics : [],
      bounties:
        Array.isArray(parsed.bounties) && parsed.bounties.length > 0
          ? parsed.bounties
          : structuredClone(INITIAL_SAVE.bounties),
      endlessUnlocked: Boolean(parsed.endlessUnlocked),
    };
  } catch {
    return structuredClone(INITIAL_SAVE);
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function clearSave(): SaveData {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return structuredClone(INITIAL_SAVE);
}
