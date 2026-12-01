-- Migration: Separate Thela items and reservations with 5 INR BlipOut fee and OTP verification
-- Created: 2026-12-01

BEGIN;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS thela_area text,
  ADD COLUMN IF NOT EXISTS thela_address text;

CREATE TABLE IF NOT EXISTS thela_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thela_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'Vegetables',
  price_paise integer NOT NULL CHECK (price_paise >= 0),
  unit text NOT NULL DEFAULT 'kg',
  stock_qty integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  image_url text,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_thela_items_vendor
  ON thela_items(thela_user_id, is_active, deleted_at, created_at desc);

CREATE TABLE IF NOT EXISTS thela_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thela_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  thela_item_id uuid NOT NULL REFERENCES thela_items(id) ON DELETE CASCADE,
  customer_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity > 0),
  item_price_paise integer NOT NULL CHECK (item_price_paise >= 0),
  reservation_fee_paise integer NOT NULL DEFAULT 500 CHECK (reservation_fee_paise >= 0),
  otp_code text NOT NULL,
  status text NOT NULL DEFAULT 'reserved',
  payment_method text NOT NULL DEFAULT 'wallet',
  gateway_order_id text,
  gateway_payment_id text,
  customer_note text,
  fulfilled_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_thela_reservations_vendor
  ON thela_reservations(thela_user_id, status, created_at desc);

CREATE INDEX IF NOT EXISTS idx_thela_reservations_customer
  ON thela_reservations(customer_user_id, created_at desc);

CREATE INDEX IF NOT EXISTS idx_thela_reservations_otp
  ON thela_reservations(thela_user_id, otp_code, status);

COMMIT;
