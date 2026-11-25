import { expect, test } from "vitest";
import { prSet, prValue, repWeight, repWeightReps } from "./prs";

const bench = {
  date: "2026-10-12",
  reps: 10,
  weight: "90",
  estimated_1rm: "120",
  rep_weights: [
    { reps: 2, weight: "112.5" },
    { reps: 3, weight: "109.1" },
  ],
};

test("a Big Three PR is the estimated 1RM, with the set and the date", () => {
  const pr = { ...bench, rep_weights: null };
  expect(`${prValue(pr)} — ${prSet(pr)}, ${pr.date}`).toBe("120 kg — 90×10, 2026-10-12");
});

test("a pull-ups PR is the reps, with the date", () => {
  const pr = { date: "2026-10-18", reps: 9, weight: null, estimated_1rm: null, rep_weights: null };
  expect(prValue(pr)).toBe("9 reps");
  expect(prSet(pr)).toBeNull();
  expect(prValue({ ...pr, reps: 1 })).toBe("1 rep");
});

test("rep weights are listed for the periods that have a PR", () => {
  const row = { exercise_id: "bench-press", days_90: null, all_time: bench };
  expect(repWeightReps(row)).toEqual([2, 3]);
  expect(repWeight(row.all_time, 3)).toBe("109.1");
  expect(repWeight(row.days_90, 3)).toBeNull();
  expect(repWeight(row.all_time, 6)).toBeNull();
});

test("pull-ups and exercises without a PR have no rep weights", () => {
  const pullUps = {
    date: "2026-10-18",
    reps: 9,
    weight: null,
    estimated_1rm: null,
    rep_weights: null,
  };
  expect(repWeightReps({ exercise_id: "pull-ups", days_90: pullUps, all_time: pullUps })).toEqual(
    [],
  );
  expect(repWeightReps({ exercise_id: "squat", days_90: null, all_time: null })).toEqual([]);
});
