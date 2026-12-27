import type { CmpCalibrationRecord, CmpLevelResult, CmpWeighting } from "./types";
import { convertRmsDbfsToSpl } from "./calibration";

export function analyzePcmLevel(
  samples: Float32Array,
  calibration: CmpCalibrationRecord | null,
  weighting: CmpWeighting = "Z",
  sampleRateHz = 48000,
): CmpLevelResult {
  if (!(samples instanceof Float32Array) || samples.length === 0 || !Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new Error("Không có mẫu PCM hợp lệ để phân tích mức.");
  }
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
