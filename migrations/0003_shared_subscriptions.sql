-- Replace the unused wallet prototype with shared FG Assets accounts and fixed-duration plans.
-- Existing account/identity/session tables from 0002 are retained. No virtual balance is created.
-- The old wallet prototype may already exist in D1. Preserve its tables and
-- use subscription-specific order tables so this migration never overwrites it.

CREATE TABLE IF NOT EXISTS platform_rate_limits (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count >= 0),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_rate_limits_expiry ON platform_rate_limits(expires_at);

-- A single monotonic ID sequence avoids random order-code collisions at checkout.
-- Start after any earlier PayOS order written by the wallet prototype.
CREATE TABLE IF NOT EXISTS platform_order_code_sequence (
  sequence_id INTEGER PRIMARY KEY CHECK (sequence_id=1),
  next_order_code INTEGER NOT NULL CHECK (next_order_code > 0)
);
INSERT OR IGNORE INTO platform_order_code_sequence(sequence_id,next_order_code)
VALUES(1,MAX(unixepoch()*1000,COALESCE((SELECT MAX(order_code)+1 FROM platform_payment_orders),1)));

CREATE TABLE IF NOT EXISTS platform_subscription_plans (
  plan_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  price_vnd INTEGER NOT NULL CHECK (price_vnd >= 1000),
  quota_bytes INTEGER NOT NULL CHECK (quota_bytes > 0),
  speed_bytes_per_second INTEGER NOT NULL CHECK (speed_bytes_per_second > 0),
  access_tier INTEGER NOT NULL CHECK (access_tier BETWEEN 1 AND 4),
  max_concurrent INTEGER NOT NULL CHECK (max_concurrent BETWEEN 1 AND 8),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO platform_subscription_plans
  (plan_id,name,description,duration_seconds,price_vnd,quota_bytes,speed_bytes_per_second,access_tier,max_concurrent,enabled,display_order,created_at,updated_at)
VALUES
  ('day','1 ngày','Dùng thư viện trong 24 giờ · tối đa 2 GiB · 3 MiB/s · hạng 1',86400,9000,2147483648,3145728,1,1,0,1,unixepoch(),unixepoch()),
  ('three-days','3 ngày','Dùng thư viện trong 72 giờ · tối đa 5 GiB · 8 MiB/s · hạng 2',259200,19000,5368709120,8388608,2,2,0,2,unixepoch(),unixepoch()),
  ('seven-days','7 ngày','Dùng thư viện trong 7 ngày · tối đa 8 GiB · 20 MiB/s · hạng 3',604800,39000,8589934592,20971520,3,3,0,3,unixepoch(),unixepoch()),
  ('month','1 tháng','Dùng thư viện trong 30 ngày · tối đa 16 GiB · 40 MiB/s · hạng 4',2592000,99000,17179869184,41943040,4,5,0,4,unixepoch(),unixepoch());

CREATE TABLE IF NOT EXISTS platform_subscription_orders (
  order_id TEXT PRIMARY KEY,
  request_key TEXT NOT NULL,
  order_code INTEGER NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  plan_id TEXT NOT NULL REFERENCES platform_subscription_plans(plan_id),
  amount_vnd INTEGER NOT NULL CHECK (amount_vnd >= 1000),
  terms_version TEXT NOT NULL,
  terms_accepted_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','cancelled','expired','failed','refunded')),
  provider TEXT NOT NULL DEFAULT 'payos' CHECK (provider='payos'),
  provider_link_id TEXT,
  checkout_url TEXT,
  provider_reference TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  paid_at INTEGER,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id,request_key)
);
CREATE INDEX IF NOT EXISTS idx_platform_orders_user_time ON platform_subscription_orders(user_id,created_at);
CREATE INDEX IF NOT EXISTS idx_platform_orders_status_expiry ON platform_subscription_orders(status,expires_at);

CREATE TABLE IF NOT EXISTS platform_subscription_transactions (
  transaction_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES platform_subscription_orders(order_id),
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  kind TEXT NOT NULL CHECK (kind IN ('payment','refund')),
  amount_vnd INTEGER NOT NULL CHECK (amount_vnd > 0),
  provider_reference TEXT,
  created_at INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  UNIQUE (order_id,kind),
  UNIQUE (provider_reference)
);
CREATE INDEX IF NOT EXISTS idx_platform_transactions_user_time ON platform_subscription_transactions(user_id,created_at);

CREATE TABLE IF NOT EXISTS platform_subscription_webhook_receipts (
  receipt_id TEXT PRIMARY KEY,
  order_code INTEGER NOT NULL,
  provider_reference TEXT NOT NULL,
  signature_valid INTEGER NOT NULL CHECK (signature_valid IN (0,1)),
  matched_order_id TEXT REFERENCES platform_subscription_orders(order_id),
  outcome TEXT NOT NULL CHECK (outcome IN ('processed','ignored')),
  received_at INTEGER NOT NULL,
  UNIQUE (order_code,provider_reference)
);

CREATE TABLE IF NOT EXISTS platform_subscriptions (
  subscription_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  plan_id TEXT NOT NULL REFERENCES platform_subscription_plans(plan_id),
  order_id TEXT NOT NULL UNIQUE REFERENCES platform_subscription_orders(order_id),
  status TEXT NOT NULL CHECK (status IN ('active','scheduled','revoked','expired')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK (ends_at > starts_at),
  quota_bytes INTEGER NOT NULL CHECK (quota_bytes > 0),
  used_bytes INTEGER NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  created_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_platform_subscriptions_user_period ON platform_subscriptions(user_id,status,starts_at,ends_at);

CREATE TABLE IF NOT EXISTS platform_assets (
  asset_id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  required_tier INTEGER NOT NULL DEFAULT 1 CHECK (required_tier BETWEEN 1 AND 4),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  size_override INTEGER NOT NULL DEFAULT 0 CHECK (size_override IN (0,1)),
  distribution_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (distribution_status IN ('unverified','allowed','blocked')),
  rights_reference TEXT NOT NULL DEFAULT '',
  checked_by TEXT REFERENCES platform_users(user_id),
  checked_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_assets_category_tier ON platform_assets(category,required_tier,distribution_status);

CREATE TABLE IF NOT EXISTS platform_subscription_assets (
  subscription_id TEXT NOT NULL REFERENCES platform_subscriptions(subscription_id),
  asset_id TEXT NOT NULL REFERENCES platform_assets(asset_id),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  first_download_at INTEGER NOT NULL,
  PRIMARY KEY (subscription_id,asset_id)
);
CREATE TRIGGER IF NOT EXISTS platform_subscription_asset_guard
BEFORE INSERT ON platform_subscription_assets
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM platform_subscriptions s
    JOIN platform_subscription_plans p ON p.plan_id=s.plan_id
    JOIN platform_assets a ON a.asset_id=NEW.asset_id
    WHERE s.subscription_id=NEW.subscription_id
      AND s.status IN ('active','scheduled')
      AND s.starts_at<=unixepoch()
      AND s.ends_at>unixepoch()
      AND a.distribution_status='allowed'
      AND a.required_tier<=p.access_tier
      AND s.used_bytes+NEW.size_bytes<=s.quota_bytes
  ) THEN RAISE(ABORT,'subscription asset access denied') END;
END;
CREATE TRIGGER IF NOT EXISTS platform_subscription_asset_charge
AFTER INSERT ON platform_subscription_assets
BEGIN
  UPDATE platform_subscriptions
  SET used_bytes=used_bytes+NEW.size_bytes
  WHERE subscription_id=NEW.subscription_id;
END;

CREATE TABLE IF NOT EXISTS platform_download_tickets (
  ticket_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  subscription_id TEXT NOT NULL REFERENCES platform_subscriptions(subscription_id),
  asset_id TEXT NOT NULL REFERENCES platform_assets(asset_id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  download_id TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_platform_download_tickets_expiry ON platform_download_tickets(expires_at,used_at);

CREATE TABLE IF NOT EXISTS platform_download_events (
  download_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  subscription_id TEXT NOT NULL REFERENCES platform_subscriptions(subscription_id),
  asset_id TEXT NOT NULL REFERENCES platform_assets(asset_id),
  bytes_sent INTEGER NOT NULL DEFAULT 0 CHECK (bytes_sent >= 0),
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  outcome TEXT NOT NULL CHECK (outcome IN ('active','complete','cancelled','failed'))
);
CREATE INDEX IF NOT EXISTS idx_platform_download_events_user_time ON platform_download_events(user_id,started_at);
CREATE INDEX IF NOT EXISTS idx_platform_download_events_asset_time ON platform_download_events(asset_id,started_at);

CREATE TABLE IF NOT EXISTS platform_active_downloads (
  download_id TEXT PRIMARY KEY REFERENCES platform_download_events(download_id),
  user_id TEXT NOT NULL REFERENCES platform_users(user_id),
  subscription_id TEXT NOT NULL REFERENCES platform_subscriptions(subscription_id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_active_downloads_subscription ON platform_active_downloads(subscription_id,expires_at);
CREATE TRIGGER IF NOT EXISTS platform_download_concurrency_guard
BEFORE INSERT ON platform_active_downloads
BEGIN
  SELECT CASE WHEN (
    SELECT COUNT(*) FROM platform_active_downloads d
    WHERE d.subscription_id=NEW.subscription_id AND d.expires_at>unixepoch()
  ) >= (
    SELECT p.max_concurrent
    FROM platform_subscriptions s JOIN platform_subscription_plans p ON p.plan_id=s.plan_id
    WHERE s.subscription_id=NEW.subscription_id
  ) THEN RAISE(ABORT,'download concurrency limit') END;
END;

CREATE TABLE IF NOT EXISTS platform_daily_metrics (
  day TEXT PRIMARY KEY,
  paid_order_count INTEGER NOT NULL DEFAULT 0,
  gross_revenue_vnd INTEGER NOT NULL DEFAULT 0,
  refund_count INTEGER NOT NULL DEFAULT 0,
  refunds_vnd INTEGER NOT NULL DEFAULT 0,
  download_count INTEGER NOT NULL DEFAULT 0,
  bytes_sent INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS platform_metric_payment_insert
AFTER INSERT ON platform_subscription_transactions
BEGIN
  INSERT INTO platform_daily_metrics(day,paid_order_count,gross_revenue_vnd,refund_count,refunds_vnd,download_count,bytes_sent,updated_at)
  VALUES(date(NEW.created_at+25200,'unixepoch'),
    CASE WHEN NEW.kind='payment' THEN 1 ELSE 0 END,
    CASE WHEN NEW.kind='payment' THEN NEW.amount_vnd ELSE 0 END,
    CASE WHEN NEW.kind='refund' THEN 1 ELSE 0 END,
    CASE WHEN NEW.kind='refund' THEN NEW.amount_vnd ELSE 0 END,
    0,0,NEW.created_at)
  ON CONFLICT(day) DO UPDATE SET
    paid_order_count=paid_order_count+excluded.paid_order_count,
    gross_revenue_vnd=gross_revenue_vnd+excluded.gross_revenue_vnd,
    refund_count=refund_count+excluded.refund_count,
    refunds_vnd=refunds_vnd+excluded.refunds_vnd,
    updated_at=excluded.updated_at;
END;
CREATE TRIGGER IF NOT EXISTS platform_metric_download_finish
AFTER UPDATE OF finished_at ON platform_download_events
WHEN OLD.finished_at IS NULL AND NEW.finished_at IS NOT NULL AND NEW.outcome='complete'
BEGIN
  INSERT INTO platform_daily_metrics(day,paid_order_count,gross_revenue_vnd,refund_count,refunds_vnd,download_count,bytes_sent,updated_at)
  VALUES(date(NEW.finished_at+25200,'unixepoch'),0,0,0,0,1,NEW.bytes_sent,NEW.finished_at)
  ON CONFLICT(day) DO UPDATE SET
    download_count=download_count+1,
    bytes_sent=bytes_sent+NEW.bytes_sent,
    updated_at=excluded.updated_at;
END;
