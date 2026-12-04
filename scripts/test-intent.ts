import assert from "node:assert/strict";
import { localPlan } from "../src/lib/intent/local";
import { validatePlan, PlanSchema } from "../src/lib/intent/contracts";
import { resultCsv } from "../src/lib/intent/csv";
import { can } from "../src/lib/auth/policy";

const tests: [string, () => void][] = [
  ["single read", () => assert.equal(localPlan("show failed payments")
    .steps[0].action, "payments.search")],
  ["multi-step", () => assert.equal(localPlan("show products; show overview")
    .steps.length, 2)],
  ["real fixture IDs", () => assert.doesNotThrow(() => validatePlan(
    localPlan("compare PROD-101 and PROD-102"), "viewer",
    "compare PROD-101 and PROD-102"))],
  ["unsupported prompt", () => assert.throws(() => localPlan("drop tables"))],
  ["unknown action", () => assert.equal(PlanSchema.safeParse({
    steps: [{ action: "sql.execute", args: {} }],
  }).success, false)],
  ["extra args", () => assert.equal(PlanSchema.safeParse({
    steps: [{ action: "overview.get", args: { sneaky: 1 } }],
  }).success, false)],
  ["overlarge limit", () => assert.equal(PlanSchema.safeParse({
    steps: [{ action: "products.search", args: { limit: 26 } }],
  }).success, false)],
  ["role block", () => assert.throws(() => validatePlan(
    localPlan("show failed payments"), "viewer", "show failed payments"))],
  ["operator cannot refund", () => assert.equal(can("operator", "payments.refund"), false)],
  ["admin explicit refund", () => assert.doesNotThrow(() => validatePlan(
    localPlan("refund PAY-1001 because duplicate charge"), "admin",
    "refund PAY-1001 because duplicate charge"))],
  ["hallucinated payment ID rejected", () => assert.throws(() => validatePlan(
    localPlan("retry PAY-1004"), "operator", "retry PAY-1002"))],
  ["write mixed with read", () => assert.throws(() => validatePlan({
    steps: [...localPlan("show overview").steps,
      ...localPlan("retry PAY-1004").steps],
  }, "admin", "retry PAY-1004"))],
  ["duplicate comparison IDs", () => assert.throws(() => validatePlan(
    localPlan("compare PROD-101 and PROD-101"), "viewer",
    "compare PROD-101 and PROD-101"))],
  ["no reason refund", () => assert.throws(() => localPlan("refund PAY-1001"))],
  ["route authorization", () => assert.throws(() => validatePlan(
    localPlan("open reports"), "viewer", "open reports"))],
  ["payment detail", () => assert.equal(localPlan("show payment PAY-1004")
    .steps[0].action, "payments.detail")],
  ["CSV formula escaped", () => assert.ok(resultCsv({
    title: "test", rows: [{ value: "=2+2", comma: 'a,b"c' }],
  }).includes('"\'=2+2","a,b""c"'))],
];
for (const [name, test] of tests) {
  test();
  console.log("PASS " + name);
}
console.log(tests.length + " pure tests passed.");