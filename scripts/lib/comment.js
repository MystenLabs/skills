/**
 * The comment a failed eval check leaves on its pull request.
 *
 * The check fails on confirmed regressions only (gate.js): an expectation the
 * baseline met that now fails every sample. The comment used to list every
 * unmet expectation in the changed skills instead, including ones that fail on
 * `main` too, with nothing to say which of them failed the check. On #159 one of
 * the three lines listed was the regression; the other two were older misses.
 *
 * So the regressions come first, as the reason for the red check, and every
 * other miss follows in a collapsed section that says it is not the reason.
 */

/** @param {{expectation: string, reason?: string, passes?: number, samples?: number}} g */
function line(g) {
  const tally = g.samples ? ` (${g.passes ?? 0} of ${g.samples} samples passed)` : "";
  return `- ❌ ${g.expectation}${tally}\n  - ${String(g.reason ?? "").trim() || "no reason given"}`;
}

/**
 * @param {Array<{skill: string, eval_id: string, status: string, error?: string,
 *   grades?: Array<{expectation: string, pass: boolean, reason?: string, passes?: number, samples?: number}>}>} results
 *   scripts/eval-results.json
 * @param {{confirmedRegressions?: Array<{skill: string, eval_id: string, expectation: string, reason?: string, passes?: number, samples?: number}>,
 *   compared?: number} | null} gate
 *   scripts/eval-gate.json, or null when the run did not get as far as the gate
 * @returns {string | null} the comment body, or null when there is nothing to say
 */
export function failureComment(results, gate) {
  const regressions = gate?.confirmedRegressions ?? [];
  const isRegression = new Set(regressions.map((r) => [r.skill, r.eval_id, r.expectation].join("\u0000")));
  const errors = (results ?? []).filter((r) => r.error);
  const misses = [];
  for (const r of results ?? []) {
    for (const g of r.grades ?? []) {
      if (!g.pass && !isRegression.has([r.skill, r.eval_id, g.expectation].join("\u0000"))) {
        misses.push({ ...r, g });
      }
    }
  }
  if (!regressions.length && !errors.length && !misses.length) return null;

  const out = ["## Skill evals", ""];
  if (regressions.length) {
    out.push(
      `**This check failed on ${regressions.length} regression${regressions.length === 1 ? "" : "s"}:** ` +
        "expectations the baseline met that fail every sample on this branch.",
      "",
    );
    let at = "";
    for (const r of regressions) {
      const here = `${r.skill} / ${r.eval_id}`;
      if (here !== at) out.push(`### ${here}`), (at = here);
      out.push(line(r));
    }
    out.push("");
  } else if (!gate) {
    out.push("The run stopped before it could be compared with the baseline, so the lines below are every miss, not a verdict.", "");
  } else {
    out.push("No regressions against the baseline.", "");
  }
  for (const r of errors) out.push(`- Error in ${r.skill} / ${r.eval_id}: ${r.error}`);
  if (errors.length) out.push("");

  if (misses.length) {
    const body = [];
    let at = "";
    for (const m of misses) {
      const here = `${m.skill} / ${m.eval_id}`;
      if (here !== at) body.push(`#### ${here}`), (at = here);
      body.push(line(m.g));
    }
    if (gate) {
      out.push(
        `<details><summary>Also unmet, not why this check failed (${misses.length})</summary>`,
        "",
        "These also fail on the baseline, are new since it was recorded, or pass some samples.",
        "",
        ...body,
        "",
        "</details>",
      );
    } else {
      out.push(...body);
    }
  }
  return out.join("\n").trimEnd() + "\n";
}
