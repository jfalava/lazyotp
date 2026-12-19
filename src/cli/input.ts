import { extractSecret } from "../otp/secret.ts";

export async function readSecret(): Promise<string> {
  let raw: string;
  if (process.stdin.isTTY) {
    const { promptSecret } = await import("./prompt.ts");
    raw = await promptSecret();
  } else {
    raw = await Bun.stdin.text();
  }
  const input = raw.trim();
  if (!input || /[\r\n]/.test(input)) {
    throw new Error("Enter one secret or otpauth URL on a single line");
  }
  return extractSecret(input);
}
