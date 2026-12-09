# Pool and bracket mechanics

This document describes how the draw engine assigns eligible entries to pools, how it places entries in brackets, and how an operator can find an entry in the result. It covers the current `@bagantkd/draw-engine` behavior.

An **entry** is the draw unit. Individual categories usually have one athlete per entry. Pair and team formats can have multiple athletes in one entry, so pool and bracket membership belongs to the entry ID.

## 1. Draw inputs and category

The engine receives a normalized entry snapshot, a validated rule set, a draw seed, a category scope, and deterministic work limits. Entry array order does not affect the result.

Eligibility and category construction happen before pool formation. An entry can only enter its own ready category. Entries that fail validation or eligibility checks are withheld with structured reasons. If a category is blocked, the engine does not return a partial draw for that category.

For a pooled single-elimination category, the engine resolves the pool policy for the category's age division. It reads the configured pool size limits, active tolerance dimensions, belt policy, singleton policy, and cost weights. An active age-division tolerance overrides the default for its dimension. Missing measurements in an active dimension count as a hard violation.

## 2. How pool membership is chosen

Each entry contributes its ID, weight in grams, height in millimetres, belt rank, and contingent key. Only dimensions active in the resolved policy affect physical tolerance costs. Contingent identity affects bracket fairness and spread.

### Hard constraints and cost tiers

The engine evaluates pool partitions in priority order:

1. **Hard feasibility (Tier 0).** A pool cannot exceed `poolMax`, exceed a configured `SET` maximum range, mix incompatible hard belt bands, or contain missing values for an active dimension. The selected partition must have zero Tier-0 violations.
2. **Pool-size shape.** Among feasible candidates, fewer singleton pools rank first, then fewer two-entry pools. This preference outranks physical similarity.
3. **Physical similarity (Tier 1).** Each active dimension contributes a fixed-point deviation cost based on the pool's max-minus-min range. With `x = range / ideal`, the cost is `a·x + b·max(0, x − 1)²`, capped at the engine's cost limit. The rule set supplies the slopes and size penalties.
4. **Bracket fairness (Tier 2).** The engine estimates unavoidable same-contingent first-round meetings and penalizes a pool when one contingent dominates its membership. Configured weights determine the combined cost.
5. **Contingent spread (Tier 3).** If earlier priorities tie, the engine favors pools with more even contingent representation.

Pool-size preferences are calculated from actual pool member counts. The rule-set size penalty contributes to Tier 1, while singleton and two-entry counts have their own higher-priority comparison.

### Candidate generation and selection

The engine tries five deterministic sort strategies: `WEIGHT_FIRST`, `HEIGHT_FIRST`, `BELT_FIRST`, `BALANCED`, and `CONTINGENT_AWARE`. A seeded tie order resolves entries with equal sort keys.

For each strategy, dynamic programming finds the best contiguous partition of that ordered list under the strategy's objective. Local search then tries bounded moves, swaps, and pool splits to improve the partition. Tier 1 search improves feasibility or physical cost. Tier 2 search can trade a bounded amount of Tier 1 cost for better bracket fairness, while preventing an affected pool from crossing out of its ideal tolerance. Tier 3 search improves contingent spread without worsening earlier priorities or physical ranges.

The engine canonicalizes pool and member order, then ranks the five resulting candidates by hard violations, singleton count, two-entry count, Tier 1 cost, Tier 2 cost, Tier 3 spread, and fixed strategy order. It retains candidate partitions and metrics with the selected candidate so reviewers can see alternatives and ranking reasons.

The dynamic program is optimal only for contiguous partitions of one strategy's ordering. The combined search does not claim a globally optimal partition across every possible grouping.

### Singleton outcome

The configured singleton policy controls the result. `WALKOVER_WITH_SUGGESTIONS` allows a singleton pool and records a walkover plus possible adjacent-class suggestions. A suggestion requires a Technical Delegate decision and is never applied automatically. `BLOCK_CATEGORY` blocks the category when a singleton remains.

## 3. How to find an athlete or entry in a pool

1. Find the entry in the drawn category. Use its display name and contingent to distinguish entries. If names repeat, use the entry's external reference or stable `entryId`.
2. Open the category's selected pool partition and find that `entryId`. The result associates each member entry ID with one pool ordinal.
3. Open that pool's bracket and find the same entry ID in its bracket slot. Round-one matches refer to slot positions, so follow the slot into its first match.

Pool numbers are presentation ordinals within a category. The engine orders pools canonically from their active-dimension values and entry IDs. Persisted pool identity is a deterministic `poolUid` derived from category key and ordinal. Match identity is similarly tied to category, pool ordinal, round, and position. A later revision can change membership or ordinals, so use the revision together with the category and entry ID when auditing a result.

The UI's display name is for people. Stable entry IDs are the reliable join key between category entry, pool membership, bracket slot, and match feeder. Pair/team entries display multiple athlete names but still occupy one pool and one bracket slot.

## 4. Bracket construction and randomization

Pool formation finishes before bracket placement begins. Changing bracket placement does not change pool membership.

For a pool with `n` entries, the bracket size is the smallest power of two at least `max(2, n)`. The number of byes is `bracket size − n`. The bracket has `log₂(bracket size)` rounds. Its slot layout prevents bye-versus-bye first-round matches and balances the entries between bracket halves.

Manual seeds must be unique and within `1..n`. A manual seed occupies its standard rank position. Unseeded entries fill the remaining ranks. The engine sorts those entries by stable ID before applying its seeded shuffle, so input row order cannot alter placement.

The draw seed is an unsigned 64-bit decimal value. The engine derives independent pseudorandom streams from SHA-256 of a versioned prefix, the seed, and a label. Pool tie order uses a category-specific label. Bracket placement uses a pool-specific label. The generator is xoshiro128** and uses rejection sampling for unbiased bounded integers. The same snapshot, rules, engine version, scope, limits, and seed reproduce the same output.

For bye policies that request contingent-aware placement, the engine minimizes same-contingent meetings by round, then uses belt-tolerance costs as a secondary tie-break. It searches every unseeded assignment below its configured exhaustive threshold. Larger placements use a deterministic greedy placement followed by first-improvement swaps within a deterministic work budget. `RANDOM_SEEDED` uses the seeded shuffle directly. Byes are fixed opposite top ranks, with manual seeds retaining their standard positions.

After slots are set, the engine creates first-round matches from adjacent slots and later rounds from the two feeder matches below them. A bracket with `n` entries contains `n − 1` real matches and one final. Internal checks verify size, bye count, slot uniqueness, balanced halves, match count, and valid feeders before the draw is accepted.

## 5. BPMN process

The BPMN 2.0 file [draw-pool-bracket.bpmn](draw-pool-bracket.bpmn) models the operator and engine flow. It can be opened in a BPMN 2.0 modeler. The process begins with a prepared snapshot and ends with either a blocked category or a checked draw result.

```mermaid
flowchart TD
    A([Snapshot, rules, seed]) --> B[Normalize and validate]
    B --> C{Input valid?}
    C -- No --> X([Return issues])
    C -- Yes --> D[Gate eligibility and build categories]
    D --> E{Category ready?}
    E -- No --> X
    E -- Yes --> F{Draw format?}
    F -- Pooled single-elimination --> G[Resolve pool policy]
    G --> H[Build and rank five pool candidates]
    H --> I{Feasible and singleton policy allows?}
    I -- No --> X
    I -- Yes --> J[Select pools]
    F -- Single-elimination --> K[Use one category pool]
    J --> L[Build bracket]
    K --> L
    L --> M[Place manual seeds and byes]
    M --> N[Seeded unseeded-entry placement]
    N --> O[Build matches and check invariants]
    O --> P{All checks pass?}
    P -- No --> X
    P -- Yes --> Q([Return auditable draw])
```

The main audit checkpoints are category readiness, pool-policy resolution, candidate scoring and selection, singleton handling, bracket placement, and invariant checks. Structured reason codes and candidate metrics explain decisions; human-readable labels are presentation data.

## 6. Code map

- `packages/draw-engine/src/stages.ts` builds categories and runs ordered draw stages.
- `packages/draw-engine/src/pooling.ts` resolves policy, scores pools, builds candidates, and ranks them.
- `packages/draw-engine/src/draw.ts` selects the pool candidate and connects pools to bracket generation.
- `packages/draw-engine/src/bracket.ts` assigns slots, places byes, constructs matches, and checks bracket invariants.
- `packages/shared/src/prng.ts` implements seeded deterministic randomization.
- `docs/ENGINE_CONTRACT.md` defines the wider engine input/output contract and safety guarantees.
