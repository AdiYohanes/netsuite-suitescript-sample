# SuiteScript 1.0 → 2.1 Audit and Migration

**Fixed scope. Fixed price. No production access needed to start.**

SuiteScript 1.0 reaches end of life in **2027.1**, and every script must run on **2.1 by 2028.2**. Oracle ships a free 125-line API mapping table, so renaming functions is not the problem. The problem is the 10% that mapping cannot see: sublist index shift, empty-search behaviour, `submitFields` vs `save`, and `nlapiYieldScript` having no direct equivalent.

That 10% is what I check.

---

## How the audit works

```mermaid
flowchart LR
  A[You export<br/>script CSV] --> B[I analyze<br/>offline]
  B --> C[Report<br/>3 business days]
  C --> D{Fix pack?}
  D -->|Yes| E[Convert + test<br/>in your sandbox]
  D -->|No| F[Stop, no obligation]
```

1. **You export.** `Customization > Scripting > Scripts` → filter API version ≠ 2.1 → export CSV. Add the script files and a short list of workflows and integrations that touch them.
2. **I analyze offline.** Every script gets an inventory entry: type, modules used, legacy calls, risk class, and an hour estimate.
3. **You get a report.** Per-script verdict, the risks that automated conversion will not catch, and a fixed price to fix them.
4. **You decide.** Take the fix pack or stop. The audit stands on its own as a migration plan you can hand to any developer.

No login to your account is required for the audit. No production data leaves your side.

---

## Pricing

| Tier | Scope | Deliverable | Price | Turnaround |
|---|---|---|---|---|
| **1. Audit** | Read-only review of your whole script inventory | Risk report, per-script verdict, hour estimate, fixed-price quote | **USD 450** | 3 business days |
| **2. Fix Pack** | Convert and test up to 5 scripts | 2.1 code, unit tests, review notes, sandbox verification checklist | **USD 1,800** | 10 business days |
| **3. Migration Batch** | Up to 15 scripts, incl. Map/Reduce redesign for yield-based scripts | Everything in Fix Pack plus deploy runbook and handover call | **USD 4,500** | 4 weeks |

Larger accounts: priced per batch of 15 after the audit, not on a vague hourly estimate.

**Pilot pricing:** the first three audits are **USD 250** instead of 450, in exchange for a short written testimonial and permission to describe the findings anonymously. Three slots, then the standard price applies.

**Payment:** audit invoiced on delivery. Fix Pack and Batch: 40% to start, 60% on sandbox sign-off.

---

## What I need from you

| Required | Why |
|---|---|
| Script list CSV | Scope and counting |
| The script files (or just the flagged ones) | Real code beats a filename list |
| List of workflows / integrations touching those scripts | The biggest cause of "it worked in test" failures |
| A sandbox for Tier 2 and 3 | The only place end-to-end behaviour can be proven |

For Tier 1 alone, the first two rows are enough.

---

## Honest limits

- **I do not touch production.** Ever. Not for audit, not for fixes.
- **Unit tests prove logic, not NetSuite behaviour.** Governance limits, custom invoice statuses, and workflow side effects are only proven in your sandbox, and the report says exactly which ones are still unproven.
- **Automated conversion is not the product.** Oracle's mapping already does the mechanical part for free. You are paying for the review and the tests.
- **Nothing is claimed as "migrated" or "tested end-to-end" until it runs in a sandbox.** If it has not run there, the report marks it as unverified. That distinction is in the document, not in a footnote.

---

## Work sample

Everything below is public and runnable without a NetSuite account:

- **Repo:** [github.com/AdiYohanes/netsuite-suitescript-sample](https://github.com/AdiYohanes/netsuite-suitescript-sample) — SuiteScript 2.1 code with 11 passing unit tests on Oracle's official stubs, CI green.
- **Case study:** [7 findings automated mapping misses](https://github.com/AdiYohanes/netsuite-suitescript-sample/blob/main/docs/case-study-ss1-to-2.1.md) — a real 1.0 scheduled script, its 2.1 conversion, and the decisions taken in between.
- **Independent audits:** [three public 1.0 scripts](https://github.com/AdiYohanes/netsuite-suitescript-sample/blob/main/docs/audits/README.md), reviewed the way a migration ticket arrives: what breaks, what needs a decision, what needs a sandbox.

The sample code is written for demonstration, not taken from any client account, and it is labelled that way in the repo.

---

## Contact

Adi Yohanes — NetSuite / SuiteScript, based in Indonesia (UTC+7), working with partners in AU, US, and EU time zones.

Send the CSV export and I will confirm scope within one business day.
