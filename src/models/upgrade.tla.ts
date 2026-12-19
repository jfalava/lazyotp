import { nextInstallStep } from "../shared/upgrade-plan.ts";

// Every prefix is a possible crash. Only rename can change the live executable.
let target = "old";
let temp = "absent";
let phase: "open" | ReturnType<typeof nextInstallStep> = "open";
let failed = false;

function applySuccess(step: "open" | "write" | "close" | "chmod" | "rename" | "cleanup") {
  switch (step) {
    case "open":
      temp = "empty";
      break;
    case "write":
      temp = "written";
      break;
    case "close":
      if (temp === "written") {
        temp = "closed";
      }
      break;
    case "chmod":
      if (temp === "closed") {
        temp = "executable";
      }
      break;
    case "rename":
      target = temp;
      temp = "absent";
      break;
    case "cleanup":
      temp = "absent";
      break;
  }
}

export function install(ok: boolean) {
  if (phase === "installed" || phase === "error" || phase === "scheduled" || phase === "spawn") {
    return;
  }
  if (ok) {
    applySuccess(phase);
  } else if (phase === "write") {
    temp = "partial";
  }
  failed = failed || !ok;
  phase = nextInstallStep(phase, failed, false);
}

export const alwaysRunnable = () => target === "old" || target === "executable";
export const errorKeepsOriginal = () => !failed || target === "old";
export const noHelper = () => phase !== "spawn" && phase !== "scheduled";
export const successInstallsNew = () =>
  phase !== "installed" || (target === "executable" && temp === "absent");
