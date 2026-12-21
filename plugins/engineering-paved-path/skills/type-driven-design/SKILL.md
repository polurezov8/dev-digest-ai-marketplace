---
name: type-driven-design
description: "Use when designing or reviewing TypeScript types: a schema or contract (Zod or similar), a domain type, a status or other state, an id or a number with a unit, a repository or service signature, a row mapper, a fetch or event-stream parse, or the types section of a design document. Also use when a review meets a cast (as X), a ?? 0, a [0]!, a string-keyed Record with a fallback, a boolean pair that can contradict itself, or a field that restates another. Holds eleven type rules, each with a wrong and a right example and the check (tsc, a type-level test or a grep) that proves it."
metadata:
  version: "1.0.0"
---

# Type-driven design

Make wrong programs fail to compile. Eleven rules for TypeScript codebases (schema-first contracts, an HTTP server, a database layer, a web client), each with one wrong and one right example and the check that proves it.

- **Project conventions win.** If the host repository documents its own type rules (in `CLAUDE.md`, `docs/` or a contributing guide), read them first and follow them where they differ from this skill. If it documents none, apply this skill as written and say so.
- **Not here:** general Zod usage (the `engineering-paved-path:zod` skill) and general TypeScript tooling (the `engineering-paved-path:typescript-expert` skill). The examples brand through Zod's `.brand()`; a hand-written `Brand<K, T>` is equivalent.
- **Scope in a feature change:** apply a rule to the seams the change touches, with its type test. Untouched code stays as it is.

**Type-level tests.** A file such as `src/**/<topic>.type-test.ts` made of `// @ts-expect-error <reason>` lines. The repository's typecheck command (read it from `package.json` scripts or the README; if none exists, run `npx tsc --noEmit` and say which you ran) fails with "Unused '@ts-expect-error' directive" when the expected error stops happening. If the repository already uses another convention (for example `*.test-d.ts`), follow it.

## The rules

### 1. Ids are branded per entity
Two ids that are both `string` can be swapped and still compile.

**Wrong**
```ts
export async function activeRunsForOrder(db: Db, tenantId: string, orderId: string) {}
activeRunsForOrder(db, orderId, tenantId); // compiles, returns nothing
```
**Right**
```ts
import { z } from 'zod';
export const RunId = z.string().uuid().brand<'RunId'>();
export type RunId = z.infer<typeof RunId>;
export const OrderId = z.string().uuid().brand<'OrderId'>();
export type OrderId = z.infer<typeof OrderId>;
const RunParams = z.object({ id: RunId }); // one params schema per resource, not a shared IdParams
```
A value gets the brand only from a parse. A feature change brands route params and the signatures it touches; branding database columns and shared DTO fields is its own refactor.

**Check:** a type-test line `// @ts-expect-error an OrderId is not a RunId` before `cancelRun(orderId)`; `git grep -naE "(run|order|tenant)Id: string" -- <changed files>` finds nothing new.

### 2. Units are branded too
A token count passed as a cost compiles when both are `number`.

**Wrong**
```ts
export function estimateCost(model: string, tokensIn: number, tokensOut: number): number | null {}
estimateCost(model, tokensOut, tokensIn); // compiles
```
**Right**
```ts
import { z } from 'zod';
export const Usd = z.number().nonnegative().brand<'Usd'>();
export type Usd = z.infer<typeof Usd>;
export const Tokens = z.number().int().nonnegative().brand<'Tokens'>();
export type Tokens = z.infer<typeof Tokens>;
/** Null-poisoning sum: unknown plus anything is unknown. */
export function addCost(total: Usd | null, part: Usd | null): Usd | null {
  return total === null || part === null ? null : Usd.parse(total + part);
}
```
`Usd + Usd` is a plain `number`: re-brand with `Usd.parse`, never `as Usd`. Keep the unit suffix in the name (`costUsd`, `cost_usd`).

**Check:** `// @ts-expect-error Usd where Tokens is expected`; `git grep -naE "costUsd: number|cost_usd: z\.number\(\)" -- <changed files>` finds nothing new.

### 3. Parse at the boundary, then trust the core
Every value from outside (HTTP body and params, a database text or jsonb column, model output, env, `fetch`, an event-stream frame, a third-party webhook payload) is parsed once at that edge. Inside, nothing casts or re-checks.

**Wrong**
```ts
return (await res.json()) as T;
const parsed = JSON.parse(ev.data) as RunEvent;
return row ? (row.trace as RunTrace) : undefined;
```
**Right**
```ts
export async function apiGet<T>(path: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T> {
  return schema.parse(await apiFetch<unknown>(path));
}
const parsed = RunEvent.safeParse(JSON.parse(ev.data));
return row ? RunTrace.parse(row.trace) : undefined;
```
"Trust the core" cuts both ways: no `?? 'unknown'` or `?? 0` for a value the parse already guarantees.

**Check:** `grep -rna " as [A-Z]" <changed files>` and `git grep -naE "json\(\)\) as |JSON\.parse\([^)]*\) as " -- <changed files>`; a route test sends a malformed body and asserts the validation error response.

### 4. One case per state: unions over optional-field bags and flag pairs
Fields valid only together, or only for one status, become a discriminated union. Independent optionals stay optional.

**Wrong**
```ts
export const RunRequest = z.object({ agentId: z.string().optional(), all: z.boolean().optional() });
// {} and { agentId, all: true } both parse
```
**Right**
```ts
export const RunRequest = z.discriminatedUnion('target', [
  z.object({ target: z.literal('agent'), agent_id: AgentId }),
  z.object({ target: z.literal('all') }),
]);
export type Resolution =
  | { readonly kind: 'pending' }
  | { readonly kind: 'accepted'; readonly at: string }
  | { readonly kind: 'dismissed'; readonly at: string };
```
**Exception:** a schema that mirrors a third party's output format (for example an LLM structured-output schema) keeps that party's optional fields. Build the union after the parse, in a mapper.

**Check:** `// @ts-expect-error agent target needs agent_id`; a route test where `{}` is rejected by the schema, not later by the service.

### 5. A set of a union instead of parallel booleans
Booleans named after one union's members are one category: store the "on" members in a `ReadonlySet<Union>`.

**Wrong**
```ts
export const SecretsStatus = z.object({ openai: z.boolean(), anthropic: z.boolean(), github: z.boolean() });
const FULL_FILE_KINDS = new Set(['secret_leak', 'phantom', 'hook']); // Set<string>
```
**Right**
```ts
export const SecretsStatus = z.object({ configured: z.array(Provider) });
const FULL_FILE_KINDS: ReadonlySet<FindingKind> = new Set<FindingKind>(['secret_leak', 'phantom', 'hook']);
```
**Check:** `// @ts-expect-error not a FindingKind` on `FULL_FILE_KINDS.has('typo')` and `// @ts-expect-error read-only` on `.add(...)`; `git grep -naE "new Set\(\[" -- <changed files>` shows no untyped set over a closed set.

### 6. Non-empty by type
A list that cannot be empty is `readonly [T, ...T[]]`, so its first element needs no `!` and no empty-case fallback.

**Wrong**
```ts
export function reduceReviews(partials: Review[]): Review {
  if (partials.length === 1) return partials[0]!;
  const score = partials.length ? avg(partials) : 0; // fake 0 for a case that never happens
}
```
**Right**
```ts
export type NonEmpty<T> = readonly [T, ...T[]];
export function mapNonEmpty<T, U>(xs: NonEmpty<T>, f: (x: T) => U): NonEmpty<U> {
  const [head, ...tail] = xs;
  return [f(head), ...tail.map(f)];
}
export function reduceReviews(partials: NonEmpty<Review>): Review {
  const [first, ...rest] = partials;
  return rest.reduce(mergeReview, first); // no [0]! and no fallback for an empty list
}
```
`.map` returns `T[]` and loses non-emptiness, hence `mapNonEmpty`. Zod's `.array().nonempty()` infers `[T, ...T[]]`.

**Check:** `// @ts-expect-error an empty array is not NonEmpty` on `reduceReviews([])`; `git grep -naE "\[0\]!" -- <changed files>`.

### 7. Exhaustive by construction
A branch over a union is a `switch` whose `default` assigns to `never`, inline (no `assertNever` helper). A table keyed by a union is `as const satisfies Record<Union, V>`. A nullable status gets its own `case null`.

**Wrong**
```ts
const status = run.status ?? '';
if (status === 'running') return OUTCOME.running;
return OUTCOME.approved; // null and any new status fall through to a green "approved"
const VERDICT_RANK: Record<string, number> = { request_changes: 2, comment: 1, approve: 0 };
```
**Right**
```ts
switch (run.status) {
  case 'running': return OUTCOME.running;
  case 'failed': return OUTCOME.error;
  case 'cancelled': return OUTCOME.cancelled;
  case 'done': return settledOutcome(run);
  case null: return OUTCOME.unknown;
  default: {
    const _exhaustive: never = run.status;
    throw new Error(`unknown run status: ${String(_exhaustive)}`);
  }
}
const VERDICT_RANK = { request_changes: 2, comment: 1, approve: 0 } as const satisfies Record<Verdict, number>;
```
**Check:** `tsc` (a new member breaks every switch and table); `grep -rna "Record<string" <changed files>`.

### 8. `null` means unknown, never a fake zero
A measure the code does not know (tokens, cost, counts, duration, score) is `null`, on the failure path too. Readers branch on `null`.

**Wrong**
```ts
await repo.completeRun(runId, { status: 'failed', tokensIn: 0, tokensOut: 0, findingsCount: 0, error: msg });
if ((run.blockers ?? 0) > 0) showBlockers();
```
**Right**
```ts
export type RunCompletion =
  | { readonly status: 'done'; readonly tokensIn: Tokens; readonly tokensOut: Tokens; readonly blockers: number; readonly costUsd: Usd | null }
  | { readonly status: 'failed' | 'cancelled'; readonly error: string };
// the repository writes NULL for every measure the failure case does not carry
```
**Check:** an integration test asserts the failed run's raw row has `NULL` measures; `git grep -naE ": 0,|\?\? 0([^.0-9]|$)" -- <changed files>`, each hit with a comment saying why zero is real.

### 9. Read-only by default
Parameters take `readonly T[]`, `ReadonlySet<T>` or `Readonly<T>`; module constants are `as const` or read-only; functions return new values.

**Wrong**
```ts
export const FEATURE_MODELS: FeatureModelDef[] = [];
export function groundFindings(findings: Finding[], diff: UnifiedDiff): GroundingResult {}
```
**Right**
```ts
export const FEATURE_MODELS: readonly FeatureModelDef[] = [];
export declare function groundFindings(findings: readonly Finding[], diff: UnifiedDiff): GroundingResult;
const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
```
A mutable array still passes as the argument, so callers do not change. Zod's `.readonly()` on existing contracts also calls `Object.freeze`: not in a feature change.

**Check:** `// @ts-expect-error cannot sort a readonly array in place`; review: a new exported function that does not mutate its array or set parameter declares it read-only.

### 10. State is derived, not duplicated; events are not state
A fact is stored once; what follows from it is computed on read. An event stream records what happened; lifecycle comes from the status field.

**Wrong**
```ts
line: z.number().int().nullable(),
is_outdated: z.boolean(), // restates line == null; every writer must keep both in step
export function summary(r: Result): string { return `${r.kept.length}/${r.kept.length + r.dropped.length} passed`; }
```
**Right**
```ts
export const CommentAnchor = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('line'), line: z.number().int() }),
  z.object({ kind: z.literal('outdated') }),
]);
export const Counts = z.object({ kept: z.number().int().nonnegative(), total: z.number().int().nonnegative() });
```
A stated denormalization is allowed when the design document says why it is stored.

**Check:** design review asks of each new field "can it be computed from another field of the same value?"; a helper test pins each derivation.

### 11. Domain names, not role names
A type is named for the domain thing it is; a function for what it does. New types never end in `Manager`, `Handler`, `Helper`, `Util`, `Data`, `Info` or `Meta`, and no field is called `meta` or `data`. File names a repository mandates (`helpers.ts`, `constants.ts`) and layer suffixes (`*Service`, `*Repository`, `*Record`, `*Input`, `*Summary`) are not role names.

**Wrong**
```ts
export const ToolCall = z.object({ tool: z.string(), args: z.string(), meta: z.string().nullish(), ms: z.number().int() });
```
**Right**
```ts
export const ReviewMode = z.enum(['single-pass', 'map-reduce']);
export const ToolCall = z.object({ tool: z.string(), args: z.string(), mode: ReviewMode.nullish(), ms: z.number().int() });
```
**Check:** `git grep -naE "(class|interface|type|const) [A-Za-z0-9_]+(Manager|Handler|Helper|Util|Utils|Data|Info|Meta)([^A-Za-z0-9_]|$)" -- <changed files>` finds nothing new.

## Checklists

**Designing (design document, before code)**
- [ ] Each new id is a branded schema; route params use a per-resource params schema.
- [ ] Each number with a unit is branded (`Usd`, `Tokens`) or carries the unit in its name.
- [ ] Each boundary the change crosses names the schema that parses it.
- [ ] Fields valid only together or for one status are a discriminated union.
- [ ] Booleans naming one category's members are a union plus `ReadonlySet`.
- [ ] A list that cannot be empty is `NonEmpty<T>`.
- [ ] Each measure states `null` vs `0`, failure path included.
- [ ] No new field restates another; a stored derived value says why.
- [ ] New type names are domain nouns.

**Reviewing (the diff)**
- [ ] No ` as [A-Z]` cast outside tests and parses; no `json()) as`, no `JSON.parse(...) as`.
- [ ] Every switch on a union has the inline `never` default.
- [ ] Tables keyed by a union are checked against it; no `Record<string, V>` plus `?? fallback`.
- [ ] No `?? 0`, `: 0,` or fake string for an unknown value.
- [ ] No `[0]!` where `NonEmpty` fits.
- [ ] New array, set and object parameters are read-only unless mutated.
- [ ] Each new invariant has a `@ts-expect-error` line in a type test, and the typecheck passes (or the missing typecheck command is reported, not invented).
- [ ] If the code already follows the rules, say so and propose no change.

## Sources
- Alexis King, [Parse, don't validate](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/)
- Scott Wlaschin, [Designing with types: making illegal states unrepresentable](https://fsharpforfunandprofit.com/posts/designing-with-types-making-illegal-states-unrepresentable/) and [single-case union types](https://fsharpforfunandprofit.com/posts/designing-with-types-single-case-dus/)
- Point-Free, [Tagged](https://www.pointfree.co/episodes/ep12-tagged) ([swift-tagged](https://github.com/pointfreeco/swift-tagged)) and [NonEmpty](https://www.pointfree.co/episodes/ep20-nonempty) ([swift-nonempty](https://github.com/pointfreeco/swift-nonempty))
- Haskell wiki, [Newtype](https://wiki.haskell.org/Newtype) and [Algebraic data type](https://wiki.haskell.org/Algebraic_data_type)
- TypeScript handbook, [discriminated unions and `never`](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#discriminated-unions) and [`satisfies`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html#the-satisfies-operator)
- Zod docs, [`.brand()`, `.readonly()`, `.nonempty()`, `z.discriminatedUnion`](https://zod.dev)
