import { describe, expect, it } from "vitest";
import { clientDeadline, parseRoundStamp, remainingSeconds } from "./countdown";

describe("clientDeadline", () => {
  it("starts a full minute when the client clock is behind the server", () => {
    const serverNow = 1_000_000;
    const endsAt = serverNow + 60_000;
    const clientNow = serverNow - 3_000;
    const deadline = clientDeadline(endsAt, serverNow, clientNow);
    expect(remainingSeconds(deadline, clientNow)).toBe(60);
  });

  it("starts a full minute when the client clock is ahead of the server", () => {
    const serverNow = 1_000_000;
    const endsAt = serverNow + 60_000;
    const clientNow = serverNow + 3_000;
    const deadline = clientDeadline(endsAt, serverNow, clientNow);
    expect(remainingSeconds(deadline, clientNow)).toBe(60);
  });

  it("keeps the time already elapsed on the server", () => {
    const serverNow = 1_000_000;
    const endsAt = serverNow + 45_000;
    const clientNow = serverNow - 3_000;
    const deadline = clientDeadline(endsAt, serverNow, clientNow);
    expect(remainingSeconds(deadline, clientNow)).toBe(45);
  });

  it("does not count past the end", () => {
    expect(clientDeadline(1_000, 2_000, 5_000)).toBe(5_000);
    expect(remainingSeconds(5_000, 5_000)).toBe(0);
  });
});

describe("remainingSeconds", () => {
  it("never paints above one minute", () => {
    expect(remainingSeconds(63_000, 0)).toBe(0);
    expect(remainingSeconds(63_000, 1)).toBe(60);
  });
});

describe("parseRoundStamp", () => {
  it("reads the deadline and the server clock", () => {
    expect(parseRoundStamp("5000|2000", 9)).toEqual({ endsAt: 5000, serverNow: 2000 });
  });

  it("treats a bare zero as this category having no minute", () => {
    expect(parseRoundStamp("0", 9)).toEqual({ endsAt: 0, serverNow: 9 });
  });

  it("rejects a malformed frame", () => {
    expect(parseRoundStamp("nope", 9)).toBeNull();
    expect(parseRoundStamp("10|nope", 9)).toBeNull();
  });
});
