create table if not exists public.site_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 100),
  category text not null check (length(trim(category)) between 1 and 60),
  image text not null check (image ~ '^(https://|assets/images/)'),
  price numeric(12,2) check (price >= 0 and price <= 10000000),
  unit text not null default 'piece' check (length(trim(unit)) between 1 and 30),
  created_at timestamptz not null default now()
);

alter table public.site_admins enable row level security;
alter table public.products enable row level security;
revoke all on public.site_admins from anon, authenticated;
grant select on public.site_admins to authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;

create policy "Admins can read their own membership" on public.site_admins
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Anyone can read products" on public.products
  for select to anon, authenticated using (true);
create policy "Approved admins can insert products" on public.products
  for insert to authenticated with check (exists (select 1 from public.site_admins where user_id = (select auth.uid())));
create policy "Approved admins can update products" on public.products
  for update to authenticated
  using (exists (select 1 from public.site_admins where user_id = (select auth.uid())))
  with check (exists (select 1 from public.site_admins where user_id = (select auth.uid())));
create policy "Approved admins can delete products" on public.products
  for delete to authenticated using (exists (select 1 from public.site_admins where user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "Approved admins can upload product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and exists (select 1 from public.site_admins where user_id = (select auth.uid())));
create policy "Approved admins can remove product images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and exists (select 1 from public.site_admins where user_id = (select auth.uid())));

insert into public.products (id, title, category, image) values
('00000000-0000-4000-8000-000000000001', 'Bamboo Charcoal Panels', 'Wall finishes', 'assets/images/bamboo-charcoal-panels.jpg'),
('00000000-0000-4000-8000-000000000002', 'Louvers', 'Wall finishes', 'assets/images/interior-louvers.jpg'),
('00000000-0000-4000-8000-000000000003', 'WPC Panels', 'Wall finishes', 'assets/images/wpc-wall-panels.jpg'),
('00000000-0000-4000-8000-000000000004', 'WPC Louvers', 'Wall finishes', 'assets/images/wpc-louvers.jpg'),
('00000000-0000-4000-8000-000000000005', 'Aluminum Skirting Board', 'Details & lighting', 'assets/images/aluminum-skirting-board.jpg'),
('00000000-0000-4000-8000-000000000006', 'Seamless Boards', 'Wall finishes', 'assets/images/seamless-boards.jpg'),
('00000000-0000-4000-8000-000000000007', 'PU Stone Boards', 'Wall finishes', 'assets/images/pu-stone-boards.jpg'),
('00000000-0000-4000-8000-000000000008', 'LED Skirt Aluminum', 'Details & lighting', 'assets/images/led-aluminum-skirting.jpg'),
('00000000-0000-4000-8000-000000000009', 'Aluminum Decorative Strips', 'Details & lighting', 'assets/images/aluminum-decorative-strips.jpg'),
('00000000-0000-4000-8000-000000000010', 'LED Strips', 'Details & lighting', 'assets/images/led-strips.jpg'),
('00000000-0000-4000-8000-000000000011', 'Exterior Cladding Materials', 'Exterior', 'assets/images/exterior-cladding.jpg'),
('00000000-0000-4000-8000-000000000012', 'UV Marble Sheets', 'Wall finishes', 'assets/images/uv-marble-sheets.jpg'),
('00000000-0000-4000-8000-000000000013', 'Flooring Material', 'Flooring & mirrors', 'assets/images/flooring-material.jpg'),
('00000000-0000-4000-8000-000000000014', 'Vanity Mirror', 'Flooring & mirrors', 'assets/images/vanity-mirror.jpg')
on conflict (id) do nothing;