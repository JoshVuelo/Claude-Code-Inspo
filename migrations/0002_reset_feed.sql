-- Feed was refocused on buildable ideas (no news sources, stricter scoring).
-- Drop unswiped items so they are re-ingested and re-scored; swiped items stay.
DELETE FROM items WHERE id NOT IN (SELECT item_id FROM swipes);
