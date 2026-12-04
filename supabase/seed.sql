-- AniScroll Chat — default rooms
--
-- Run after 0001_init.sql. Safe to run more than once.

insert into public.rooms (id, name, description, position)
values
  ('lounge', 'The Lounge', 'Say hello, talk about anything.', 0),
  ('anime', 'Anime', 'Seasonal picks, rewatches, and hot takes.', 1),
  ('manga', 'Manga & Novels', 'Panels, pages, and reading recommendations.', 2)
on conflict (id) do update
  set name = excluded.name,
      description = excluded.description,
      position = excluded.position;
