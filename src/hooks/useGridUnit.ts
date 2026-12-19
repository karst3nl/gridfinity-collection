import { useCallback, useEffect, useMemo, useState } from "react";

export const GRID_UNIT_STORAGE_KEY = "gridfinity.gridUnit.v1";
export const DEFAULT_GRID_UNIT_MM = 42;
const FALLBACK_GRID_UNITS = [42, 50];

function normalizeAvailableUnits(availableUnits: readonly number[]): number[] {
  const unique = Array.from(
    new Set(availableUnits.filter((unit) => Number.isFinite(unit) && unit > 0)),
  ).sort((a, b) => a - b);
  return unique.length > 0 ? unique : FALLBACK_GRID_UNITS;
}

export function normalizeGridUnit(value: unknown, availableUnits: readonly number[]): number {
  const units = normalizeAvailableUnits(availableUnits);
  const numeric = typeof value === "string" && value.trim() === "" ? NaN : Number(value);
  if (Number.isFinite(numeric) && units.includes(numeric)) return numeric;
  return units.includes(DEFAULT_GRID_UNIT_MM) ? DEFAULT_GRID_UNIT_MM : units[0];
}

function readStoredGridUnit(availableUnits: readonly number[]): number {
  if (typeof window === "undefined") return normalizeGridUnit(DEFAULT_GRID_UNIT_MM, availableUnits);
  try {
    return normalizeGridUnit(window.localStorage.getItem(GRID_UNIT_STORAGE_KEY), availableUnits);
  } catch {
    return normalizeGridUnit(DEFAULT_GRID_UNIT_MM, availableUnits);
  }
}

function persistGridUnit(unit: number): void {
  try {
    window.localStorage.setItem(GRID_UNIT_STORAGE_KEY, String(unit));
  } catch {
    // ignore storage errors
  }
}

export function useGridUnit(availableUnits: readonly number[]) {
  const unitKey = availableUnits.join(",");
  const units = useMemo(() => normalizeAvailableUnits(availableUnits), [unitKey]);
  const [gridUnitMm, setGridUnitState] = useState<number>(() => readStoredGridUnit(units));

  useEffect(() => {
    if (!units.includes(gridUnitMm)) {
      const fallback = normalizeGridUnit(DEFAULT_GRID_UNIT_MM, units);
      setGridUnitState(fallback);
      persistGridUnit(fallback);
    }
  }, [gridUnitMm, units]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== GRID_UNIT_STORAGE_KEY) return;
      setGridUnitState(normalizeGridUnit(event.newValue, units));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [units]);

  const setGridUnit = useCallback(
    (value: number) => {
      const next = normalizeGridUnit(value, units);
      setGridUnitState(next);
      persistGridUnit(next);
    },
    [units],
  );

  const toggleGridUnit = useCallback(() => {
    setGridUnitState((current) => {
      const index = units.indexOf(current);
      const next = units[index >= 0 ? (index + 1) % units.length : 0];
      persistGridUnit(next);
      return next;
    });
  }, [units]);

  return { gridUnitMm, gridUnits: units, setGridUnit, toggleGridUnit };
}
