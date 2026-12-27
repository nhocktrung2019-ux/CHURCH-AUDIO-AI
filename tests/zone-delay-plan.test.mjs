import test from "node:test";
import assert from "node:assert/strict";
import { calculateZoneDelayPlan, speedOfSoundAtTemperature } from "../src/audio/zoneDelayPlan.ts";

const point = (x, y = 0, z = 0) => ({ x, y, z });

test("sound speed is temperature adjusted and bounded", () => {
  assert.equal(speedOfSoundAtTemperature(20), 343.42);
  assert.equal(speedOfSoundAtTemperature(-21), null);
  assert.equal(speedOfSoundAtTemperature(51), null);
});

test("calculates non-negative offsets to latest geometric arrival", () => {
  const result = calculateZoneDelayPlan({
    zoneId: "Z1", zoneName: "Main seating", listeningPoint: point(10),
    temperatureC: 20,
    speakers: [
      { id: "A", name: "Main L", position: point(0) },
      { id: "B", name: "Fill L", position: point(5) },
    ],
  });
  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.equal(result.status, "modeled-advisory");
  assert.equal(result.speakers[0].delayMs, 0);
  assert.ok(result.speakers[1].delayMs > 0);
  assert.ok(result.speakers.every((speaker) => speaker.delayMs >= 0));
});

test("uses full 3D distance", () => {
  const result = calculateZoneDelayPlan({
    zoneId: "Z2", zoneName: "Balcony", listeningPoint: point(0, 0, 0),
    temperatureC: 20,
    speakers: [{ id: "A", name: "Balcony", position: point(3, 4, 12) }],
  });
  assert.equal(result.valid, true);
  if (result.valid) assert.equal(result.speakers[0].distanceM, 13);
});

test("rejects duplicate speaker IDs and invalid coordinates", () => {
  const base = {
    zoneId: "Z", zoneName: "Zone", listeningPoint: point(0), temperatureC: 20,
    speakers: [
      { id: "A", name: "A", position: point(1) },
      { id: "A", name: "B", position: point(2) },
    ],
  };
  assert.equal(calculateZoneDelayPlan(base).valid, false);
  assert.equal(calculateZoneDelayPlan({ ...base, speakers: [{ id: "A", name: "A", position: point(NaN) }] }).valid, false);
});

test("rejects missing speakers and invalid temperature", () => {
  const base = { zoneId: "Z", zoneName: "Zone", listeningPoint: point(0), temperatureC: 20, speakers: [] };
  assert.equal(calculateZoneDelayPlan(base).valid, false);
  assert.equal(calculateZoneDelayPlan({ ...base, temperatureC: 60, speakers: [{ id: "A", name: "A", position: point(1) }] }).valid, false);
});
