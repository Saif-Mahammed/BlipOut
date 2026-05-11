alter table stores
  add column if not exists logo_url text default null,
  add column if not exists banner_url text default null;

create index if not exists idx_product_images_product_sort
  on product_images(product_id, sort_order);
