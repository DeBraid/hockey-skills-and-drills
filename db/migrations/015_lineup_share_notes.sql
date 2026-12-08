-- 015: coach's notes stay off public share links unless a coach opts in.
-- Default false, so existing lineups and existing share links hide notes.
-- This does not turn any share link on and does not copy notes onto a link.
-- Apply this before deploying the app that reads lineups.share_notes.
-- The previous app ignores the new column, so the site keeps working until that deploy.
ALTER TABLE lineups ADD COLUMN IF NOT EXISTS share_notes boolean NOT NULL DEFAULT false;
