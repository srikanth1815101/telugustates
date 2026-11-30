// Device-local garage collection. Unowned and locked vehicles are still
// available for a free test drive; only owned vehicles park at a home.
import { VEHICLES, DEFAULT_VEHICLE } from './vehicle-catalog.js';
export function createVehicleOwnership(saved, legacySelection = null) {
  const ids = new Set(VEHICLES.map(v => v.id));
  const owned = new Set([DEFAULT_VEHICLE]);
  if (Array.isArray(saved)) {
    for (const id of saved) if (ids.has(id)) owned.add(id);
  } else if (legacySelection && ids.has(legacySelection)) {
    // Preserve an existing player's last selected home vehicle on migration.
    owned.add(legacySelection);
  }
  function status(id) {
    const index = VEHICLES.findIndex(v => v.id === id);
    if (index < 0) return { state:'unknown', price:0, required:0 };
    const price = 300 + Math.max(0, index-1) * 150;
    const required = index >= 10 ? 3 : 0;
    return {state:owned.has(id) ? 'owned' : owned.size < required ? 'locked' : 'available', price, required};
  }
  return {
    status,
    add(id) { if (status(id).state !== 'available') return false; owned.add(id); return true; },
    remove(id) { if (id !== DEFAULT_VEHICLE) owned.delete(id); },
    serialise() { return [...owned]; },
  };
}
