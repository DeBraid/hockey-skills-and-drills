-- 014: 2026-27 game-jersey numbers for the U11 Stars roster.
-- Safe to run more than once. Updates active players on team "stars" only.
-- Matches the first name and last initial already stored on the roster.
-- Does not add players, and does not change U11 Select or any other team.
-- A sweater is listed only when one public name maps to it.
-- Shared initials and first names that are not already public are omitted.

DO $migration$
DECLARE
  chg record;
BEGIN
  CREATE TEMP TABLE _official (
    norm_first text NOT NULL,
    initial text NOT NULL,
    number integer NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _official (norm_first, initial, number) VALUES
    ('will', 'B', 3),
    ('william', 'B', 3),
    ('knox', 'M', 4),
    ('jack', 'E', 6),
    ('annika', 'H', 8),
    ('xavier', 'G', 10),
    ('carson', 'D', 16);

  CREATE TEMP TABLE _roster ON COMMIT DROP AS
  SELECT
    id,
    number AS old_number,
    first_name,
    upper(coalesce(left(regexp_replace(last_initial, '[^[:alpha:]]', '', 'g'), 1), '')) AS initial,
    lower(regexp_replace(first_name, '[^[:alpha:]]', '', 'g')) AS norm_first
  FROM players
  WHERE team_id = 'stars' AND active;

  CREATE TEMP TABLE _hits ON COMMIT DROP AS
  SELECT r.id, r.old_number, r.first_name, r.initial, o.number AS new_number
  FROM _roster r
  JOIN _official o
    ON r.norm_first = o.norm_first
   AND (o.initial = '' OR r.initial = o.initial);

  CREATE TEMP TABLE _unique ON COMMIT DROP AS
  SELECT h.id, h.old_number, h.first_name, h.initial, h.new_number
  FROM _hits h
  WHERE (SELECT count(DISTINCT h2.new_number) FROM _hits h2 WHERE h2.id = h.id) = 1
    AND (SELECT count(DISTINCT h3.id) FROM _hits h3 WHERE h3.new_number = h.new_number) = 1;

  FOR chg IN
    SELECT id, old_number, first_name, initial, new_number
    FROM _unique
    WHERE old_number IS DISTINCT FROM new_number
    ORDER BY new_number, id
  LOOP
    UPDATE players
    SET number = chg.new_number
    WHERE id = chg.id AND team_id = 'stars' AND active;
    RAISE NOTICE 'stars roster % %: % -> %', chg.first_name, chg.initial, chg.old_number, chg.new_number;
  END LOOP;

  FOR chg IN
    SELECT first_name, initial, old_number
    FROM _roster
    WHERE id NOT IN (SELECT id FROM _unique)
    ORDER BY old_number, first_name
  LOOP
    RAISE NOTICE 'left unchanged % % number %', chg.first_name, chg.initial, chg.old_number;
  END LOOP;

  FOR chg IN
    SELECT DISTINCT number
    FROM _official o
    WHERE NOT EXISTS (SELECT 1 FROM _unique u WHERE u.new_number = o.number)
    ORDER BY number
  LOOP
    RAISE NOTICE 'no roster match for number %', chg.number;
  END LOOP;
END
$migration$;
