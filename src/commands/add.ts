import { readSecret } from "../cli/input.ts";
import { decodeBase32 } from "../otp/totp.ts";
import { formatSecretLocation } from "../shared/secret-location.ts";
import { printLine } from "../shared/output.ts";
import { assertNotReservedAlias, setStoredSecret } from "../shared/secret-store.ts";

export async function commandAdd(service: string, alias: string): Promise<void> {
  assertNotReservedAlias(alias);
  const secret = await readSecret();
  decodeBase32(secret);
  await setStoredSecret(service, alias, secret);
  printLine(
    `Stored OTP secret in OS credential manager (${formatSecretLocation(service, alias)}).`,
  );
}
