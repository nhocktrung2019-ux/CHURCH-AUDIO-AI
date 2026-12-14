import test from "node:test";
import assert from "node:assert/strict";
import { calculateMultiPositionDelayPlan } from "../src/audio/multiPositionDelayPlan.ts";

const p = (x, y = 0, z = 0) => ({ x, y, z });
const base = {
  zoneId: "Z1",
  zoneName: "Main seating",
  temperatureC: 20,
  speakers: [
    { id: "main", name: "Main", position: p(0) },
    { id: "fill", name: "Fill", position: p(5) },
  ],
  listeningPositions: [
    { id: "front", label: "Front", position: p(10), weight: 2 },
    { id: "rear", label: "Rear", position: p(15), weight: 1 },
  ],
};

test("aligns weighted-mean arrivals with non-negative advisory offsets", () => {
  const result = calculateMultiPositionDelayPlan(base);
  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.equal(result.status, "modeled-multi-position-advisory");
  assert.equal(result.positionCount, 2);
  assert.ok(result.speakers.every((speaker) => speaker.advisoryDelayMs >= 0));
  assert.equal(Math.max(...result.speakers.map((speaker) => speaker.weightedMeanArrivalMs)),
    result.targetMeanArrivalMs);
  const fill = result.speakers.find((speaker) => speaker.speakerId === "fill");
  assert.ok(fill);
  if (fill) assert.ok(fill.advisoryDelayMs > 0);
});

test("reports residual spatial arrival spread instead of claiming perfect alignment", () => {
  const result = calculateMultiPositionDelayPlan(base);
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.ok(result.residualArrivalSpreadMs >= 0);
    assert.ok(result.speakers.every((speaker) =>
      speaker.residualMaximumMs >= speaker.residualMinimumMs));
  }
});

test("uses weighted listening positions when calculating mean arrival", () => {
  const weighted = calculateMultiPositionDelayPlan(base);
  const equal = calculateMultiPositionDelayPlan({
    ...base,
    listeningPositions: base.listeningPositions.map(({ id, label, position }) => ({ id, label, position })),
  });
  assert.equal(weighted.valid, true);
  assert.equal(equal.valid, true);
  if (weighted.valid && equal.valid) {
    assert.notEqual(weighted.speakers[0].weightedMeanArrivalMs,
      equal.speakers[0].weightedMeanArrivalMs);
  }
});

test("rejects duplicate IDs, invalid coordinates, weights and out-of-range sizes", () => {
  assert.equal(calculateMultiPositionDelayPlan({
    ...base, listeningPositions: [base.listeningPositions[0], { ...base.listeningPositions[1], id: "front" }],
  }).valid, false);
  assert.equal(calculateMultiPositionDelayPlan({
    ...base, listeningPositions: [{ ...base.listeningPositions[0], weight: 0 }],
  }).valid, false);
  assert.equal(calculateMultiPositionDelayPlan({
    ...base, speakers: [{ ...base.speakers[0], position: p(Number.NaN) }],
  }).valid, false);
  assert.equal(calculateMultiPositionDelayPlan({
    ...base, temperatureC: 60,
  }).valid, false);
  assert.equal(calculateMultiPositionDelayPlan({
    ...base, listeningPositions: [],
  }).valid, false);
});
