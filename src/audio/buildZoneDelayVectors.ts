import type { MeasurementPosition } from "./measurementPositions.ts";
import type { MultiPositionDelayPlan } from "./multiPositionDelayPlan.ts";
import type { WebGLDelayVector } from "./ChurchSceneWebGL.tsx";

export type DelayVectorSpeaker = {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
};

/** Build discrete 3D geometry rays from real registered seat positions.
 * These are geometric paths, not measured impulse-response rays.
 */
export function buildZoneDelayVectors(
  speakers: readonly DelayVectorSpeaker[],
  positions: readonly MeasurementPosition[],
  plan: MultiPositionDelayPlan,
): WebGLDelayVector[] {
  if (!plan.valid) return [];
  const delayById = new Map(plan.speakers.map((item) => [item.speakerId, item.advisoryDelayMs]));
  const vectors: WebGLDelayVector[] = [];
  for (const speaker of speakers) {
    const delayMs = delayById.get(String(speaker.id));
    if (delayMs === undefined) continue;
    for (const position of positions) {
      vectors.push({
        id: `${speaker.id}:${position.id}`,
        start: { xM: speaker.x, yM: speaker.y, zM: speaker.z },
        end: { xM: position.xM, yM: position.yM, zM: position.zM },
        delayMs,
      });
    }
  }
  return vectors;
}
