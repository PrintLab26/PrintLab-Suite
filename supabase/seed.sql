-- Fake development-only fixtures. Never use customer or production data here.
-- D-126: this file is safe only for the isolated development project.

insert into public.material_products (
  id, product_kind, display_name, supplier_manufacturer,
  supplier_product_code, reporting_group, storage_location,
  low_stock_count, technical_notes
) values
  ('10000000-0000-4000-8000-000000000001', 'substrate', 'DEMO PP White', 'Example Films',
   'DEMO-PPW-330', 'PP White', 'DEMO-A1', 3, 'FAKE DEVELOPMENT DATA'),
  ('10000000-0000-4000-8000-000000000002', 'coating_adhesive', 'DEMO UV Varnish', 'Example Coatings',
   'DEMO-UV-5', 'Varnish', 'DEMO-C1', 4, 'FAKE DEVELOPMENT DATA');

insert into public.substrate_specifications (
  product_id, width_mm, material_family, appearance,
  thickness_micrometres, treatment_specification, core_diameter_mm
) values (
  '10000000-0000-4000-8000-000000000001', 330, 'BOPP', 'White', 20,
  'DEMO: corona treated / heat sealable', 76
);

insert into public.substrate_stock_groups (id, product_id, metres_per_roll, full_roll_count)
values (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001', 4000, 5
);

insert into public.coating_adhesive_specifications (product_id, kilograms_per_container)
values ('10000000-0000-4000-8000-000000000002', 5);
insert into public.coating_adhesive_stock (product_id, full_container_count)
values ('10000000-0000-4000-8000-000000000002', 15);
