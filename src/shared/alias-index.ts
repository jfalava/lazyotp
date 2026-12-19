export function parseIndex(raw: string) {
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) {
    throw new Error("Invalid alias index");
  }
  const last: unknown = entries.at(-1);
  const pending =
    typeof last === "object" &&
    last !== null &&
    "pending" in last &&
    typeof last.pending === "string"
      ? last.pending
      : undefined;
  if (pending !== undefined) {
    entries.pop();
  }
  if (!entries.every((entry) => typeof entry === "string")) {
    throw new Error("Invalid alias index");
  }
  return { aliases: entries, pending };
}

export function updatedAliases(aliases: string[], alias: string, present: boolean): string[] {
  if (aliases.includes(alias) === present) {
    return aliases;
  }
  return present ? [...aliases, alias] : aliases.filter((existing) => existing !== alias);
}

export function prepareChange(aliases: string[], alias: string, present: boolean) {
  const updated = updatedAliases(aliases, alias, present);
  if (updated === aliases) {
    return undefined;
  }
  // Keep only the name in the marker. Recovery checks the actual credential,
  // so it works whether the process died before or after changing it.
  const others = present ? aliases : updated;
  return { marked: JSON.stringify([...others, { pending: alias }]), updated };
}
