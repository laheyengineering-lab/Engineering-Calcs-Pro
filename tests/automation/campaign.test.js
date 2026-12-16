import { execFileSync } from "node:child_process";
import { test } from "vitest";

test("offline campaign lifecycle and security contracts", () => {
  execFileSync("python3", ["-B", "tests/automation/test_campaign.py"], { stdio: "inherit" });
});
