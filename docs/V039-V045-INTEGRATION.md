# CHURCH AUDIO AI — V0.39 to V0.45 integration

This branch is based on the V0.31–V0.36 SPL integrity branch and adds the V0.37/V0.38 delay planners as dependencies. It intentionally does not merge or close PR #82, #83, or #84.

## V0.39 — Room planner integration
- Adds a dedicated multi-position delay panel to the existing RoomPlanner3D screen.
- Uses the existing saved speaker layout and registered XYZ listening positions.
- Does not rewrite the V13.6 church scene, speaker coordinates, or saved local-storage keys.

## V0.40 — Weighted listening positions
- Lets the operator choose registered listening positions and assign positive relative weights.
- Defaults each position to equal weight.
- Rejects invalid temperatures, empty selections, duplicate IDs, invalid coordinates, and invalid weights through the domain planner.

## V0.41 — 3D geometric path and residual spread
- Renders discrete line paths from selected speakers to registered listening positions in the existing Three.js scene.
- Displays per-speaker mean arrival, min/max arrival, advisory offset, and residual spatial spread.
- These are geometric paths and modeled arrival estimates, not measured reflections, phase, impulse response, or verified DSP delay.

## V0.42 — SPL uniformity
- Depends on the calibrated SPL, spatial comparison, and coverage domains introduced in PR #82.
- Physical SPL statistics must use valid dB_SPL records with explicit calibration provenance.
- dBFS, simulated values, interpolated values, uncalibrated readings, incompatible sessions, weightings, and calibration profiles remain excluded or separately classified.

## V0.43 — Measured data in the 3D room
- Reuses the discrete measured SPL markers from PR #82.
- Does not generate interpolated continuous surfaces or invent readings for unmeasured seats.

## V0.44 — Traceable report
- Reuses the CSV export and spatial comparison summary from PR #82.
- Preserve original units and provenance; reports are not measurement certificates.

## V0.45 — release and Android acceptance gate
- Run the complete Node test suite and TypeScript/Vite production build.
- Run Android debug packaging on CI and install on physical Android hardware.
- Check touch operation, 3D rotation/zoom, camera reset, saved speaker layout, registered positions, CSV export, and app resume/reopen persistence.
- Test with a calibrated reference meter and a real multi-channel USB audio interface.
- Compare geometric advisory results with impulse/transfer measurements at representative seats.
- Keep all delay outputs advisory only. No DSP/LAN write path, EQ/Gain/Delay write, or automatic tuning is enabled.
- Do not mark a stable release until all gates above pass.

## Known limitations
- The delay model uses straight-line 3D distance and the dry-air approximation c = 331.3 + 0.606 × T.
- It does not model DSP/I/O latency, crossover phase, polarity, loudspeaker directivity, reflections, absorption, obstructions, or frequency-dependent arrival.
- A single delay value per loudspeaker cannot align every seat; residual spatial spread is reported explicitly.
- A declared calibration method is operator-supplied provenance, not independent proof of calibration validity.
