export type CmpValidationStatus = "VALID" | "WARNING" | "REJECTED" | "RETEST";
export type CmpWeighting = "A" | "C" | "Z";

export type CmpProfile = {
  schemaVersion: 1;
  profileId: "cmp-default-48k-24b-r3-m120-sweep-all";
  sampleRateHz: 48000;
  pcmBitDepth: 24;
  repetitions: 3;
  microphoneHeightM: 1.2;
  rt60Method: "log-sweep";
  scope: "all-zones";
  fftSizes: number[];
  sweepDurationSeconds: 6;
  decayTailSeconds: 4;
};

export type CmpCalibrationRecord = {
  schemaVersion: 1;
  calibrationId: string;
  createdAt: string;
  microphoneId: string;
  inputDeviceId: string;
  nominalLevelDbSPL: number;
  calibrationFrequencyHz: number;
  measuredRmsDbfs: number;
  rmsOffsetDb: number;
  calibratorMake: string;
  calibratorModel: string;
  calibratorSerial: string;
  microphoneSerial: string;
  certificateDueAt?: string;
  status: "VALID" | "EXPIRED" | "INCOMPATIBLE" | "DRIFT";
};

export type CmpCalibrationCheck = {
  capturedAt: string;
  measuredRmsDbfs: number;
  expectedRmsDbfs: number;
  driftDb: number;
  accepted: boolean;
  reason?: string;
};

export type CmpDeviceSnapshot = {
  inputDeviceId: string;
  inputLabel: string;
  outputDeviceId?: string;
  outputLabel?: string;
  requestedSampleRateHz: number;
  actualContextSampleRateHz: number;
  trackSampleRateHz?: number;
  channelCount: number;
  echoCancellation: boolean | null;
  noiseSuppression: boolean | null;
  autoGainControl: boolean | null;
  pcmContainerBitDepth: 24;
  sourceAdcBitDepth: number | null;
  nativeRateVerified: boolean;
};

export type CmpTakeQuality = {
  clippedSamples: number;
  peakAbs: number;
  dropoutFrames: number;
  nonFiniteSamples: number;
  status: CmpValidationStatus;
  reasonCodes: string[];
};

export type CmpLevelResult = {
  dbfsPeak: number | null;
  dbfsRms: number | null;
  splRmsDb: number | null;
  weighting: CmpWeighting;
  integrationSeconds: number;
  calibrationId: string | null;
};

export type CmpTake = {
  takeId: string;
  sessionId: string;
  zoneId: string;
  pointId: string;
  repetition: 1 | 2 | 3;
  capturedAt: string;
  device: CmpDeviceSnapshot;
  microphoneId: string;
  calibrationId: string | null;
  position: { xM: number; yM: number; zM: number; heightM: number };
  level: CmpLevelResult;
  rawWavBytes: ArrayBuffer;
  quality: CmpTakeQuality;
};

export function createCmpId(prefix: string): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return prefix + "-" + random;
}
