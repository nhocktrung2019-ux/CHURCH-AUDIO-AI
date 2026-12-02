import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSpatialSplComparisons } from "../src/domain/spatialSplComparison.ts";

function reading(id, positionId, value, overrides = {}) {
  return {
    id, projectId: "p", zoneId: "z", kind: "calibrated-spl", value,
    unit: "dB_SPL", quality: "valid",
    provenance: {
      sessionId: "session-a", capturedAt: "2026-12-02T00:00:00.000Z",
      sourceLabel: "Reference meter", measurementPositionId: positionId,
      weighting: "A", calibration: { calibrationMethod: "reference-meter", profileId: "profile-a" },
    },
    ...overrides,
  };
}
const groups = [{ id: "zone-1", label: "Khu vực 1", kind: "zone", positionIds: ["p1", "p2", "p3"] }];

test("compares position energy averages within a compatible cohort", () => {
  const result = analyzeSpatialSplComparisons(groups, [
    reading("a", "p1", 80), reading("b", "p1", 82),
    reading("c", "p2", 84), reading("d", "p3", 86),
  ], { minimumPositions: 3, maximumSpreadDb: 8, targetSplDb: 85 });
  assert.equal(result.length, 1);
  assert.equal(result[0].positionCount, 3);
  assert.equal(result[0].sampleCount, 4);
  assert.ok(result[0].spreadDb > 4.5);
  assert.ok(result[0].deviationFromTargetDb < 0);
  assert.equal(result[0].status, "within-limit");
});

test("separates sessions, weightings and calibration profiles", () => {
  const result = analyzeSpatialSplComparisons(groups, [
    reading("a", "p1", 80),
    reading("b", "p2", 81, { provenance: { ...reading("x", "p2", 81).provenance, sessionId: "session-b" } }),
    reading("c", "p3", 82, { provenance: { ...reading("x", "p3", 82).provenance, weighting: "C" } }),
  ], { minimumPositions: 1 });
  assert.equal(result.length, 3);
  assert.deepEqual(result.map(item => item.sessionId).sort(), ["session-a", "session-a", "session-b"]);
});

test("repeated samples at one seat do not inflate position sufficiency", () => {
  const result = analyzeSpatialSplComparisons(groups,
    [reading("a", "p1", 80), reading("b", "p1", 81), reading("c", "p1", 82)],
    { minimumPositions: 2 });
  assert.equal(result[0].sampleCount, 3);
  assert.equal(result[0].positionCount, 1);
  assert.equal(result[0].status, "insufficient-data");
});

test("uncalibrated and simulated records are excluded", () => {
  const bad = reading("b", "p2", 99);
  bad.provenance.calibration.calibrationMethod = "none";
  const sim = reading("c", "p3", 110, { kind: "simulated-spl" });
  const result = analyzeSpatialSplComparisons(groups, [reading("a", "p1", 80), bad, sim], { minimumPositions: 1 });
  assert.equal(result[0].sampleCount, 1);
  assert.equal(result[0].excludedCount, 2);
});

test("empty group returns no fabricated cohort and validates options", () => {
  assert.deepEqual(analyzeSpatialSplComparisons(groups, []), []);
  assert.throws(() => analyzeSpatialSplComparisons(groups, [], { minimumPositions: 0 }), RangeError);
  assert.throws(() => analyzeSpatialSplComparisons(groups, [], { maximumSpreadDb: -1 }), RangeError);
});
