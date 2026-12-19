import { defineStandard } from "@jfalava/ts-standard";

export default defineStandard({
  exceptions: [
    {
      rule: "scripts/typecheck",
      where: ".",
      script: "typecheck",
      why: "Check invariants first so Bun forwards extra flags to the TypeScript compiler.",
    },
    {
      rule: "scripts/check-body",
      where: ".",
      script: "check",
      why: "Use typecheck:ts because lint already runs TLA-ts in the full check.",
    },
  ],
});
