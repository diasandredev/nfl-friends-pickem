-- Remove legacy static/mock games seeded before automatic ESPN sync
DELETE FROM games
WHERE external_game_id IS NOT NULL
  AND external_game_id NOT LIKE 'espn:%';
