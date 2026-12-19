import { createInterface } from "node:readline";

export async function promptSecret(): Promise<string> {
  // Terminal mode handles editing; omitting output keeps the input hidden.
  const lines = createInterface({ input: process.stdin, terminal: true });
  try {
    process.stderr.write("Secret or otpauth URL (hidden): ");
    for await (const line of lines) {
      return line;
    }
    throw new Error("Cancelled");
  } finally {
    lines.close();
    process.stderr.write("\n");
  }
}
