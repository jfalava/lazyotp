import { helperSteps, nextInstallStep } from "../shared/upgrade-plan.ts";

let phase: "open" | ReturnType<typeof nextInstallStep> = "open";
let failed = false;
let staged = "empty";
let spawned = false;
let cursor = 0;
let ownerExited = false;
let replaced = false;
let reported = "none";

function applySuccess() {
  if (phase === "write") {
    staged = "written";
  }
  if (phase === "close" && staged === "written") {
    staged = "ready";
  }
  spawned = phase === "spawn";
}

export function stage(ok: boolean) {
  if (phase === "error" || phase === "scheduled" || phase === "installed") {
    return;
  }
  if (ok) {
    applySuccess();
  }
  failed = failed || !ok;
  phase = nextInstallStep(phase, failed, true);
  if (phase === "scheduled" || phase === "error") {
    reported = phase;
  }
}

export function runHelper(ok: boolean) {
  if (phase !== "scheduled" || failed || cursor === helperSteps.length) {
    return;
  }
  const step = helperSteps[cursor];
  if (!ok) {
    failed = true;
    reported = "error";
  } else if (step === "wait") {
    ownerExited = true;
  } else if (step === "replace") {
    replaced = true;
  } else {
    reported = "success";
  }
  cursor += 1;
}

export const onlyHelperInstalls = () => phase !== "installed" && phase !== "rename";
export const stageBeforeSpawn = () => phase !== "spawn" || (staged === "ready" && !failed);
export const scheduledNeedsHelper = () => phase !== "scheduled" || spawned;
export const waitBeforeReplace = () => !replaced || ownerExited;
export const noPrematureSuccess = () => reported !== "success" || replaced;
export const failuresAreReported = () =>
  !failed || phase === "close" || phase === "cleanup" || reported === "error";
export const successfulMoveReported = () =>
  failed || cursor !== helperSteps.length || reported === "success";
