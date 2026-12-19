import type { CodeOptions } from "../cli/argv.ts";
import { readSecret } from "../cli/input.ts";
import { generateTotp } from "../otp/totp.ts";
import { printLine } from "../shared/output.ts";
import { formatSecretLocation } from "../shared/secret-location.ts";
import { getStoredSecret } from "../shared/secret-store.ts";

export async function commandCode(options: CodeOptions): Promise<void> {
  const { service, alias, digits, period } = options;
  const secret = options.secret ? await readSecret() : await getStoredSecret(service, alias);
  if (!secret) {
    throw new Error(
      `No secret found for ${formatSecretLocation(service, alias)}. Use 'otp add [alias]' to store one.`,
    );
  }
  printLine(await generateTotp(secret, digits, period));
}
