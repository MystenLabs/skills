#!/usr/bin/env node
/**
 * The failed-check comment says what failed the check (comment.js).
 *
 * On #159 the comment listed three lines; one was the regression that failed
 * the check, and two were older misses that fail on `main` too.
 */

import assert from "node:assert/strict";
import { failureComment } from "./comment.js";

const results = [
  {
    skill: "accessing-data",
    eval_id: "walrus-blob",
    status: "FAIL",
    grades: [
      { expectation: "Recommends Walrus", pass: true, passes: 3, samples: 3 },
      { expectation: "Mentions @mysten/walrus", pass: false, passes: 0, samples: 3, reason: "Uses the HTTP API." },
    ],
  },
  {
    skill: "accessing-data",
    eval_id: "archival",
    status: "FAIL",
    grades: [{ expectation: "Identifies Archival Store as GA", pass: false, passes: 0, samples: 3, reason: "No status given." }],
  },
];
const gate = {
  compared: 3,
  confirmedRegressions: [
    { skill: "accessing-data", eval_id: "walrus-blob", expectation: "Mentions @mysten/walrus", passes: 0, samples: 3, reason: "Uses the HTTP API." },
  ],
};

// ── The regression leads; the older miss is collapsed and labelled ───────────
{
  const body = failureComment(results, gate);
  const regressionAt = body.indexOf("Mentions @mysten/walrus");
  const details = body.indexOf("<details>");
  assert.match(body, /failed on 1 regression:/);
  assert.ok(regressionAt > 0 && regressionAt < details, "the regression comes before the collapsed section");
  assert.ok(body.indexOf("Identifies Archival Store as GA") > details, "an older miss is inside it");
  assert.match(body, /not why this check failed \(1\)/, "and is not listed twice");
  assert.match(body, /0 of 3 samples passed/);
}

// ── No regressions: said plainly, misses still available ─────────────────────
{
  const body = failureComment(results, { compared: 3, confirmedRegressions: [] });
  assert.match(body, /No regressions against the baseline/);
  assert.match(body, /not why this check failed \(2\)/);
}

// ── No gate file (the run stopped early): every miss, not called a verdict ───
{
  const body = failureComment(results, null);
  assert.match(body, /before it could be compared with the baseline/);
  assert.ok(!body.includes("<details>"));
  assert.ok(body.includes("Identifies Archival Store as GA") && body.includes("Mentions @mysten/walrus"));
}

// ── Errors are shown; nothing to say means no comment ───────────────────────
{
  const body = failureComment([{ skill: "s", eval_id: "e", status: "ERROR", error: "rate limited" }], gate);
  assert.match(body, /Error in s \/ e: rate limited/);
  assert.equal(failureComment([{ skill: "s", eval_id: "e", status: "PASS", grades: [] }], { confirmedRegressions: [] }), null);
}

console.log("comment.test.js: ok");
