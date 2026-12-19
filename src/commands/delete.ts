import { formatSecretLocation } from "../shared/secret-location.ts";
import { printLine } from "../shared/output.ts";
import { deleteStoredSecret } from "../shared/secret-store.ts";

export async function commandDelete(service: string, alias: string): Promise<void> {
  const deleted = await deleteStoredSecret(service, alias);
  if (deleted) {
    printLine(`Deleted stored secret (${formatSecretLocation(service, alias)}).`);
  } else {
    printLine(`No secret found to delete (${formatSecretLocation(service, alias)}).`);
  }
}
