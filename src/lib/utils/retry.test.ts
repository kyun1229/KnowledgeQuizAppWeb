// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { withRetry } from "./retry";

describe("withRetry", () => {
  it("retries and succeeds", async () => {
    let count = 0;
    const result = await withRetry(async () => {
      count += 1;
      if (count < 2) throw new Error("fail");
      return "ok";
    }, { retries: 2, delayMs: 0 });

    expect(result).toBe("ok");
    expect(count).toBe(2);
  });

  it("throws after max retries", async () => {
    let count = 0;
    await expect(
      withRetry(async () => {
        count += 1;
        throw new Error("always");
      }, { retries: 1, delayMs: 0 })
    ).rejects.toThrow("always");
    expect(count).toBe(2);
  });
});
