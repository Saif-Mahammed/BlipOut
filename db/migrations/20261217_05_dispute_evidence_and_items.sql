-- Store customer-selected affected items and photo/video evidence on disputes.
alter table disputes
  add column if not exists evidence_json jsonb,
  add column if not exists affected_items_json jsonb;
