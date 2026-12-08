# Case study: SuiteScript 1.0 to 2.1, one scheduled script

**Scope:** a legacy AR aging digest scheduled script, converted with Oracle's open-source
[`netsuite-suitescript-upgrade`](https://github.com/oracle/netsuite-suitecloud-sdk/tree/master/packages/agent-skills/netsuite-suitescript-upgrade)
skill, then reviewed and tested by hand.

**What is real here:** the 1.0 API signatures, the mapping decisions, the tests, and the fact that
the converted script runs green under Jest. **What is not:** the script itself. It is a
representative sample written for this repo, modelled on the 1.0 patterns still found in live
accounts. It is not client code and it has never run in a NetSuite account.

| Item | Value |
|---|---|
| Input | [`samples/ss1.0/sc_ar_aging_digest_v1.js`](../samples/ss1.0/sc_ar_aging_digest_v1.js) |
| Output | [`src/FileCabinet/SuiteScripts/sc_ar_aging_digest.js`](../src/FileCabinet/SuiteScripts/sc_ar_aging_digest.js) |
| Tests | [`__tests__/sc_ar_aging_digest.test.js`](../__tests__/sc_ar_aging_digest.test.js) |
| Input size | 118 lines, 1 entry point |
| Output size | 205 lines, 6 modules |
| Result | 6/6 tests pass, zero `nlapi*` calls left |
| Review time | about 45 minutes of human review on top of the mapping |

## 1. Analyze: what the script uses

The skill's analyze mode reports which 1.0 APIs are present, which 2.1 modules they need, and
which ones have no equivalent. For this script:

| 1.0 call | Count | 2.1 target | Mapped? |
|---|---|---|---|
| `nlapiSearchRecord` | 1 | `N/search` + `search.create().run().each()` | yes |
| `nlobjSearchFilter` / `nlobjSearchColumn` | 5 | filter/column arrays inside `search.create` | yes |
| `nlapiLoadRecord` | 2 | `record.load` | yes |
| `nlapiSubmitRecord` | 1 | `record.save` or `record.submitFields` | yes, decision required |
| `nlapiLookupField` | 1 | `search.lookupFields` | yes |
| `nlapiGetLineItemCount` | 1 | `record.getLineCount` | yes |
| `nlapiGetLineItemValue` | 2 | `record.getSublistValue` | yes |
| `nlapiCreateError` | 1 | `N/error` + `error.create` | yes |
| `nlapiLogExecution` | 6 | `N/log` level methods | yes |
| `nlapiSendEmail` | 1 | `N/email` | yes |
| `nlapiGetContext` | 2 | `N/runtime` | yes |
| `nlapiDateToString` | 1 | `N/format` | yes |
| `nlapiAddDays` | 1 | JavaScript `Date` arithmetic | workaround |
| `nlapiYieldScript` | 1 | none | **no equivalent** |

Reported complexity: **medium**. One entry point, no integration, no DOM. The only genuinely
structural problem is the yield call, and it is the one a converter cannot fix.

## 2. What converted cleanly

The mechanical part is not the value, but it is worth knowing how much is mechanical. Roughly 90
percent of the lines changed by rule:

```js
// 1.0
var record = nlapiLoadRecord('customer', id);
record.setFieldValue('custentity_x', 'y');
nlapiSubmitRecord(record);

// 2.1
const customer = record.load({ type: record.Type.CUSTOMER, id });
customer.setValue({ fieldId: 'custentity_x', value: 'y' });
customer.save();
```

Same for logging, error creation, and e-mail. No surprises, no judgement.

## 3. Seven things the conversion pass does not close

This is the part clients actually pay for. Each finding below is a decision that a mapping table
cannot make for you.

### Finding 1: sublist indexes shift from 1-based to 0-based, and nothing crashes

1.0 loops `for (var k = 1; k <= lineCount; k++)`. 2.1 loops `for (let i = 0; i < lineCount; i++)`.
A converter that only renames the function keeps `k <= lineCount`, and every line is read one step
late. No error is raised: you get wrong amounts in an e-mail. The test that catches it asserts the
line indexes explicitly:

```js
const lineIndexes = [...new Set(load.getSublistValue.mock.calls.map((c) => c[0].line))];
expect(lineIndexes).toEqual([0, 1]);
```

### Finding 2: "no results" is `null` in 1.0 and "never called" in 2.1

`nlapiSearchRecord` returns `null` when nothing matches, so the 1.0 script has
`if (results == null) { log and return; }`. In 2.1 there is no result object at all: `run().each()`
simply never invokes the callback. A literal port keeps a check that can never be true, and the
"nothing overdue" audit log quietly disappears. In this repo the converted script checks the
collected array length instead, and the first test covers it.

### Finding 3: `nlapiSubmitRecord(record, true)` becomes a choice, not a translation

The 1.0 `true` is `ignoreMandatoryFields`. The mechanical 2.1 target is `record.save()`. But
`record.submitFields()` is often the better call here: it skips user event scripts, workflows, and
validation, which is what you want when you are only stamping a "last notice" date from a scheduler.

That is a behaviour change, and it must be a conscious one. If a workflow sends its own customer
notice, `submitFields` will not trigger it. I chose `submitFields` and documented it in the file
header. A converter cannot know which one your account expects.

### Finding 4: `nlapiLookupField` returns a string, `search.lookupFields` returns an array

```js
var email = nlapiLookupField('customer', id, 'email');   // "ap@customer.example"
const lookup = search.lookupFields({ ... columns: ['email'] }); // { email: ["ap@customer.example"] }
```

Code that does `email.indexOf('@')` breaks by finding `0` at the array position instead of the
character. Code that passes the string straight to `email.send` also changes type. The converted
script normalises to an array and reuses it as `recipients`.

### Finding 5: `nlapiYieldScript()` has no 2.1 equivalent, so behaviour is lost

This is the structural finding, and it is in Oracle's own
[unmapped API list](https://github.com/oracle/netsuite-suitecloud-sdk/blob/master/packages/agent-skills/netsuite-suitescript-upgrade/references/unmapped-apis.md).

1.0 could pause a scheduled script, save a recovery point, and resume where it stopped. 2.1 cannot.
The converted script therefore stops when governance runs low and logs an error. It does not
silently do half the job, but something has to re-run it. For a customer list that exceeds the
governance budget, the honest answer is a Map/Reduce script, not a converted scheduled script:

```mermaid
flowchart LR
  A[Scheduled script + yield] -->|naive convert| B[Stops early, needs re-run]
  A -->|correct design| C[Map/Reduce: map = customer, reduce = summary]
  C --> D[Runs to completion, restartable]
```

A quote that stops at "converted, tests pass" here would be quoting a script that under-delivers on
large accounts.

### Finding 6: dates stop being NetSuite's problem

`nlapiDateToString` maps to `format.format({ type: format.Type.DATE })`, which returns the date in
the account's date format. If you write that string into a date field it is fine, but if you compare
or log it, the format varies per account. The converted script writes an explicit `YYYY-MM-DD`
string instead, so the value is stable and the test can assert it. Small decision, real support
ticket avoided.

### Finding 7: the validator flags its own comments

The validate pass looks for leftover `nlapi*` patterns and reports 2 hits in the converted file. Both
are in explanatory comments (the yield note in the header and at the call site). A naive "0 hits or
fail" gate would block a clean file, or worse, teach you to delete the comment that explains the risk.
The gate in this repo checks the code, and the comments stay.

## 4. Validation output

```
File: src/FileCabinet/SuiteScripts/sc_ar_aging_digest.js
Header @NApiVersion 2.1 .......... pass
AMD define() wrapper ............. pass
nlapi* / nlobj* in code .......... pass (2 hits, both comments)
1-based sublist loop ............. pass (none)
Unit tests ....................... 6 passed
```

## 5. What still needs a sandbox

No local test proves any of this:

- Governance consumption of the real search and e-mail calls on the client's data volume.
- Whether `submitFields` skipping workflows is acceptable in that account.
- Invoice statuses: the sample filters `status anyof CustInvc:A`. Real accounts use custom statuses.
- Date field behaviour for `custentity_ar_last_notice`.
- E-mail deliverability and rendering.

A conversion is "done" when a client-side reviewer signs off a sandbox run, not when the diff is
green. That is the line I would put in a proposal, and this repo is the evidence that I mean it.

## 6. How this maps to a paid engagement

| Phase | Work | Output |
|---|---|---|
| Inventory | SuiteQL list of scripts and API versions | count, classes, hours |
| Analyze | per-script mapping and risk | complexity report |
| Convert | mapping + review of the 7 categories above | 2.1 code |
| Test | unit tests for business rules | green suite, not a screenshot |
| Sandbox | client reviewer runs the script | signed test log |
| Handover | diff, rollback, known limits | one page per script |

The mechanical 90 percent is why this is affordable per script. The 10 percent above is why it is
not free.
