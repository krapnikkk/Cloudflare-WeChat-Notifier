import { decodeBase64ToBytes, encodeBytesToBase64 } from "./id";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const importAesKey = async (secret: string): Promise<CryptoKey> => {
  const keyMaterial = encoder.encode(secret);
  const digest = await crypto.subtle.digest("SHA-256", keyMaterial);
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
};

const resolveAesKey = (secretOrKey: string | CryptoKey): Promise<CryptoKey> =>
  typeof secretOrKey === "string" ? importAesKey(secretOrKey) : Promise.resolve(secretOrKey);

export const encryptText = async (secretOrKey: string | CryptoKey, plaintext: string | null): Promise<string | null> => {
  if (plaintext === null) {
    return null;
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await resolveAesKey(secretOrKey);
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv
    },
    key,
    encoder.encode(plaintext)
  );

  return `${encodeBytesToBase64(iv)}.${encodeBytesToBase64(new Uint8Array(encrypted))}`;
};

export const decryptText = async (secretOrKey: string | CryptoKey, ciphertext: string | null): Promise<string | null> => {
  if (ciphertext === null) {
    return null;
  }

  const [ivBase64, payloadBase64] = ciphertext.split(".");
  if (!ivBase64 || !payloadBase64) {
    throw new Error("Invalid ciphertext payload");
  }

  const key = await resolveAesKey(secretOrKey);
  const iv = decodeBase64ToBytes(ivBase64);
  const payload = decodeBase64ToBytes(payloadBase64);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv
    },
    key,
    payload
  );

  return decoder.decode(decrypted);
};

export const timingSafeEqualText = async (
  provided: string | null | undefined,
  expected: string
): Promise<boolean> => {
  if (typeof provided !== "string") {
    return false;
  }

  const [providedDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected))
  ]);

  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: ArrayBuffer | ArrayBufferView, b: ArrayBuffer | ArrayBufferView) => boolean;
  };
  if (typeof subtle.timingSafeEqual === "function") {
    return subtle.timingSafeEqual(providedDigest, expectedDigest);
  }

  const left = new Uint8Array(providedDigest);
  const right = new Uint8Array(expectedDigest);
  let diff = left.length ^ right.length;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left[i] ^ right[i];
  }
  return diff === 0;
};

