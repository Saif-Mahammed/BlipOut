create extension if not exists pg_trgm;

alter table products
  add column if not exists search_vector tsvector
  generated always as (
    to_tsvector(
      'simple',
      coalesce(name, '') || ' ' || coalesce(description, '')
    )
  ) stored;

create index if not exists idx_products_search_vector
  on products
  using gin(search_vector);

create index if not exists idx_products_name_trgm
  on products
  using gin(name gin_trgm_ops);
