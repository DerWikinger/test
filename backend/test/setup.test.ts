import test from "node:test";
import assert from "node:assert/strict";
import { defaultPort, projectName } from "../src/config.ts";

test("project config exposes the scaffold defaults", () => {
  assert.equal(projectName, "landing-mvp");
  assert.equal(defaultPort, 3000);
});
