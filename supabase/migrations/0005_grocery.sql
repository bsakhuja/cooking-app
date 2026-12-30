-- The grocery list is derived from the plan, so this table only holds check-offs and hand-added items.
alter table grocery_items add column week_start date;
alter table grocery_items add column item_key text;
alter table grocery_items add column manual boolean not null default false;
create unique index grocery_items_week_key on grocery_items (household_id, week_start, item_key);
