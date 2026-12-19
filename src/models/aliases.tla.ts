import { parseIndex, prepareChange, updatedAliases } from "../shared/alias-index.ts";

// oxlint-disable prefer-const -- TLA-ts tracks mutable records as state only when declared with let.
// Each credential-manager write is atomic. A crash releases the lock and loses
// the caller's local state, but preserves the last completed write.
type Writer = "a" | "b";
type Alias = "github" | "mail";
let stored = { github: false, mail: false };
let index = "[]";
let locked = false;
let phase = { a: "idle", b: "idle" };
let name: Record<Writer, Alias> = { a: "github", b: "mail" };
let present = { a: false, b: false };
let snapshot = { a: "[]", b: "[]" };

function recoveredAliases() {
  const { aliases, pending } = parseIndex(index);
  if (pending === undefined) {
    return aliases;
  }
  if (pending !== "github" && pending !== "mail") {
    throw new Error("Unexpected pending alias");
  }
  return updatedAliases(aliases, pending, stored[pending]);
}

export function readIndex(writer: Writer) {
  if (locked || phase[writer] !== "idle") {
    return;
  }
  locked = true;
  snapshot[writer] = JSON.stringify(recoveredAliases());
  phase[writer] = "read";
}

export function finishRecovery(writer: Writer) {
  if (phase[writer] !== "read") {
    return;
  }
  index = snapshot[writer];
  phase[writer] = "ready";
}

export function prepare(writer: Writer, alias: Alias, add: boolean) {
  if (phase[writer] !== "ready") {
    return;
  }
  const change = prepareChange(parseIndex(snapshot[writer]).aliases, alias, add);
  if (change) {
    index = change.marked;
    snapshot[writer] = JSON.stringify(change.updated);
  }
  name[writer] = alias;
  present[writer] = add;
  phase[writer] = "prepared";
}

export function changeSecret(writer: Writer) {
  if (phase[writer] !== "prepared") {
    return;
  }
  stored[name[writer]] = present[writer];
  phase[writer] = "changed";
}

export function writeIndex(writer: Writer) {
  if (phase[writer] !== "changed") {
    return;
  }
  index = snapshot[writer];
  phase[writer] = "finished";
}

// Normal exit after listing or finishing a write, or interruption at any step.
export function exit(writer: Writer) {
  if (phase[writer] === "idle") {
    return;
  }
  phase[writer] = "idle";
  snapshot[writer] = "[]";
  name[writer] = "github";
  present[writer] = false;
  locked = false;
}

export function alwaysRecoverable() {
  const listed = recoveredAliases();
  return (
    stored.github === listed.includes("github") &&
    stored.mail === listed.includes("mail") &&
    listed.length === Number(stored.github) + Number(stored.mail)
  );
}

export const noPendingAfterRepairOrCommit = () =>
  !(
    phase.a === "ready" ||
    phase.b === "ready" ||
    phase.a === "finished" ||
    phase.b === "finished"
  ) || parseIndex(index).pending === undefined;
