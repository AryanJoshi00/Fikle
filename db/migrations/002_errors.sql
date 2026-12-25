-- What went wrong, where and how often (TEC-14). It never says who it happened to or what they typed,
-- so it holds nothing personal. The role used for people's requests can't open it.
create table fickle.errors (
  day date not null,
  version text not null,
  source text not null check (source in ('page', 'request', 'change', 'phone')),
  place text not null,
  name text not null,
  spot text not null,
  times int not null default 1,
  last_at timestamptz not null default now(),
  primary key (day, version, source, place, name, spot)
);
alter table fickle.errors enable row level security;
