---
type: Reference
title: Household finance with Sure
description: Prepare a manual CSV import, review balances and daily spending, check statements and compare retirement dates. Includes fictional tests of Sure and recovery.
tags: [finance, investments, retirement, planning, research, privacy]
sources:
  - resource: Household finance and investment collaboration goals, 2026-12-25
  - resource: /workspace/README.md
  - resource: /workspace/finance.mjs
  - resource: /workspace/public/finance.js
  - resource: /workspace/public/finance-review.js
  - resource: /workspace/public/finance-plan.js
  - resource: /workspace/sure/trial.mjs
  - resource: /workspace/sure/household.rb
  - resource: /workspace/sure/statements.mjs
  - resource: /workspace/sure/recovery.rb
  - resource: /workspace/sure/README.md
  - resource: /workspace/sure/manage.mjs
  - resource: /workspace/sure/rehearse.mjs
  - resource: https://github.com/we-promise/sure
  - resource: https://github.com/we-promise/sure/blob/v2026.12.9/LICENSE
  - resource: https://github.com/we-promise/sure/releases/tag/v2026.12.9
  - resource: https://github.com/we-promise/sure/releases/tag/v2026.12.22-alpha
  - resource: https://github.com/we-promise/sure/blob/943203a8f19bd91b660a1497947e1293371ba76f/app/controllers/retirement_plans_controller.rb
  - resource: https://github.com/we-promise/sure/security
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/SECURITY.md
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/config/routes.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/db/schema.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/family.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/controllers/account_sharings_controller.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/accounts/_account.json.jbuilder
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/transactions/_transaction.json.jbuilder
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/balances/_balance.json.jbuilder
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/balance/sync_cache.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/balance/base_calculator.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/balance/forward_calculator.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/controllers/api/v1/balances_controller.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/controllers/api/v1/budget_categories_controller.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/entry.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/recurring_transaction.rb
  - resource: https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/services/api_rate_limiter.rb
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
  - resource: https://beta-bridge.simplefin.org/
  - resource: https://beta-bridge.simplefin.org/search-institutions
  - resource: https://beta-bridge.simplefin.org/info/security
  - resource: https://beta-bridge.simplefin.org/info/privacy
  - resource: https://beta-bridge.simplefin.org/info/developers
  - resource: https://docs.sure.am/providers/transaction-history
  - resource: https://docs.sure.am/providers/snaptrade
  - resource: https://docs.snaptrade.com/docs/broker-access-guide
  - resource: https://www.fidelity.com/trading/the-fidelity-account
  - resource: https://www.fidelity.com/learning-center/smart-money/how-to-open-a-brokerage-account
  - resource: https://www.fidelity.com/investing/brokerage-account
  - resource: https://www.fidelity.com/trading/fractional-shares
  - resource: https://www.fidelity.com/trading/recurring-investments
  - resource: https://www.fidelity.com/trading/commissions-margin-rates
  - resource: https://www.fidelity.com/customer-service/need-help-logging-in
  - resource: https://www.fidelity.com/security/how-two-factor-authentication-works
  - resource: https://www.fidelity.com/customer-service/how-to-add-trusted-contact
  - resource: https://www.fidelity.com/customer-service/electronic-funds-transfer
  - resource: https://www.fidelity.com/spend-save/faqs-move-money
  - resource: https://www.fidelity.com/trading/faqs-about-account
  - resource: https://www.fidelity.com/customer-service/account-access-rights-overview
  - resource: https://www.schwab.com/brokerage
  - resource: https://www.schwab.com/fractional-shares
  - resource: https://www.schwab.com/content/how-to-automatically-invest-mutual-funds
  - resource: https://www.schwab.com/trading/thinkorswim/paper-trading
  - resource: https://www.schwab.com/investing-starter-kit
  - resource: https://schwab.com/content/how-to-add-manage-authorized-user
  - resource: https://investor.vanguard.com/accounts-plans/brokerage-accounts
  - resource: https://investor.vanguard.com/investor-resources-education/etfs/etf-vs-mutual-fund
  - resource: https://investor.vanguard.com/content/dam/retail/us/en/pdfs/dollar-based-trading-and-recurring-transactions-terms.pdf
  - resource: https://investor.vanguard.com/client-benefits/investment-fees
  - resource: https://investor.vanguard.com/client/authorized-account-access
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

**December 25, 2026 · Manual setup.** Sure is installed on the Mac with
an empty household. Bank sync is off. The first encrypted backup passed a
restore in separate local storage. The approved dashboard audience includes
localhost and private Tailscale HTTPS, including remembered browsers.
The initial connection has no account selection or API key. Both dashboards
can show the setup steps and retirement planner. **Open Sure** opens the
full editor in a new tab. On Tailscale the [private gateway](sure/README.md#private-editor-over-tailscale)
checks the owner's network identity before Sure checks its own login.
Sign out of Sure separately. Keep real records out pending the
[security and recovery checks](#next-household-checks).

Start with [one statement](#before-the-first-household-statement) and
[manual entry or a CSV](#prepare-a-manual-import).
The [Finance view](README.md#household-finance) shows what we own and owe,
what we spent and which entries to review. You can [check a statement](#check-a-statement)
or [compare retirement dates](#compare-retirement-dates) in the open tab.
The [Mac operator guide](sure/README.md) covers the persistent service,
account selection and recovery. The [offline preview](README.md#try-finance-offline)
works without a connection. Brokerage setup, investment performance and
family collaboration are on hold.

The December 23 comparison favored Actual plus Portfolio Performance for
envelope budgeting and returns. Starting fresh changes the choice: the
priorities are knowing what the household owns and owes, following daily
transactions, planning retirement and learning about investments together.
Running both Sure and Actual would require matching imports, transfers and
corrections across two ledgers without resolving portfolio sharing.

## Review the household

Start in **Summary**. The top figures answer two different questions:
what we own and owe **now**, and what came in and went out **over the
selected dates**. Choose a day, the past week or **Needs review** to
open just those transactions. The section bar stays in reach as you
scroll. Use **Summary** to get back to the period selector. After you
choose an amount or account to inspect its transactions, Back returns to
the section you came from, even if you scrolled there. Only section names
appear in the address. The [dashboard guide](README.md#household-finance)
lists the direct links.

1. **Accounts.** Start with the selected USD balances. List each joint
   account once. Value the house and vehicle separately from any loans.
   Card and loan balances show what is owed; an overpayment is negative.
   The owner, source and **Through** date come from the Mac's account list.
   **Read** tells when the dashboard asked Sure. An earlier or missing
   verification date remains visible even after a fresh read. If names
   repeat, the numbers beside them refer to positions in the account list.
   Open **Net worth change** to compare the same accounts over the selected
   dates. The heading at the top of Finance always shows current balances.
2. **Activity.** Choose a month, optionally including the month before it.
   The current month runs through today. The two-month view gives combined
   figures and separate monthly amounts. The balance sheet stays current.
   In **Compare spending**, the first 25 days of December are compared
   with November 1–25 in the sample. The shorter span determines how many
   days count, including in February. Select an amount to see the entries
   for that category and date range. **Spending by category** shows the
   first eight categories; expand the list to see the rest.
   [Check a monthly spending limit](#check-a-monthly-spending-limit)
   for the whole household or a single category. Check coverage before
   interpreting a change: an incomplete import can make spending look lower.
   Open **Balance changes** to see the opening, change and closing for bank
   accounts, card debt and loan debt. A positive debt change means more is
   owed. A missing opening, adjustment, excluded entry or unexplained change
   in one account prevents a subtotal for its group. Under **What changed
   in bank accounts**, select a line to see the bank side of the payments.
3. **Transactions.** Below net worth, choose the last day of the period
   or its final seven days to see the entries behind those figures.
   The seven-day option appears when all seven dates are loaded. In the
   list, **Today** or **Latest** opens the most recent day with activity.
   Narrow the list by day, account, activity or text. Quick filters
   respect the account and search text. Select one again to turn it off.
   Choose a month label, account or spending category to see its entries.
   **Net spending** includes tagged refunds. Filtered income and spending
   cover all matches, including later pages. The totals above the list stay
   unchanged.
4. **Needs review.** Inspect uncategorized entries, possible transfers,
   untagged debt credits, posting differences and possible repeats.
   Repeats share an account, date, signed amount and normalized name.
   Keep legitimate identical purchases. Correct the source in Sure and
   refresh. The dashboard never deletes, categorizes or clears an entry.
5. **Next 30 days.** In the current month, the optional list under
   Accounts shows [future-dated entries](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/entry.rb#L564-L570)
   from tomorrow through day 30. Charges are negative and deposits are
   positive. Split entries may appear in parts. Check due dates and
   automatic payments with the provider. An empty list means only that
   Sure has no visible entries dated in that range. The list stays separate
   from spending, balances and statement checks.

**Spending** counts purchases, interest and one-time costs, less credits
explicitly tagged `IS:refund` in Sure. Give the credit the original expense
category. A refund can make that category negative. Untagged ordinary
credits count as income. A suggested transfer still affects income or
spending until its kind changes in Sure. Confirm transfers, pair the two
sides of card payments and split mortgage payments into principal and
interest. Confirmed transfers, card payments, loan principal, investment
contributions and investment activity stay outside spending. **Difference**
is income less net spending. Paying down debt also uses cash, so this figure
alone cannot tell you how much cash is available.

**Where did the cash go?** In the December example, income exceeded
spending by $2,691.75. Bank accounts rose by $1,805.60. The $750 principal
payment and $200 retirement contribution used cash. Card debt rose $63.85,
so that portion of spending has yet to come out of the bank.

| December bank entries | Effect on bank balances |
| --- | ---: |
| Pay and savings interest | +$3,252.35 |
| Expenses paid directly from the bank, including mortgage interest | −$446.75 |
| Card payment | −$50.00 |
| Mortgage principal | −$750.00 |
| Retirement contribution | −$200.00 |
| Transfer from checking to savings | $0.00 |
| **Change in bank balances** | **+$1,805.60** |

**Why did net worth change?** The December balance sheet went from
$233,900.00 to $236,391.75. Its **$2,491.75 increase** includes the
$1,805.60 bank increase, $200 added to retirement savings, $750 less
mortgage debt, $63.85 more card debt and a $200 drop in the car estimate.
That last change reduced net worth without affecting spending or cash.

The optional comparison uses the same selected accounts at both dates.
For banks, cards and loans, it uses the same checks as a statement. For
other balances it requests the [last closing value](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/controllers/api/v1/balances_controller.rb#L10-L20)
before the period and the last one through its end. Sure can [stop recording
daily values](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/balance/forward_calculator.rb#L141-L147)
after the last change. **Last balance** identifies an earlier value carried
forward over quiet days. **Through** separately records the owner's last
verification. Missing history or an unresolved posting check for any
account prevents a household comparison.

**Posting.** Sure's [transaction response](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/transactions/_transaction.json.jbuilder)
omits pending status. Its [balance calculations](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/balance/sync_cache.rb)
omit pending entries and split parents. The [reader](finance.mjs) checks each
bank, card and loan account's incoming and outgoing amounts separately
against [daily balances](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/views/api/v1/balances/_balance.json.jbuilder).
If Sure shows zero in one direction, entries in that direction appear as
**Outside balance** and stay out of totals. A nonzero mismatch or a missing
day with activity pauses activity totals. Check the dates beside the account
and refresh after Sure updates. These checks cannot establish bank clearing.

Sure [tracks property, vehicles and other non-cash assets and debts by valuation](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/balance/base_calculator.rb#L139-L162).
Their balances count in net worth. Ordinary income, spending or refunds on
those accounts pause activity totals because Sure supplies no corresponding
flows. Check the payment account for those entries. Loans have a separate
principal calculation and can be checked against a statement.

## Check a monthly spending limit

Under **Spending & activity**, open **Check a monthly spending limit**.
Choose **All net spending** or one of the categories with recorded activity.
Enter a limit and select **Check limit**. Select the net amount in a result
to see the purchases and refunds behind it.

In the fictional household, try **Groceries** with a $40 limit. The $38
market purchase and $15.25 grocer visit, less the $8 refund, give $45.25
in spending, **$5.25 over**. With **Include previous month** selected,
try **All net spending** and $600. November ended at the limit. December
was $39.40 below it through the 25th.

Each month uses its own recorded dates, with no rollover or projection.
Future entries and charges outside balances stay out. The difference tells
you how recorded spending compares with the limit. Check account coverage,
bank balances, pending charges and bills before deciding what to spend.
The limit stays in the open tab. Closing the section, changing periods,
refreshing, leaving Finance or locking clears it. Sure's budget stays
unchanged.

## Check a statement

In the offline preview, start with December alone. Open **Check a statement**,
choose **Daily checking**, then **Use sample statement** and **Compare**.
Try changing the closing balance from `4853.25` to `4853.26`. To test a
cycle from November 10 through December 9, first select **Include previous
month**, then load the sample.

* Choose an account and inclusive dates in the loaded period. Enter the
  balance immediately before the first date and the balance at the end of
  the last date. Use positive debt and negative credit balances.
* For an entry check, paste only dates and signed dollar amounts, separated
  by commas or tabs. For example, `2026-12-19,-3.25` is a purchase.
  Deposits, refunds and payments received are positive. Use one posted
  entry per line, up to 4,000 lines. Omit thousands separators in CSV.
* The [comparison](public/finance-review.js) recombines splits, matches each
  date and amount once per occurrence and lists unmatched entries on each
  side. It checks the statement's own arithmetic too. Equal balances alone
  cannot confirm all entries. Two different purchases on the same date for
  the same amount are indistinguishable by this method.
* A quiet period can use the last available closing balance. A missing
  opening, unexplained activity, adjustment or excluded entry prevents a
  comparison. If split details are incomplete, compare balances alone.

Statement inputs and results stay in the open tab. Switching statement
accounts, collapsing the section, changing the loaded period, refreshing,
leaving Finance or locking clears them. **Through** stays unchanged.

## Compare retirement dates

Choose **Retirement** from Home or the Orb to start without reading Sure.
Opening **Household summary** keeps the draft, results and original local
start date in the tab. If that read fails, you can keep working on the
plan. **Refresh** clears the draft.

In the offline preview, open **Compare retirement dates** and select
**Use sample plan**. Choose **Compare dates**, then expand **Year by year**
for either date. Only the numbers entered here fund the plan. A house,
emergency fund or another person's savings never enter it automatically.

Use after-tax amounts in today's dollars, including housing, debt payments
and health care in spending. Measure all dates from today, including when
benefits start. Both alternatives cover the same total number of years.
The [calculator](public/finance-plan.js) adds twelve monthly contributions
at each working year's end. From retirement onward it takes one year's
spending less available benefits at the beginning of the year. Surplus
benefits stay outside the model. A shortfall is the amount still needed
after using the remaining savings.

The balance grows annually by `(1 + return) / (1 + inflation)`, rounded to
cents. Use returns after taxes and fees, before inflation. A different
first-year return applies once at each retirement date.

**Savings targets** answer two questions: how much would cover every
retirement withdrawal, and what monthly saving from now would reach that
amount? The calculator works back from the last withdrawal, allowing a
zero balance at the end. It then finds the lowest monthly contribution in
whole cents, including the growth of existing savings. This replaces the
monthly amount entered when testing the target. It adds no safety margin.
If a 100% loss wipes out the savings needed for later years, no finite
initial amount can fund the plan under those assumptions.

**Fictional example.** The sample uses
$10,000 saved, $1,200 a month in new savings, $3,200 monthly spending,
$2,000 monthly benefits starting in 18 years and a 40-year horizon.
It assumes a 5% return, 2.5% inflation and a 20% loss in the first
retired year.

| Retire in | Projected savings at retirement | Savings needed at retirement | Monthly saving needed | Outcome at $1,200 a month |
| --- | ---: | ---: | ---: | --- |
| 2040 | $250,911.36 | $479,132.78 | $2,356.05 | First shortfall: $12,406.35 in 2048 |
| 2044 | $336,042.54 | $322,133.67 | $1,147.95 | No shortfall; $18,006.61 left at the end |

To reproduce the 2044 threshold, change monthly savings to `1147.95`
and compare. Then try `1147.94`: the final year falls short by $0.42.

These are fixed assumptions. The calculator does not determine tax bills,
benefit eligibility, required withdrawals or the probability of running
out of money. Editing a field removes old results. Closing the section,
refreshing, changing periods, leaving Finance or locking clears the inputs.

## What works in the trial

The [persistent service rehearsal](sure/rehearse.mjs) used temporary
volumes, loopback ports, credentials and a passkey dashboard. It checked
a fresh one-owner household, closed registration, an empty connection
without an API key, private routing and the pinned TLS reader. A $250
checking account showed $237.66 after a $12.34 purchase. A second account
stayed out. Selecting a nonexistent account left the previous connection
intact. The test also interrupted renewal, expired a key and checked that
each superseded key was denied. These checks used simulated Keychain
items and a virtual passkey.

The separate trial below exercises a larger fictional household and
generates the offline example.

The [disposable trial](sure/trial.mjs) ran Sure v2026.12.9, its worker,
PostgreSQL and Redis on an internal Docker network with no published
ports. [Sure calculated the balances](sure/household.rb) from opening
valuations and entries. The [reader](finance.mjs) used a temporary
read-only key against the HTTP API. The self-hosted release
[disables its API quota](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/services/api_rate_limiter.rb);
the limit and remaining request headers both returned `Infinity`.
The trial removed its containers, network, credentials and database
after checking two months.

Chromium and WebKit opened the self-contained preview at eight widths
from 320 to 1,280 pixels. Both checked the nine sample statements, account
changes, spending limits and retirement results without network requests.
A temporary localhost dashboard also read the disposable Sure household
after a virtual passkey sign-in. It checked a monthly and a cross-month
statement, a grocery limit and both retirement dates. Locking cleared the
view and revoked access. Separate tests covered remembered browsers and
removing the reader settings.

A simulated larger household exercised the reader's limits: 32 accounts,
2,000 transactions in February 2024 and 2,000 in March. All 4,000 lines
matched once across 40 pages, including repeated amounts on leap day.

| Check | Result for the fictional household |
| --- | --- |
| Balance sheet | Seven selected accounts: $336,455.60 assets less $100,063.85 liabilities = **$236,391.75 net worth**. An eighth account and its income stayed out. |
| Net worth change | $231,700.00 opening on November 1, $233,900.00 at November 30 and $236,391.75 on December 25. The $200 decrease in the car estimate affected December only. |
| December 1–25 | $3,252.35 income, $568.60 expenses less an $8 refund = **$560.60 spending**. Difference: $2,691.75. |
| Daily review | December 25: $42.10 spending and $2.35 income. December 19–25: $93.60 spending. |
| Compare spending | Net spending was **$39.40 lower** on December 1–25 than on November 1–25. November included a $600 insurance payment. |
| Monthly spending limit | A $600 limit applied separately to each month. At $40 for groceries, December was $5.25 over. |
| December balances | Bank balances rose **$1,805.60**, from $16,650 to $18,455.60. Card debt rose $63.85 and the mortgage fell $750. |
| Splits | The $50 card purchase counted once. Of a $1,000 mortgage payment, $250 interest counted as spending and $750 reduced principal. Card interest added $4.75. |
| Movements | A $700 savings transfer, $50 card payment and $200 investment contribution stayed separate from spending. |
| Posting | A $37.50 authorization stayed outside the card balance. The $42.10 posted purchase counted. |
| Next 30 days | A $72.40 phone payment, $3,250 paycheck and $600 card charge appeared separately. The day 31 entry and the unselected account stayed out. |
| Repeat import | Importing the same four-row CSV twice kept the original four transaction IDs, including two genuine $3.25 fares. Both fares appeared for review. |
| November | $2,800 income and $600 spending. The same current balances were shown while reviewing the earlier month. |
| [Statement fixtures](sure/statements.mjs) | Eight monthly balance comparisons, including one quiet month, plus a cross-month checking statement. A one-cent change to a posted line failed the comparison. |

### Recovery and export

The [persistent backup](sure/backup.mjs) streams the database, uploads,
Redis and settings into an encrypted archive. The rehearsal restarted the
original household, rejected an incorrect recovery key and restored a
second installation with both PNG receipts. It checked the new password
and certificate, rejection of the old browser session and API key, a
fresh backup and a separately approved account selection in the test.
The original and restored dashboards could be disconnected independently.
Follow the [recovery procedure](sure/README.md#recover-on-a-new-mac)
before trusting an independent copy.

The [restore rehearsal](sure/recovery.rb) recovered a PostgreSQL dump,
generated application keys, reader settings and the single sample receipt
from an encrypted temporary backup. A fresh application container used a
second database and empty upload storage. Ownership, pending status, import
history, splits, tags, transfers, the read key and receipt survived. Rebuilt
daily balances matched. The test discarded its backup and one-use key.

The [portable family export](https://github.com/we-promise/sure/blob/v2026.12.9/app/models/family/data_exporter.rb)
listed the attachment without its bytes. Re-importing `all.ndjson` into an
empty family preserved transaction splits and initially reproduced balances,
but lost account owners and pending status. After recalculation, the card
owed **$37.50 more**. Keep a complete, restorable backup even when keeping
portable exports.

## Before the first household statement

Keep test figures in a disposable household or the offline preview. After
the [security and recovery checks](#next-household-checks) and approval
for real entries, pick one closed statement cycle and an opening date
on the day before that cycle.
Use the same date for the whole household wherever possible. Keep the
inventory and statements private and outside the checkout.

| What to include | Starting value | What to check |
| --- | --- | --- |
| Checking, savings and cash | Posted balance or dated cash count | Enter each joint account once. Match both sides of transfers. |
| Cards | Posted debt, negative for a credit balance | Match payments against the bank and review pending authorizations. |
| Mortgage and other loans | Outstanding principal | Separate principal from interest and fees. Track any escrow balance separately. |
| House, vehicles and other valuables | Dated estimate of the full value owned | Record the source and keep the debt separate. Using equity here would subtract the loan twice. |
| Retirement accounts | Dated account value | Count each account once. Separately estimate what is available after tax for a scenario. |
| Other amounts owed or due to the household | Dated outstanding amount | Check who owes whom and whether it is already included in another balance. |

For each account, record a short name, owner, source and verification
date. Start with posted entries after the opening date. Check the first
and last balances and the individual amounts on each statement. Review
any differences in Sure before advancing **Through**. Never put bank
credentials, full account numbers or statement files in the dashboard
configuration.

### Prepare a manual import

On the Mac, use Finder → Go → Go to Folder and open
`~/Library/Application Support/Inner Sanctum Finance/Manual Imports.noindex/`.
**Start Here.html** works offline. The two CSV templates contain headers
only. Work on copies in the private folder, outside Git and cloud storage.
Sure does not watch the folder. The encrypted Sure backup covers the
ledger and its uploads, excluding these working files.

1. Start with one checking account. In Sure, enter its opening balance
   and date manually, or import **Accounts.csv** once for new accounts.
   Open the account menu → **Settings → Imports → New Import → Raw Data
   → Import accounts**. Under **Entity Type**, select `Account type`.
   Match `Name`, `Balance`, `Currency` and `Balance Date` by name. Use
   USD and change the date format to **YYYY-MM-DD**. Review the rows,
   assign checking and savings to **Depository** and publish once.
2. Use the bank's file if the [CSV importer](https://docs.sure.am/guides/app-features/csv-imports)
   can map it. Otherwise use **Transactions.csv**. Fill `Date`, `Amount`,
   `Name`, `Account` and optional `Category`. Use one posted entry per row,
   ISO dates (`YYYY-MM-DD`), plain decimal amounts and the exact account
   name. Leave opening balances and pending authorizations out.
3. Return to **New Import → Raw Data**. **Import transactions** appears
   once an account exists. For a single statement, choose that account
   under **Account (optional)** before uploading. Sure assigns every row
   to it and skips the `Account` column. Check the file contains only
   that account's transactions. For the template, map `Date`, `Amount`,
   `Name` and `Category`, then choose **YYYY-MM-DD**, **Signed amount**
   and **Incomes are positive**. Verify the signs and dates separately for
   bank exports. Review the category and tag assignments. Leave blank
   tags unassigned. Check the rows and final count before **Publish import**.
4. Match the closing balance and every posted line against the statement.
   Check apparent duplicates before changing anything. Make a fresh
   [verified backup](sure/README.md#back-up-and-test-recovery) before
   selecting the account for the dashboard.

In a disposable household, Sure's import screens created two private
accounts and added four entries to checking. The closing balance was
$1,178.25 from a $1,000 opening. Savings stayed at $250. A separate test
of the importer kept all four transaction IDs on a second import, including
two identical fares. Different files or changes to descriptions can affect
matching.

## Next household checks

1. Confirm [patch support](#what-sure-offers) for the pinned release.
   Agree on backup location, retention and independent recovery key custody.
   Test a separate backup copy on a clean machine.
2. Keep bank sync off. Review [remembered
   browsers](README.md#stay-signed-in-on-a-personal-browser) for both
   localhost and private Tailscale HTTPS. Confirm the account
   list, verification and [rollback](sure/README.md#renew-or-withdraw-access)
   before granting the dashboard read access.
3. Verify any future bill reminders against actual open occurrences. Sure's
   [recurring transaction model](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/models/recurring_transaction.rb#L528-L549)
   describes `next_expected_date` as a cached hint that can remain stale
   after payment. Keep it out of due-date reminders.

## Pilot a bank connection

**Deferred.** For local storage only, use manual entry or CSV. The Mac runs Sure,
stores the ledger and receipts in local Docker volumes and writes encrypted
backups locally. Keep source files and backups out of cloud-synced folders.
Choose localhost-only dashboard access to keep the displayed figures on
the Mac as well.

[SimpleFIN Bridge](https://beta-bridge.simplefin.org/) is the first option
for supported US checking, savings and credit cards. It costs $1.50 per
month or $15 per year, plus tax. [Check the institution by name](https://beta-bridge.simplefin.org/search-institutions)
before subscribing. SimpleFIN [uses MX](https://beta-bridge.simplefin.org/info/security)
to connect to institutions. Its [privacy policy](https://beta-bridge.simplefin.org/info/privacy)
says MX retains account and transaction data indefinitely and removes the
associated data within two weeks of deleting the account or connection.
Revoking an app token and deleting the connection are separate actions.

The read-only feed is designed for [daily updates](https://beta-bridge.simplefin.org/info/developers)
and cannot move money. History varies by institution.
[Import a CSV](https://docs.sure.am/guides/app-features/csv-imports) for
unsupported accounts. Before importing older rows into an account, verify
that Sure can target that account and that the dates do not overlap.

The tested household installation keeps Sure and its worker on an internal
network, with automatic sync off. A live SimpleFIN pilot needs a separately
reviewed path for Sure and its worker to reach the approved provider over
HTTPS. Keep the editor private and the Inner Sanctum reader read-only.
Confirm [release support and recovery](#next-household-checks) before
authorizing real records.

1. Authorize one checking account and check what the SimpleFIN connection
   will share. If it includes other accounts you do not want Sure to
   receive, use CSV instead. In Sure, open **Settings → Bank sync → SimpleFIN**,
   paste the one-time setup token and choose **Save and connect**. In
   **Accounts → Set Up New Accounts**, choose the checking account. Sure can
   retain raw feed data for accounts you skip. Selecting an account for
   Inner Sanctum controls dashboard visibility only.
2. Run a manual sync in Sure. Check the posted balance and each posted row
   against one statement. If the account already exists in Sure, match it
   to the existing ledger and check overlapping dates before adding more
   history. A correct current balance does not prove the history is complete.
3. Make and verify a fresh backup, then select the account for Inner
   Sanctum. **Refresh** in Finance rereads Sure; it does not refresh the
   bank feed. **Read** is the dashboard retrieval time. Update **Through**
   only after checking the record against the institution. Check in Sure
   for the last successful feed sync and any reconnection notice.
4. To stop the feed, revoke Sure’s access in SimpleFIN and confirm in Sure
   that new syncs fail. For removal from MX, delete the connection at
   SimpleFIN. Leave the ledger intact. Sure’s own **Delete connection**
   warns of data loss; make a verified backup before any removal in Sure.
   [Dashboard disconnect](sure/README.md#renew-or-withdraw-access) revokes
   the Inner Sanctum read key. A restored database can contain provider
   credentials; keep it offline from the provider and revoke the old
   access there before enabling sync on a recovered installation.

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
Keep the [bank pilot](#pilot-a-bank-connection) on hold. Brokerage sync through
[SnapTrade](https://docs.sure.am/providers/snaptrade) is a separate decision.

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

Use Sure for account setup, imports, reconciliation, budgets and sharing
permissions. Finance calculates spending from the selected transactions.
It skips the [budget category endpoint](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/app/controllers/api/v1/budget_categories_controller.rb#L40-L59):
even a GET with read scope can recalculate and save rollover amounts.
Keep money movement at the financial institution.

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
the tested release remains unconfirmed. On December 25, 2026, both the
[published security policy](https://github.com/we-promise/sure/security)
and [the copy in the tested release](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/SECURITY.md)
listed only 0.7.0 and 0.7.1 as supported. Keep real records out until that
is resolved.

## Investing together

**Deferred.** The following ownership decisions and research are saved
for later. Household Finance can be used independently.

**Decision, December 25: independent ownership.** Each adult opens an
individual brokerage account in their own name. Each controls their
login, multifactor authentication, recovery details, deposits, trades
and withdrawals. Use the broker's app or website to see balances and
statements. Access works independently of Inner Sanctum and Sure.

**Giving the seed money.** Decide how much to give each person. Once
each recipient is ready, send the gift to their bank account or write a
check payable to them. A simple “received” is enough. You do not need
their brokerage account number, screenshots or sign-in details. Record
each gift once in the household ledger. Keep the recipients' investments
outside household Sure, net worth and retirement calculations.

### Choosing a broker

US individual, self-directed taxable accounts, checked December 25, 2026.
[Fidelity](https://www.fidelity.com/trading/the-fidelity-account),
[Vanguard](https://investor.vanguard.com/accounts-plans/brokerage-accounts)
and [Schwab](https://www.schwab.com/brokerage) have no opening minimum
and charge $0 commissions for standard online US-listed stock and
exchange-traded fund (ETF) trades. Fund expenses and some transaction
fees can still apply. Check the order preview.

| Broker | What can I buy with $25? | Can I repeat it automatically? | Cost to move the entire account to another broker |
| --- | --- | --- | --- |
| Fidelity | [Eligible US stocks and ETFs](https://www.fidelity.com/trading/fractional-shares) from $1. | [Yes](https://www.fidelity.com/trading/recurring-investments), from $1 for eligible stocks and ETFs, funded from a linked bank or brokerage cash. Also supports eligible mutual funds from $10, subject to fund minimums. | [$0](https://www.fidelity.com/trading/commissions-margin-rates) |
| Vanguard | [Vanguard ETFs](https://investor.vanguard.com/investor-resources-education/etfs/etf-vs-mutual-fund) from $1. Other ETFs require a whole share. | [Vanguard ETFs from $1 and eligible Vanguard mutual funds](https://investor.vanguard.com/content/dam/retail/us/en/pdfs/dollar-based-trading-and-recurring-transactions-terms.pdf). Mutual fund minimums vary. | [May charge $100](https://investor.vanguard.com/client-benefits/investment-fees) for closure and full transfer. |
| Schwab | [More than 7,000 US-listed stocks and ETFs](https://www.schwab.com/fractional-shares) from $1. | Its standard [automatic plan](https://www.schwab.com/content/how-to-automatically-invest-mutual-funds) covers eligible mutual funds you already hold. Buy ETFs manually. | [$50](https://www.schwab.com/brokerage) |

**How to choose.** For a $25 monthly purchase, Fidelity offers the
widest choice of automatic investments of the three. Vanguard works
well for someone who plans to stick to Vanguard ETFs. Those funds can
also be bought [through other brokers](https://investor.vanguard.com/investor-resources-education/etfs/etf-vs-mutual-fund).
Schwab's [paperMoney](https://www.schwab.com/trading/thinkorswim/paper-trading)
lets people practice with simulated portfolios and compare decisions
without revealing their own balances.

**Fees on small balances.** At Vanguard, elect e-delivery for all
required documents to waive the $25 annual service fee. Schwab charges
no standard maintenance or inactivity fee. Fidelity may charge up to $5
per quarter on balances below $100 held only in the core position after
over a year without activity beyond core income and reinvestment.
The transfer fees above concern moving the portfolio to another broker.

**Optional Schwab offer.** Check the [Starter Kit terms](https://www.schwab.com/investing-starter-kit)
before applying. Eligible new US clients who enroll and deposit at least
$50 in new money within 30 days of enrollment can get a $50 bonus.
Enrollment authorizes five $10 stock purchases with the bonus unless
the owner cancels the orders in a short window. Schwab reports the
bonus on Form 1099-INT. The regular account leaves the first purchase
entirely up to the owner.

### Your Fidelity setup checklist

This checklist is for US adults eligible for a self-directed, taxable
brokerage account. Fidelity has no opening minimum, so you can complete
steps 1–4 before receiving the gift.

1. **Gather your details.** Have your legal name, birth date, home address,
   Social Security number and employment details ready for the [application](https://www.fidelity.com/learning-center/smart-money/how-to-open-a-brokerage-account).
   Keep a government ID handy. Use your own device, email and phone.
2. **Choose individual ownership.** Go to [The Fidelity Account](https://www.fidelity.com/investing/brokerage-account)
   and select **Open a brokerage account**. Choose **Individual** and
   manage it yourself. Start with cash trading; leave margin borrowing
   and options off. If you use [NetBenefits](https://www.fidelity.com/customer-service/need-help-logging-in)
   through work, use your existing Fidelity login.
3. **Apply and secure your login.** Answer the identity, employment and
   investing questions. Review the agreements and submit the application
   yourself. Complete any verification Fidelity requests. Use a unique
   password, your own recovery details and [multifactor authentication](https://www.fidelity.com/security/how-two-factor-authentication-works).
   Sign back in and check that you are the sole owner.
4. **Link your bank.** Once approved, [link your own checking account](https://www.fidelity.com/customer-service/electronic-funds-transfer)
   for electronic funds transfer (EFT). Your name must match exactly on
   both accounts. Finish bank verification before requesting a transfer.
5. **Transfer the gift once.** When the gift is available in checking,
   start a one-time transfer at Fidelity. Choose **From: checking** and
   **To: your individual brokerage account**. Verify the amount and
   confirm once. If the transfer is pending, wait for it to post.
6. **Confirm the deposit.** Check the amount in account activity and look
   under **Balances** for **Cash available to trade**. A [deposit hold](https://www.fidelity.com/spend-save/faqs-move-money)
   can delay withdrawals even when you can trade. Find your statements
   and tax forms so you know where to look later.

**Setup is complete** when you can sign in independently and see the
posted deposit. Fidelity holds uninvested money in the [core position](https://www.fidelity.com/trading/faqs-about-account).
Buying a stock or ETF takes a separate order. You decide whether and
when to invest.

### Sharing by choice

Keep passwords and verification codes private. An optional [trusted contact](https://www.fidelity.com/customer-service/how-to-add-trusted-contact)
gives Fidelity someone to call about a concern. This designation grants
no account access or trading authority.

If an owner later chooses to share account details, options include
[Fidelity Inquiry Access](https://www.fidelity.com/customer-service/account-access-rights-overview),
[Schwab view-only access](https://schwab.com/content/how-to-add-manage-authorized-user)
or [Vanguard Information-only Access](https://investor.vanguard.com/client/authorized-account-access).
These permissions let another person see account information without
granting trading or withdrawal rights. They are separate from consent
to send account data to another service.

[Sure's SnapTrade integration](https://docs.sure.am/providers/snaptrade)
is in beta. It lists Fidelity, Schwab and Vanguard among compatible brokers.
The [access guide](https://docs.snaptrade.com/docs/broker-access-guide)
distinguishes OAuth application approval from broker availability.
Connections are managed per Sure family. Any future private portfolio
sync needs separate authorization by its owner and a verified read scope.

The [workspace](README.md) has one owner. An unlocked session opens the
whole dashboard. Give collaborators a separate sign-in to a space limited
to investment research. Start with a shared watchlist, notes on why a fund
is interesting, and three fictional portfolios with the same starting
balance. Compare allocations and returns against a common benchmark.
Let each owner choose whether to share a summary, who can see it and
when to stop sharing. These are proposed features. No one needs to
disclose a real balance to join.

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

Keep databases and credentials outside the repository and private stores.
A local, Git-ignored offline preview may contain fictional examples only.
Repeat the household checks after a release change. The investment and
sharing checks below are deferred.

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
   no fees or income should give zero investment return. Before adding
   account-based retirement inputs, verify each owner's consent, balance
   date, tax treatment and available amount. Keep home equity separate.
4. **Test three sign-ins.** Share one practice account with one viewer.
   Check lists, details, totals, searches and exports for all three. Revoke
   access and recheck an open tab. Any unintended visibility, change to
   household wealth or retained access blocks use with private records.
5. **Extend the [restore rehearsal](#recovery-and-export).** Include more
   than one user and attachment, holdings, permissions and encrypted
   provider settings with fictional credentials. If comparing Wealthfolio,
   test a [restorable backup](https://wealthfolio.app/docs/guide/data-export/)
   separately from its CSV and JSON exports. Delete the test copies.

Proceed only if the figures reconcile, sharing stays within the agreed
boundaries, recovery works and the time saved justifies the upkeep.
Revisit the comparison when Sure ships stable performance and retirement
features or Wealthfolio documents a three-person sharing option.
