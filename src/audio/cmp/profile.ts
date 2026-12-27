import type { CmpProfile } from "./types";

export const CMP_DEFAULT_PROFILE: Readonly<CmpProfile> = Object.freeze({
  schemaVersion: 1,
  profileId: "cmp-default-48k-24b-r3-m120-sweep-all",
  sampleRateHz: 48000,
  pcmBitDepth: 24,
  repetitions: 3,
  microphoneHeightM: 1.2,
  rt60Method: "log-sweep",
  scope: "all-zones",
  fftSizes: [16384, 32768],
  sweepDurationSeconds: 6,
  decayTailSeconds: 4,
});

export function validateCmpProfile(value: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!value || typeof value !== "object") return { valid: false, errors: ["CMP profile phải là object."] };
  const profile = value as Partial<CmpProfile>;
  if (profile.schemaVersion !== 1) errors.push("schemaVersion không được hỗ trợ.");
  if (profile.profileId !== CMP_DEFAULT_PROFILE.profileId) errors.push("profileId không khớp CMP mặc định.");
  if (profile.sampleRateHz !== 48000) errors.push("CMP yêu cầu sample rate 48.000 Hz.");
  if (profile.pcmBitDepth !== 24) errors.push("CMP yêu cầu container PCM 24-bit.");
  if (profile.repetitions !== 3) errors.push("CMP yêu cầu đúng 3 lần lặp.");
  if (profile.microphoneHeightM !== 1.2) errors.push("CMP yêu cầu độ cao micro mục tiêu 1,20 m.");
  if (profile.rt60Method !== "log-sweep") errors.push("CMP yêu cầu phương pháp logarithmic sweep.");
  if (profile.scope !== "all-zones") errors.push("CMP mặc định phải bao phủ toàn bộ zone.");
  if (!Array.isArray(profile.fftSizes) || !profile.fftSizes.length ||
      profile.fftSizes.some(size => !Number.isInteger(size) || size < 1024 || (size & (size - 1)) !== 0)) {
    errors.push("FFT size phải là lũy thừa của 2 và không nhỏ hơn 1024.");
  }
  if (!Number.isFinite(profile.sweepDurationSeconds) || (profile.sweepDurationSeconds ?? 0) < 0.5 || (profile.sweepDurationSeconds ?? 0) > 30) {
    errors.push("Sweep duration phải nằm trong khoảng 0,5–30 giây.");
  }
  if (!Number.isFinite(profile.decayTailSeconds) || (profile.decayTailSeconds ?? 0) < 1 || (profile.decayTailSeconds ?? 0) > 30) {
    errors.push("Decay tail phải nằm trong khoảng 1–30 giây.");
  }
  return { valid: errors.length === 0, errors };
}
