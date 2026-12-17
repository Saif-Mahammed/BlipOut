-- AI-guided dispute Q&A, OpenAI voice call transcript, and 10m/15m seller SLA escalation.
alter table disputes
  add column if not exists ai_questions_json jsonb,
  add column if not exists ai_call_transcript_json jsonb,
  add column if not exists ai_call_summary text,
  add column if not exists seller_notified_at timestamptz,
  add column if not exists seller_call_triggered_at timestamptz,
  add column if not exists seller_deadline_at timestamptz,
  add column if not exists escalated_to_telegram_at timestamptz;

create index if not exists idx_disputes_seller_sla
  on disputes(status, seller_deadline_at)
  where escalated_to_telegram_at is null and deleted_at is null;
