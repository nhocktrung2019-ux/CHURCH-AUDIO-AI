export type MeasurementDomain = "spl" | "transfer" | "phase" | "delay" | "zone-uniformity" | "report";
export type MeasurementProvenance = {
  sessionId: string | null;
  roomId: string | null;
  positionId: string | null;
  capturedAt: string | null;
  inputDeviceId: string | null;
  microphoneProfileId: string | null;
  calibrationRecordId: string | null;
  source: "physical-capture" | "imported-measurement" | "simulation" | "interpolation" | "unknown";
};
export type MeasurementEvidence = {
  domain: MeasurementDomain;
  provenance: MeasurementProvenance;
  value: number | null;
  unit: "dB SPL" | "dBFS" | "ms" | "deg" | "ratio" | "unknown";
  calibrated: boolean;
  calibrationVerified: boolean;
  synchronized: boolean;
  sharedHardwareClock: boolean;
  latencyCharacterized: boolean;
  coherence: number | null;
  sampleCount: number;
};
export type MeasurementGate = {
  accepted: boolean;
  level: "verified" | "qualified" | "relative-only" | "rejected";
  reasons: string[];
  permittedClaims: string[];
  blockedClaims: string[];
};
const validDate = (value: string | null): boolean => Boolean(value && Number.isFinite(Date.parse(value)));
const completeProvenance = (p: MeasurementProvenance): boolean =>
  Boolean(p.sessionId?.trim() && p.roomId?.trim() && p.positionId?.trim()
    && validDate(p.capturedAt) && p.inputDeviceId?.trim() && p.microphoneProfileId?.trim()
    && p.source !== "unknown");
export function assessMeasurementEvidence(e: MeasurementEvidence): MeasurementGate {
  const reasons: string[] = [];
  const p = e.provenance;
  if (!completeProvenance(p)) reasons.push("Thiếu provenance: session, room, position, timestamp, input hoặc microphone profile.");
  if (!Number.isSafeInteger(e.sampleCount) || e.sampleCount <= 0) reasons.push("Sample count không hợp lệ.");
  if (e.value === null || !Number.isFinite(e.value)) reasons.push("Giá trị đo thiếu hoặc không hữu hạn.");
  if (p.source === "simulation" || p.source === "interpolation") reasons.push("Dữ liệu mô phỏng/nội suy không phải phép đo vật lý.");
  if (e.domain === "spl" && e.unit !== "dB SPL") reasons.push("SPL tuyệt đối chỉ được công bố với đơn vị dB SPL; dBFS không thể đổi trực tiếp thành dB SPL.");
  if (e.domain !== "spl" && e.domain !== "report" && e.unit === "unknown") reasons.push("Thiếu đơn vị cho đại lượng đo.");
  if (e.domain === "spl" && (!e.calibrated || !e.calibrationVerified || !p.calibrationRecordId?.trim())) {
    reasons.push("Thiếu calibration record đã xác minh cho chuỗi microphone/input.");
  }
  if ((e.domain === "transfer" || e.domain === "phase") && (!e.synchronized || !e.sharedHardwareClock)) {
    reasons.push("Không đủ bằng chứng thu đồng thời và shared hardware clock cho phân tích pha/transfer định lượng.");
  }
  if (e.domain === "delay" && (!e.synchronized || !e.sharedHardwareClock || !e.latencyCharacterized)) {
    reasons.push("Delay tuyệt đối cần thu đồng bộ, chung hardware clock và latency đã đặc trưng.");
  }
  if ((e.domain === "transfer" || e.domain === "phase") && (e.coherence === null || !Number.isFinite(e.coherence) || e.coherence < 0 || e.coherence > 1)) {
    reasons.push("Coherence thiếu hoặc ngoài khoảng 0–1.");
  }
  const fatal = reasons.some(r => r.includes("Thiếu provenance") || r.includes("không hữu hạn") || r.includes("không hợp lệ") || r.includes("mô phỏng/nội suy") || r.includes("Thiếu đơn vị"));
  const verified = reasons.length === 0;
  const accepted = !fatal;
  const level = !accepted ? "rejected" : verified ? "verified" : e.domain === "spl" && e.unit === "dBFS" ? "relative-only" : "qualified";
  const permittedClaims = accepted
    ? level === "verified" ? ["Chỉ công bố đúng đại lượng, đơn vị và phạm vi đã kiểm chứng."]
      : e.unit === "dBFS" ? ["Mức tín hiệu tương đối dBFS; không gọi là dB SPL."]
      : ["Hiển thị có cảnh báo giới hạn bằng chứng; không tuyên bố đã hiệu chuẩn/đồng bộ."]
    : [];
  const blockedClaims = ["Chứng nhận SPL tuyệt đối khi chưa hiệu chuẩn", "Pha/delay sample-accurate khi thiếu đồng bộ", "Dùng dữ liệu mô phỏng/nội suy như số đo thực", "Tự động ghi EQ/Gain/Delay vào DSP"];
  return { accepted, level, reasons, permittedClaims, blockedClaims };
}
export function canCompareMeasurements(a: MeasurementProvenance, b: MeasurementProvenance): { compatible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!completeProvenance(a) || !completeProvenance(b)) reasons.push("Một hoặc cả hai phép đo thiếu provenance.");
  if (a.sessionId !== b.sessionId) reasons.push("Khác phiên đo.");
  if (a.roomId !== b.roomId) reasons.push("Khác phòng/khu vực.");
  if (a.positionId !== b.positionId) reasons.push("Khác vị trí đo; không được xem là phép đo lặp cùng vị trí.");
  if (a.inputDeviceId !== b.inputDeviceId) reasons.push("Khác thiết bị input.");
  if (a.microphoneProfileId !== b.microphoneProfileId) reasons.push("Khác profile microphone.");
  if (a.calibrationRecordId !== b.calibrationRecordId) reasons.push("Khác hồ sơ hiệu chuẩn.");
  if (a.source !== "physical-capture" || b.source !== "physical-capture") reasons.push("So sánh độ lặp yêu cầu cả hai nguồn là physical capture.");
  return { compatible: reasons.length === 0, reasons };
}
export function summarizeMeasurementGate(gates: MeasurementGate[]): { ready: boolean; verifiedCount: number; qualifiedCount: number; rejectedCount: number; reasons: string[] } {
  const reasons = gates.flatMap(g => g.reasons);
  const verifiedCount = gates.filter(g => g.level === "verified").length;
  const qualifiedCount = gates.filter(g => g.level === "qualified" || g.level === "relative-only").length;
  const rejectedCount = gates.filter(g => !g.accepted).length;
  return { ready: gates.length > 0 && rejectedCount === 0 && qualifiedCount === 0, verifiedCount, qualifiedCount, rejectedCount, reasons };
}
