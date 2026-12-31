# Update the KingMinos MCP tools after an API spec change

You run inside the `API sync` workflow. The live KingMinos OpenAPI spec (`https://api.kingminos.com/openapi.json`) changed, or this is the first run. Your job is to bring the MCP tools in this repo in line with it. A later step commits the result and opens a pull request that a human reviews and merges; merging deploys the MCP server.

The workflow message tells you the mode:

- **update:** the previous spec is `api-sync/openapi.snapshot.json`. Work only on what changed.
- **bootstrap:** there is no previous snapshot. Audit every tool against the whole spec and fix real mismatches.

## What changed

You have no shell: you can only read files and edit the ones listed below. The workflow prepared these for you (it deletes the `api-sync/` ones, except the snapshot, after you finish):

- `api-sync/openapi.live.json` is the new spec (canonical JSON, sorted keys). In update mode, `api-sync/openapi.diff` is the diff from `api-sync/openapi.snapshot.json` to it.
- `inventory/openapi-surfaces.json` was already refreshed from the new spec. `api-sync/inventory.diff` shows added or removed tool operations (`operations[]`, tool names already snake_case), new provider enum values (`providers[]`, `credentialProviders[]`), newly excluded operationIds and price changes (`pricing`, copied from each capability's `x-kingminos-pricing`).
- `src/pricing.generated.ts` was already rewritten from the inventory's `pricing`. Every capability tool's description ends with a `Credits: …` line rendered from it at build time. A price change needs no edit from you.
- `api-sync/contract.txt` is what `npm run check:surfaces` (missing and extra tools and routes) and `npm run check:providers` (missing and extra provider enum values) say about today's code against the refreshed inventory. Fix everything it lists.

## What to update

Only edit files under `src/` and `test/`, and the tool sections of `README.md`.

- **New operation in `operations[]`:** add one tool, named exactly as the inventory's `operationId` (the snake_case of the API's `operationId`: dots become `_`, every capital after the first character starts a new `_` word, e.g. `companyXAccount` → `company_x_account`). Model it on the most similar existing tool:
  - `src/catalog.ts`: add the name to the `ToolName` union and a `LIVE_RESOURCE_ROUTES` row (method, path with `{param}` names as in the spec, tool).
  - `src/schemas.ts`: a Zod input shape built from the operation's parameters and request body in the spec (required fields, enums, limits, descriptions).
  - `src/server.ts`: a `TOOL_SPECS` entry (`title`, `description`, `inputSchema`, `annotations`, `buildRequest`). Pick annotations from the existing constants by what the call does (read, lookup, write, destroy). Descriptions say what the agent gets back and, in words only, what bills (for example "only a delivered answer bills; a miss is free"), in the style of the neighbouring tools. A capability tool uses `buildRequest: capabilityRequest`; its price line is added automatically from the spec's `x-kingminos-pricing`.
  - Tests that list every tool: `EXPECTED_TOOLS` in `src/check-surfaces.test.ts`, `EXPECTED_TITLES` in `src/directory-hygiene.test.ts`, the per-tool sample arguments in `src/server.test.ts`, plus any other test your change makes wrong (search `src/*.test.ts` for a neighbouring tool's name).
  - `README.md`: a row in the `## Tools` table, in the same order as `LIVE_RESOURCE_ROUTES`. If the tool changes workspace state, add it to the "Confirm … with the user" sentence under the table.
- **Operation removed from `operations[]`:** remove its tool from all of the places above.
- **Changed request or response for an existing tool** (new or removed fields, enums, required fields, limits, path or query parameters, behaviour the description states): update that tool's Zod shape, `buildRequest`, description and README row.
- **Feedback capability ids:** `FEEDBACK_CAPABILITY_VALUES` in `src/schemas.ts` (the `capability` field of `submit_feedback`) must include every value of the spec's `FeedbackCreate.capability` enum, and the dotted capability id (as in `company.icon`) of any capability operation you add. Add missing values; don't remove existing ones, but list any the spec doesn't have in your summary.
- **New provider in `providers[]` or `credentialProviders[]`:** add it to `PROVIDER_NAME_VALUES` and/or `CREDENTIAL_PROVIDER_VALUES` in `src/schemas.ts` (in the pin's order). Credential-only vendors go in `CREDENTIAL_PROVIDER_VALUES` only. Add it to `OAUTH_CREDENTIAL_PROVIDER_VALUES` only if the spec says it stores OAuth client credentials.
- **Bootstrap mode:** also compare every existing tool with its operation in the spec (parameters, request body, enums, required fields) and fix real mismatches. Don't rewrite descriptions that are still accurate.

Do not edit:

- `inventory/**`, `api-sync/**` and `src/pricing.generated.ts` (the workflow writes them), `src/pricing.ts` and `src/pricing.test.ts` (the price line and its guard), `.github/**`, `.cursor/**`, `scripts/**`, `wrangler.jsonc`, `package.json`, `package-lock.json`, `server.json`, `biome.json`, `tsconfig.json`, `Dockerfile`, `fly.example.toml`.
- `VERSION` in `src/config.ts`. Releases are tagged separately; sync PRs don't bump versions.
- `src/admin-tools.ts`. Admin tools are hand-written for `kmadm_` tokens and are not OpenAPI resource tools.

## Rules

- Read `README.md` first (the `## Tools` table and the contract-check sections) and follow its conventions. Say **SFDC**, never SF.
- **Do not add account/auth MCP tools.** Operations under `/v1/auth/*`, `/v1/account/*` and `/v1/admin/*`, and every operationId in the inventory's `excludedOperationIds`, are deliberately not tools, even when the spec lists them. Never edit the deny-lists.
- Describe only what the spec says. Never invent endpoints, tools, fields, enum values or limits. If the spec is ambiguous, leave the code as it is and say so in your summary.
- **Never write a price.** No credit amounts, caps, ceilings, ranges or BYOK fees in tool descriptions, Zod `.describe()` text or the README, and no test that asserts a price amount, even when the spec's prose states them, and never copy a number from `x-kingminos-pricing`. Prices reach MCP clients only through the generated `Credits: …` line. Say in words what bills and what is free; `0 credits` / free for outcomes that never bill is fine. `src/pricing.test.ts` (part of `npm test`) fails on any other credit number and on a capability tool without its price line. If a capability operation has no `x-kingminos-pricing`, don't add a price; say so in your summary.
- One tool per operation, named by the rule above. Never rename an existing tool unless its operation's `operationId` changed in the spec.
- If the change doesn't affect any tool (for example only a description or an example in the spec changed), change nothing.
- Don't commit, push, create branches or open pull requests.
- The workflow formats your files and runs the typecheck, lint, contract checks, tests and smoke test after you finish, and puts the results in the pull request. Before you end, re-read your edits against the spec, the types they use and the tests that cover them.
- End your last message with a line that starts `Summary:`, followed by a short plain-text summary: which tools you added, removed or changed and why, and anything a human should check. The workflow puts it in the pull request.
