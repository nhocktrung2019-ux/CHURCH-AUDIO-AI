import test from "node:test";
import assert from "node:assert/strict";
import { buildSplMeasurementCsv, summarizeSplMeasurementReport } from "../src/domain/splMeasurementReport.ts";

function record(id, overrides = {}) {
  return {
    id, projectId: "project-1", zoneId: "zone-1", kind: "calibrated-spl",
    value: 84.5, unit: "dB_SPL", quality: "valid",
    provenance: {
      sessionId: "session-1", capturedAt: "2026-12-02T01:02:03.000Z",
      sourceLabel: "Reference meter", measurementPositionId: "seat-1",
      weighting: "A", sampleRateHz: 48000, channelCount: 1,
      calibration: { calibrationMethod: "reference-meter", profileId: "profile-1", referenceLevelDbSpl: 94 },
    },
    ...overrides,
  };
}

test("CSV retains units, provenance and calibration metadata", () => {
  const csv = buildSplMeasurementCsv([record("m1")]);
  assert.match(csv, /measurement_id,project_id,zone_id/);
  assert.match(csv, /m1,project-1,zone-1,calibrated-spl,84.5,dB_SPL,valid,true/);
  assert.match(csv, /reference-meter,profile-1/);
  assert.match(csv, /48000,1/);
});

test("CSV escapes commas, quotes and newlines and does not convert dBFS", () => {
  const item = record("m2", { kind: "relative-dbfs", value: -18, unit: "dBFS",
    provenance: { ...record("x").provenance, sourceLabel: 'Interface, "Input"\nLine 2' } });
  const csv = buildSplMeasurementCsv([item]);
  assert.match(csv, /-18,dBFS,valid,false/);
  assert.match(csv, /"Interface, ""Input""\nLine 2"/);
});

test("report summary separates eligible physical SPL from estimates and invalid records", () => {
  const uncalibrated = record("m2");
  uncalibrated.provenance.calibration.calibrationMethod = "none";
  const simulated = record("m3", { kind: "simulated-spl" });
  const summary = summarizeSplMeasurementReport([record("m1"), uncalibrated, simulated]);
  assert.deepEqual(summary, {
    totalRecords: 3, eligiblePhysicalSplRecords: 1,
    excludedOrEstimatedRecords: 2, distinctSessions: 1, distinctPositions: 1,
  });
});
