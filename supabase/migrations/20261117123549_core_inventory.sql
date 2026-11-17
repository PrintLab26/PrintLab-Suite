-- PrintLab Suite Slice 2: core Material Inventory storage only.
-- User workflows remain in Slices 4 and 5.
-- Decisions: D-041 through D-046, D-056 through D-071, D-105.

create table public.material_products (
  id uuid primary key default extensions.gen_random_uuid(),
  product_kind text not null,
  display_name text not null,
  supplier_manufacturer text,
  supplier_product_code text,
  reporting_group text,
  storage_location text not null,
  low_stock_count integer not null default 0,
  technical_notes text,
  is_archived boolean not null default false,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint material_products_kind check (product_kind in ('substrate', 'coating_adhesive')),
  constraint material_products_name_not_blank check (btrim(display_name) <> ''),
  constraint material_products_location_not_blank check (btrim(storage_location) <> ''),
  constraint material_products_low_stock_nonnegative check (low_stock_count >= 0),
  constraint material_products_version_positive check (version > 0)
);

create index material_products_kind_active_idx
  on public.material_products (product_kind, display_name)
  where not is_archived;
create index material_products_reporting_group_idx
  on public.material_products (reporting_group)
  where reporting_group is not null;

create table public.substrate_specifications (
  product_id uuid primary key references public.material_products(id) on delete restrict,
  width_mm numeric(10,3) not null,
  material_family text,
  appearance text,
  thickness_micrometres numeric(10,3),
  grammage_g_per_m2 numeric(10,3),
  treatment_specification text,
  core_diameter_mm numeric(10,3),
  face_material_code text,
  adhesive_code text,
  liner_code text,
  constraint substrate_width_positive check (width_mm > 0),
  constraint substrate_thickness_positive check (thickness_micrometres is null or thickness_micrometres > 0),
  constraint substrate_grammage_positive check (grammage_g_per_m2 is null or grammage_g_per_m2 > 0),
  constraint substrate_core_positive check (core_diameter_mm is null or core_diameter_mm > 0)
);

create index substrate_specifications_width_idx
  on public.substrate_specifications (width_mm);

create table public.coating_adhesive_specifications (
  product_id uuid primary key references public.material_products(id) on delete restrict,
  kilograms_per_container numeric(12,3) not null,
  constraint coating_container_weight_positive check (kilograms_per_container > 0)
);

create table public.substrate_stock_groups (
  id uuid primary key default extensions.gen_random_uuid(),
  product_id uuid not null references public.substrate_specifications(product_id) on delete restrict,
  metres_per_roll integer not null,
  full_roll_count integer not null default 0,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint substrate_stock_metres_positive check (metres_per_roll > 0),
  constraint substrate_stock_count_nonnegative check (full_roll_count >= 0),
  constraint substrate_stock_version_positive check (version > 0),
  unique (product_id, metres_per_roll)
);

create index substrate_stock_groups_product_id_idx
  on public.substrate_stock_groups (product_id);

create table public.coating_adhesive_stock (
  product_id uuid primary key references public.coating_adhesive_specifications(product_id) on delete restrict,
  full_container_count integer not null default 0,
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint coating_stock_count_nonnegative check (full_container_count >= 0),
  constraint coating_stock_version_positive check (version > 0)
);

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  operation_id uuid not null unique,
  occurred_at timestamptz not null default now(),
  product_id uuid not null references public.material_products(id) on delete restrict,
  substrate_stock_group_id uuid references public.substrate_stock_groups(id) on delete restrict,
  movement_type text not null,
  item_count_delta integer not null,
  before_count integer not null,
  after_count integer not null,
  metres_per_roll integer,
  metre_delta bigint,
  kilogram_delta numeric(14,3),
  reason_code text,
  reason_note text,
  actor_user_id uuid references public.user_profiles(user_id) on delete restrict,
  actor_context text not null,
  source_reference text,
  constraint inventory_movement_type check (
    movement_type in ('opening', 'receive', 'pick', 'correction', 'physical_count')
  ),
  constraint inventory_movement_nonzero check (item_count_delta <> 0),
  constraint inventory_movement_counts_nonnegative check (before_count >= 0 and after_count >= 0),
  constraint inventory_movement_arithmetic check (after_count = before_count + item_count_delta),
  constraint inventory_movement_actor_context check (
    actor_context in ('named_user', 'shared_workstation', 'system', 'import')
  ),
  constraint inventory_movement_other_reason_note check (
    reason_code <> 'other' or nullif(btrim(reason_note), '') is not null
  )
);

create index inventory_movements_product_occurred_idx
  on public.inventory_movements (product_id, occurred_at desc);
create index inventory_movements_group_occurred_idx
  on public.inventory_movements (substrate_stock_group_id, occurred_at desc)
  where substrate_stock_group_id is not null;
create index inventory_movements_type_occurred_idx
  on public.inventory_movements (movement_type, occurred_at desc);

alter table public.material_products enable row level security;
alter table public.material_products force row level security;
alter table public.substrate_specifications enable row level security;
alter table public.substrate_specifications force row level security;
alter table public.coating_adhesive_specifications enable row level security;
alter table public.coating_adhesive_specifications force row level security;
alter table public.substrate_stock_groups enable row level security;
alter table public.substrate_stock_groups force row level security;
alter table public.coating_adhesive_stock enable row level security;
alter table public.coating_adhesive_stock force row level security;
alter table public.inventory_movements enable row level security;
alter table public.inventory_movements force row level security;

create policy material_products_select_authenticated
on public.material_products for select to authenticated using (true);
create policy substrate_specifications_select_authenticated
on public.substrate_specifications for select to authenticated using (true);
create policy coating_specifications_select_authenticated
on public.coating_adhesive_specifications for select to authenticated using (true);
create policy substrate_stock_groups_select_authenticated
on public.substrate_stock_groups for select to authenticated using (true);
create policy coating_stock_select_authenticated
on public.coating_adhesive_stock for select to authenticated using (true);
create policy inventory_movements_select_authenticated
on public.inventory_movements for select to authenticated using (true);

revoke all on table public.material_products from anon, authenticated;
revoke all on table public.substrate_specifications from anon, authenticated;
revoke all on table public.coating_adhesive_specifications from anon, authenticated;
revoke all on table public.substrate_stock_groups from anon, authenticated;
revoke all on table public.coating_adhesive_stock from anon, authenticated;
revoke all on table public.inventory_movements from anon, authenticated;
grant select on table public.material_products to authenticated;
grant select on table public.substrate_specifications to authenticated;
grant select on table public.coating_adhesive_specifications to authenticated;
grant select on table public.substrate_stock_groups to authenticated;
grant select on table public.coating_adhesive_stock to authenticated;
grant select on table public.inventory_movements to authenticated;
