import test from "node:test";
import assert from "node:assert/strict";
import { CMP_DEFAULT_PROFILE, validateCmpProfile } from "../src/audio/cmp/profile.ts";
import { createCalibrationRecord, assessCalibrationCheck, convertRmsDbfsToSpl } from "../src/audio/cmp/calibration.ts";
import { analyzePcmLevel } from "../src/audio/cmp/levelAnalyzer.ts";

function calibration() {
  return createCalibrationRecord({
    calibrationId: "cal-test",
    createdAt: "2026-12-27T00:00:00.000Z",
    microphoneId: "mic-test",
    inputDeviceId: "input-test",
    nominalLevelDbSPL: 94,
    calibrationFrequencyHz: 1000,
    measuredRmsDbfs: -20,
    calibratorMake: "Test",
    calibratorModel: "94dB",
    calibratorSerial: "cal-001",
    microphoneSerial: "mic-001",
  });
}

test("CMP default profile matches the approved 48k/24-bit/3-repeat/1.2m sweep-all configuration", () => {
  assert.equal(validateCmpProfile(CMP_DEFAULT_PROFILE).valid, true);
  assert.equal(CMP_DEFAULT_PROFILE.sampleRateHz, 48000);
  assert.equal(CMP_DEFAULT_PROFILE.pcmBitDepth, 24);
  assert.equal(CMP_DEFAULT_PROFILE.repetitions, 3);
  assert.equal(CMP_DEFAULT_PROFILE.microphoneHeightM, 1.2);
  assert.equal(CMP_DEFAULT_PROFILE.rt60Method, "log-sweep");
  assert.equal(CMP_DEFAULT_PROFILE.scope, "all-zones");
});

test("CMP profile rejects a changed sample rate", () => {
  const result = validateCmpProfile({ ...CMP_DEFAULT_PROFILE, sampleRateHz: 44100 });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("48.000")));
});

test("calibration derives RMS offset and accepts drift up to 0.5 dB", () => {
  const record = calibration();
  assert.equal(record.rmsOffsetDb, 114);
  assert.equal(assessCalibrationCheck(record, -19.7).accepted, true);
  assert.equal(assessCalibrationCheck(record, -19.4).accepted, false);
});

test("SPL conversion requires a valid calibration and Z weighting", () => {
  const record = calibration();
  assert.equal(convertRmsDbfsToSpl(-20, record, "Z", 1).splRmsDb, 94);
  assert.equal(convertRmsDbfsToSpl(-20, null, "Z", 1).splRmsDb, null);
  assert.equal(convertRmsDbfsToSpl(-20, record, "A", 1).splRmsDb, null);
});

test("PCM analyzer keeps dBFS separate and does not label unweighted samples as A-weighted", () => {
  const samples = new Float32Array(48000).fill(0.1);
  const result = analyzePcmLevel(samples, calibration(), "Z", 48000);
  assert.ok(Math.abs((result.dbfsRms ?? 0) - (-20)) < 0.01);
  assert.ok(Math.abs((result.splRmsDb ?? 0) - 94) < 0.01);
  assert.throws(() => analyzePcmLevel(samples, calibration(), "A", 48000), /Z-weighting/);
});

test("PCM analyzer rejects non-finite samples", () => {
  const samples = new Float32Array([0.1, Number.NaN]);
  assert.throws(() => analyzePcmLevel(samples, null), /NaN/);
});
