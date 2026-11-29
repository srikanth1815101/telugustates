// Local single-vehicle fuel tank. Fuel only changes while the engine is under
// power, persists on this device, and is explicitly refilled in the garage.
const KEY = "atlas-vehicle-fuel-v1";
const clamp = n => Math.max(0, Math.min(100, n));
export function createVehicleFuel(storage = globalThis.localStorage, key = KEY) {
  let fuel = 100, sinceSave = 0;
  try {
    const saved = storage?.getItem(key);
    if (saved !== null && saved !== undefined && saved.trim() !== "" && Number.isFinite(Number(saved))) fuel = clamp(Number(saved));
  } catch { /* Storage can be disabled; the tank still works for this session. */ }
  function flush() { try { storage?.setItem(key, String(fuel)); } catch {} sinceSave = 0; }
  return {
    get amount() { return fuel; },
    consume(dt, throttle) {
      if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(throttle) || !throttle || fuel <= 0) return;
      fuel = clamp(fuel - dt * Math.min(1, Math.abs(throttle)) * 0.1);
      sinceSave += dt;
      if (fuel === 0 || sinceSave >= 5) flush();
    },
    refuel() { fuel = 100; flush(); },
    flush,
  };
}
