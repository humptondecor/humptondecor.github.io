alter table public.products
  add column if not exists material text check (material in (
    'bamboo-charcoal', 'louvers', 'wpc-panels', 'wpc-louvers', 'aluminum-skirting',
    'seamless-boards', 'pu-stone-boards', 'led-skirt-aluminum', 'aluminum-decorative-strips',
    'led-strips', 'exterior-cladding', 'uv-marble-sheets', 'flooring', 'vanity-mirrors'
  )),
  add column if not exists code text check (code ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$'),
  add column if not exists "imageId" text check ("imageId" ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$');

create unique index if not exists products_code_unique on public.products (lower(code)) where code is not null;
create index if not exists products_material_index on public.products (material);

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass and conname = 'material_product_identifiers') then
    alter table public.products add constraint material_product_identifiers
      check (material is null or (code is not null and "imageId" is not null));
  end if;
end;
$$;

insert into public.products (id, title, category, image, price, unit, material, code, "imageId")
select
  ('10000000-0000-4000-8000-' || lpad((category.category_index * 20 + variant.number)::text, 12, '0'))::uuid,
  category.title || ' ' || lpad(variant.number::text, 3, '0'),
  category.group_name,
  'assets/images/product-placeholder.svg', null, 'piece', category.slug,
  category.prefix || '-' || lpad(variant.number::text, 3, '0'),
  category.prefix || '-IMG-' || lpad(variant.number::text, 3, '0')
from (values
  (0, 'Bamboo Charcoal Panels', 'Wall finishes', 'bamboo-charcoal', 'BC'),
  (1, 'Louvers', 'Wall finishes', 'louvers', 'LV'),
  (2, 'WPC Panels', 'Wall finishes', 'wpc-panels', 'WP'),
  (3, 'WPC Louvers', 'Wall finishes', 'wpc-louvers', 'WL'),
  (4, 'Aluminum Skirting Board', 'Details & lighting', 'aluminum-skirting', 'AS'),
  (5, 'Seamless Boards', 'Wall finishes', 'seamless-boards', 'SB'),
  (6, 'PU Stone Boards', 'Wall finishes', 'pu-stone-boards', 'PS'),
  (7, 'LED Skirt Aluminum', 'Details & lighting', 'led-skirt-aluminum', 'LSA'),
  (8, 'Aluminum Decorative Strips', 'Details & lighting', 'aluminum-decorative-strips', 'ADS'),
  (9, 'LED Strips', 'Details & lighting', 'led-strips', 'LED'),
  (10, 'Exterior Cladding Materials', 'Exterior', 'exterior-cladding', 'EC'),
  (11, 'UV Marble Sheets', 'Wall finishes', 'uv-marble-sheets', 'UV'),
  (12, 'Flooring Material', 'Flooring & mirrors', 'flooring', 'FL'),
  (13, 'Vanity Mirror', 'Flooring & mirrors', 'vanity-mirrors', 'VM')
) as category(category_index, title, group_name, slug, prefix)
cross join generate_series(1, 20) as variant(number)
on conflict (id) do nothing;