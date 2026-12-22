import test from "node:test";
import assert from "node:assert/strict";
import { buildZoneDelayVectors } from "../src/audio/buildZoneDelayVectors.ts";

const plan = {
  valid: true,
  zoneId: "Z1",
  zoneName: "Main",
  temperatureC: 25,
  speedOfSoundMps: 346.45,
  targetMeanArrivalMs: 20,
  residualArrivalSpreadMs: 4,
  positionCount: 2,
  status: "modeled-multi-position-advisory",
  note: "modeled",
  speakers: [
    { speakerId: "1", speakerName: "Main", weightedMeanArrivalMs: 15, minimumArrivalMs: 12, maximumArrivalMs: 18, advisoryDelayMs: 5, residualMinimumMs: 17, residualMaximumMs: 23 },
  ],
};

test("creates one 3D path per selected speaker and registered listening position", () => {
  const vectors = buildZoneDelayVectors(
    [{ id: 1, name: "Main", x: 2, y: 3, z: 4 }],
    [
      { id: "p1", label: "Front", zoneId: "Z1", xM: 8, yM: 3, zM: 1.2, roomId: "r", createdAt: "2026-12-22" },
      { id: "p2", label: "Rear", zoneId: "Z1", xM: 15, yM: 3, zM: 1.2, roomId: "r", createdAt: "2026-12-22" },
    ],
    plan,
  );
  assert.equal(vectors.length, 2);
  assert.equal(vectors[0].id, "1:p1");
  assert.equal(vectors[0].start.xM, 2);
  assert.equal(vectors[0].end.xM, 8);
  assert.equal(vectors[0].delayMs, 5);
});

test("does not produce geometry for invalid advisory plans", () => {
  assert.deepEqual(buildZoneDelayVectors([], [], { valid: false, reason: "invalid" }), []);
});
