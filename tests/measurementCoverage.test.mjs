import test from "node:test";
import assert from "node:assert/strict";
import { buildMeasurementCoverage } from "../src/domain/measurementCoverage.ts";

function measurement(id, positionId, overrides = {}) {
  return {
    id, projectId: "project-1", zoneId: "zone-1", kind: "calibrated-spl",
    value: 84, unit: "dB_SPL", quality: "valid",
    provenance: {
      sessionId: "session-1", capturedAt: "2026-11-28T00:00:00.000Z",
      sourceLabel: "Reference meter", measurementPositionId: positionId,
      calibration: { calibrationMethod: "reference-meter" },
    },
    ...overrides,
  };
}

test("coverage separates unregistered, registered-unmeasured and measured cells", () => {
  const positions = [
    { id: "p1", xM: 1, yM: 1 },
    { id: "p2", xM: 8, yM: 1 },
  ];
  const result = buildMeasurementCoverage(positions, [measurement("m1", "p1")],
    { lengthM: 10, widthM: 10 }, { columns: 2, rows: 1 });
  assert.equal(result.totalCells, 2);
  assert.equal(result.registeredCells, 2);
  assert.equal(result.measuredCells, 1);
  assert.equal(result.coveragePercent, 50);
  assert.deepEqual(result.cells.map((cell) => cell.status),
    ["measured", "registered-unmeasured"]);
});

test("duplicate readings at one position do not inflate spatial coverage", () => {
  const positions = [{ id: "p1", xM: 2, yM: 2 }];
  const result = buildMeasurementCoverage(positions,
    [measurement("m1", "p1"), measurement("m2", "p1")],
    { lengthM: 10, widthM: 10 }, { columns: 2, rows: 2 });
  assert.equal(result.measuredPositions, 1);
  assert.equal(result.measuredCells, 1);
  assert.equal(result.coveragePercent, 25);
});

test("uncalibrated, simulated, invalid and unpositioned records do not count", () => {
  const positions = [{ id: "p1", xM: 2, yM: 2 }];
  const invalid = [
    measurement("m1", "p1", { provenance: { sessionId: "s", capturedAt: "2026-11-28", sourceLabel: "x", measurementPositionId: "p1", calibration: { calibrationMethod: "none" } } }),
    measurement("m2", "p1", { kind: "simulated-spl" }),
    measurement("m3", "p1", { quality: "rejected" }),
    measurement("m4", undefined, {}),
  ];
  const result = buildMeasurementCoverage(positions, invalid,
    { lengthM: 10, widthM: 10 }, { columns: 2, rows: 2 });
  assert.equal(result.measuredPositions, 0);
  assert.equal(result.measuredCells, 0);
  assert.equal(result.cells[0].status, "registered-unmeasured");
});

test("positions outside room bounds are excluded from coverage", () => {
  const result = buildMeasurementCoverage([
    { id: "inside", xM: 10, yM: 10 },
    { id: "outside", xM: 10.1, yM: 2 },
    { id: "negative", xM: -1, yM: 2 },
  ], [], { lengthM: 10, widthM: 10 }, { columns: 2, rows: 2 });
  assert.equal(result.registeredPositions, 1);
  assert.equal(result.outsideRoomPositions, 2);
  assert.equal(result.registeredCells, 1);
});

test("coverage rejects invalid grid dimensions and room geometry", () => {
  assert.throws(() => buildMeasurementCoverage([], [], { lengthM: 10, widthM: 10 }, { columns: 0 }), RangeError);
  assert.throws(() => buildMeasurementCoverage([], [], { lengthM: 0, widthM: 10 }), RangeError);
});
