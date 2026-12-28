import assert from "node:assert/strict";
import { test } from "node:test";
import { consistentRoundedProbabilities as consistent } from "./typesafe-probabilities.js";

test("independently rounded scores can differ by .03 from the displayed weighted mean", () => {
  // [.0951,.0951,.2,.3049,.3049] -> expected score 2.6294, independently rounded 2.63.
  assert.equal(consistent([0.1, 0.1, 0.2, 0.3, 0.3], 2.63), true);
  // [.1051,.1051,.2051,.2951,.2896] -> 2.559 -> 2.56; displayed mean 2.59.
  assert.equal(consistent([0.11, 0.11, 0.21, 0.3, 0.29], 2.56), true);
});

test("rounded totals below and above one are accepted only when unit mass is feasible", () => {
  assert.equal(consistent([0.24, 0.24, 0.24, 0.13, 0.13]), true, "displayed sum .98");
  assert.equal(consistent([0.24, 0.24, 0.24, 0.13, 0.13], 1.66), true);
  assert.equal(consistent([0.11, 0.11, 0.21, 0.3, 0.29]), true, "displayed sum 1.02");
  assert.equal(
    consistent([0.19, 0.19, 0.19, 0.19, 0.19]),
    false,
    "even upper bounds sum to only .975",
  );
  assert.equal(
    consistent([0.21, 0.21, 0.21, 0.21, 0.21]),
    false,
    "lower bounds already exceed one",
  );
  assert.equal(consistent([0, 0, 0, 0, 0]), false);
  assert.equal(consistent([1, 1]), false);
});

test("weighted-score feasibility accounts for conservation of unit mass, not independent mean-error padding", () => {
  assert.equal(consistent([0.5, 0.5], 0.49), true, "score interval touches feasible mean .495");
  assert.equal(consistent([0.5, 0.5], 0.51), true, "score interval touches feasible mean .505");
  assert.equal(consistent([0.5, 0.5], 0.48), false);
  assert.equal(consistent([0.5, 0.5], 0.52), false);
  assert.equal(
    consistent([0.1, 0.1, 0.2, 0.3, 0.3], 2.64),
    false,
    "outside highest feasible mean plus score rounding",
  );
  assert.equal(
    consistent([0.1, 0.1, 0.2, 0.3, 0.3], 2.56),
    false,
    "outside lowest feasible mean minus score rounding",
  );
  assert.equal(consistent([0.25, 0.25, 0.25, 0.25], 2), false);
});

test("probability intervals clip to zero/one and preserve zero-index Score endpoints", () => {
  assert.equal(consistent([1]), true);
  assert.equal(consistent([1], 0), true);
  assert.equal(consistent([0.99]), false, "single option upper bound is .995, not unit mass");
  assert.equal(consistent([1, 0, 0], 0), true);
  assert.equal(consistent([0, 0, 1], 2), true);
  assert.equal(consistent([1, 0, 0], 0.02), false);
  assert.equal(consistent([0, 0, 1], 1.98), false);
  assert.equal(
    consistent([1, 0, 0], 0.015),
    true,
    "rounding intervals touch at maximum feasible mean .01",
  );
  assert.equal(consistent([1, 0, 0], 0.015000002), false, "epsilon is only 1e-9");
});

test("empty, nonfinite, out-of-range probabilities and invalid requested scores are rejected", () => {
  for (const values of [
    [],
    [NaN],
    [Infinity],
    [-Infinity],
    [-0.001, 1],
    [0, 1.001],
    new Array<number>(2),
  ])
    assert.equal(consistent(values), false);
  for (const score of [NaN, Infinity, -Infinity, -0.001, 1.001])
    assert.equal(consistent([0.5, 0.5], score), false);
});

test("feasible interval endpoints are inclusive without admitting larger mass errors", () => {
  assert.equal(consistent([0.255, 0.255, 0.255, 0.255]), true, "lower bounds sum to one");
  assert.equal(consistent([0.245, 0.245, 0.245, 0.245]), true, "upper bounds sum to one");
  assert.equal(consistent([0.255000002, 0.255, 0.255, 0.255]), false);
  assert.equal(consistent([0.244999998, 0.245, 0.245, 0.245]), false);
});

test("validation leaves every original decimal untouched and supports precise unrounded values", () => {
  const values = Object.freeze([0.0951, 0.0951, 0.2, 0.3049, 0.3049]);
  const before = [...values];
  assert.equal(consistent(values as number[], 2.6294), true);
  assert.deepEqual(values, before);
  assert.equal(consistent([0.3333333333, 0.3333333333, 0.3333333334], 1.0000000001), true);
});
