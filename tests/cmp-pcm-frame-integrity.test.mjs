import test from "node:test";
import assert from "node:assert/strict";
import { assemblePcmFrames } from "../src/audio/cmp/pcmCapture.ts";

test("assembles PCM chunks at their absolute frame offsets", () => {
  const result = assemblePcmFrames([
    { frameOffset: 0, data: new Float32Array([1, 2]) },
    { frameOffset: 4, data: new Float32Array([5, 6]) },
  ], 6);
  assert.deepEqual([...result.samples], [1, 2, 0, 0, 5, 6]);
  assert.equal(result.dropoutFrames, 2);
  assert.equal(result.overlapFrames, 0);
});

test("counts overlapping frames and preserves absolute positions", () => {
  const result = assemblePcmFrames([
    { frameOffset: 0, data: new Float32Array([1, 2, 3]) },
    { frameOffset: 2, data: new Float32Array([30, 4]) },
  ], 4);
  assert.deepEqual([...result.samples], [1, 2, 30, 4]);
  assert.equal(result.overlapFrames, 1);
  assert.equal(result.dropoutFrames, 0);
});

test("counts missing trailing frames reported by the worklet", () => {
  const result = assemblePcmFrames([{ frameOffset: 0, data: new Float32Array([1, 2]) }], 4);
  assert.deepEqual([...result.samples], [1, 2, 0, 0]);
  assert.equal(result.dropoutFrames, 2);
});

test("rejects invalid frame counts and offsets", () => {
  assert.throws(() => assemblePcmFrames([], -1));
  assert.throws(() => assemblePcmFrames([{ frameOffset: -1, data: new Float32Array([1]) }], 1));
});


test("handles out-of-order worklet chunks without inventing a dropout", () => {
  const result = assemblePcmFrames([
    { frameOffset: 4, data: new Float32Array([5, 6]) },
    { frameOffset: 0, data: new Float32Array([1, 2, 3, 4]) },
  ], 6);
  assert.deepEqual([...result.samples], [1, 2, 3, 4, 5, 6]);
  assert.equal(result.dropoutFrames, 0);
  assert.equal(result.overlapFrames, 0);
});
