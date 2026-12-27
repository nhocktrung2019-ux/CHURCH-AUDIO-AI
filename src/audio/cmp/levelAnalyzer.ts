import type { CmpCalibrationRecord, CmpLevelResult, CmpWeighting } from "./types";
import { convertRmsDbfsToSpl } from "./calibration.ts";

/** Current analyzer measures unweighted Z data. A/C weighting must be applied by a validated filter before adding support. */
export function analyzePcmLevel(
  samples: Float32Array,
  calibration: CmpCalibrationRecord | null,
  weighting: CmpWeighting = "Z",
  sampleRateHz = 48000,
): CmpLevelResult {
  if (!(samples instanceof Float32Array) || samples.length === 0 || !Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new Error("Không có mẫu PCM hợp lệ để phân tích mức.");
  }
  if (weighting !== "Z") throw new Error("Bộ phân tích hiện chỉ hỗ trợ Z-weighting; không được gắn nhãn A/C khi chưa lọc trọng số.");
  let sumSquares = 0;
  let peak = 0;
  for (const sample of samples) {
    if (!Number.isFinite(sample)) throw new Error("PCM chứa NaN/Infinity; từ chối phép đo.");
    const absolute = Math.abs(sample);
    if (absolute > peak) peak = absolute;
    sumSquares += sample * sample;
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  const dbfsRms = rms > 0 ? 20 * Math.log10(rms) : Number.NEGATIVE_INFINITY;
  const dbfsPeak = peak > 0 ? 20 * Math.log10(peak) : Number.NEGATIVE_INFINITY;
  const converted = convertRmsDbfsToSpl(dbfsRms, calibration, weighting, samples.length / sampleRateHz);
  return {
    ...converted,
    dbfsPeak: Number.isFinite(dbfsPeak) ? dbfsPeak : null,
    dbfsRms: Number.isFinite(dbfsRms) ? dbfsRms : null,
  };
}
