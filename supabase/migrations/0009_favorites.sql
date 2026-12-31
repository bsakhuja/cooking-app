-- Favorite recipes, shared by the household. Safe to run more than once.
alter table recipes add column if not exists favorite boolean not null default false;
