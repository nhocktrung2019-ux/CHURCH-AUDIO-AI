# Mobile-first UI polish — v1.11

## Goals
Prioritize Android phone usability without removing desktop support or changing measurement behavior.

## Implemented
- Sticky compact status header with safe-area-aware page padding.
- Horizontal, touch-scrollable workspace tabs on narrow screens; responsive grid on desktop/tablet.
- Consistent 44 px minimum control height, visible keyboard focus and touch-friendly spacing.
- Improved responsive behavior for measurement panels, forms, data tables, room planner canvas and SPL zone cards.
- Reduced-motion support and less hover-dependent interaction styling.

## Non-regression constraints
- No changes to RoomPlanner3D geometry, speaker placement, room dimensions or persistent storage keys.
- No changes to audio capture, calibration, SPL/dBFS conversion, RT60 or phase calculations.
- No DSP writes or automated EQ/Gain/Delay changes.
- Existing V13.6 3D room scene remains intact.

## Validation still required
- GitHub Actions regression tests, TypeScript/Vite build and Android debug APK build.
- Physical Android checks: narrow viewport, landscape rotation, tab scrolling, safe areas, touch controls, room planner drag/zoom and CSV/export workflows.
- Confirm visual layout on desktop browser.
