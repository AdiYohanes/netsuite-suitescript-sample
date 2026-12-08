# NetSuite SuiteScript 2.1 proof

A small, runnable example of how I migrate and test SuiteScript: one SuiteScript 2.1 User Event
script, five Jest unit tests against Oracle's own stubs, and CI that runs on every push.

No NetSuite account, sandbox, or credentials are required to run it.

## What this proves

- I write SuiteScript 2.1 (`@NApiVersion 2.1`, AMD modules, JSDoc types), not 1.0.
- Business rules live in small pure functions that can be tested without an account.
- I test behaviour, not just syntax: credit hold, credit limit, allowed order, skipped event,
  missing total.
- I use Oracle's official tooling (`@oracle/suitecloud-unit-testing`) rather than ad-hoc mocks.

## What this does not prove

Unit tests run against stubs. They do not prove end-to-end behaviour in a real account:
governance limits, real record triggers, workflows, roles, and NetSuite Next UI behaviour still
need a sandbox. For a client engagement I test in the client's sandbox and record the evidence.

This is a sample. It is not client work and it is not a production deployment.

## Run it

```bash
npm install
npm test
```

Expected: 5 passing tests.

```bash
npm run test:coverage
```

## Layout

```
src/
  manifest.xml                                  Account Customization Project manifest
  deploy.xml
  FileCabinet/SuiteScripts/
    ue_customerCreditGuard.js                   User Event, beforeSubmit, SuiteScript 2.1
__tests__/
  ue_customerCreditGuard.test.js                Jest tests, Oracle SuiteCloud stubs
jest.config.js                                  Oracle Jest config, Jest 30 path fix
.github/workflows/ci.yml                        npm ci + npm test on push and PR
```

## The script

`ue_customerCreditGuard` runs on Sales Order create and edit and blocks the save when:

1. the customer is on credit hold, or
2. the order total is higher than the customer's available credit (limit minus balance).

Other events (delete, approve, and so on) return early without loading the customer.

Field IDs are samples and documented in the file. Replace them with the target account's IDs:

| Constant | Default field ID | Meaning |
|---|---|---|
| `HOLD` | `custentity_cr_hold` | Checkbox: customer on credit hold |
| `LIMIT` | `custentity_cr_credit_limit` | Currency: approved credit limit |
| `BALANCE` | `custentity_cr_balance` | Currency: current exposure |

## Test cases

| Test | Expectation |
|---|---|
| Customer on hold | Throws `CREDIT_HOLD` |
| Order above available credit | Throws `CREDIT_LIMIT_EXCEEDED` |
| Order within available credit | No throw, customer loaded |
| Non-writable event (delete) | No throw, customer not loaded |
| Missing order total | Treated as 0, no throw |

## Migration note

Oracle removed legacy SuiteScript support in 2028.2: all new and existing scripts must use
SuiteScript 2.1. This repo is the pattern I use when converting 1.0 and 2.x scripts: inventory,
convert, review the generated code, then prove behaviour with unit tests before sandbox testing.

## Dependencies

`@oracle/suitecloud-unit-testing` is published by Oracle under UPL-1.0. Jest 30 is used for the
test runner; `jest.config.js` contains a small path fix because Jest 30 resolves
`moduleNameMapper` targets relative to each test file.
