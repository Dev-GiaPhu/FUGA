-- Shared account, wallet, PayOS, one-time ownership and minigame foundation.
-- No prices or credit conversion rates are seeded. Purchases stay disabled until
-- an administrator configures a product price and a credit package.

CREATE TABLE IF NOT EXISTS platform_users (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  display_name TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'blocked', 'closed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_auth_identities (
  identity_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  provider_subject TEXT NOT NULL,
  provider_email TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (provider, provider_subject)
);
CREATE INDEX IF NOT EXISTS idx_platform_auth_user
  ON platform_auth_identities(user_id);

-- Store only a cryptographic hash of the random cookie token, never the token itself.
CREATE TABLE IF NOT EXISTS platform_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_platform_sessions_user
  ON platform_sessions(user_id, expires_at);

CREATE TABLE IF NOT EXISTS platform_wallets (
  user_id TEXT PRIMARY KEY REFERENCES platform_users(user_id),
  balance_units INTEGER NOT NULL DEFAULT 0 CHECK (balance_units >= 0),
  updated_at INTEGER NOT NULL
);

-- Append-only accounting history. The application must write the ledger entry,
-- wallet balance and any purchase entitlement in one D1 batch.
CREATE TABLE IF NOT EXISTS platform_wallet_ledger (
  ledger_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  delta_units INTEGER NOT NULL CHECK (delta_units <> 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  entry_type TEXT NOT NULL CHECK (
    entry_type IN ('topup', 'asset_purchase', 'refund', 'admin_adjustment', 'minigame_reward')
  ),
  reference_type TEXT,
  reference_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  actor_user_id TEXT REFERENCES platform_users(user_id),
  memo TEXT
);
CREATE INDEX IF NOT EXISTS idx_platform_ledger_user_time
  ON platform_wallet_ledger(user_id, created_at);

-- Administratively configured packages only. Empty by design until prices are approved.
CREATE TABLE IF NOT EXISTS platform_credit_packages (
  package_id TEXT PRIMARY KEY,
  amount_vnd INTEGER NOT NULL CHECK (amount_vnd > 0),
  credit_units INTEGER NOT NULL CHECK (credit_units > 0),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_payment_orders (
  order_id TEXT PRIMARY KEY,
  order_code INTEGER NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  package_id TEXT REFERENCES platform_credit_packages(package_id),
  amount_vnd INTEGER NOT NULL CHECK (amount_vnd > 0),
  credit_units INTEGER NOT NULL CHECK (credit_units > 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'expired', 'cancelled', 'refunded')),
  provider TEXT NOT NULL DEFAULT 'payos' CHECK (provider = 'payos'),
  provider_link_id TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  paid_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_payment_user_time
  ON platform_payment_orders(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_platform_payment_status_expiry
  ON platform_payment_orders(status, expires_at);

-- Deduplicate webhook deliveries without retaining unfiltered payment payloads.
CREATE TABLE IF NOT EXISTS platform_payment_webhook_receipts (
  dedupe_key TEXT PRIMARY KEY,
  order_id TEXT REFERENCES platform_payment_orders(order_id),
  event_type TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'ignored', 'rejected')),
  received_at INTEGER NOT NULL,
  processed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_platform_webhook_order
  ON platform_payment_webhook_receipts(order_id, received_at);

-- IDs must be stable and namespaced across the FreeGames and Asset Library catalogs.
CREATE TABLE IF NOT EXISTS platform_products (
  product_id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL CHECK (site_id IN ('freegames', 'assets', 'ideaforge', 'hub')),
  product_type TEXT NOT NULL CHECK (product_type IN ('asset', 'game', 'feature')),
  price_units INTEGER CHECK (price_units IS NULL OR price_units > 0),
  purchase_enabled INTEGER NOT NULL DEFAULT 0 CHECK (purchase_enabled IN (0, 1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Unique purchase row enforces a single wallet charge per user and product.
CREATE TABLE IF NOT EXISTS platform_purchases (
  purchase_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  product_id TEXT NOT NULL REFERENCES platform_products(product_id),
  price_units INTEGER NOT NULL CHECK (price_units > 0),
  status TEXT NOT NULL DEFAULT 'completed'
    CHECK (status IN ('completed', 'refunded')),
  ledger_id TEXT NOT NULL UNIQUE REFERENCES platform_wallet_ledger(ledger_id),
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_platform_purchases_user_time
  ON platform_purchases(user_id, created_at);

-- A user may own an item through purchase, an admin grant or the existing approval flow.
-- An approval grant may expire; a completed purchase has no expiry.
CREATE TABLE IF NOT EXISTS platform_entitlements (
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  product_id TEXT NOT NULL REFERENCES platform_products(product_id),
  acquired_via TEXT NOT NULL
    CHECK (acquired_via IN ('wallet_purchase', 'admin_grant', 'request_approval')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked', 'expired')),
  granted_at INTEGER NOT NULL,
  expires_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_platform_entitlements_product_status
  ON platform_entitlements(product_id, status, expires_at);

-- Minigames must settle rewards on the server; browser submissions are not balances.
CREATE TABLE IF NOT EXISTS platform_minigame_sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  game_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'settled', 'expired', 'cancelled')),
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  settled_at INTEGER,
  result_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_platform_minigame_user_time
  ON platform_minigame_sessions(user_id, issued_at);

CREATE TABLE IF NOT EXISTS platform_minigame_events (
  event_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES platform_minigame_sessions(session_id),
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  event_type TEXT NOT NULL,
  reward_units INTEGER NOT NULL DEFAULT 0 CHECK (reward_units >= 0),
  ledger_id TEXT UNIQUE REFERENCES platform_wallet_ledger(ledger_id),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_minigame_events_user_time
  ON platform_minigame_events(user_id, created_at);

CREATE TABLE IF NOT EXISTS platform_admin_audit (
  audit_id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  reason TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_admin_audit_time
  ON platform_admin_audit(created_at);
CREATE INDEX IF NOT EXISTS idx_platform_admin_audit_target
  ON platform_admin_audit(target_type, target_id, created_at);
