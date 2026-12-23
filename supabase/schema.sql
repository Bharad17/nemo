-- Nemo Supabase Schema (Postgres + RLS + Storage)
-- Run in Supabase SQL Editor. Turn off Email Confirmation in Auth settings for demo convenience.

create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text,
  age_range text,
  employment text,
  occupation text,
  pay_frequency text,
  savings numeric default 0,
  other_commitments numeric default 0,
  challenges text[] default '{}',
  goals text[] default '{}',
  onboarding_step text default 'you',
  onboarded boolean default false,
  updated_at timestamptz default now()
);

create table if not exists income_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  source text not null,
  amount numeric not null,
  frequency text not null default 'monthly',
  is_primary boolean default false,
  is_estimate boolean default true,
  created_at timestamptz default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  date date not null,
  description text not null,
  amount numeric not null check (amount >= 0),
  type text not null check (type in ('income', 'expense')),
  category text not null,
  source text not null default 'manual' check (source in ('manual', 'statement', 'estimate')),
  confidence numeric,
  created_at timestamptz default now()
);

create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  month text not null,
  category text not null,
  amount numeric not null check (amount >= 0),
  unique (user_id, month, category)
);

create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  title text not null,
  target numeric not null check (target > 0),
  saved numeric default 0 check (saved >= 0),
  deadline date,
  created_at timestamptz default now()
);

create table if not exists debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  balance numeric not null default 0 check (balance >= 0),
  monthly_payment numeric not null default 0 check (monthly_payment >= 0),
  created_at timestamptz default now()
);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  title text not null default 'New chat',
  updated_at timestamptz default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations on delete cascade not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  suggestions text[] default '{}',
  created_at timestamptz default now()
);

create table if not exists notification_prefs (
  user_id uuid primary key references auth.users on delete cascade,
  budget_reminder boolean default true,
  goal_reminder boolean default true,
  spend_alert boolean default true,
  monthly_summary boolean default true
);

-- Enable RLS and create own-row policies
do $$ declare t text; begin
  foreach t in array array['profiles','income_sources','transactions','budgets','goals','debts','conversations','notification_prefs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists own on %I', t);
    execute format('create policy own on %I for all using (%s = auth.uid()) with check (%s = auth.uid())', t,
      case when t='profiles' then 'id' else 'user_id' end, case when t='profiles' then 'id' else 'user_id' end);
  end loop;
end $$;

alter table messages enable row level security;
drop policy if exists own on messages;
create policy own on messages for all
  using (exists (select 1 from conversations c where c.id = conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from conversations c where c.id = conversation_id and c.user_id = auth.uid()));

grant select, insert, update, delete on table
  profiles,
  income_sources,
  transactions,
  budgets,
  goals,
  debts,
  conversations,
  messages,
  notification_prefs
to authenticated;

-- Storage bucket for bank statements (private, per-user folder: <user_id>/<filename>)
insert into storage.buckets (id, name, public)
values ('statements', 'statements', false)
on conflict (id) do nothing;

drop policy if exists "statements_select_own" on storage.objects;
create policy "statements_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'statements' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "statements_insert_own" on storage.objects;
create policy "statements_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'statements' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "statements_delete_own" on storage.objects;
create policy "statements_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'statements' and (storage.foldername(name))[1] = auth.uid()::text);
