# V0.46–V0.60 — Measurement quality and evidence gates

This increment adds a shared, pure TypeScript evidence gate. It does not synthesize readings, infer calibration, or write to a DSP.

| Version | Scope |
|---|---|
| V0.46 | Standard measurement provenance (session/room/position/time/input/mic/source) |
| V0.47 | Sample-count and finite-value validation |
| V0.48 | SPL calibration-record gate |
| V0.49 | Explicit dBFS vs dB SPL semantics |
| V0.50 | Physical-capture vs simulation/interpolation separation |
| V0.51 | Transfer/phase synchronized-capture gate |
| V0.52 | Shared hardware clock evidence |
| V0.53 | Absolute-delay latency-characterization gate |
| V0.54 | Coherence range validation |
| V0.55 | Same-position repeat-comparison compatibility |
| V0.56 | Input-device and microphone-profile consistency |
| V0.57 | Calibration-record consistency |
| V0.58 | Cross-domain quality summary |
| V0.59 | Qualified/rejected claim restrictions |
| V0.60 | Regression tests and integration acceptance |

## Safety boundaries
- dBFS is never converted to dB SPL without a verified calibration chain.
- Simulation and interpolation cannot pass as physical capture.
- Phase/transfer claims require synchronized capture and shared hardware clock.
- Absolute delay additionally requires characterized latency.
- The gate is evidence validation, not hardware certification.
- No EQ, Gain, Delay, mute, polarity or routing writes are sent to X32/CD48/DSP.
- Existing V13.6 scene geometry and speaker placement are untouched.

## Acceptance
Run `npm test` and `npm run build`. Field acceptance still requires a real Android device, calibrated acoustic calibrator/microphone chain, and verified dual-channel hardware clock/latency.
