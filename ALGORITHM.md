# Algorithm - Production Plan Balancing (Case 1, Task 1)

## Problem
Given `quantities[1..n]` (non-negative integers), redistribute the total as
evenly as possible across the **active** slots (value != 0) without changing
the grand total, while inactive slots (value == 0) must stay 0.

## Assumptions (also required to be written down per instructions)
- "0 means the day doesn't operate" is fixed for the *original* value only;
  the balancer never turns an active slot into 0 or vice versa.
- Ties when distributing the remainder are broken by **earliest slot index**,
  per the spec ("slot yang muncul lebih dahulu mendapat prioritas").
- Input must be non-negative integers; negative numbers and fractions are
  rejected (not silently rounded/clamped), because clamping would hide
  invalid data entry from the caller.
- An all-zero plan (no active slots) is valid and simply returns all zeros.
- The candidate token / RequestCode uniqueness is a persistence-layer
  concern (Case 2/3), not part of this pure function.

## Pseudocode
```
function balancePlan(quantities[1..n]):
    for each q in quantities:
        if q is not an integer: raise InvalidInput
        if q < 0: raise InvalidInput

    if n == 0: return []

    active = [ i for i in 1..n if quantities[i] != 0 ]
    activeCount = length(active)
    total = sum(quantities)

    balanced = array of n zeros

    if activeCount > 0:
        base = floor(total / activeCount)
        remainder = total mod activeCount

        for i in active:
            balanced[i] = base

        # highest original value first, earliest index breaks ties
        priority = sort(active, by = (value desc, index asc))

        for k in 0..remainder-1:
            balanced[priority[k]] += 1

    return balanced
```

## Complexity
- Time: `O(n log n)` — dominated by sorting the active slots to decide
  remainder priority. (Could be reduced to `O(n)` with a selection
  algorithm / bucket approach, but `n` is a handful of slots per plan, so
  the simpler sort is preferred for readability.)
- Space: `O(n)` for the active-index list, the sorted priority list, and the
  output array.

## Proof sketch of invariants
- **Total preserved**: `sum(balanced) = activeCount*base + remainder`.
  By construction `total = activeCount*base + remainder` (division
  identity), and inactive slots contribute 0 to both original and balanced
  sums. Hence `sum(balanced) == total == sum(original)`.
- **Inactive stays 0**: inactive slots are never written to; `balanced[]`
  starts as all zeros and only indices in `active` are ever assigned.
- **Max spread <= 1 among active slots**: every active slot's balanced value
  is either `base` or `base+1` (each active slot gets `base`, then at most
  one extra `+1`). So `max - min <= (base+1) - base = 1`.
