import { describe, expect, it } from "vitest";
import { decryptText, encryptText, timingSafeEqualText } from "../src/lib/crypto";

describe("crypto helpers", () => {
  it("should encrypt and decrypt text", async () => {
    const secret = "worker-secret-key";
    const ciphertext = await encryptText(secret, "hello ilink");

    expect(ciphertext).not.toBeNull();
    expect(ciphertext).not.toBe("hello ilink");
    await expect(decryptText(secret, ciphertext)).resolves.toBe("hello ilink");
  });

  it("should preserve null values", async () => {
    await expect(encryptText("worker-secret-key", null)).resolves.toBeNull();
    await expect(decryptText("worker-secret-key", null)).resolves.toBeNull();
  });

  it("should encrypt and decrypt large payloads without stack overflow", async () => {
    const secret = "worker-secret-key";
    const largeText = "a".repeat(80_000);
    const ciphertext = await encryptText(secret, largeText);

    await expect(decryptText(secret, ciphertext)).resolves.toBe(largeText);
  });

  it("should compare secrets in constant time", async () => {
    await expect(timingSafeEqualText("secret-token", "secret-token")).resolves.toBe(true);
    await expect(timingSafeEqualText("secret-tokeN", "secret-token")).resolves.toBe(false);
    await expect(timingSafeEqualText("short", "secret-token")).resolves.toBe(false);
    await expect(timingSafeEqualText(null, "secret-token")).resolves.toBe(false);
    await expect(timingSafeEqualText(undefined, "secret-token")).resolves.toBe(false);
  });
});

