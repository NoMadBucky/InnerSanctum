# Run via trial.mjs on a fresh, disposable Sure database only.
raise "Expected an empty trial" unless ENV["POSTGRES_DB"] == "sure_trial" &&
  !Family.exists? && !User.exists? && !Account.exists?
raise "Check isolation" unless Setting.onboarding_state == "closed" &&
  !Setting.auto_sync_enabled && !Setting.market_data_sync_enabled

today = Date.current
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
  car = account.call("Station wagon", "Vehicle", 17800)
  brokerage = account.call("Brokerage cash", "Investment", 0)
  selected = [checking, savings, home, car, brokerage, card, mortgage]
  outside = account.call("Unselected portfolio", "Investment", 99000)

  category = ->(name) {
    family.categories.find_or_create_by!(name: name) { |c| c.color = "#415C59"; c.lucide_icon = "tag" }
  }
  # Sure stores expenses as positive amounts. Let Sure compute the balances.
  post = lambda do |date, target, name, amount, group = nil|
    target.entries.create!(name: name, date: [date, today].min, amount: amount, currency: "USD",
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
  move.call(month + 1, mortgage, 750, "Mortgage principal")
  post.call(month + 4, checking, "Electric cooperative", "128.40", "Utilities")
  move.call(month + 7, savings, 700, "Rainy day transfer")
  basket = post.call(month + 9, card, "Market basket", 50)
  basket.split!([
    { name: "Market · groceries", amount: 38, category_id: category.call("Groceries").id },
    { name: "Market · supplies", amount: 12, category_id: category.call("Household").id }
  ])
  move.call(month + 12, card, 50, "Card payment")
  move.call(month + 14, brokerage, 200, "Brokerage deposit")
  post.call(month + 17, checking, "Fuel stop", "46.60", "Transport")
  post.call(month + 21, card, "Corner store", 25)
  post.call(month, outside, "Outside income", -900)
  selected.each { |a| Balance::Materializer.new(a, strategy: :forward).materialize_balances }
  key = owner.api_keys.create!(name: "Temporary reader", scopes: ["read"], source: "web",
    key: ApiKey.generate_secure_key, expires_at: 1.hour.from_now)
  puts "TRIAL=" + { key: key.plain_key, accounts: selected.map { |a| { id: a.id, through: today } } }.to_json
end
