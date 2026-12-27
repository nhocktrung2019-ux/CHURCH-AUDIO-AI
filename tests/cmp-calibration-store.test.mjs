import test from "node:test";
import assert from "node:assert/strict";
import { createCalibrationRecord } from "../src/audio/cmp/calibration.ts";
import {
  CMP_CALIBRATION_STORAGE_KEY,
  loadCmpCalibrationRecords,
  saveCmpCalibrationRecord,
  findCompatibleCalibration,
} from "../src/audio/cmp/calibrationStore.ts";

function makeRecord(overrides = {}) {
  return createCalibrationRecord({
    calibrationId: "cal-001",
    createdAt: "2026-12-27T00:00:00.000Z",
    microphoneId: "mic-01",
    inputDeviceId: "usb-input-01",
    nominalLevelDbSPL: 94,
    calibrationFrequencyHz: 1000,
    measuredRmsDbfs: -20,
    calibratorMake: "Reference",
    calibratorModel: "94 dB",
    calibratorSerial: "cal-serial-01",
    microphoneSerial: "mic-serial-01",
    ...overrides,
  });
}

function memoryStorage(initial = null) {
  const values = new Map(initial === null ? [] : [[CMP_CALIBRATION_STORAGE_KEY, initial]]);
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); },
  };
}

test("calibration store persists append-only records", () => {
  const storage = memoryStorage();
  const record = makeRecord();
  const saved = saveCmpCalibrationRecord(storage, record);
  assert.equal(saved.length, 1);
  assert.deepEqual(loadCmpCalibrationRecords(storage).records, [record]);
  assert.throws(() => saveCmpCalibrationRecord(storage, record), /không ghi đè/);
});

test("calibration store rejects corrupt records instead of using them", () => {
  const storage = memoryStorage(JSON.stringify([{ schemaVersion: 1, calibrationId: "broken" }]));
  const loaded = loadCmpCalibrationRecords(storage);
  assert.equal(loaded.records.length, 0);
  assert.equal(loaded.rejectedCount, 1);
  assert.throws(() => saveCmpCalibrationRecord(storage, makeRecord()), /dữ liệu lỗi/);
});

test("calibration selection requires exact microphone and input route", () => {
  const first = makeRecord();
  const newer = makeRecord({ calibrationId: "cal-002", createdAt: "2026-12-27T01:00:00.000Z" });
  assert.equal(findCompatibleCalibration([first, newer], "mic-01", "usb-input-01")?.calibrationId, "cal-002");
  assert.equal(findCompatibleCalibration([first], "mic-other", "usb-input-01"), null);
  assert.equal(findCompatibleCalibration([first], "mic-01", "input-other"), null);
});

test("calibration selection excludes expired certificates and drifted records", () => {
  const expired = makeRecord({ calibrationId: "expired", certificateDueAt: "2020-01-01T00:00:00.000Z" });
  const drifted = { ...makeRecord({ calibrationId: "drift" }), status: "DRIFT" };
  assert.equal(findCompatibleCalibration([expired, drifted], "mic-01", "usb-input-01"), null);
});

test("calibration store rejects tampered SPL offset and malformed certificate date", () => {
  const record = makeRecord();
  const tampered = { ...record, rmsOffsetDb: record.rmsOffsetDb + 12 };
  const malformedExpiry = { ...record, calibrationId: "bad-expiry", certificateDueAt: "not-a-date" };
  const storage = memoryStorage(JSON.stringify([tampered, malformedExpiry]));
  const loaded = loadCmpCalibrationRecords(storage);
  assert.equal(loaded.records.length, 0);
  assert.equal(loaded.rejectedCount, 2);
});
