// One POSIX update. Killing the process can leave its private temp file,
// but must never leave a missing or partially written executable.
let target = "old";
let temp = "empty";
let phase = "writing";

export function finishWriteAndChmod(ok: boolean) {
  if (phase !== "writing") {
    return;
  }
  temp = ok ? "executable" : "partial";
  phase = ok ? "ready" : "cleanup";
}

export function renameOverTarget(ok: boolean) {
  if (phase !== "ready") {
    return;
  }
  if (ok) {
    target = temp;
    temp = "absent";
    phase = "installed";
  } else {
    phase = "cleanup";
  }
}

export function cleanup(ok: boolean) {
  if (phase !== "cleanup") {
    return;
  }
  if (ok) {
    temp = "absent";
  }
  phase = "error";
}

export function killProcess() {
  if (phase === "error" || phase === "killed") {
    return;
  }
  phase = "killed";
}

export const alwaysRunnable = () => target === "old" || target === "executable";
export const errorKeepsOriginal = () => phase !== "error" || target === "old";
export const successInstallsNew = () =>
  phase !== "installed" || (target === "executable" && temp === "absent");
