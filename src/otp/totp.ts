const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function normalizeBase32Input(raw: string): string {
  const input = raw.toUpperCase().replaceAll(/[\s-]/g, "");
  if (!input) {
    throw new Error("Secret cannot be empty");
  }
  const padding = input.indexOf("=");
  return padding === -1 ? input : input.slice(0, padding);
}

function base32CharToValue(char: string): number {
  const value = BASE32_ALPHABET.indexOf(char);
  if (value < 0) {
    throw new Error(`Invalid Base32 character in secret: ${char}`);
  }
  return value;
}

function unpackBase32(input: string, bytes: Uint8Array): void {
  let bits = 0;
  let remaining = 0;
  let offset = 0;
  for (const char of input) {
    bits = (bits << 5) | base32CharToValue(char);
    remaining += 5;
    if (remaining >= 8) {
      remaining -= 8;
      bytes[offset++] = bits >>> remaining;
    }
  }
}

export function decodeBase32(secret: string): Uint8Array<ArrayBuffer> {
  const input = normalizeBase32Input(secret);
  const bytes = new Uint8Array(Math.floor((input.length * 5) / 8));
  unpackBase32(input, bytes);
  if (bytes.length === 0) {
    throw new Error("Secret did not decode to any bytes");
  }

  return bytes;
}

function createCounterBuffer(period: number): ArrayBuffer {
  const counter = Math.floor(Date.now() / 1000 / period);
  const counterBuffer = new ArrayBuffer(8);
  const view = new DataView(counterBuffer);
  view.setBigUint64(0, BigInt(counter), false);
  return counterBuffer;
}

export async function generateTotp(
  secret: string,
  digits: number,
  period: number,
): Promise<string> {
  const bytes = decodeBase32(secret);
  const counter = createCounterBuffer(period);
  const key = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-1" }, false, [
    "sign",
  ]);
  const digest = new DataView(await crypto.subtle.sign("HMAC", key, counter));
  const offset = digest.getUint8(digest.byteLength - 1) & 0x0f;
  const binary = digest.getUint32(offset) & 0x7f_ff_ff_ff;
  return (binary % 10 ** digits).toString().padStart(digits, "0");
}
