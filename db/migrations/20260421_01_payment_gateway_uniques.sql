create unique index if not exists idx_payments_gateway_provider_txn
  on payments (gateway_provider, gateway_txn_id)
  where gateway_txn_id is not null;
