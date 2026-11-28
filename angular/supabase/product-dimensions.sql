alter table public.products
  add column if not exists dimensions text
  check (char_length(dimensions) <= 100);