import type { CmpCalibrationCheck, CmpCalibrationRecord, CmpLevelResult, CmpWeighting } from "./types";

export const CMP_CALIBRATION_DRIFT_LIMIT_DB = 0.5;

export function createCalibrationRecord(input: Omit<CmpCalibrationRecord, "schemaVersion" | "rmsOffsetDb" | "status">): CmpCalibrationRecord {
  const required = [input.calibrationId, input.microphoneId, input.inputDeviceId, input.calibratorMake,
    input.calibratorModel, input.calibratorSerial, input.microphoneSerial];
  if (required.some(value => !value.trim())) throw new Error("Thiếu thông tin định danh thiết bị hiệu chuẩn.");
  if (![input.nominalLevelDbSPL, input.calibrationFrequencyHz, input.measuredRmsDbfs].every(Number.isFinite)) {
    throw new Error("Thông số hiệu chuẩn phải là số hữu hạn.");
  }
  if (input.calibrationFrequencyHz <= 0 || input.nominalLevelDbSPL <= 0) throw new Error("Mức và tần số hiệu chuẩn không hợp lệ.");
  const status = input.certificateDueAt && Date.parse(input.certificateDueAt) < Date.now() ? "EXPIRED" : "VALID";
  return {
    ...input,
    schemaVersion: 1,
    rmsOffsetDb: input.nominalLevelDbSPL - input.measuredRmsDbfs,
    status,
  };
}

export function assessCalibrationCheck(
  record: CmpCalibrationRecord,
  measuredRmsDbfs: number,
  capturedAt = new Date().toISOString(),
  maxDriftDb = CMP_CALIBRATION_DRIFT_LIMIT_DB,
): CmpCalibrationCheck {
  if (!Number.isFinite(measuredRmsDbfs)) {
    return { capturedAt, measuredRmsDbfs, expectedRmsDbfs: record.measuredRmsDbfs, driftDb: Number.POSITIVE_INFINITY, accepted: false, reason: "Giá trị RMS dBFS không hữu hạn." };
  }
  const driftDb = measuredRmsDbfs - record.measuredRmsDbfs;
  const accepted = record.status === "VALID" && Math.abs(driftDb) <= maxDriftDb;
  return {
    capturedAt, measuredRmsDbfs, expectedRmsDbfs: record.measuredRmsDbfs, driftDb, accepted,
    reason: accepted ? undefined : record.status !== "VALID" ? "Calibration profile không còn hợp lệ." : "Độ trôi hiệu chuẩn vượt ngưỡng nội bộ.",
  };
}

/** SPL conversion is intentionally RMS-only; peak values require a separately measured peak calibration. */
export function convertRmsDbfsToSpl(
  dbfsRms: number,
  record: CmpCalibrationRecord | null,
  weighting: CmpWeighting,
  integrationSeconds: number,
): CmpLevelResult {
  const valid = record?.status === "VALID" && Number.isFinite(record.rmsOffsetDb);
  return {
    dbfsPeak: null,
    dbfsRms,
    splRmsDb: valid && Number.isFinite(dbfsRms) ? dbfsRms + record.rmsOffsetDb : null,
    weighting,
    integrationSeconds,
    calibrationId: valid ? record.calibrationId : null,
  };
}
