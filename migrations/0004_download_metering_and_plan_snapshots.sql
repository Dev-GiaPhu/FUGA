-- Every transfer consumes its sent bytes, including another download of the same asset.
-- Keep migration 0003 immutable; carry any existing plan/order data into snapshots.

ALTER TABLE platform_subscription_orders ADD COLUMN plan_name TEXT NOT NULL DEFAULT '';
ALTER TABLE platform_subscription_orders ADD COLUMN duration_seconds INTEGER NOT NULL DEFAULT 86400 CHECK (duration_seconds > 0);
ALTER TABLE platform_subscription_orders ADD COLUMN quota_bytes INTEGER NOT NULL DEFAULT 2147483648 CHECK (quota_bytes > 0);
ALTER TABLE platform_subscription_orders ADD COLUMN speed_bytes_per_second INTEGER NOT NULL DEFAULT 3145728 CHECK (speed_bytes_per_second > 0);
ALTER TABLE platform_subscription_orders ADD COLUMN access_tier INTEGER NOT NULL DEFAULT 1 CHECK (access_tier BETWEEN 1 AND 4);
ALTER TABLE platform_subscription_orders ADD COLUMN max_concurrent INTEGER NOT NULL DEFAULT 1 CHECK (max_concurrent BETWEEN 1 AND 8);

UPDATE platform_subscription_orders
SET plan_name=COALESCE((SELECT p.name FROM platform_subscription_plans p WHERE p.plan_id=platform_subscription_orders.plan_id),plan_name),
    duration_seconds=COALESCE((SELECT p.duration_seconds FROM platform_subscription_plans p WHERE p.plan_id=platform_subscription_orders.plan_id),duration_seconds),
    quota_bytes=COALESCE((SELECT p.quota_bytes FROM platform_subscription_plans p WHERE p.plan_id=platform_subscription_orders.plan_id),quota_bytes),
    speed_bytes_per_second=COALESCE((SELECT p.speed_bytes_per_second FROM platform_subscription_plans p WHERE p.plan_id=platform_subscription_orders.plan_id),speed_bytes_per_second),
    access_tier=COALESCE((SELECT p.access_tier FROM platform_subscription_plans p WHERE p.plan_id=platform_subscription_orders.plan_id),access_tier),
    max_concurrent=COALESCE((SELECT p.max_concurrent FROM platform_subscription_plans p WHERE p.plan_id=platform_subscription_orders.plan_id),max_concurrent);

ALTER TABLE platform_subscriptions ADD COLUMN plan_name TEXT NOT NULL DEFAULT '';
ALTER TABLE platform_subscriptions ADD COLUMN speed_bytes_per_second INTEGER NOT NULL DEFAULT 3145728 CHECK (speed_bytes_per_second > 0);
ALTER TABLE platform_subscriptions ADD COLUMN access_tier INTEGER NOT NULL DEFAULT 1 CHECK (access_tier BETWEEN 1 AND 4);
ALTER TABLE platform_subscriptions ADD COLUMN max_concurrent INTEGER NOT NULL DEFAULT 1 CHECK (max_concurrent BETWEEN 1 AND 8);

UPDATE platform_subscriptions
SET plan_name=COALESCE((SELECT p.name FROM platform_subscription_plans p WHERE p.plan_id=platform_subscriptions.plan_id),plan_name),
    speed_bytes_per_second=COALESCE((SELECT p.speed_bytes_per_second FROM platform_subscription_plans p WHERE p.plan_id=platform_subscriptions.plan_id),speed_bytes_per_second),
    access_tier=COALESCE((SELECT p.access_tier FROM platform_subscription_plans p WHERE p.plan_id=platform_subscriptions.plan_id),access_tier),
    max_concurrent=COALESCE((SELECT p.max_concurrent FROM platform_subscription_plans p WHERE p.plan_id=platform_subscriptions.plan_id),max_concurrent);

ALTER TABLE platform_active_downloads ADD COLUMN reserved_bytes INTEGER NOT NULL DEFAULT 1 CHECK (reserved_bytes > 0);
UPDATE platform_active_downloads
SET reserved_bytes=COALESCE((SELECT a.size_bytes FROM platform_download_events e JOIN platform_assets a ON a.asset_id=e.asset_id WHERE e.download_id=platform_active_downloads.download_id),1);

DROP TRIGGER IF EXISTS platform_subscription_asset_guard;
DROP TRIGGER IF EXISTS platform_subscription_asset_charge;
DROP TABLE IF EXISTS platform_subscription_assets;

DROP TRIGGER IF EXISTS platform_download_concurrency_guard;
CREATE TRIGGER platform_download_concurrency_guard
BEFORE INSERT ON platform_active_downloads
BEGIN
  SELECT CASE WHEN (
    SELECT COUNT(*) FROM platform_active_downloads d
    WHERE d.subscription_id=NEW.subscription_id AND d.expires_at>unixepoch()
  ) >= (
    SELECT s.max_concurrent
    FROM platform_subscriptions s
    WHERE s.subscription_id=NEW.subscription_id
  ) THEN RAISE(ABORT,'download concurrency limit') END;
END;

CREATE TRIGGER platform_download_quota_guard
BEFORE INSERT ON platform_active_downloads
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM platform_subscriptions s
    WHERE s.subscription_id=NEW.subscription_id
      AND s.status IN ('active','scheduled')
      AND s.starts_at<=unixepoch()
      AND s.ends_at>unixepoch()
      AND s.used_bytes + NEW.reserved_bytes + COALESCE((
        SELECT SUM(d.reserved_bytes) FROM platform_active_downloads d
        WHERE d.subscription_id=s.subscription_id AND d.expires_at>unixepoch()
      ),0) <= s.quota_bytes
  ) THEN RAISE(ABORT,'subscription quota reserved') END;
END;

DROP TRIGGER IF EXISTS platform_metric_download_finish;
CREATE TRIGGER platform_metric_download_finish
AFTER UPDATE OF finished_at ON platform_download_events
WHEN OLD.finished_at IS NULL AND NEW.finished_at IS NOT NULL
BEGIN
  INSERT INTO platform_daily_metrics(day,paid_order_count,gross_revenue_vnd,refund_count,refunds_vnd,download_count,bytes_sent,updated_at)
  VALUES(date(NEW.finished_at+25200,'unixepoch'),0,0,0,0,CASE WHEN NEW.outcome='complete' THEN 1 ELSE 0 END,NEW.bytes_sent,NEW.finished_at)
  ON CONFLICT(day) DO UPDATE SET
    download_count=download_count+excluded.download_count,
    bytes_sent=bytes_sent+excluded.bytes_sent,
    updated_at=excluded.updated_at;
END;
