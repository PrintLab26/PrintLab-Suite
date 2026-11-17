-- D-060 and D-070: only approved correction reasons may enter movement history.
alter table public.inventory_movements
add constraint inventory_movement_reason_matches_type check (
  (movement_type = 'physical_count' and reason_code = 'physical_count_correction')
  or (
    movement_type = 'correction'
    and reason_code in (
      'physical_count_correction', 'missed_scan', 'damaged_discarded',
      'incorrect_receipt', 'other'
    )
  )
  or (movement_type in ('opening', 'receive', 'pick') and reason_code is null)
);
