import type { AcousticMeasurement } from "./acoustics";

export type SpatialComparisonGroup = {
  id: string;
  label: string;
  positionIds: readonly string[];
  kind: "zone" | "seat-row";
};

export type SpatialSplComparison = {
  groupId: string;
  groupLabel: string;
  kind: "zone" | "seat-row";
  sessionId: string;
  weighting: string;
  calibrationProfileId: string | null;
  sampleCount: number;
  positionCount: number;
  excludedCount: number;
  energyAverageDbSpl: number | null;
  minimumDbSpl: number | null;
  maximumDbSpl: number | null;
  spreadDb: number | null;
  deviationFromTargetDb: number | null;
  status: "insufficient-data" | "within-limit" | "above-limit";
};

export type SpatialComparisonOptions = {
  minimumPositions?: number;
  maximumSpreadDb?: number;
  targetSplDb?: number;
};

function eligible(record: AcousticMeasurement): boolean {
  const method = record.provenance?.calibration?.calibrationMethod;
  return record.kind === "calibrated-spl" &&
    record.unit === "dB_SPL" &&
    record.quality === "valid" &&
    Number.isFinite(record.value) &&
    Boolean(method && method !== "none") &&
    Boolean(record.provenance?.measurementPositionId);
}

/**
 * Compares explicit groups of registered measurement positions. Cohorts are
 * kept separate by session, weighting and calibration profile; no incompatible
 * measurements are silently averaged together.
 */
export function analyzeSpatialSplComparisons(
  groups: readonly SpatialComparisonGroup[],
  measurements: readonly AcousticMeasurement[],
  options: SpatialComparisonOptions = {},
): SpatialSplComparison[] {
  const minimumPositions = options.minimumPositions ?? 2;
  const maximumSpreadDb = options.maximumSpreadDb ?? 6;
  if (!Number.isInteger(minimumPositions) || minimumPositions < 1) {
    throw new RangeError("minimumPositions must be a positive integer.");
  }
  if (!Number.isFinite(maximumSpreadDb) || maximumSpreadDb < 0) {
    throw new RangeError("maximumSpreadDb must be a non-negative finite number.");
  }
  if (options.targetSplDb !== undefined && !Number.isFinite(options.targetSplDb)) {
    throw new RangeError("targetSplDb must be finite when provided.");
  }

  const valid = measurements.filter(eligible);
  const results: SpatialSplComparison[] = [];
  for (const group of groups) {
    const ids = new Set(group.positionIds);
    const matching = valid.filter((record) => ids.has(record.provenance.measurementPositionId!));
    const excludedCount = measurements.filter((record) =>
      ids.has(record.provenance?.measurementPositionId ?? "") && !eligible(record),
    ).length;
    const cohorts = new Map<string, AcousticMeasurement[]>();
    for (const record of matching) {
      const profile = record.provenance.calibration?.profileId ?? null;
      const weighting = record.provenance.weighting ?? "unspecified";
      const key = JSON.stringify([record.provenance.sessionId, weighting, profile]);
      const list = cohorts.get(key) ?? [];
      list.push(record);
      cohorts.set(key, list);
    }
    for (const records of cohorts.values()) {
      const valuesByPosition = new Map<string, number[]>();
      for (const record of records) {
        const id = record.provenance.measurementPositionId!;
        const values = valuesByPosition.get(id) ?? [];
        values.push(record.value);
        valuesByPosition.set(id, values);
      }
      const positionAverages = [...valuesByPosition.values()].map((values) =>
        10 * Math.log10(values.reduce((sum, value) => sum + 10 ** (value / 10), 0) / values.length),
      );
      const enough = positionAverages.length >= minimumPositions;
      const minimum = positionAverages.length ? Math.min(...positionAverages) : null;
      const maximum = positionAverages.length ? Math.max(...positionAverages) : null;
      const spread = minimum !== null && maximum !== null ? maximum - minimum : null;
      const energyAverage = positionAverages.length
        ? 10 * Math.log10(positionAverages.reduce((sum, value) => sum + 10 ** (value / 10), 0) / positionAverages.length)
        : null;
      const first = records[0];
      results.push({
        groupId: group.id,
        groupLabel: group.label,
        kind: group.kind,
        sessionId: first.provenance.sessionId,
        weighting: first.provenance.weighting ?? "unspecified",
        calibrationProfileId: first.provenance.calibration?.profileId ?? null,
        sampleCount: records.length,
        positionCount: positionAverages.length,
        excludedCount,
        energyAverageDbSpl: energyAverage,
        minimumDbSpl: minimum,
        maximumDbSpl: maximum,
        spreadDb: spread,
        deviationFromTargetDb: options.targetSplDb !== undefined && energyAverage !== null
          ? energyAverage - options.targetSplDb : null,
        status: !enough ? "insufficient-data" : spread !== null && spread <= maximumSpreadDb
          ? "within-limit" : "above-limit",
      });
    }
  }
  return results;
}
