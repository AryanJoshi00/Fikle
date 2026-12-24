-- Fickle's database (PRD 13.1). Everything lives in its own schema, which hosted
-- Postgres services such as Supabase do not expose to the internet.
create schema if not exists fickle;

-- The app switches to this role for every request made for a person. It can only
-- touch rows belonging to the account named in "fickle.account" (ACC-08, TEC-01).
do $$ begin
  if not exists (select from pg_roles where rolname = 'fickle_app') then create role fickle_app nologin; end if;
end $$;
grant fickle_app to current_user;
grant usage on schema fickle to fickle_app;

create function fickle.me() returns uuid language sql stable
  as $$ select nullif(current_setting('fickle.account', true), '')::uuid $$;

create table fickle.accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username = lower(username) and username <> ''),
  first_name text not null,
  password_hash text not null,
  role text not null default 'tester' check (role in ('tester', 'internal')),
  consent_version text,
  consent_at timestamptz,
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);

-- Sign-in only. The app role has no access to these two tables at all.
create table fickle.sessions (
  token_hash text primary key,
  account_id uuid not null references fickle.accounts on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on fickle.sessions (account_id);
create table fickle.sign_in_failures (
  key text primary key,
  failures int not null,
  last_at timestamptz not null default now(),
  blocked_until timestamptz
);

create table fickle.profiles (
  account_id uuid primary key references fickle.accounts on delete cascade,
  draft jsonb not null default '{}',   -- onboarding answers so far (ONB-01)
  safety jsonb,                        -- null until O8 is confirmed
  tastes jsonb,
  home_order jsonb,                    -- keeps Home stable for the day (HOM-06)
  updated_at timestamptz not null default now()
);
create table fickle.kitchens (
  account_id uuid primary key references fickle.accounts on delete cascade,
  items jsonb not null default '[]',
  staples jsonb not null default '[]',
  notes jsonb not null default '[]',
  staples_seen boolean not null default false,
  updated_at timestamptz not null default now()
);
create table fickle.saved_recipes (
  account_id uuid not null references fickle.accounts on delete cascade,
  recipe_id text not null,
  saved_at timestamptz not null default now(),
  primary key (account_id, recipe_id)
);
create table fickle.recipe_feedback (
  account_id uuid not null references fickle.accounts on delete cascade,
  recipe_id text not null,
  rating text check (rating in ('loved', 'liked', 'okay', 'not_liked')),
  rating_reason text,
  never_recommend boolean not null default false,
  not_now_at timestamptz,
  not_now_reason text,
  last_shown_at timestamptz,
  primary key (account_id, recipe_id)
);
create table fickle.plan_entries (
  id uuid primary key,
  account_id uuid not null references fickle.accounts on delete cascade,
  date date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack', 'dessert')),
  recipe_id text not null,
  servings int not null check (servings between 1 and 12),
  cooked boolean not null default false,
  position int not null
);
create index on fickle.plan_entries (account_id, position);
create table fickle.shopping_weeks (
  account_id uuid not null references fickle.accounts on delete cascade,
  week date not null,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, week)
);
-- PRD 13.3: the only things the pilot measures.
create table fickle.events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references fickle.accounts on delete cascade,
  kind text not null check (kind in ('onboarded', 'shown', 'opened', 'saved', 'planned', 'cooked', 'rated', 'hidden',
    'search_empty', 'kitchen_match', 'shopping_opened', 'feedback_sent')),
  recipe_id text,
  plan_entry uuid,
  at timestamptz not null default now()
);
create index on fickle.events (account_id, kind, recipe_id);
create table fickle.tester_feedback (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references fickle.accounts on delete cascade,
  type text not null check (type in ('problem', 'idea', 'recipe_issue', 'other')),
  message text not null check (length(message) between 1 and 4000),
  score int check (score between 1 and 5),
  screen text not null,
  app_version text not null,
  at timestamptz not null default now()
);

-- Row rules: each account sees and changes only its own records.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'kitchens', 'saved_recipes', 'recipe_feedback', 'plan_entries', 'shopping_weeks', 'events', 'tester_feedback'] loop
    execute format('alter table fickle.%I enable row level security', t);
    execute format('create policy own_rows on fickle.%I for all to fickle_app using (account_id = fickle.me()) with check (account_id = fickle.me())', t);
    execute format('grant select, insert, update, delete on fickle.%I to fickle_app', t);
  end loop;
end $$;
alter table fickle.accounts enable row level security;
alter table fickle.sessions enable row level security;
alter table fickle.sign_in_failures enable row level security;
create policy own_account_read on fickle.accounts for select to fickle_app using (id = fickle.me());
create policy own_account_update on fickle.accounts for update to fickle_app using (id = fickle.me()) with check (id = fickle.me());
grant select (id, username, first_name, role, consent_version, consent_at, onboarded_at) on fickle.accounts to fickle_app;
grant update (consent_version, consent_at, onboarded_at) on fickle.accounts to fickle_app;
