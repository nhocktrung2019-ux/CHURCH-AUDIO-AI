import type { CmpCalibrationRecord } from "./types";

export const CMP_CALIBRATION_STORAGE_KEY = "church-audio-cmp-calibrations-v1";

export type CmpCalibrationStorage = Pick<Storage, "getItem" | "setItem">;

export type CmpCalibrationLoadResult = {
  records: CmpCalibrationRecord[];
  rejectedCount: number;
  storageAvailable: boolean;
};

function isCalibrationRecord(value: unknown): value is CmpCalibrationRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<CmpCalibrationRecord>;
  return item.schemaVersion === 1 &&
    typeof item.calibrationId === "string" && item.calibrationId.trim().length > 0 &&
    typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt)) &&
    typeof item.microphoneId === "string" && item.microphoneId.trim().length > 0 &&
    typeof item.inputDeviceId === "string" && item.inputDeviceId.trim().length > 0 &&
    Number.isFinite(item.nominalLevelDbSPL) && (item.nominalLevelDbSPL ?? 0) > 0 &&
    Number.isFinite(item.calibrationFrequencyHz) && (item.calibrationFrequencyHz ?? 0) > 0 &&
    Number.isFinite(item.measuredRmsDbfs) && (item.measuredRmsDbfs ?? 1) <= 0 &&
    Number.isFinite(item.rmsOffsetDb) &&
    Math.abs((item.nominalLevelDbSPL! - item.measuredRmsDbfs!) - item.rmsOffsetDb!) < 0.01 &&
    (!item.certificateDueAt || Number.isFinite(Date.parse(item.certificateDueAt))) &&
    typeof item.calibratorMake === "string" &&
    typeof item.calibratorModel === "string" &&
    typeof item.calibratorSerial === "string" &&
    typeof item.microphoneSerial === "string" &&
    ["VALID", "EXPIRED", "INCOMPATIBLE", "DRIFT"].includes(item.status ?? "");
}

/** Loads versioned calibration records without silently treating corrupt storage as valid. */
export function loadCmpCalibrationRecords(storage: CmpCalibrationStorage): CmpCalibrationLoadResult {
  try {
    const raw = storage.getItem(CMP_CALIBRATION_STORAGE_KEY);
    if (raw === null) return { records: [], rejectedCount: 0, storageAvailable: true };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { records: [], rejectedCount: 1, storageAvailable: true };
    const records = parsed.filter(isCalibrationRecord);
    return { records, rejectedCount: parsed.length - records.length, storageAvailable: true };
  } catch {
    return { records: [], rejectedCount: 0, storageAvailable: false };
  }
}

/** Calibration records are append-only: a calibrationId cannot be overwritten. */
export function saveCmpCalibrationRecord(
  storage: CmpCalibrationStorage,
  record: CmpCalibrationRecord,
): CmpCalibrationRecord[] {
  if (!isCalibrationRecord(record)) throw new Error("CMP calibration record không hợp lệ.");
  const loaded = loadCmpCalibrationRecords(storage);
  if (!loaded.storageAvailable) throw new Error("Không thể truy cập bộ nhớ hiệu chuẩn trên thiết bị.");
  if (loaded.rejectedCount > 0) throw new Error("Kho hiệu chuẩn có dữ liệu lỗi; cần sao lưu/kiểm tra trước khi ghi tiếp.");
  if (loaded.records.some(item => item.calibrationId === record.calibrationId)) {
    throw new Error("calibrationId đã tồn tại; không ghi đè hồ sơ hiệu chuẩn.");
  }
  const next = [...loaded.records, record];
  try {
    storage.setItem(CMP_CALIBRATION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    throw new Error("Không thể lưu hồ sơ hiệu chuẩn; kiểm tra dung lượng/quyền lưu trữ.");
  }
  return next;
}

/** Only an exact microphone + input-route match can be selected for SPL conversion. */
export function findCompatibleCalibration(
  records: readonly CmpCalibrationRecord[],
  microphoneId: string,
  inputDeviceId: string,
  now = Date.now(),
): CmpCalibrationRecord | null {
  if (!microphoneId.trim() || !inputDeviceId.trim() || !Number.isFinite(now)) return null;
  return records
    .filter(record =>
      isCalibrationRecord(record) &&
      record.status === "VALID" &&
      record.microphoneId === microphoneId &&
      record.inputDeviceId === inputDeviceId &&
      (!record.certificateDueAt || Date.parse(record.certificateDueAt) >= now),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null;
}
