import { defaultStorage, type PrefStorage } from '../lib/pref-storage';

/**
 * Modos Editar / Visualizar do editor de deck e da wantlist (F01,
 * docs/ARCHITECTURE.md §5.13). Visualizar esconde o catálogo e os controles de
 * edição. O último modo usado é uma preferência única deste navegador (não por
 * deck); um deck novo (vazio) sempre abre em Editar.
 */

export type EditMode = 'edit' | 'view';

export const EDIT_MODE_KEY = 'ga-deckbuilder:edit-mode';

/** Último modo usado; `edit` se não houver ou se o armazenamento falhar. */
export function readEditMode(storage: PrefStorage | null = defaultStorage()): EditMode {
  try {
    return storage?.getItem(EDIT_MODE_KEY) === 'view' ? 'view' : 'edit';
  } catch {
    return 'edit';
  }
}

/** Guarda o modo; sem armazenamento, vale só nesta visita. */
export function saveEditMode(mode: EditMode, storage: PrefStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(EDIT_MODE_KEY, mode);
  } catch {
    // Armazenamento indisponível: só não lembra a escolha.
  }
}

/** Modo ao abrir: deck novo (vazio) em Editar; senão, o último usado. */
export function initialEditMode(
  isNew: boolean,
  storage: PrefStorage | null = defaultStorage(),
): EditMode {
  return isNew ? 'edit' : readEditMode(storage);
}
