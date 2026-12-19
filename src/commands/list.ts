import { printLine } from "../shared/output.ts";
import { listStoredAliases } from "../shared/secret-store.ts";

export async function commandList(service: string): Promise<void> {
  const aliases = await listStoredAliases(service);
  if (aliases.length === 0) {
    printLine(`No stored secrets found for service="${service}".`);
    return;
  }

  for (const alias of aliases) {
    printLine(alias);
  }
}
