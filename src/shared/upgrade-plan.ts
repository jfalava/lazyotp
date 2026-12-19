export type InstallStep = "open" | "write" | "close" | "chmod" | "rename" | "spawn" | "cleanup";

// A failed write still owns the handle. A failed open never owned the path.
export function nextInstallStep(
  step: InstallStep,
  failed: boolean,
  windows: boolean,
): Exclude<InstallStep, "open"> | "error" | "installed" | "scheduled" {
  if (step === "open") {
    return failed ? "error" : "write";
  }
  if (step === "write") {
    return "close";
  }
  if (step === "cleanup") {
    return "error";
  }
  if (failed) {
    return "cleanup";
  }
  const next = {
    close: windows ? "spawn" : "chmod",
    chmod: "rename",
    rename: "installed",
    spawn: "scheduled",
  } as const;
  return next[step];
}

export const helperSteps = ["wait", "replace", "report"] as const;
