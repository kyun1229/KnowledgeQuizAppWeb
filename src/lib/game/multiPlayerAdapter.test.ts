// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { dispatchMultiCommand } from "./multiPlayerAdapter";

describe("multiPlayerAdapter", () => {
  it("dispatches custom event", () => {
    let received: string | null = null;
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{ type: string }>;
      received = custom.detail.type;
    };
    window.addEventListener("kqa-multi-command", handler);
    dispatchMultiCommand({ type: "request_state_sync" });
    window.removeEventListener("kqa-multi-command", handler);
    expect(received).toBe("request_state_sync");
  });
});
