-- What kind of business a café is, picked from chips at signup.
--
-- Values are card-template ids from packages/shared/src/card-templates.ts
-- ('cafe', 'barber-shop', 'gym', ...) plus 'other', so setup can open the
-- matching template without a lookup table. Validated in the api against
-- BUSINESS_TYPES in packages/shared/src/contracts.ts, not by an ENUM here:
-- adding a trade should be a one-line change in shared, never a table
-- rebuild.
--
-- Nullable, with no default: every café created before this migration has no
-- type, and "unknown" is the honest value for them.

ALTER TABLE merchants ADD COLUMN business_type VARCHAR(40) NULL AFTER business_name;
