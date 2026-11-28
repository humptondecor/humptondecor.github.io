begin;

create schema if not exists catalogue_archive;
revoke all on schema catalogue_archive from public, anon, authenticated;
create table if not exists catalogue_archive.products_before_final_catalogue
  as select * from public.products with no data;
create unique index if not exists products_before_final_catalogue_id
  on catalogue_archive.products_before_final_catalogue (id);
revoke all on catalogue_archive.products_before_final_catalogue from public, anon, authenticated;
create table if not exists catalogue_archive.migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);
revoke all on catalogue_archive.migrations from public, anon, authenticated;

do $migration$
begin
  if exists (select 1 from catalogue_archive.migrations where name = 'final-catalogue-v1') then
    return;
  end if;

  lock table public.products in share row exclusive mode;
  insert into catalogue_archive.products_before_final_catalogue
    select * from public.products on conflict (id) do nothing;

  create temporary table final_materials (
    seed_index integer primary key,
    title text not null,
    group_name text not null,
    slug text not null,
    image text not null,
    prefix text not null,
    previous_title text
  ) on commit drop;

  insert into final_materials values
    (0, 'Bamboo Charcoal Panels', 'Wall Panels', 'bamboo-charcoal', 'bamboo-charcoal-panels.jpg', 'BC', 'Bamboo Charcoal Panels'),
    (3, 'WPC Fluted Panels', 'Wall Panels', 'wpc-louvers', 'wpc-louvers.jpg', 'WL', 'WPC Louvers'),
    (1, 'PVC Fluted Panels', 'Wall Panels', 'louvers', 'interior-louvers.jpg', 'LV', 'Louvers'),
    (14, 'Flexible Soft Stone Panels', 'Wall Panels', 'flexible-soft-stone', 'product-placeholder.svg', 'FSS', null),
    (6, 'PU Stone Panels', 'Wall Panels', 'pu-stone-boards', 'pu-stone-boards.jpg', 'PS', 'PU Stone Boards'),
    (11, 'UV Marble Sheets', 'Wall Panels', 'uv-marble-sheets', 'uv-marble-sheets.jpg', 'UV', 'UV Marble Sheets'),
    (15, 'Acrylic Sheets', 'Wall Panels', 'acrylic-sheets', 'product-placeholder.svg', 'AC', null),
    (16, 'Aluminium Honey Comb Panels', 'Ceiling Panels', 'aluminium-honey-comb', 'product-placeholder.svg', 'AHC', null),
    (17, 'PVC Ceiling Panels', 'Ceiling Panels', 'pvc-ceiling-panels', 'product-placeholder.svg', 'PC', null),
    (18, 'Sofit Panels', 'Ceiling Panels', 'sofit-panels', 'product-placeholder.svg', 'SO', null),
    (12, 'SPC Flooring', 'Flooring', 'flooring', 'flooring-material.jpg', 'FL', 'Flooring Material'),
    (4, 'Aluminium Skirting', 'Flooring', 'aluminum-skirting', 'aluminum-skirting-board.jpg', 'AS', 'Aluminum Skirting Board'),
    (8, 'Aluminium Alloy Decorative Strings', 'Accessories', 'aluminum-decorative-strips', 'aluminum-decorative-strips.jpg', 'ADS', 'Aluminum Decorative Strips'),
    (19, 'Honey Comb Aluminium Channels', 'Accessories', 'honey-comb-aluminium-channels', 'product-placeholder.svg', 'HC', null),
    (20, 'Fasteners', 'Accessories', 'fasteners', 'product-placeholder.svg', 'FA', null);

  alter table public.products drop constraint if exists products_material_check;

  delete from public.products
  where material in ('wpc-panels', 'seamless-boards', 'led-skirt-aluminum', 'led-strips', 'exterior-cladding', 'vanity-mirrors')
    or id in (
      '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000006',
      '00000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000010',
      '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000014'
    );

  update public.products as product
  set title = collection.title, category = collection.group_name
  from final_materials as collection
  where product.material is null
    and product.id = ('00000000-0000-4000-8000-' || lpad((collection.seed_index + 1)::text, 12, '0'))::uuid;

  update public.products as product
  set category = collection.group_name,
      title = case
        when product.title = collection.previous_title then collection.title
        when product.title ~ ('^' || collection.previous_title || ' [0-9]{3}$') then collection.title || right(product.title, 4)
        else product.title
      end
  from final_materials as collection
  where product.material = collection.slug;

  insert into public.products (id, title, category, image, price, unit)
  select ('00000000-0000-4000-8000-' || lpad((collection.seed_index + 1)::text, 12, '0'))::uuid,
         collection.title, collection.group_name, 'assets/images/' || collection.image, null, 'piece'
  from final_materials as collection
  where collection.previous_title is null
  on conflict (id) do nothing;

  insert into public.products (id, title, category, image, price, unit, material, code, "imageId")
  select ('10000000-0000-4000-8000-' || lpad((collection.seed_index * 20 + variant.number)::text, 12, '0'))::uuid,
         collection.title || ' ' || lpad(variant.number::text, 3, '0'), collection.group_name,
         'assets/images/product-placeholder.svg', null, 'piece', collection.slug,
         collection.prefix || '-' || lpad(variant.number::text, 3, '0'),
         collection.prefix || '-IMG-' || lpad(variant.number::text, 3, '0')
  from final_materials as collection
  cross join generate_series(1, 20) as variant(number)
  where collection.previous_title is null
  on conflict (id) do nothing;

  alter table public.products add constraint products_material_check check (material in (
    'bamboo-charcoal', 'wpc-louvers', 'louvers', 'flexible-soft-stone', 'pu-stone-boards',
    'uv-marble-sheets', 'acrylic-sheets', 'aluminium-honey-comb', 'pvc-ceiling-panels',
    'sofit-panels', 'flooring', 'aluminum-skirting', 'aluminum-decorative-strips',
    'honey-comb-aluminium-channels', 'fasteners'
  ));

  insert into catalogue_archive.migrations (name) values ('final-catalogue-v1');
end;
$migration$;

update public.products set category = 'Wall Panels' where category = 'Wall panel';

commit;