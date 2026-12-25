# This runs only in trial.mjs, first in the disposable web service and then
# in a fresh app container pointed at a restored copy of the trial database.
require "active_support/testing/time_helpers"
database = ApplicationRecord.connection.current_database
raise "Wrong database" unless %w[sure_trial sure_restored].include?(database)
family = Family.sole
owner = family.users.sole
key = owner.api_keys.sole
raise "Unexpected fixture" unless family.name == "Sample household" && owner.email == "sample@example.invalid" &&
  family.default_account_sharing == "private" && key.scopes == ["read"] &&
  key.plain_key.match?(/\A[a-f0-9]{64}\z/) && key.display_key_before_type_cast != key.plain_key

def transactions(family)
  family.transactions.includes(:category, :tags, entry: [:account, :parent_entry]).map do |t|
    e = t.entry
    [e.account.name, e.date, e.name, e.amount, e.currency, e.excluded, e.parent_entry&.name,
      t.kind, t.category&.name, t.tags.map(&:name).sort, t.transfer&.status]
  end.sort_by(&:to_json)
end

def balances(family)
  family.accounts.order(:name).map do |a|
    [a.name, a.accountable_type, a.currency, a.balance, a.balances.order(:date).pluck(:date, :start_balance, :end_balance)]
  end
end

def recalculate(family)
  Object.new.extend(ActiveSupport::Testing::TimeHelpers).travel_to(Date.new(2026, 12, 25).noon) do
    family.accounts.each { |a| Balance::Materializer.new(a, strategy: :forward).materialize_balances }
  end
end

blob = ActiveStorage::Blob.find_by!(filename: "trial.png")
if database == "sure_restored"
  raise "Storage was not empty" if blob.service.exist?(blob.key)
  blob.service.upload(blob.key, StringIO.new(Base64.strict_decode64(receipt)), checksum: blob.checksum)
end
raise "Receipt missing" unless family.transactions.joins(:entry).find_by!(entries: { name: "Corner store" })
  .attachments.sole.blob == blob
raise "Lost ownership" unless family.accounts.where(owner: owner).count == 8
raise "Lost pending state" unless family.transactions.pending.sole.entry.name == "Cafe authorization"
raise "Lost import history" unless TransactionImport.complete.count == 2
before = balances(family)
if database == "sure_restored"
  recalculate(family)
  raise "Recomputed balances differ" unless balances(family) == before
end
image = Base64.strict_encode64(blob.download)
fingerprint = Digest::SHA256.hexdigest([transactions(family), before, key.plain_key, image].to_json)
if database == "sure_trial"
  # This household has just one upload. Keep the bytes inside the same
  # encrypted trial backup as the database and generated application keys.
  raise "Unexpected upload" unless ActiveStorage::Blob.count == 1
  puts "COPY=" + { receipt: image, fingerprint: fingerprint }.to_json
else
  # A portable family export has a different purpose from a full backup.
  # Check what it actually preserves, including split transfers and tags.
  archive = Family::DataExporter.new(family).generate_export
  Zip::File.open_buffer(archive) do |zip|
    raise "Missing accounts" unless CSV.parse(zip.read("accounts.csv"), headers: true).size == 8
    exported = CSV.parse(zip.read("transactions.csv"), headers: true)
    raise "Split or repeated rows changed" unless exported.size == 35 &&
      exported.count { |r| r["name"] == "Transit fare" } == 2 &&
      exported.none? { |r| ["Market basket", "Mortgage payment"].include?(r["name"]) }
    manifest = JSON.parse(zip.read("attachments.json"))
    raise "Check attachment export" unless manifest["attachments"].sole["filename"] == "trial.png" &&
      manifest["binary_included"] == false && !zip.find_entry("trial.png")
    copy = Family.create!(name: "Export check", default_account_sharing: "private",
      investment_contributions_as_spending: false, auto_sync_on_login: false)
    Family::DataImporter.new(copy, zip.read("all.ndjson")).import!
    raise "Lost transactions" unless transactions(copy) == transactions(family)
    raise "Exported balances changed" unless balances(copy) == before
    raise "Review export behavior" unless copy.transactions.pending.empty? && copy.accounts.where.not(owner_id: nil).empty?
    recalculate(copy)
    differences = copy.accounts.map do |a|
      [a.name, a.balance - family.accounts.find_by!(name: a.name).balance]
    end.reject { |_, difference| difference.zero? }
    raise "Unexpected export drift" unless differences == [["Everyday card", 37.50.to_d]]
  end
  puts "RESTORED=" + fingerprint
end
