# Audit 01: minimum selling price check

**Source:** [livio96/SuiteScripts, `Suitescript_1.0/MinimumSellingPrice.js`](https://github.com/livio96/SuiteScripts/blob/6f2f1c0/Suitescript_1.0/MinimumSellingPrice.js)
**Type:** Client script, field validation. 46 lines.
**Reviewed:** static only. No sandbox run.
**Licence:** none declared. Quoted below for commentary only, nothing copied into this repo.

## What it does

On a field change, it looks up the item's logged-in web price and its average cost, then blocks
the save when the web price is lower than average cost. The intent is a guard against selling
below cost on the webstore.

## Verdict

**Convert with a rewrite of the data access. Not a rename.** Two of the checks fail open: when the
search returns nothing, or when a value is missing, the guard lets the record through instead of
blocking it. A mechanical conversion keeps both holes and adds a third.

Estimated effort: 2-3 hours conversion, plus 2 hours of tests.

## Findings

| # | Line | Finding | Impact |
|---|---|---|---|
| 1 | 8-31 | Two searches with identical filters, one per column | Two round trips on every field change |
| 2 | 34-35 | `itemSearch[0]` assumes a result exists | Throws when the item has no price row |
| 3 | 41 | `parseFloat` comparison with missing values | `NaN < NaN` is false, validation passes |
| 4 | 42 | `nlapiCreateError(code, msg, true)` third argument | No 2.1 equivalent, must be dropped |
| 5 | 12, 25 | Hard-coded price level `'17'` | Different internal ID in every account |
| 6 | 15 | Formula column carried by its 1.0 column id | 2.1 formula columns are declared explicitly |
| 7 | 1 | No record-type or page-mode guard | Runs on any item page that fires the field |

### 1. The empty-result hole

```javascript
var itemSearch = nlapiSearchRecord("item", null, [...], new nlobjSearchColumn("formulacurrency")...);
var webPrice = itemSearch[0].getValue('formulacurrency');
```

An item that is not on price level 17 returns no rows. In 1.0 that gives `null`; in 2.1
`search.run().getRange()` gives an empty array. Either way `[0]` is `undefined`, and calling
`.getValue` on it throws.

So the case the guard was written for, "this item has no web price", is exactly the case that
crashes. And because this is a client script, the user sees a generic script error rather than
"web price is below cost".

**Fix:** one search, two columns, explicit empty handling, and a decision about whether missing
data should block or pass. It should block. A price guard that passes when data is missing is
not a guard.

### 2. The NaN hole

```javascript
if (parseFloat(webPrice) < parseFloat(averageCost)) {
```

When either value is `null`, `parseFloat` returns `NaN`, and every comparison with `NaN` is
false. The script therefore approves the record. In 2.1 nothing changes here, which is why this
finding matters: the migration does not fix it, and the test suite will not catch it unless the
test asserts the missing-data case on purpose.

### 3. The third argument that does not exist

`nlapiCreateError(code, message, isFatal)` is 1.0. In 2.1, `error.create({ code, message })`
has no `isFatal` option; fatality comes from throwing. A converter that keeps a third argument
either produces a wrong object or drops it silently, depending on how it maps the call.

**Fix:** throw `error.create(...)`, and choose a message that makes sense to a user, not `E010`.

### 4. Account configuration hiding in code

`'17'` is a price level internal ID, and `{pricing.unitprice}` is a formula against a specific
price level. Both are account-specific. After migration, a copied script either blocks the wrong
items or blocks nothing, depending on what ID 17 happens to be in the target account.

**Fix:** make the price level a script parameter, default it to the current value, and fail at
deploy time if the parameter points at a missing record.

## Conversion plan

1. Replace both searches with one `search.create` using `search.createColumn` for the price formula
   and for average cost, filtered to the item and the configured price level.
2. Read the record from `N/currentRecord`, take the id from the record itself rather than from a
   field lookup.
3. Treat an empty result as a validation failure with a clear message.
4. Throw `error.create` with a user-facing message; keep the code string for logs.
5. Add tests: price below cost, price above cost, no price row, missing average cost, non-inventory
   item.

## What I could not check

- Whether the guard also needs to cover other item types or subsidiary-specific pricing.
- Whether price level 17 is the only webstore price level in the account.
- Real client-side governance behaviour. The two-search pattern is a cost concern by design, but
  the exact limit is a sandbox measurement, not a static one.
