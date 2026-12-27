# CHURCH AUDIO AI — Church Measurement Protocol (CMP) v1.0

Status: technical specification / implementation baseline  
Profile ID: `cmp-default-48k-24b-r3-m120-sweep-all`  
Target: Android-first operator workflow, Windows analysis workspace  
Compatibility: preserve existing 3D V13.6 scene and speaker-placement data

## 1. Approved default profile

| Parameter | Default | Rule |
|---|---:|---|
| Sample rate | 48,000 Hz | Capture engine must verify the actual device/context rate; never label resampled data as native 48 kHz. |
| PCM precision | 24-bit | Store lossless integer PCM24 (or explicitly documented float32 work buffer); do not use lossy MediaRecorder audio as the archival master. |
| Repetitions | 3 | Three independent captures per point and per required measurement; retain every repetition. |
| Microphone height | 1.20 m | Height above local finished floor at the measurement point; store XYZ and height reference. |
| RT60 method | Logarithmic swept sine / impulse response | Record sweep configuration, playback route, capture route, deconvolution and decay-fit metadata. |
| Scope | All zones | Enumerate Z1…Zn from the room/3D project; no zone is silently skipped. |

Suggested defaults (operator-editable and recorded in the session): 6–10 s sweep, 20 Hz–20 kHz nominal sweep limits subject to transducer bandwidth, 4–8 s decay tail, FFT 16,384 or 32,768, 1/3-octave analysis. These are setup defaults, not universal acceptance limits. Use safe playback level and verify loudspeaker/microphone limits before every sweep.

## 2. Repository integration findings and constraints

The repository already contains:
- `src/audio/RT60MeasurementPanel.tsx`: logarithmic sweep and impulse-response capture/analysis UI.
- `src/audio/rt60.ts`: RT60 analysis primitives (existing import).
- `src/audio/measurementSession.ts`: session and capture-context metadata.
- `src/audio/AcousticDiagnosticsPanel.tsx`: listens for measurement-updated events.
- Existing 3D / loudspeaker-placement workspace and measurement panels.

Integration must extend these paths rather than replace them. In particular:
1. Keep the 3D V13.6 scene, its geometry, speaker IDs, coordinates and placement data intact.
2. Do not create synthetic SPL, RT60, phase or measurement values.
3. Do not mix dBFS with dB SPL or infer SPL without a valid calibration profile.
4. Do not automatically write EQ, gain, delay, mute, polarity or limiter changes to X32/CD48/DSP.
5. Preserve raw captures and audit history when a result is rejected or reprocessed.

Important current capture limitation: the inspected RT60 panel uses `MediaRecorder` and browser decoding. This is useful as a prototype path but does not guarantee native, lossless 24-bit PCM or a fixed 48 kHz hardware clock. CMP production acceptance therefore requires a PCM capture path (preferably AudioWorklet/native Android audio bridge) and explicit verification of actual rate, channel count, frame continuity and device route. A browser resample is not proof of native 48 kHz capture.

## 3. Module boundaries

| Module | Proposed location | Responsibility |
|---|---|---|
| CMP profile/types | `src/audio/cmp/types.ts` | Versioned profile, session, point, take, result and validation types |
| Profile defaults/validation | `src/audio/cmp/profile.ts` | Default profile and strict validation |
| Device manager | `src/audio/cmp/deviceManager.ts` | Enumerate/select input/output, verify route and actual capture format |
| Calibration engine | `src/audio/cmp/calibration.ts` | Calibrator records, microphone sensitivity and end-to-end SPL offset |
| PCM capture | `src/audio/cmp/pcmCapture.ts` | Lossless PCM frames, timestamps, clipping and dropout telemetry |
| Position planner | `src/audio/cmp/positionPlan.ts` | Read/extend 3D V13.6 zones and measurement points without mutating speaker layout |
| RT60 sweep orchestration | `src/audio/cmp/rt60Sweep.ts` | Generate sweep, capture response, deconvolve, validate decay |
| SPL/dBFS analyzer | `src/audio/cmp/levelAnalyzer.ts` | RMS/peak/Leq and calibrated SPL with declared weighting/time window |
| Zone analyzer | `src/audio/cmp/zoneAnalyzer.ts` | Per-zone statistics and whole-system coverage |
| Data validator | `src/audio/cmp/validator.ts` | Hard rejects, warnings, retest rules and repeatability |
| Repository/storage | `src/audio/cmp/repository.ts` | Persist raw files, metadata, results and audit trail |
| Workflow coordinator | `src/audio/cmp/sessionRunner.ts` | Run all-zone sequence and three repetitions |
| UI | `src/audio/CMPMeasurementCenter.tsx` | Android-friendly guided workflow and status |
| 3D adapter | `src/audio/cmp/sceneAdapter.ts` | Overlay measurement points and measured SPL/RT results on existing V13.6 scene |
| Report exporter | `src/audio/cmp/report.ts` | PDF/CSV/JSON export with provenance and invalid-data appendix |

Keep DSP control outside the CMP write path. CMP may read/display verified device metadata but must not issue tuning commands.

## 4. Session workflow and state machine

Session states:
`DRAFT → DEVICE_CHECK → CALIBRATION_PRE → POSITION_PLAN → AMBIENT_NOISE → MEASURING → VALIDATING → CALIBRATION_POST → COMPLETE`

Any hard failure transitions to `BLOCKED`; a point/take needing another capture transitions to `RETEST_REQUIRED`. A session cannot be marked complete while a required zone/point has no accepted take or an unresolved hard failure.

For each zone Z1…Zn:
1. Load existing zone and loudspeaker references from the V13.6 project.
2. Generate/confirm measurement points. Store point coordinates in the room coordinate system and local floor reference.
3. Set microphone capsule height to 1.20 m; store actual measured height and orientation.
4. Record ambient noise before excitation.
5. Perform three independent captures for each configured measurement.
6. Validate each take independently before aggregation.
7. Retain accepted, warning, rejected and retest records with reason codes.
8. Measure the complete system separately from individual loudspeaker/zone isolations. Do not infer all-system response by summing isolated SPL values.

## 5. Device and calibration requirements

### Device check
- Request 48,000 Hz and verify the actual stream/context rate.
- Verify input/output device IDs, channel count, route, gain and hardware settings.
- Disable AGC, echo cancellation, noise suppression and OS audio enhancements where the platform permits; record any setting that cannot be disabled.
- Detect sample-rate mismatch, frame gaps, buffer underrun/overrun and route changes.
- Store PCM master as lossless PCM24 WAV or equivalent. If the platform cannot prove source ADC precision, mark the take WARNING/degraded even if the archival WAV container is 24-bit; never silently claim native 24-bit capture.

### Acoustic calibration
- Record calibrator manufacturer/model/serial, nominal level, frequency, certificate/due date, microphone model/serial and calibration timestamp.
- Use a calibrator level/frequency compatible with the microphone and coupler (commonly 94 dB SPL at 1 kHz, only when supported by the equipment).
- Capture pre-session and post-session calibration checks.
- Calculate the end-to-end offset only from the same declared signal convention and chain. RMS and peak offsets are distinct.
- If calibration is missing, expired, incompatible or outside the configured tolerance, block absolute SPL reporting. Relative dBFS analysis may remain available and clearly labeled.
- Initial internal guardrail: pre/post difference ≤0.5 dB is accepted; >0.5 dB requires investigation/retest; this is an application QC target, not a claim of IEC certification.

## 6. Signal metrics and units

Keep separate typed fields:
- `dbfsPeak`: digital sample peak, dBFS.
- `dbfsRms`: RMS digital level, dBFS, with window and channel policy.
- `splLeqDb`: calibrated equivalent continuous SPL, with weighting and integration time.
- `splPeakDb`: calibrated peak SPL with detector convention stated.
- `calibrationOffsetDb`: end-to-end offset and its RMS/peak convention.

For a compatible RMS convention only:
`SPL_RMS = dBFS_RMS + calibrationOffset_RMS`.

Never apply an RMS offset to sample peak, or vice versa. Store weighting (A/C/Z), time weighting/integration duration, channel/downmix policy and calibration profile ID with every SPL value. Without valid calibration, SPL is null, not estimated.

## 7. Clipping, noise and capture quality

Hard reject a take when:
- ADC/sample clipping is detected, including consecutive full-scale samples or device over-range indication.
- Input route changes or capture is interrupted.
- Frame loss/dropout affects the analysis window.
- Capture is empty, truncated or corrupt.
- Actual sample rate/format is unknown or inconsistent with the claimed format.
- Required calibration/position metadata is absent for the requested result.

Warnings/retest conditions:
- Peak above the operator-configured headroom threshold (default warning at ≥−6 dBFS; hard clip at full scale).
- Signal-to-noise ratio or decay range insufficient for a particular band.
- Unexpected impulsive noise, speech, movement or handling noise contaminates the take.
- Repeatability is outside the configured guardrail.

Do not reject solely because a value is unusual. Use objective capture-quality evidence and preserve the rejected raw take.

## 8. RT60 / impulse-response analysis

For each point and repetition:
1. Generate a deterministic logarithmic sweep with recorded start/end frequency, duration, level, fade and playback route.
2. Capture direct response plus sufficient decay tail.
3. Deconvolve against the exact emitted sweep.
4. Preserve the raw recording and derived impulse response.
5. Compute band-limited energy decay (Schroeder integration) and fit EDT, T20 and T30 only where their decay ranges are above the measured noise floor.
6. Report RT60 as direct or extrapolated, with method, band, fit range, R²/fit residual and quality status.
7. If a band lacks required dynamic range or fit quality, return null plus a reason code; do not extrapolate a fabricated result.

Use octave bands initially; support 1/3-octave where SNR and filter implementation permit. Report per-point/per-band distributions. Do not collapse the church to one unqualified RT60 number.

## 9. Zone uniformity

For each zone, measure a consistent set of listener-area points with the same source condition and measurement settings. Report:
- valid point count / planned point count;
- arithmetic mean of point levels (clearly label this as a spatial statistic, not energetic average);
- energetic mean where appropriate;
- min/max and range;
- P10/P50/P90;
- standard deviation;
- per-point map and uncertainty/quality flags.

Compare zones only when source routing, program/test signal, gain, calibration, weighting, time window and environmental conditions are compatible. Analyze isolated zones and all-system operation separately because coherent summation and interference make isolated SPL values non-additive.

Internal screening bands may be configured (for example ≤3 dB, 3–6 dB, 6–10 dB, >10 dB range), but label them as project heuristics, not statutory or IEC acceptance limits. Weighting, point inclusion and target range must be configurable per project.

## 10. Validation status and reason codes

Statuses:
- `VALID`: passes all required checks.
- `WARNING`: usable only with visible caveat.
- `REJECTED`: excluded from official aggregates.
- `RETEST`: new capture required.

Initial reason codes:
- `E001_CLIPPING`
- `E002_CALIBRATION_MISSING_OR_DRIFT`
- `E003_INPUT_LOST`
- `E004_IMPULSE_NOISE_CONTAMINATION`
- `E005_INSUFFICIENT_SNR_OR_DECAY_RANGE`
- `E006_POSITION_MISMATCH`
- `E007_UNRECORDED_GAIN_OR_ROUTE_CHANGE`
- `E008_SAMPLE_FORMAT_MISMATCH`
- `E009_RT_FIT_INVALID`
- `E010_REQUIRED_METADATA_MISSING`
- `E011_REPEATABILITY_OUT_OF_RANGE`
- `E012_CALIBRATION_PROFILE_INCOMPATIBLE`
- `E013_CAPTURE_DROPOUT_OR_OVERRUN`
- `E014_SOURCE_ADC_PRECISION_UNVERIFIED` — the browser API does not expose source ADC bit depth; a 24-bit WAV container alone is not proof of 24-bit hardware capture.

Never delete rejected data. Store status, reason code, operator, timestamp, validator version and any retest link.

## 11. Data contract (initial TypeScript shape)

```ts
type CmpStatus = "VALID" | "WARNING" | "REJECTED" | "RETEST";

type CmpProfile = {
  schemaVersion: 1;
  profileId: "cmp-default-48k-24b-r3-m120-sweep-all";
  sampleRateHz: 48000;
  pcmBitDepth: 24;
  repetitions: 3;
  microphoneHeightM: 1.2;
  rt60Method: "log-sweep";
  scope: "all-zones";
  fftSizes: number[];
};

type CmpTake = {
  takeId: string;
  sessionId: string;
  zoneId: string;
  pointId: string;
  repetition: 1 | 2 | 3;
  capturedAt: string;
  actualSampleRateHz: number;
  pcmFormat: string;
  inputDeviceId: string;
  outputDeviceId?: string;
  microphoneProfileId: string;
  calibrationRecordId?: string;
  position: { xM: number; yM: number; zM: number; heightM: number };
  dbfsPeak: number | null;
  dbfsRms: number | null;
  splLeqDb: number | null;
  splPeakDb: number | null;
  rawCaptureUri: string;
  impulseResponseUri?: string;
  status: CmpStatus;
  reasonCodes: string[];
};

type CmpBandResult = {
  centerHz: number;
  edtSeconds: number | null;
  t20Seconds: number | null;
  t30Seconds: number | null;
  rt60Seconds: number | null;
  fitR2: number | null;
  quality: CmpStatus;
  reasonCodes: string[];
};
```

This is a versioned starting contract. Persist units in field names or schema metadata; never serialize NaN/Infinity as valid results.

## 12. UI requirements

CMP Measurement Center tabs:
1. Project & Zones — project identity, zone checklist, 3D V13.6 scene.
2. Devices — selected microphone, interface, actual rate, channel route.
3. Calibration — pre/post check, offset, certificate and validity.
4. Position Plan — points overlaid on existing 3D geometry, 1.20 m target.
5. Capture — guided three-take sequence, waveform, peak, dropout and noise status.
6. RT60 — sweep settings, IR, decay plot, band table and fit validity.
7. Zone Analysis — per-zone SPL map, statistics and all-system comparison.
8. Quality & Audit — valid/warning/rejected/retest records and reasons.
9. Reports — PDF, CSV and JSON export with raw-data manifest.

Android UX: large touch targets, offline queue, resumable sessions, explicit permission/error states and no hidden background capture. Windows UX may expose advanced plots and batch review.

## 13. Implementation sequence and acceptance gates

### CMP-01 — Types and profile
- Add versioned types/default profile/validation.
- Unit tests for immutable defaults and invalid profile rejection.

### CMP-02 — Device and PCM capture
- Implement lossless PCM capture adapter.
- Verify actual 48 kHz, PCM24 storage, channel routing, no frame gaps and long-run stability on target Android devices and Windows.
- Block false 24-bit/native-rate claims.

### CMP-03 — Calibration
- Add microphone/device calibration profiles and pre/post checks.
- Test RMS/peak convention and SPL traceability against a reference sound-level meter.

### CMP-04 — 3D position plan
- Read current V13.6 scene and zone IDs without rewriting geometry.
- Add independent measurement-point metadata and regression tests proving speaker placement remains unchanged.

### CMP-05 — Sweep / RT60
- Orchestrate three independent sweep takes per point.
- Validate deconvolution, decay range, band fit and comparison against a trusted analyzer/reference room.

### CMP-06 — Zone statistics / reports
- Compute statistics only from compatible VALID/WARNING records according to explicit report policy.
- Include excluded data and reasons in audit appendix.
- Export reproducible PDF/CSV/JSON.

Production release is blocked until automated tests pass and physical Android/interface/microphone tests plus reference-analyzer comparison are documented. Repository presence or a passing unit test alone does not prove acoustic accuracy.

## 14. Safety and non-goals

CMP is a measurement and reporting workflow. It does not:
- invent or simulate measured values;
- convert dBFS to SPL without a compatible calibration;
- infer missing RT60 bands;
- silently discard bad takes;
- auto-tune or write DSP parameters;
- claim IEC certification or professional measurement accuracy without traceable hardware and validation.
