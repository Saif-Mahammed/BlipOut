alter table community_posts
  add column if not exists like_count integer not null default 0;
