import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { dateOnly, serializeDateOnly, formatDateOnly } from "./dateOnly";

describe("calendar date persistence", () => {
  it.each(["2026-09-30", "2026-03-08", "2026-11-01", "2024-02-29"])("round-trips %s without changing its day", day => {
    expect(dateOnly(serializeDateOnly(day))).toBe(day);
    expect(dateOnly(`${day}T00:00:00+00:00`)).toBe(day);
  });
  it("does not guess or normalize malformed calendar dates", () => {
    for (const value of [null, "", "2026-02-30", "not-a-date"]) {
      expect(dateOnly(value)).toBe("");
      expect(serializeDateOnly(value)).toBeNull();
      expect(formatDateOnly(value)).toBe("");
    }
  });
  it.each(["UTC", "America/New_York", "America/Los_Angeles", "Asia/Kolkata", "Pacific/Auckland"])("keeps saved decision/review days in %s, including DST boundaries", timeZone => {
    const script = `import { dateOnly, serializeDateOnly, formatDateOnly, localToday } from './src/dateOnly.js';
      const days = ['2026-09-30', '2026-03-08', '2026-11-01'];
      console.log(JSON.stringify({ days: days.map(d => [dateOnly(serializeDateOnly(d)), formatDateOnly(serializeDateOnly(d), 'en-US')]), today: localToday(new Date(2026, 8, 30, 23, 30)) }));`;
    const result = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], { cwd: process.cwd(), env: { ...process.env, TZ: timeZone }, encoding: "utf8" }));
    expect(result).toEqual({ days: [["2026-09-30", "9/30/2026"], ["2026-03-08", "3/8/2026"], ["2026-11-01", "11/1/2026"]], today: "2026-09-30" });
  });
});

describe("timestamp and calendar dates near midnight", () => {
  it.each([
    ["America/New_York", "2026-12-18T03:42:00.000Z", "2026-12-17"],
    ["America/Los_Angeles", "2026-07-02T04:15:00+00:00", "2026-07-01"],
    ["Asia/Kolkata", "2026-12-17T21:15:00Z", "2026-12-18"],
    ["UTC", "2026-12-18T03:42:00.000Z", "2026-12-18"],
  ])("renders review times and legacy validation timestamps in %s", (zone, stamp, expected) => {
    const script = `import { decisionDay, timestampDay } from './src/dateOnly.js';
      const draft = { framework_used: "Tarazu Validate", decision_date: "${stamp}" };
      console.log(JSON.stringify([
        timestampDay(draft.decision_date), decisionDay(draft),
        decisionDay({ ...draft, decision_date: "2026-12-18T00:00:00+00:00" }),
        decisionDay({ ...draft, decision_date: "2026-12-18" }),
        decisionDay({ ...draft, framework_used: "RICE" }),
        timestampDay("bad input"), timestampDay(null)
      ]));`;
    const result = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script],
      { env: { ...process.env, TZ: zone }, encoding: "utf8" }));
    expect(result).toEqual([expected, expected, "2026-12-18", "2026-12-18", stamp.slice(0, 10), "", ""]);
  });
});
