-- Campaigns are free from 2026-12: broadcasts, AI drafts and the automatic
-- birthday / "we miss you" messages no longer need is_premium.
--
-- The automatic sweeps used to require BOTH is_premium AND crons_enabled.
-- Dropping the premium half on its own would switch automatic messages ON,
-- overnight, for every café that never had premium (crons_enabled defaults
-- to TRUE), and their customers would start getting pushes their café never
-- chose. So those cafés keep them off, exactly as they effectively were;
-- the owner turns them on from Campaigns. Cafés created after this keep the
-- column default (on).
--
-- is_premium itself stays: the admin dashboard still shows and sets it, and
-- it is the obvious hook if billing ever returns. Nothing gates on it now.

UPDATE merchants SET crons_enabled = FALSE WHERE is_premium = FALSE;
