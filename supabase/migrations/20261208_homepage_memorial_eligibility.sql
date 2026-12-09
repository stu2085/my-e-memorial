BEGIN;

ALTER TABLE public.memorials
ADD COLUMN IF NOT EXISTS exclude_from_homepage
boolean NOT NULL DEFAULT false;

UPDATE public.memorials
SET exclude_from_homepage = true
WHERE slug = 'daniel-james-whitmore';

COMMIT;