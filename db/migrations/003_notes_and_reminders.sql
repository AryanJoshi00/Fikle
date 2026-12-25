-- Extra changes made by aj in the aj-uiux branch (PRD DEC-29). They only add things,
-- so the version of Fickle that is already online keeps working before and after this runs.

-- KIT-05: whether this person has been asked about whole spices. People who set up their staples earlier have not.
alter table fickle.kitchens add column spices_seen boolean not null default false;

-- HOM-11: which recipe and day a "start ahead" reminder was ticked off for, so that changing the dish brings it back.
alter table fickle.plan_entries add column started_for text;

-- RCP-12: a person's own words about a recipe. Kept apart from ratings, so that Reset learning leaves them alone.
create table fickle.recipe_notes (
  account_id uuid not null references fickle.accounts on delete cascade,
  recipe_id text not null,
  note text not null check (length(note) between 1 and 1000),
  updated_at timestamptz not null default now(),
  primary key (account_id, recipe_id)
);
alter table fickle.recipe_notes enable row level security;
create policy own_rows on fickle.recipe_notes for all to fickle_app using (account_id = fickle.me()) with check (account_id = fickle.me());
grant select, insert, update, delete on fickle.recipe_notes to fickle_app;
