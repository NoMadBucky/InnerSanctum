# Pinned Sure release, invoked only by the local operator. The runner reads
# the request and this code from stdin. No logins or read keys in argv.
raise "Wrong service" unless ApplicationRecord.connection.current_database == "household" &&
  Rails.application.config.app_mode.self_hosted? && Rails.application.config.active_storage.service == :local
raise "Check encryption" unless ActiveRecordEncryptionConfig.backfill_completed? &&
  !ActiveRecord::Encryption.config.support_unencrypted_data && User.encryption_ready? && ApiKey.encryption_ready?

action = request.fetch("action")
identity = request.fetch("id")
marker = "inner_sanctum_instance"
# Two reserved names allow a new key to be tested while the original still
# works. Only one should remain active after a successful renewal.
reader_names = ["Inner Sanctum household reader", "Inner Sanctum household reader 2"]
raise "Invalid installation" unless identity.match?(/\A[a-f0-9]{32}\z/)

if action == "create"
  ApplicationRecord.transaction do
    User.lock_first_user_role!
    raise "Expected a new database" if Setting[marker] || Family.exists? || User.exists? || Account.exists?
    raise "Check signup" unless Setting.onboarding_state == "closed"
    family = Family.create!(name: "Household", currency: "USD", country: "US", timezone: request.fetch("zone"),
      default_account_sharing: "private", investment_contributions_as_spending: false, auto_sync_on_login: false)
    family.users.create!(email: "owner@household.invalid", password: request.fetch("password"),
      role: User.role_for_new_family_creator, onboarded_at: Time.current, ai_enabled: false)
    family.categories.bootstrap!
    family.tags.create!(name: "IS:refund")
    Setting[marker] = identity
  end
end

raise "Unexpected household" unless Setting[marker] == identity
family = Family.sole
owner = User.sole
raise "Check owner" unless owner.family_id == family.id && owner.active? && owner.super_admin? &&
  owner.email.present? && owner.email_before_type_cast != owner.email
readers = owner.api_keys.where(name: reader_names)
reader = readers.active.find_by(display_key: request["apiKey"]) if request["apiKey"]
eligible = owner.owned_accounts.included_in_reports.where(family: family, currency: "USD", status: "active")

# Revocation and disaster recovery must still work if a setting has drifted.
unless %w[revoke restore archive].include?(action)
  raise "Check settings" unless Setting.onboarding_state == "closed" && !Setting.auto_sync_enabled &&
    !Setting.market_data_sync_enabled && !Rails.configuration.x.posthog.feedback_enabled &&
    family.default_account_sharing == "private" && !family.investment_contributions_as_spending &&
    !family.auto_sync_on_login && family.currency == "USD" && family.timezone == request.fetch("zone") &&
    !AccountShare.exists? && !Invitation.pending.exists?
  raise "Check read scope" unless readers.active.all? { |r| r.scopes == ["read"] && r.expires_at.present? && r.source == "web" }
end

result = case action
when "create", "check"
  raise "Unexpected starting data" if action == "create" && (Account.exists? || Entry.exists? || ApiKey.exists?)
  { ready: true, empty: !Account.exists? }
when "list"
  { accounts: eligible.order(:created_at, :id).pluck(:id, :name, :accountable_type) }
when "reader"
  { expires: reader&.expires_at&.utc&.iso8601, extra: readers.active.where.not(id: reader&.id).exists? }
when "select"
  ids = request.fetch("accounts")
  raise "Check selection" unless (1..32).cover?(ids.size) && eligible.where(id: ids).count == ids.size
  created = !reader || request["renew"] == true
  ApplicationRecord.transaction do
    # Clean up a candidate from an interrupted operation. The configured
    # reader remains usable until the replacement is verified and installed.
    readers.active.where.not(id: reader&.id).each(&:revoke!)
    if created
      name = reader_names.find { |candidate| candidate != reader&.name }
      reader = owner.api_keys.create!(name: name, scopes: ["read"], source: "web",
        key: ApiKey.generate_secure_key, expires_at: 90.days.from_now)
    end
  end
  reader.reload
  raise "Check reader" unless reader.active? && reader.scopes == ["read"] &&
    reader.plain_key.match?(/\A[a-f0-9]{64}\z/) && reader.display_key_before_type_cast != reader.plain_key
  { apiKey: reader.plain_key, created: created, expires: reader.expires_at.utc.iso8601 }
when "retain"
  raise "Check active reader" unless reader
  readers.active.where.not(id: reader.id).each(&:revoke!)
  { retained: readers.active.sole == reader }
when "revoke"
  # A failed candidate must never revoke the previous working key.
  scope = request.key?("apiKey") ? readers.where(display_key: request.fetch("apiKey")) : readers
  scope.active.each(&:revoke!)
  { revoked: !scope.active.exists? }
when "archive"
  # Check the whole upload store referenced by Rails, including unattached
  # uploads. Active Storage verifies the checksum as each file is opened.
  ActiveStorage::Blob.find_each do |blob|
    raise "Unexpected storage" unless blob.service_name == "local"
    blob.open { |file| raise "Incomplete upload" unless file.size == blob.byte_size }
  end
  if (key = request["apiKey"])
    saved = readers.find_by!(display_key: key)
    raise "Wrong reader" unless saved.scopes == ["read"] && saved.plain_key == key
  end
  { accounts: Account.count, entries: Entry.count, balances: Balance.count,
    uploads: ActiveStorage::Blob.count, attachments: ActiveStorage::Attachment.count }
when "restore"
  # Only used on a new, unpublished recovery project. A restored copy must
  # never reactivate old browser sessions or previously revoked API access.
  ApplicationRecord.transaction do
    owner.sessions.destroy_all
    owner.revoke_all_access_tokens
    if (password = request["replacement"])
      raise "Unexpected password" unless password.match?(/\A[a-zA-Z0-9_-]{43}\z/)
      owner.update!(password: password, password_confirmation: password)
      raise "Check restored login" unless owner.reload.authenticate(password)
    end
    Setting[marker] = request.fetch("newId")
  end
  { ready: !Session.exists? && !ApiKey.active.exists? }
else
  raise "Unknown Finance operation"
end
puts "FINANCE=" + result.to_json
