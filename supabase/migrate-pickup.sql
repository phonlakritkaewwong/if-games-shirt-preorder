alter table public.settings add column pickup_info text not null default '' check (char_length(pickup_info) <= 500);
