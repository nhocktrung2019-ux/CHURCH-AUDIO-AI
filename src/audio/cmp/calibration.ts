import type { CmpCalibrationCheck, CmpCalibrationRecord, CmpLevelResult, CmpWeighting } from "./types";

export const CMP_CALIBRATION_DRIFT_LIMIT_DB = 0.5;

export function createCalibrationRecord(input: Omit<CmpCalibrationRecord, "schemaVersion" | "rmsOffsetDb" | "status">): CmpCalibrationRecord {
  const required = [input.calibrationId, input.microphoneId, input.inputDeviceId, input.calibratorMake,
    input.calibratorModel, input.calibratorSerial, input.microphoneSerial];
  if (required.some(value => !value.trim())) throw new Error("Thiếu thông tin định danh thiết bị hiệu chuẩn.");
  if (![input.nominalLevelDbSPL, input.calibrationFrequencyHz, input.measuredRmsDbfs].every(Number.isFinite)) {
    throw new Error("Thông số hiệu chuẩn phải là số hữu hạn.");
  }
  if (input.calibrationFrequencyHz <= 0 || input.nominalLevelDbSPL <= 0 || input.measuredRmsDbfs > 0) {
    throw new Error("Mức SPL, tần số hoặc mức RMS dBFS hiệu chuẩn không hợp lệ.");
  }
  if (input.certificateDueAt && !Number.isFinite(Date.parse(input.certificateDueAt))) {
    throw new Error("Ngày hết hạn chứng chỉ hiệu chuẩn không hợp lệ.");
  }
  const status = input.certificateDueAt && Date.parse(input.certificateDueAt) < Date.now() ? "EXPIRED" : "VALID";
  return { ...input, schemaVersion: 1, rmsOffsetDb: input.nominalLevelDbSPL - input.measuredRmsDbfs, status };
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

/** SPL conversion is RMS-only and requires an explicit, valid end-to-end calibration. */
export function convertRmsDbfsToSpl(
  dbfsRms: number,
  record: CmpCalibrationRecord | null,
  weighting: CmpWeighting,
  integrationSeconds: number,
): CmpLevelResult {
  const validRecord = record?.status === "VALID" && Number.isFinite(record.rmsOffsetDb) ? record : null;
  const canConvert = Boolean(validRecord) && Number.isFinite(dbfsRms) && weighting === "Z";
  return {
    dbfsPeak: null,
    dbfsRms: Number.isFinite(dbfsRms) ? dbfsRms : null,
    splRmsDb: canConvert ? dbfsRms + validRecord!.rmsOffsetDb : null,
    weighting,
    integrationSeconds,
    calibrationId: canConvert ? validRecord!.calibrationId : null,
  };
}
