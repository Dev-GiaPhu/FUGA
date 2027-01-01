-- Track official store price and editorial value so asset tiers reflect both cost and use.
ALTER TABLE platform_assets
  ADD COLUMN source_price_vnd INTEGER NOT NULL DEFAULT 0
  CHECK (source_price_vnd BETWEEN 0 AND 1000000000);

ALTER TABLE platform_assets
  ADD COLUMN value_rating INTEGER NOT NULL DEFAULT 3
  CHECK (value_rating BETWEEN 1 AND 5);

-- Curated 2D art and interface packages should not all remain in the entry tier.
-- Admins can still adjust each asset based on its listed price and practical value.
UPDATE platform_assets
SET required_tier=2, updated_at=unixepoch()
WHERE required_tier=1 AND category IN ('2D','Giao diện');
