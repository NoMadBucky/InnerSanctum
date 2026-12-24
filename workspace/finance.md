---
type: Reference
title: Choosing financial apps
description: Compare Sure, Actual Budget, Portfolio Performance, GnuCash and Firefly III for a private monthly review.
tags: [finance, planning, research, privacy]
sources:
  - resource: https://github.com/we-promise/sure
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/LICENSE
  - resource: https://github.com/we-promise/sure/releases/tag/v2026.12.9
  - resource: https://github.com/we-promise/sure/releases/tag/v2026.12.22-alpha
  - resource: https://github.com/we-promise/sure/security
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/docs/clients.md
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/compose.example.yml
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/docker.md
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/preview-feedback.md
  - resource: https://docs.sure.am/guides/app-features/budgets
  - resource: https://docs.sure.am/guides/key-concepts/investment-accounts
  - resource: https://docs.sure.am/guides/app-features/csv-imports
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/app/models/family/data_exporter.rb
  - resource: https://actualbudget.org/
  - resource: https://www.portfolio-performance.info/en/
  - resource: https://github.com/Gnucash/gnucash/blob/stable/README
  - resource: https://www.firefly-iii.org/
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Choosing financial apps

**Finance Plan · December 23, 2026 · Research only.** Keep
[Actual Budget](https://actualbudget.org/) for local-first envelope budgeting
and [Portfolio Performance](https://www.portfolio-performance.info/en/)
for time-weighted returns and internal rate of return. Shortlist
[Sure](https://github.com/we-promise/sure) if one monthly review of spending,
net worth and individual investments would save work. Actual already reports
cash flow and net worth; the added value to test is seeing trades and cost
basis alongside the household budget.

Consider [GnuCash](https://github.com/Gnucash/gnucash/blob/stable/README)
if the priority is a local double-entry ledger, or
[Firefly III](https://www.firefly-iii.org/) for transaction rules, a separate
data importer and a REST API.

## What Sure offers

Sure is an [AGPLv3](https://github.com/we-promise/sure/blob/v2026.12.9/LICENSE)
community fork of Maybe. It combines [monthly category limits](https://docs.sure.am/guides/app-features/budgets)
with [investment tracking](https://docs.sure.am/guides/key-concepts/investment-accounts).
The latest stable release reviewed, [v2026.12.9](https://github.com/we-promise/sure/releases/tag/v2026.12.9),
labels the consolidated holdings table a preview. The full returns dashboard
is unfinished in that release. [v2026.12.22-alpha](https://github.com/we-promise/sure/releases/tag/v2026.12.22-alpha)
is a prerelease. The [Mac client](https://github.com/we-promise/sure/blob/v2026.12.9/docs/clients.md)
needs a server. Self-hosting means maintaining the web app, worker, PostgreSQL and Redis.

The [security page](https://github.com/we-promise/sure/security) listed no
published advisories and named only 0.7.0 and 0.7.1 as supported. Confirm
patch coverage before a trial. The [hosting guide](https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/docker.md)
treats installations using old public `SECRET_KEY_BASE` defaults as compromised.

## Local comparison if separately approved

Use only invented data, outside the repository and private stores. Time the
same monthly review in Sure and in Actual plus Portfolio Performance.

1. **Isolate a disposable instance.** Pin a reviewed stable release. The
   [Compose example](https://github.com/we-promise/sure/blob/v2026.12.9/compose.example.yml)
   publishes the web port without a loopback restriction and specifies public
   DNS. Require loopback only, closed registration after setup, fresh secrets
   and separate encryption keys. Block internet access and verify isolation
   for both browser and containers. Skip bank and broker connections, AI, PDF
   uploads and analytics. Pass `POSTHOG_FEEDBACK_ENABLED=false` to web and
   worker to disable [shared preview feedback](https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/preview-feedback.md).
   Turn off scheduled market data in Settings → Self-Hosting.
2. **Reconcile the month.** Sure's [CSV importer](https://docs.sure.am/guides/app-features/csv-imports)
   accepts Actual transaction history and separate trade files. Check for
   duplicates and verify envelope carryover independently. Start with $1,000
   in checking, split a $50 purchase across two categories, transfer $200 to
   a brokerage and buy $180 of shares with a $2 fee. At unchanged prices,
   expect $750 in checking, $18 brokerage cash, $182 cost basis and $948 net
   worth. The transfer should add no spending.
3. **Test export and recovery.** Inspect the [export ZIP](https://github.com/we-promise/sure/blob/v2026.12.9/app/models/family/data_exporter.rb)
   and re-import `all.ndjson` into a fresh instance. Compare CSVs, splits,
   balances and holdings. The ZIP lists attachments but omits their contents.
   Separately restore an encrypted backup of the database, uploads, configuration
   and keys. Delete the test copies.

Favor Sure only if the figures reconcile, the data stays local and the time
saved outweighs server upkeep. Retain each specialist app until Sure can
reproduce its required budget or return calculations.
