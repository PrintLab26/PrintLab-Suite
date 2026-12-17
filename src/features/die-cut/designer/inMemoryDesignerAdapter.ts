import { cloneSeed, type SavedState } from "../../../domain/die-cut/engine";

// Slice 2 designer adapter (architecture §12). It holds state in memory only:
// nothing is written to the server, localStorage or IndexedDB, and a reload
// starts again from the fixture. The fixture is the pinned legacy seed (sample
// die plus the D-040 baseline press/finisher/cylinder values) and is a
// development stand-in only. Under D-185 real profiles are entered manually by
// the owner/manager in slice 3, which replaces this adapter with the server one.
export interface DieDesignerAdapter {
  loadBase(): SavedState;
  save(state: SavedState): void;
  lastSaved(): SavedState | null;
}

export function createInMemoryDieDesignerAdapter(): DieDesignerAdapter {
  let saved: SavedState | null = null;
  return {
    loadBase: () => saved ? structuredClone(saved) : cloneSeed(),
    save: (state) => { saved = structuredClone(state); },
    lastSaved: () => saved ? structuredClone(saved) : null,
  };
}
