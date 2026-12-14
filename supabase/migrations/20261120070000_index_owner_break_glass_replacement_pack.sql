-- Cover the replacement-pack foreign key added by Slice 3R-4.
create index if not exists owner_break_glass_details_replacement_pack_idx
  on public.owner_break_glass_details (replacement_pack_id);
