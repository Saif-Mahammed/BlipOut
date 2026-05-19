-- TCS (Tax Collected at Source) implementation
-- Adds GST TCS (Section 52 CGST Act) and Income Tax TCS (Section 194-O)
-- Both are disabled by default; admin enables via Configuration panel

insert into tax_configurations (code, name, is_enabled, rate, metadata_json)
values
  (
    'tcs_gst',
    'TCS — GST (Sec. 52 CGST Act)',
    false,
    1.00,
    '{"legal_ref": "Section 52, CGST Act 2017", "applies_to": "seller_taxable_supply", "remit_to": "GST_authority", "description": "Tax Collected at Source on net taxable supply value of sellers. 0.5% CGST + 0.5% SGST. Deducted from seller payout."}'::jsonb
  ),
  (
    'tcs_it',
    'TCS — Income Tax (Sec. 194-O)',
    false,
    1.00,
    '{"legal_ref": "Section 194-O, Income Tax Act 1961", "applies_to": "seller_gross_payout", "remit_to": "income_tax_dept", "description": "Tax Collected at Source on seller gross payout. Deducted from seller payout and remitted to Income Tax department."}'::jsonb
  )
on conflict (code) do nothing;

-- Track TCS amounts per order for compliance reporting
alter table orders
  add column if not exists tcs_gst_amount  numeric(12, 2) not null default 0,
  add column if not exists tcs_it_amount   numeric(12, 2) not null default 0;
