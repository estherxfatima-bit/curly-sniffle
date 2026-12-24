-- Phase 81: self-employed tax rate is now a per-user setting instead of a
-- fixed 25% baked into the app for everyone. Additive only — existing rows
-- get the same 25% default they were already getting, so nothing changes
-- for anyone until they edit it.
alter table user_preferences add column if not exists tax_rate numeric(4,3) not null default 0.25;
comment on column user_preferences.tax_rate is 'Self-employed tax pot rate as a decimal (0.25 = 25%), editable per user from the Finance page.';
