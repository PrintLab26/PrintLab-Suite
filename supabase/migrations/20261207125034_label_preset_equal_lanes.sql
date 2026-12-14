-- Preserve existing rows; enforce the rule on all new or updated presets.
alter table app_private.label_calculator_presets
  add constraint label_preset_equal_lanes
  check (labels_per_click % nullif(max_lanes, 0) = 0) not valid;
