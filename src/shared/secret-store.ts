import { parseIndex, prepareChange, updatedAliases } from "./alias-index.ts";

type SecretsApi = {
  set(input: { service: string; name: string; value: string }): Promise<void>;
  get(input: { service: string; name: string }): Promise<string | null>;
  delete(input: { service: string; name: string }): Promise<boolean>;
};

// Bun.secrets cannot enumerate credentials. Keep the usual string array and
// mark the one alias being changed until we know whether its credential exists.
const ALIAS_INDEX_NAME = "__lazyotp_alias_index__";

function readSecretsApi(): SecretsApi {
  // Bun is absent when vitest runs this under Node.
  if (!("Bun" in globalThis)) {
    throw new Error("Bun runtime with Bun.secrets is required.");
  }
  return Bun.secrets;
}

export function assertNotReservedAlias(alias: string): void {
  const name = process.platform === "win32" ? alias.toLowerCase() : alias;
  if (name === ALIAS_INDEX_NAME) {
    throw new Error(`Alias "${alias}" is reserved and cannot be used.`);
  }
}

async function readAliasIndex(secrets: SecretsApi, service: string): Promise<string[]> {
  const index = { service, name: ALIAS_INDEX_NAME };
  const raw = await secrets.get(index);
  const { aliases, pending } = parseIndex(raw ?? "[]");
  if (pending === undefined) {
    return aliases;
  }
  // A crash may have happened on either side of the credential write. Never
  // replay the operation: reconcile membership against the credential itself.
  assertNotReservedAlias(pending);
  const present = (await secrets.get({ service, name: pending })) !== null;
  const repaired = updatedAliases(aliases, pending, present);
  await secrets.set({ ...index, value: JSON.stringify(repaired) });
  return repaired;
}

async function finishChange(secrets: SecretsApi, service: string, value: string): Promise<void> {
  try {
    await secrets.set({ service, name: ALIAS_INDEX_NAME, value });
  } catch (error) {
    // The credential change succeeded. The marker lets the next command finish it.
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Warning: credential change completed, alias index repair pending: ${message}`);
  }
}

async function changeStoredSecret(
  service: string,
  alias: string,
  secret: string | undefined,
): Promise<boolean> {
  assertNotReservedAlias(alias);
  const secrets = readSecretsApi();
  const { withServiceLock } = await import("./service-lock.ts");
  return withServiceLock(service, async () => {
    const aliases = await readAliasIndex(secrets, service);
    let deleted = false;
    for (const write of prepareChange(aliases, alias, secret !== undefined)) {
      if (write.kind === "mark") {
        await secrets.set({ service, name: ALIAS_INDEX_NAME, value: write.value });
      } else if (write.kind === "commit") {
        await finishChange(secrets, service, write.value);
      } else if (secret === undefined) {
        deleted = await secrets.delete({ service, name: alias });
      } else {
        await secrets.set({ service, name: alias, value: secret });
      }
    }
    return deleted;
  });
}

export async function setStoredSecret(
  service: string,
  alias: string,
  secret: string,
): Promise<void> {
  await changeStoredSecret(service, alias, secret);
}

export async function getStoredSecret(service: string, alias: string): Promise<string | null> {
  assertNotReservedAlias(alias);
  const secrets = readSecretsApi();
  return secrets.get({
    service,
    name: alias,
  });
}

export async function deleteStoredSecret(service: string, alias: string): Promise<boolean> {
  return changeStoredSecret(service, alias, undefined);
}

export async function listStoredAliases(service: string): Promise<string[]> {
  const secrets = readSecretsApi();
  const { withServiceLock } = await import("./service-lock.ts");
  const aliases = await withServiceLock(service, () => readAliasIndex(secrets, service));
  return aliases.sort((a, b) => a.localeCompare(b));
}
