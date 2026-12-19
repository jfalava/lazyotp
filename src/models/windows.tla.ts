// The helper cannot replace the executable until the CLI has exited.
let parent = "running";
let helper = "idle";
let installed = "old";
let reported = "none";

export function spawnHelper(ok: boolean) {
  if (parent !== "running") {
    return;
  }
  parent = "returning";
  helper = ok ? "waiting" : "failed";
  reported = ok ? "scheduled" : "error";
}

export function ownerExits() {
  if (parent !== "returning") {
    return;
  }
  parent = "exited";
}

export function replaceFile(ok: boolean) {
  if (parent !== "exited" || helper !== "waiting") {
    return;
  }
  if (ok) {
    installed = "new";
  }
  helper = ok ? "replaced" : "failed";
  reported = ok ? "success" : "error";
}

export const noPrematureSuccess = () => reported !== "success" || installed === "new";
export const failuresAreReported = () => helper !== "failed" || reported === "error";
export const successfulMoveReported = () => helper !== "replaced" || reported === "success";
