# Run via trial.mjs on a fresh, disposable Sure database only.
require "active_support/testing/time_helpers"
raise "Expected an empty trial" unless ENV["POSTGRES_DB"] == "sure_trial" &&
  !Family.exists? && !User.exists? && !Account.exists?
raise "Check isolation" unless Setting.onboarding_state == "closed" &&
  !Setting.auto_sync_enabled && !Setting.market_data_sync_enabled

# Keep statement dates stable, including on the first day of a new month.
today = Date.new(2026, 12, 25)
raise "Trial dates are in the future" if today > Date.current
month = today.beginning_of_month
previous = month.prev_month

ApplicationRecord.transaction do
  family = Family.create!(name: "Sample household", default_account_sharing: "private",
    investment_contributions_as_spending: false, auto_sync_on_login: false)
  owner = family.users.create!(email: "sample@example.invalid", password: SecureRandom.hex(32),
    role: "admin", onboarded_at: Time.current)
  account = lambda do |name, type, balance|
    Account.create_and_sync({ family: family, owner: owner, name: name, currency: "USD",
      accountable_type: type, balance: balance }, opening_balance_date: previous - 1,
      skip_initial_sync: true)
  end
  checking = account.call("Daily checking", "Depository", 3200)
  savings = account.call("Rainy day savings", "Depository", 12000)
  card = account.call("Everyday card", "CreditCard", 0)
  mortgage = account.call("Mortgage", "Loan", 101500)
  home = account.call("House", "Property", 300000)
  car = account.call("Station wagon", "Vehicle", 18000)
  retirement = account.call("Retirement savings", "Investment", 0)
  selected = [checking, savings, home, car, retirement, card, mortgage]
  outside = account.call("Unselected portfolio", "Investment", 99000)

  category = ->(name) {
    family.categories.find_or_create_by!(name: name) { |c| c.color = "#415C59"; c.lucide_icon = "tag" }
  }
  # Sure stores expenses as positive amounts. Let Sure compute the balances.
  post = lambda do |date, target, name, amount, group = nil|
    target.entries.create!(name: name, date: date, amount: amount, currency: "USD",
      entryable: Transaction.new(category: group && category.call(group)))
  end
  move = lambda do |date, to, amount, name|
    debit = post.call(date, checking, name, amount)
    credit = post.call(date, to, name, -amount)
    Transfer.create!(outflow_transaction: debit.entryable, inflow_transaction: credit.entryable).confirm!
  end
  post.call(previous, checking, "Payday", -2800, "Paycheck")
  post.call(previous + 2, checking, "Auto insurance", 600, "Insurance")
  move.call(previous + 6, savings, 900, "Rainy day transfer")
  move.call(previous + 10, mortgage, 750, "Mortgage principal")
  post.call(month, checking, "Payday", -3250, "Paycheck")
  car.entries.create!(name: "Updated estimate", date: month + 4, amount: 17800, currency: "USD",
    entryable: Valuation.new(kind: "reconciliation"))
  payment = post.call(month + 1, checking, "Mortgage payment", 1000)
  principal, = payment.split!([
    { name: "Mortgage principal", amount: 750 },
    { name: "Mortgage interest", amount: 250, category_id: category.call("Interest").id }
  ])
  credit = post.call(month + 1, mortgage, "Mortgage principal", -750)
  Transfer.create!(outflow_transaction: principal.entryable, inflow_transaction: credit.entryable).confirm!
  post.call(month + 4, checking, "Electric cooperative", "128.40", "Utilities")
  move.call(month + 7, savings, 700, "Rainy day transfer")
  basket = post.call(month + 9, card, "Market basket", 50)
  basket.split!([
    { name: "Market · groceries", amount: 38, category_id: category.call("Groceries").id },
    { name: "Market · supplies", amount: 12, category_id: category.call("Household").id }
  ])
  move.call(month + 12, card, 50, "Card payment")
  move.call(month + 14, retirement, 200, "Retirement contribution")
  # Two equally priced fares really did occur. Re-importing the same statement
  # should keep both IDs without creating two more.
  csv = <<~CSV
    date,name,amount,category
    2026-12-18,Fuel stop,-46.60,Transport
    2026-12-19,Transit fare,-3.25,Transport
    2026-12-19,Transit fare,-3.25,Transport
    2026-12-23,Local grocer,-15.25,Groceries
  CSV
  ids = nil
  2.times do
    batch = TransactionImport.create!(family: family, account: checking, raw_file_str: csv,
      date_format: "%Y-%m-%d", date_col_label: "date", name_col_label: "name",
      amount_col_label: "amount", category_col_label: "category", signage_convention: "inflows_positive")
    batch.generate_rows_from_csv
    batch.sync_mappings
    raise "Invalid fixture" unless batch.rows.size == 4 && batch.rows.all?(&:valid?)
    batch.import!
    batch.update!(status: :complete)
    imported = checking.entries.where(name: ["Fuel stop", "Transit fare", "Local grocer"]).order(:id).pluck(:id)
    raise "Duplicate import changed rows" unless imported.size == 4 && (!ids || ids == imported)
    ids = imported
  end
  refund = post.call(month + 15, card, "Market return", -8, "Groceries")
  refund.entryable.tags << family.tags.create!(name: "IS:refund")
  post.call(month + 20, card, "Card interest", "4.75", "Interest")
  receipt = post.call(month + 21, card, "Corner store", 25)
  pixel = Base64.strict_decode64("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
  receipt.entryable.attachments.attach(io: StringIO.new(pixel), filename: "trial.png", content_type: "image/png")
  # A provider-style flag stored on a fictional transaction. No provider runs.
  hold = post.call(today - 1, card, "Cafe authorization", "37.50", "Dining")
  hold.entryable.update!(extra: { "simplefin" => { "pending" => true } })
  raise "Pending example was lost" unless hold.entryable.reload.pending?
  post.call(today, card, "Cafe purchase", "42.10", "Dining")
  post.call(today, savings, "Savings interest", "-2.35", "Interest income")
  post.call(month, outside, "Outside income", -900)
  post.call(today + 1, checking, "Phone service", "72.40", "Utilities")
  post.call(today + 7, checking, "Expected paycheck", -3250, "Paycheck")
  post.call(today + 30, card, "Next insurance premium", 600, "Insurance")
  post.call(today + 31, checking, "Beyond the window", 75)
  post.call(today + 1, outside, "Outside schedule", -800)
  # Keep the calculation date stable even when the trial is repeated later.
  # The read key below must still use the web container's real clock.
  Object.new.extend(ActiveSupport::Testing::TimeHelpers).travel_to(today.noon) do
    (selected + [outside]).each { |a| Balance::Materializer.new(a, strategy: :forward).materialize_balances }
  end
  key = owner.api_keys.create!(name: "Temporary reader", scopes: ["read"], source: "web",
    key: ApiKey.generate_secure_key, expires_at: 1.hour.from_now)
  dates = [today - 2, today, month - 1, nil, month + 14, today, today]
  accounts = selected.zip(dates).map do |a, date|
    { id: a.id, through: date, owner: "Household", source: [home, car].include?(a) ? "Estimate" : "Statement" }
  end
  puts "TRIAL=" + { key: key.plain_key, accounts: accounts, upcoming: true, netWorthHistory: true }.to_json
end
