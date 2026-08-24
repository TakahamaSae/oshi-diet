-- Run once against an existing Cloudflare D1 database.
-- Do not run this file more than once on the same database.
ALTER TABLE app_profiles ADD COLUMN display_preset TEXT NOT NULL DEFAULT 'sakura';
ALTER TABLE app_profiles ADD COLUMN font_family TEXT NOT NULL DEFAULT 'rounded';
ALTER TABLE app_profiles ADD COLUMN font_size TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE app_profiles ADD COLUMN density TEXT NOT NULL DEFAULT 'standard';
