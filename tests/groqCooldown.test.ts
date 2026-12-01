import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { groqCooldown } from "../src/creature/brain/groqCooldown";
import { retryAfterSeconds } from "../src/creature/brain/speechProtocol";

describe("retryAfterSeconds", () => {
  it.each([
    ["12", 12], ["1.2", 2], ["0", 1], ["60", 60], ["61", 60], ["3600", 60],
    [null, 20], [undefined, 20], ["", 20], ["soon", 20], ["-5", 20], ["Wed, 21 Oct 2026 07:28:00 GMT", 20],
  ])("reads %s as %i s", (value, seconds) => {
    expect(retryAfterSeconds(value)).toBe(seconds);
  });
});

describe("groqCooldown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });

  afterEach(() => groqCooldown.reset());

  it("counts the wait down once a second and ends it", () => {
    const listener = vi.fn();
    const unsubscribe = groqCooldown.subscribe(listener);
    groqCooldown.start("chat", 3);
    expect(groqCooldown.read("chat")).toBe(3);

    vi.advanceTimersByTime(999);
    expect(groqCooldown.read("chat")).toBe(3);
    vi.advanceTimersByTime(1);
    expect(groqCooldown.read("chat")).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(groqCooldown.read("chat")).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(groqCooldown.read("chat")).toBe(0);
    // One notice per second shown: 3, 2, 1 and the end.
    expect(listener).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
    unsubscribe();
  });

  it("keeps the chat and Whisper apart", () => {
    groqCooldown.start("whisper", 5);
    expect(groqCooldown.read("whisper")).toBe(5);
    expect(groqCooldown.read("chat")).toBe(0);
    groqCooldown.start("chat", 2);
    vi.advanceTimersByTime(2000);
    expect(groqCooldown.read("chat")).toBe(0);
    expect(groqCooldown.read("whisper")).toBe(3);
    vi.advanceTimersByTime(3000);
    expect(groqCooldown.read("whisper")).toBe(0);
  });

  it("keeps a longer wait already running", () => {
    groqCooldown.start("chat", 20);
    vi.advanceTimersByTime(5000);
    groqCooldown.start("chat", 4);
    expect(groqCooldown.read("chat")).toBe(15);
    groqCooldown.start("chat", 30);
    expect(groqCooldown.read("chat")).toBe(30);
  });
});
