# Independent code audits: SuiteScript 1.0 samples

Three public SuiteScript 1.0 scripts, read and reviewed as if they had arrived in a migration
ticket. The point is not to criticise the authors. It is to show the work a mechanical
1.0 → 2.1 conversion does not do.

Every audit here is **static analysis**. No NetSuite account was used, so nothing below is a
claim about runtime behaviour. Anything that needs a sandbox is marked as such.

## Method

1. Pin the source to a commit, so the line numbers stay valid.
2. List every `nlapi*` call and every pattern that depends on 1.0 semantics.
3. Check the proposed 2.1 replacement against Oracle's official 2.1 stubs
   (`@oracle/suitecloud-unit-testing`), not against memory.
4. Separate the mechanical part from the decisions that need account context.
5. Estimate effort, and state what could not be checked without a sandbox.

## Licensing and use

None of the source repositories declare a licence. That means default copyright applies:
the code may be read and reviewed, but not copied or redistributed.

| Rule | How it is applied here |
|---|---|
| No code copied into this repo | Audits link to the pinned source instead |
| Short quotes only | At most 8 lines per finding, for commentary |
| Author credited | Name and link in every audit header |
| Removal on request | Any audit is deleted if the author asks |

Both authors receive a courtesy note with the draft link before it is shared anywhere else.

## The three samples

| # | Script type | Source | Size | Main lesson |
|---|---|---|---|---|
| 01 | Client script, field validation | [livio96/SuiteScripts](https://github.com/livio96/SuiteScripts/blob/6f2f1c0/Suitescript_1.0/MinimumSellingPrice.js) | 46 lines | Empty search results and `NaN` both pass validation silently |
| 02 | Record script, stock calculation | [livio96/SuiteScripts](https://github.com/livio96/SuiteScripts/blob/6f2f1c0/Suitescript_1.0/Update%20Vendor%20Stock.js) | 115 lines | Five searches per record, and a null guard that stops working in 2.1 |
| 03 | Template merge helper | [BKnights/KotN-Netsuite](https://github.com/BKnights/KotN-Netsuite/blob/ad2e488/kotnMergeTemplate.js) | 55 lines | Two 1.0 APIs have no 2.1 method at all |

Sources pinned at:
- `livio96/SuiteScripts` @ `6f2f1c084e2d0d9e0c3ddbbf1249b7e2ad3974a1`
- `BKnights/KotN-Netsuite` @ `ad2e4884ddf5ba601974f5bb33864871c6bf263f`
