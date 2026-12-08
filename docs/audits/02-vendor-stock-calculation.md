# Audit 02: vendor stock calculation

**Source:** [livio96/SuiteScripts, `Suitescript_1.0/Update Vendor Stock.js`](https://github.com/livio96/SuiteScripts/blob/6f2f1c0/Suitescript_1.0/Update%20Vendor%20Stock.js)
**Type:** Record script, stock calculation. 115 lines.
**Reviewed:** static only. No sandbox run.
**Licence:** none declared. Quoted below for commentary only, nothing copied into this repo.

## What it does

Sums available stock from three sources, a vendor webstore record, a vendor item custom record,
and two inventory locations, then writes the total to a custom item field.

## Verdict

**Convert, but not one-to-one.** The script performs five searches per record and has no batching.
In 2.1, `nlapiYieldScript` does not exist, so the conversion has to choose between a Map/Reduce
script and a hard cap on record volume. That choice changes the deployment, not just the syntax.

Second problem: the "no results" guard used here stops working after conversion and turns into a
crash. This is the single most common conversion defect I expect to find in client code.

Estimated effort: 8-12 hours including the Map/Reduce redesign and tests.

## Findings

| # | Line | Finding | Impact |
|---|---|---|---|
| 1 | 17, 38, 56, 81 | Five searches per record, no batching | Governance exhaustion on bulk runs |
| 2 | 29, 49, 74, 98 | `if (searchResult)` as an empty check | Always true in 2.1, then crashes on `[0]` |
| 3 | 30-33 | `parseFloat` before the null check | `NaN` passes the guard and reaches the field |
| 4 | 56, 81 | Same `var` declared twice | Silent reassignment, fragile after refactor |
| 5 | 66, 91 | Match by `name contains item_name` | Can sum the stock of a different item |
| 6 | 64, 89 | Hard-coded location IDs `27` and `1` | Account-specific configuration in code |
| 7 | 24, 45, 70 | `getValue(field, null, 'SUM')` | 2.1 needs an explicit summary on the column |
| 8 | 8, 105 | Lowercase `'Debug'` log level | 2.1 uses `log.debug` |

### 1. The guard that survives conversion and then breaks

```javascript
if (customrecord_swSearch) {
    smart_webstore_qty = parseFloat(customrecord_swSearch[0].getValue(...));
```

This is correct 1.0: an empty search returns `null`, so the block is skipped. In 2.1 the same
search returns `[]`, which is truthy. The block runs, `[0]` is `undefined`, and the call throws.

A mechanical converter renames `nlapiSearchRecord` to `search.create().run().getRange()` and
leaves the `if` untouched, because syntactically it is fine. The result is a script that works in
review and fails on the first item with no vendor row. Four copies of this pattern exist in this
one file.

**Fix:** check `results.length > 0`, or better, use a default value and let the sum start at zero.

### 2. NaN in a custom field

```javascript
smart_webstore_qty = parseFloat(customrecord_swSearch[0].getValue(...));
if (smart_webstore_qty === null || smart_webstore_qty === '') { smart_webstore_qty = 0; }
```

`parseFloat(null)` is `NaN`, and `NaN` is neither `null` nor `''`, so the guard never fires.
The first three blocks assign `NaN` on missing data, and line 110 adds them together. The custom
field ends up with `NaN`, which then propagates into any saved search or report built on it.

The 1.0 code has this bug already. The migration is the moment to fix it, and a test that passes
an empty search result proves the fix.

### 3. Five searches, and no way to yield

Each record triggers five `nlapiSearchRecord` calls. That is heavy in 1.0 and heavier in 2.1,
where `nlapiYieldScript` has no replacement: a script that runs out of governance stops and does
not resume.

Two honest options:

| Option | When it fits | Cost |
|---|---|---|
| Map/Reduce | Catalogue larger than a few hundred items, or nightly recalculation | Design work, plus a staging table or direct field update in `map` |
| Single-record script with a cap | Interactive edits only, small catalogue | Fails loudly above the cap |

Pricing this as "just a conversion" is how a migration ends up under-delivering in week two.

### 4. Matching the wrong item

```javascript
["name", "contains", item_name]
```

Item `ABC` matches `ABC-2`, `ABC-RED`, and anything else containing the string. If those items
exist in the other location, their stock is added to this item's total. This is a data bug that
predates the migration, but the migration is the cheapest moment to replace it with an
internal ID match.

## Conversion plan

1. Decide the shape first: Map/Reduce with a summary stage, or a capped single-record script.
2. Replace the four search blocks with one helper that takes a filter, a column, and a summary,
   and returns `0` when there are no rows.
3. Move location IDs and the item field into script parameters.
4. Match by internal ID, not by `contains` on the item name.
5. Sum only after every input is a number; keep the field empty rather than `NaN`.
6. Tests: all three sources present, one source missing, all sources empty, duplicate match by
   name, governance cap.

## What I could not check

- Whether the custom record `customrecord_sw` is still in use, or replaced by a SuiteApp.
- Whether the target field should be a stored field at all, or calculated on read.
- Real governance usage per record. Five searches is the static count; the sandbox gives the number.
