# NetSuite SuiteScript 2.1 sample

[![ci](https://github.com/AdiYohanes/netsuite-suitescript-sample/actions/workflows/ci.yml/badge.svg)](https://github.com/AdiYohanes/netsuite-suitescript-sample/actions/workflows/ci.yml)

Two small, runnable references for one job: moving legacy SuiteScript to 2.1 and proving the
behaviour did not change. Two scripts, eleven unit tests, CI on every push. No NetSuite account,
sandbox, or credentials required.

This is a sample, not client work and not a production deployment.

> **Looking for the service this repo supports?** See [the fixed-scope audit offer](docs/audit-offer.md) or the [live page](https://adiyohanes.github.io/netsuite.html). Risk report in 3 business days, no production access needed.

## Why this exists

Oracle is retiring legacy SuiteScript: 1.0 enters end-of-life support in 2027.1, and by 2028.2
every new and existing script must run SuiteScript 2.1. Converting a script is only half the job.
The other half is proving the behaviour did not change.

This repo shows the pattern I use when doing that work: small functions, tests around the business
rules, and CI that fails when a rule breaks.

## What is in here

| # | Path | What it shows |
|---|---|---|
| 1 | `ue_customerCreditGuard.js` | A 2.1 User Event written from scratch, with tests |
| 2 | `samples/ss1.0/` → `sc_ar_aging_digest.js` | A 1.0 scheduled script converted to 2.1, with tests and a written review |
| 3 | [`docs/case-study-ss1-to-2.1.md`](docs/case-study-ss1-to-2.1.md) | The conversion method: what the automated mapping does, and the seven things it leaves to a human |
| 4 | [`docs/audits/`](docs/audits/README.md) | Three independent audits of public SuiteScript 1.0 code, reviewed as migration tickets |
| 5 | [`docs/audit-offer.md`](docs/audit-offer.md) | The fixed-scope audit and migration offer built on this work ([HTML version](docs/audit-offer.html)) |

## What it demonstrates

- SuiteScript 2.1 syntax: `@NApiVersion 2.1`, AMD modules, JSDoc types.
- Business rules kept in small, testable functions instead of buried in entry points.
- A 1.0 → 2.1 conversion done on a real legacy pattern, not a hello world: search, load, submit,
  lookup, sublist loop, e-mail, governance.
- Tests that pin down the traps a mechanical conversion misses, starting with the 1-based to 0-based
  sublist index shift.
- Oracle's official unit-testing package (`@oracle/suitecloud-unit-testing`) instead of ad-hoc mocks.
- A real tooling fix for Jest 30 in `jest.config.js`, explained below.

## What it does not demonstrate

Unit tests run against stubs. They do not prove end-to-end behaviour in a real account. Governance
limits, real record triggers, workflows, roles, SuiteFlow, and NetSuite Next UI behaviour still
need a sandbox. In a client engagement, that sandbox testing is a separate, documented step.

The 1.0 script in `samples/` is a representative sample written for this repo. It is not copied from
a customer account and contains no client data.

## Quick start

```bash
npm install
npm test
```

Expected: 11 passing tests across 2 suites.

```bash
npm run test:coverage
```

## Project layout

```
src/
  manifest.xml                                  Account Customization Project manifest
  deploy.xml
  FileCabinet/SuiteScripts/
    ue_customerCreditGuard.js                   User Event, beforeSubmit, SuiteScript 2.1
    sc_ar_aging_digest.js                       Scheduled script, converted from SuiteScript 1.0
samples/ss1.0/
  sc_ar_aging_digest_v1.js                      The legacy input: global nlapi* calls, 1-based loops
__tests__/
  ue_customerCreditGuard.test.js                Jest tests using Oracle SuiteCloud stubs
  sc_ar_aging_digest.test.js                    Jest tests for the converted scheduled script
docs/
  case-study-ss1-to-2.1.md                      Conversion review: what maps, what does not
  audits/                                       Three audits of public 1.0 code, method and licence notes
  audit-offer.md                                Fixed-scope audit offer: scope, prices, limits
  audit-offer.html                              One-page web version, preview locally
jest.config.js                                  Oracle Jest config plus the Jest 30 path fix
.github/workflows/ci.yml                        npm ci and npm test on push and pull request
```

## Script 1: credit guard (User Event, 2.1)

`ue_customerCreditGuard` runs on Sales Order create and edit. It blocks the save when:

1. the customer is on credit hold, or
2. the order total is higher than the customer's available credit (limit minus balance).

Any other event, such as delete or approve, returns early without loading the customer.

The field IDs are samples so the repo does not depend on one account's setup. Replace them with
the target account's IDs when using the script:

| Constant | Default field ID | Meaning |
|---|---|---|
| `HOLD` | `custentity_cr_hold` | Checkbox: customer on credit hold |
| `LIMIT` | `custentity_cr_credit_limit` | Currency: approved credit limit |
| `BALANCE` | `custentity_cr_balance` | Currency: current exposure |

## Script 2: AR aging digest (Scheduled, converted from 1.0)

The 1.0 script searches open invoices overdue by a script parameter, groups them per customer,
builds one digest e-mail per customer from the invoice lines, and stamps the customer record with a
notice date. It uses the 1.0 idioms that are hardest to port: a global search call that returns
`null` when empty, global line-item functions with 1-based indexes, `nlapiLookupField`, and
`nlapiYieldScript`.

The 2.1 output keeps the behaviour and documents the three deliberate differences in its header.
Read the review for the reasoning: [`docs/case-study-ss1-to-2.1.md`](docs/case-study-ss1-to-2.1.md).

## Test cases

Credit guard:

| Test | Expectation |
|---|---|
| Customer on hold | Throws `CREDIT_HOLD` |
| Order above available credit | Throws `CREDIT_LIMIT_EXCEEDED` |
| Order within available credit | No throw, customer loaded |
| Non-writable event (delete) | No throw, customer not loaded |
| Missing order total | Treated as 0, no throw |

AR aging digest:

| Test | Expectation |
|---|---|
| Nothing overdue | Audit log, no e-mail |
| Two invoices, one customer | One e-mail, totals added, sublist lines read from index 0 |
| Customer without e-mail | Skipped, debug log |
| Customer with e-mail | `submitFields` stamps the notice date |
| Governance below the floor | Stops before sending, error log |
| More than 400 overdue invoices | Throws `TOO_MANY_INVOICES` |

## Note on Jest 30

Jest 30 resolves `moduleNameMapper` targets relative to the test file, not the project root. The
Oracle-generated config maps `N/*` modules to `./node_modules/...`, so the suite fails with
`Could not locate module N/record`. `jest.config.js` rewrites those targets to absolute paths.

## Dependencies

`@oracle/suitecloud-unit-testing` is published by Oracle under UPL-1.0. Jest 30 is the test
runner. Node.js 22 LTS is required by the Oracle package.
