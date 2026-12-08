# NetSuite SuiteScript 2.1 sample

[![ci](https://github.com/AdiYohanes/netsuite-suitescript-sample/actions/workflows/ci.yml/badge.svg)](https://github.com/AdiYohanes/netsuite-suitescript-sample/actions/workflows/ci.yml)

A small, runnable reference for one thing: how I write and test a SuiteScript 2.1 User Event
script. One script, five unit tests, CI on every push. No NetSuite account, sandbox, or
credentials required.

This is a sample, not client work and not a production deployment.

## Why this exists

Oracle is retiring legacy SuiteScript: 1.0 enters end-of-life support in 2027.1, and by 2028.2
every new and existing script must run SuiteScript 2.1. Converting a script is only half the job.
The other half is proving the behaviour did not change.

This repo shows the pattern I use when doing that work: small functions, tests around the business
rules, and CI that fails when a rule breaks.

## What it demonstrates

- SuiteScript 2.1 syntax: `@NApiVersion 2.1`, AMD modules, JSDoc types.
- Business rules kept in small, testable functions instead of buried in entry points.
- Behaviour tests for credit hold, credit limit, allowed order, skipped event, and missing total.
- Oracle's official unit-testing package (`@oracle/suitecloud-unit-testing`) instead of ad-hoc mocks.
- A real tooling fix for Jest 30 in `jest.config.js`, explained below.

## What it does not demonstrate

Unit tests run against stubs. They do not prove end-to-end behaviour in a real account. Governance
limits, real record triggers, workflows, roles, SuiteFlow, and NetSuite Next UI behaviour still
need a sandbox. In a client engagement, that sandbox testing is a separate, documented step.

## Quick start

```bash
npm install
npm test
```

Expected: 5 passing tests.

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
__tests__/
  ue_customerCreditGuard.test.js                Jest tests using Oracle SuiteCloud stubs
jest.config.js                                  Oracle Jest config plus the Jest 30 path fix
.github/workflows/ci.yml                        npm ci and npm test on push and pull request
```

## How the script works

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

## Test cases

| Test | Expectation |
|---|---|
| Customer on hold | Throws `CREDIT_HOLD` |
| Order above available credit | Throws `CREDIT_LIMIT_EXCEEDED` |
| Order within available credit | No throw, customer loaded |
| Non-writable event (delete) | No throw, customer not loaded |
| Missing order total | Treated as 0, no throw |

## Note on Jest 30

Jest 30 resolves `moduleNameMapper` targets relative to the test file, not the project root. The
Oracle-generated config maps `N/*` modules to `./node_modules/...`, so the suite fails with
`Could not locate module N/record`. `jest.config.js` rewrites those targets to absolute paths.

## Dependencies

`@oracle/suitecloud-unit-testing` is published by Oracle under UPL-1.0. Jest 30 is the test
runner. Node.js 22 LTS is required by the Oracle package.
