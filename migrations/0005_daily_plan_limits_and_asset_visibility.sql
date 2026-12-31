-- Add server-enforced daily transfer caps and administrator-controlled catalog visibility.
-- Existing membership snapshots keep a generous default so this does not alter
-- access already paid for; new orders copy the configurable plan value.

ALTER TABLE platform_subscription_plans
  ADD COLUMN daily_download_limit INTEGER NOT NULL DEFAULT 10
  CHECK (daily_download_limit BETWEEN 1 AND 100);

ALTER TABLE platform_subscription_orders
  ADD COLUMN daily_download_limit INTEGER NOT NULL DEFAULT 10
  CHECK (daily_download_limit BETWEEN 1 AND 100);

ALTER TABLE platform_subscriptions
  ADD COLUMN daily_download_limit INTEGER NOT NULL DEFAULT 10
  CHECK (daily_download_limit BETWEEN 1 AND 100);

ALTER TABLE platform_assets
  ADD COLUMN catalog_visible INTEGER NOT NULL DEFAULT 1
  CHECK (catalog_visible IN (0,1));

CREATE INDEX IF NOT EXISTS idx_platform_assets_visibility_tier
  ON platform_assets(catalog_visible,distribution_status,required_tier);

-- Suggested starting balance: duration, daily count, total bytes, speed and
-- rights tier all rise together. Prices remain editable and the existing
-- enabled flags are deliberately left untouched (the offers stay closed).
UPDATE platform_subscription_plans
SET name='Bạc · 1 ngày',
    description='1 lượt tải mỗi ngày · 2 GiB toàn gói · tối đa 2 MiB/s · hạng tài nguyên 1',
    quota_bytes=2147483648,
    speed_bytes_per_second=2097152,
    access_tier=1,
    max_concurrent=1,
    daily_download_limit=1,
    updated_at=unixepoch()
WHERE plan_id='day';

UPDATE platform_subscription_plans
SET name='Vàng · 3 ngày',
    description='3 lượt tải mỗi ngày · 5 GiB toàn gói · tối đa 5 MiB/s · mở hạng 2',
    quota_bytes=5368709120,
    speed_bytes_per_second=5242880,
    access_tier=2,
    max_concurrent=2,
    daily_download_limit=3,
    updated_at=unixepoch()
WHERE plan_id='three-days';

UPDATE platform_subscription_plans
SET name='Kim cương · 7 ngày',
    description='5 lượt tải mỗi ngày · 8 GiB toàn gói · tối đa 10 MiB/s · mở hạng 3',
    quota_bytes=8589934592,
    speed_bytes_per_second=10485760,
    access_tier=3,
    max_concurrent=3,
    daily_download_limit=5,
    updated_at=unixepoch()
WHERE plan_id='seven-days';

UPDATE platform_subscription_plans
SET name='Kim cương · 1 tháng',
    description='10 lượt tải mỗi ngày · 16 GiB toàn gói · tối đa 20 MiB/s · mở toàn bộ hạng',
    quota_bytes=17179869184,
    speed_bytes_per_second=20971520,
    access_tier=4,
    max_concurrent=5,
    daily_download_limit=10,
    updated_at=unixepoch()
WHERE plan_id='month';

-- Orders that have not completed payment should use the updated offer snapshot.
UPDATE platform_subscription_orders
SET daily_download_limit=COALESCE((
  SELECT p.daily_download_limit
  FROM platform_subscription_plans p
  WHERE p.plan_id=platform_subscription_orders.plan_id
),daily_download_limit)
WHERE status='pending';
