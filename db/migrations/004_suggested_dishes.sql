-- PLN-14: dishes suggested by "Plan my week" may be swapped for others until the person keeps them.
-- It only adds a column, so the version of Fickle that is already online keeps working before and after this runs.
alter table fickle.plan_entries add column flexible boolean not null default false;
