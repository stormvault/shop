import { afterEach, describe, expect, it } from "vitest";
import { markPerf } from "../src/utils/perf";

describe("markPerf", () => {
  afterEach(() => {
    performance.clearMarks("test.perf.mark");
  });

  it("records a browser performance mark", () => {
    markPerf("test.perf.mark");
    const entries = performance.getEntriesByName("test.perf.mark", "mark");
    expect(entries.length).toBeGreaterThanOrEqual(1);
  });
});
