# Standard exceptions

Exceptions to [@jfalava/ts-standard](https://github.com/jfalava/ts-standard) declared in `standard.config.ts`.

| Rule                 | Where | Script      | Why                                                                            |
| -------------------- | ----- | ----------- | ------------------------------------------------------------------------------ |
| `scripts/typecheck`  | `.`   | `typecheck` | Check invariants first so Bun forwards extra flags to the TypeScript compiler. |
| `scripts/check-body` | `.`   | `check`     | Use `typecheck:ts` because `lint` already runs TLA-ts in the full check.       |
