-- The stamp icon a café picks in setup step 1, next to its card colour.
--
-- The colour already had a home (merchants.brand_color, since 001). The icon
-- needs one too, because step 1 comes BEFORE the café has an offer, and a
-- program's own design (loyalty_programs.config_json.design) cannot exist
-- yet. When the offer is created it copies colour + icon into its design.
--
-- Values are STAMP_CHOICES from packages/shared/src/card-art.ts: an icon id,
-- or 'custom' for the café's uploaded stamp image (merchant_assets kind
-- 'stamp'). Validated in the api, not by an ENUM: a new icon should never
-- need a table rebuild.
--
-- Nullable, no default. NULL means "never chosen in step 1", and is how the
-- api tells a café that picked a colour apart from the old brand_color
-- default of '#000000', which every café created before this has.

ALTER TABLE merchants ADD COLUMN stamp_icon VARCHAR(20) NULL AFTER brand_color;
