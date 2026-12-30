-- Lets the assistant's access token add recipes (from a photo or pasted text). Still no update or delete,
-- and it cannot set ratings, cooked marks or photo counts.
create policy token_add on recipes for insert to anon with check (household_id = token_household());
grant insert (household_id, id, title, source_url, source_name, source_type, ingredients, steps, tags, servings, total_minutes, notes) on recipes to anon;
