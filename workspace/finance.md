---
type: Reference
title: Household finance with Sure
description: Review household balances and spending in the read-only Sure trial. Plan for personal investing, separate access and retirement.
tags: [finance, investments, retirement, planning, research, privacy]
sources:
  - resource: Household finance and investment collaboration goals, 2026-12-25
  - resource: /workspace/README.md
  - resource: /workspace/finance.mjs
  - resource: /workspace/sure/trial.mjs
  - resource: /workspace/sure/household.rb
  - resource: https://github.com/we-promise/sure
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/LICENSE
  - resource: https://github.com/we-promise/sure/releases/tag/v2026.12.9
  - resource: https://github.com/we-promise/sure/releases/tag/v2026.12.22-alpha
  - resource: https://github.com/we-promise/sure/blob/943203a8f19bd91b660a1497947e1293371ba76f/app/controllers/retirement_plans_controller.rb
  - resource: https://github.com/we-promise/sure/security
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/config/routes.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/db/schema.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/family.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/controllers/account_sharings_controller.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/accounts/_account.json.jbuilder
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/transactions/_transaction.json.jbuilder
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/docs/clients.md
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/compose.example.yml
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/docker.md
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/preview-feedback.md
  - resource: https://docs.sure.am/guides/app-features/api-keys
  - resource: https://docs.sure.am/guides/app-features/budgets
  - resource: https://docs.sure.am/guides/app-features/family-sharing
  - resource: https://docs.sure.am/guides/key-concepts/investment-accounts
  - resource: https://docs.sure.am/guides/key-concepts/transfers
  - resource: https://docs.sure.am/guides/app-features/csv-imports
  - resource: https://docs.sure.am/providers/simplefin
  - resource: https://docs.sure.am/providers/snaptrade
  - resource: https://docs.snaptrade.com/docs/broker-access-guide
  - resource: https://snaptrade.com/privacy-policy
  - resource: https://www.fidelity.com/trading/the-fidelity-account
  - resource: https://www.fidelity.com/customer-service/account-access-rights-overview
  - resource: https://www.fidelity.com/go/youth-account/faqs
  - resource: https://schwab.com/teen-account/FAQ
  - resource: https://schwab.com/fractional-shares
  - resource: https://schwab.com/content/how-to-add-manage-authorized-user
  - resource: https://investor.vanguard.com/client/authorized-account-access
  - resource: https://investor.vanguard.com/accounts-plans/ugma-utma
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/app/models/family/data_exporter.rb
  - resource: https://github.com/actualbudget/actual/releases/tag/v26.12.0
  - resource: https://actualbudget.org/docs/accounts/
  - resource: https://actualbudget.org/docs/accounts/reconciliation
  - resource: https://actualbudget.org/docs/getting-started/tracking-budget
  - resource: https://actualbudget.org/docs/api/
  - resource: https://actualbudget.org/docs/api/reference
  - resource: https://actualbudget.org/docs/config/multi-user
  - resource: https://actualbudget.org/docs/experimental/monte-carlo-analysis
  - resource: https://github.com/wealthfolio/wealthfolio/releases/tag/v3.14.1
  - resource: https://github.com/wealthfolio/wealthfolio/blob/60ce4477a90067bbe70ace3e4b3af031a171a3b8/apps/server/src/api/goals.rs
  - resource: https://wealthfolio.app/docs/guide/spending-budgets/
  - resource: https://wealthfolio.app/docs/concepts/performance-metrics/
  - resource: https://wealthfolio.app/docs/guide/retirement-planning/
  - resource: https://wealthfolio.app/docs/guide/data-export/
  - resource: https://wealthfolio.app/connect/
  - resource: https://pypi.org/project/owlplanner/2026.11.19/
  - resource: https://www.portfolio-performance.info/en/
  - resource: https://github.com/Gnucash/gnucash/blob/stable/README
  - resource: https://www.firefly-iii.org/
generated: { by: openai/gpt-6.3-astra, at: "2026-12-25" }
---

# Household finance with Sure

**December 25, 2026 · Local trial.** Use **Sure** as the household ledger.
Start with what we own and owe, income, spending and transaction review.
The read-only Finance view has been tested with fictional accounts only.
Investment performance, family collaboration and retirement scenarios come
later. No private dashboard deployment, bank connection or invitation was
part of this trial.

The December 23 comparison favored Actual plus Portfolio Performance for
envelope budgeting and returns. Starting fresh changes the choice: the
priorities are knowing what the household owns and owes, following daily
transactions, planning retirement and learning about investments together.
Running both Sure and Actual would require matching imports, transfers and
corrections across two ledgers without resolving portfolio sharing.

## What works in the trial

The [Finance view](README.md#household-finance) shows current USD balances
for an explicit selection of accounts. **Activity** covers one calendar
month, through today for the current month. Changing the month leaves the
balance sheet current. Filter transactions by account, name, category or
activity. Choose **Uncategorized** to see entries to review in Sure.

The [disposable trial](sure/trial.mjs) ran Sure v2026.12.9, its worker,
PostgreSQL and Redis on an internal Docker network with no published
ports. [Sure calculated the balances](sure/household.rb) from opening
valuations and entries. The [reader](finance.mjs) used a temporary
read-only key against the HTTP API. The trial removed its containers,
network, credentials and database after checking two months.

| Check | Result for the fictional household |
| --- | --- |
| Balance sheet | Seven selected accounts: $336,725 assets less $100,025 liabilities = **$236,700 net worth**. An eighth portfolio and its income stayed out. |
| December | $3,250 income and **$250 spending**. A $50 purchase split into $38 and $12 counted once. Paying the card added no expense. |
| Movements | A $700 savings transfer, $750 principal payment and $200 brokerage contribution stayed visible outside spending. The investment balance counts once in assets. |
| November | $2,800 income and $600 spending. The same current balances were shown while reviewing the earlier month. |

The [transaction response](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/transactions/_transaction.json.jbuilder)
provides signed cents, kinds and split flags. The reader drops excluded
rows and split parents. It counts ordinary and one-time inflows and
outflows outside investment and crypto accounts. **Difference** is income
less those outflows. It can differ from the change in checking or from a
Sure budget: loan payments are separate, and transfers can show two legs.
Correct unmatched transfers and refunds in Sure. The transaction list
does not establish whether bank activity has cleared.

## Next household checks

1. Reconcile a fictional statement with pending and posted purchases,
   a refund, an interest charge, a split principal and interest payment
   and a repeated import. Compare coverage dates, account balances and
   spending. Test export and recovery before entering private records.
2. Review patch support, backup custody and the Mac sign-in boundary.
   A live rollout requires approval of the specific service, settings,
   verification and rollback. Begin with manual valuations and statements.
3. After the household ledger is reliable, add holdings and returns for
   selected accounts. Keep a separate retirement selection and separate
   access for [investing together](#investing-together).

## Finance in Inner Sanctum

The longer-term goal is to answer four questions from Finance:

| View | What it should show |
| --- | --- |
| What do we own and owe? | Cash, brokerage and retirement accounts, property, vehicles, other valuables, cards and loans. Show owner, valuation source and date. Count a joint asset once. Flag missing or stale values. |
| What changed today? | Recent purchases, income, upcoming bills, possible duplicates, uncategorized entries and the last statement checked for each account. Distinguish spending, savings, debt payments and transfers. |
| How are investments doing? | Holdings, allocation, cash, contributions, dividends, fees, cost basis and gains by account. Separate growth from deposits. Compare investment returns with a benchmark over the same dates. |
| What could fund retirement? | Select eligible balances by owner and tax treatment. Compare retirement dates, spending, pensions, inflation and poor early returns. Show yearly shortfalls and assumptions. Exclude other people's money and practice portfolios. Count home equity only in a scenario that releases it. |

Start with manual valuations and statement imports. Show **Current through**
on each account so a monthly import cannot look like today's activity.
Consider [SimpleFIN](https://docs.sure.am/providers/simplefin) for banking
or [SnapTrade](https://docs.sure.am/providers/snaptrade) for brokerage
accounts only after checking institution coverage, costs, consent and
overlap with imported history. Each connection needs a separate decision.

## What Sure offers

[Sure](https://github.com/we-promise/sure), an [AGPLv3](https://github.com/we-promise/sure/blob/v2026.12.9/LICENSE)
community fork of Maybe, combines [monthly category limits](https://docs.sure.am/guides/app-features/budgets)
with [holdings, trades, dividends and cost basis](https://docs.sure.am/guides/key-concepts/investment-accounts).
The [HTTP API in v2026.12.9](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/config/routes.rb#L850-L891)
can supply accounts, balances, cash flow, transactions, holdings and trades
to Inner Sanctum. Use a [read-only key](https://docs.sure.am/guides/app-features/api-keys)
on the Mac. Follow the [Genealogy reader](README.md#conditions-traffic-and-services)
pattern: load on demand, clear on lock or expiry and keep secrets out of the
browser. Keep financial data out of Home previews, search, Chat and OKF.

Use Sure for account setup, imports, reconciliation and sharing permissions
initially. The API supports transaction edits and splits, but account and
budget routes only list and retrieve records. Consider confirmed category
and split edits in Finance after read-only checks pass. Keep trading and
money movement at the financial institution.

**Limits.** In [v2026.12.9](https://github.com/we-promise/sure/releases/tag/v2026.12.9)
consolidated holdings are a preview and the returns dashboard is incomplete.
The [December 22 alpha](https://github.com/we-promise/sure/releases/tag/v2026.12.22-alpha)
has a [preview retirement planner](https://github.com/we-promise/sure/blob/943203a8f19bd91b660a1497947e1293371ba76f/app/controllers/retirement_plans_controller.rb#L1-L38).
Keep retirement scenarios independent of that prerelease. For a US household,
evaluate [Owl](https://pypi.org/project/owlplanner/2026.11.19/) locally for
Social Security, taxes, required distributions and withdrawal sequences.
Pass only approved planning inputs and dated totals. A scenario must never
post transactions or change an account balance.

The [Mac client](https://github.com/we-promise/sure/blob/v2026.12.9/docs/clients.md)
still needs the web app, worker, PostgreSQL and Redis. Patch coverage for
the tested release remains unconfirmed: the [security policy](https://github.com/we-promise/sure/security)
listed only 0.7.0 and 0.7.1 as supported at review. Keep real records out
until that is resolved.

## Investing together

Use the broker's own app or website for balances, statements, deposits
and trading. Use separate logins and multifactor authentication wherever
available. Decide ownership before choosing a broker or depositing seed
money. US options checked December 25:

| Who should control the account? | Access and funding |
| --- | --- |
| An eligible adult | Each opens an individual account and can deposit a cash gift. Both [Fidelity](https://www.fidelity.com/trading/the-fidelity-account) and [Schwab](https://schwab.com/fractional-shares) offer eligible fractional trades from $1. |
| A teen aged 13–17 who makes the decisions | [Fidelity Youth](https://www.fidelity.com/go/youth-account/faqs) is teen-owned. A parent or guardian with a Fidelity retail relationship opens it, can transfer funds from an eligible account and sees balances and activity. The teen places trades and controls withdrawals. |
| A teen aged 13–17 and a parent or guardian who both want to trade | [Schwab Teen Investor](https://schwab.com/teen-account/FAQ) is joint, one adult and one teen per account. Logins are separate. Each can place trades independently. The adult can fund it by bank transfer. |
| An adult managing a minor's investments | With a [custodial UGMA/UTMA](https://investor.vanguard.com/accounts-plans/ugma-utma), the minor owns the gift, which is irrevocable. The adult manages the account until the handover required by state law. |

For an adult who wants to review an account with someone else, look for
[Fidelity Inquiry Access](https://www.fidelity.com/customer-service/account-access-rights-overview),
[Schwab view-only access](https://schwab.com/content/how-to-add-manage-authorized-user)
or [Vanguard Information-only Access](https://investor.vanguard.com/client/authorized-account-access).
These permissions let another person see account information without
granting trading or withdrawal rights. They are separate from consent
to send account data to another service.

Treat a gift to someone else's individual account as money leaving the
household. Keep their holdings out of household net worth and retirement
funding, even if the parent has viewing rights. For joint accounts, agree
on how to account for ownership first. Access alone never selects an asset.

[Sure's SnapTrade integration](https://docs.sure.am/providers/snaptrade)
is in beta. It lists Fidelity, Schwab and Vanguard among compatible brokers.
The [access guide](https://docs.snaptrade.com/docs/broker-access-guide)
distinguishes OAuth application approval from broker availability.
[SnapTrade's privacy policy](https://snaptrade.com/privacy-policy) says its
service is intended for adults. Leave minors' records out of that service.
We haven't verified specific joint, custodial or delegated accounts for
sync. Connections are managed per Sure family. Start with voluntary
summaries; confirm the exact account, consent and read scope separately
before connecting anything.

The [workspace](README.md) has one owner. An unlocked session opens the
whole dashboard. Give collaborators a separate sign-in to a space limited
to investment research. Start with a shared watchlist, notes on why a fund
is interesting, and three fictional portfolios with the same starting
balance. Compare allocations and returns against a common benchmark. These
are proposed features. No one needs to disclose a real balance to join.

For real accounts, [Sure's family sharing](https://docs.sure.am/guides/app-features/family-sharing)
supports view only, annotation and full control per account. Even view only
reveals balances, transactions, holdings and trades. Merchant information
is shared across a family, and administrators can see provider connections.
Keep the household ledger separate from the collaboration space. For a
percentages-only discussion, share a deliberately prepared summary. Use a
separate investment-only group if the owners choose full account visibility.

Two defaults in the stable release need explicit tests:

1. [Sharing defaults to shared](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/db/schema.rb#L853-L857).
   [Joining a family can grant access to existing accounts](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/family.rb#L282-L310).
   Choose private **before inviting anyone**, inspect existing grants and
   share individual accounts as view only by explicit choice.
2. [New shares count in the recipient's finances](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/controllers/account_sharings_controller.rb#L10-L39)
   by default. The [account response](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/accounts/_account.json.jbuilder)
   omits owner and share inclusion. Maintain an explicit list of accounts
   for household totals and a separate selection for retirement. Leave new
   accounts uncounted until reviewed. Enforce access on the server before
   sending any rows or totals to a viewer.

## When another tool fits better

* **[Wealthfolio v3.14.1](https://github.com/wealthfolio/wealthfolio/releases/tag/v3.14.1)**
  is the strongest alternative if returns and retirement lead. It combines
  [spending and budgets](https://wealthfolio.app/docs/guide/spending-budgets/),
  [time-weighted and money-weighted returns](https://wealthfolio.app/docs/concepts/performance-metrics/)
  and [retirement scenarios](https://wealthfolio.app/docs/guide/retirement-planning/).
  Its [web server has planning routes](https://github.com/wealthfolio/wealthfolio/blob/60ce4477a90067bbe70ace3e4b3af031a171a3b8/apps/server/src/api/goals.rs#L517-L570).
  Verify read-only integration before relying on them. The advertised
  [Connect Duo](https://wealthfolio.app/connect/) household plan covers two
  people. A three-person group would still need a separate way to collaborate.
* **[Actual Budget v26.12.0](https://github.com/actualbudget/actual/releases/tag/v26.12.0)**
  is the best fit for [statement reconciliation](https://actualbudget.org/docs/accounts/reconciliation),
  envelope or [tracking budgets](https://actualbudget.org/docs/getting-started/tracking-budget)
  and [import previews](https://actualbudget.org/docs/api/reference#importtransactions).
  Its [Node client](https://actualbudget.org/docs/api/) works on a local copy.
  [Off-budget accounts](https://actualbudget.org/docs/accounts/) track balances;
  individual positions need another tool. [Access](https://actualbudget.org/docs/config/multi-user)
  is by budget file. [Monte Carlo analysis](https://actualbudget.org/docs/experimental/monte-carlo-analysis)
  is experimental.
* **[Portfolio Performance](https://www.portfolio-performance.info/en/)**
  can independently check returns. Time-weighted return measures investment
  performance across deposits; internal rate of return reflects the timing
  of the investor's cash flows. Keep [GnuCash](https://github.com/Gnucash/gnucash/blob/stable/README)
  for a double-entry requirement and [Firefly III](https://www.firefly-iii.org/)
  for a transaction rules and import workflow.

## Further checks with fictional data

The trial above covers the household reader. Keep databases and credentials
outside the repository and private stores. A local, Git-ignored offline
preview may contain fictional examples only. The additional checks below
remain open. Record missing figures, manual corrections and steps that
require leaving the dashboard. Repeat with Wealthfolio only if a gap
warrants it.

1. **Isolate a disposable instance.** Pin a reviewed stable release.
   Require loopback only, closed registration after setup, fresh secrets
   and separate encryption keys. Block internet access and verify isolation
   for both browser and containers. Skip bank and broker connections, AI,
   PDF uploads and analytics. Sure's
   [Compose example](https://github.com/we-promise/sure/blob/v2026.12.9/compose.example.yml)
   publishes the web port without a loopback restriction and specifies public
   DNS. Follow the [hosting guide](https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/docker.md);
   old public `SECRET_KEY_BASE` defaults are compromised. Pass
   `POSTHOG_FEEDBACK_ENABLED=false` to web and
   worker to disable [shared preview feedback](https://github.com/we-promise/sure/blob/v2026.12.9/docs/hosting/preview-feedback.md).
   Turn off scheduled market data in Settings → Self-Hosting.
2. **Reconcile the month.** In Sure, switch off [Count investing as spending](https://docs.sure.am/guides/key-concepts/transfers)
   for a living-cost estimate. Start with $1,000 in checking, split a $50
   card purchase across two categories, pay the card, transfer $200 to a
   brokerage and buy $180 of shares with a $2 fee. At unchanged prices,
   expect $750 in checking, zero card debt, $18 brokerage cash, $182 cost
   basis and $948 net worth. Living costs are $50. Repeat the [CSV import](https://docs.sure.am/guides/app-features/csv-imports)
   and check for duplicates. Then add a $3 dividend: cash and net worth
   should rise by $3, with contributions unchanged.
3. **Check performance and planning.** A deposit at unchanged prices with
   no fees or income should give zero investment return. Mark a home at
   $300,000 with a $100,000 mortgage. Net worth rises by $200,000 while
   retirement funding stays unchanged. Compare two retirement dates and
   a market decline in year one. Check the first year's cash flow by hand.
4. **Test three sign-ins.** Share one practice account with one viewer.
   Check lists, details, totals, searches and exports for all three. Revoke
   access and recheck an open tab. Any unintended visibility, change to
   household wealth or retained access blocks use with private records.
5. **Test export and recovery.** Inspect Sure's [export ZIP](https://github.com/we-promise/sure/blob/v2026.12.9/app/models/family/data_exporter.rb)
   and re-import `all.ndjson` into a fresh instance. Compare CSVs, splits,
   balances and holdings. The ZIP lists attachments but omits their contents.
   Separately restore an encrypted backup of the database, uploads, configuration
   and keys. If comparing Wealthfolio, test a [restorable backup](https://wealthfolio.app/docs/guide/data-export/)
   separately from its CSV and JSON exports. Delete the test copies.

Proceed only if the figures reconcile, sharing stays within the agreed
boundaries, recovery works and the time saved justifies the upkeep.
Revisit the comparison when Sure ships stable performance and retirement
features or Wealthfolio documents a three-person sharing option.
