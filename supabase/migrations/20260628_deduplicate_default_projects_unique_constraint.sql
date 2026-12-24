-- Fix: Prevent duplicate project names per user
-- Problem: Race condition in auto-creation logic created multiple projects with the same name
-- Affected: 3 users with 38 duplicate "Default Project" entries total

-- Step 1: Deduplicate existing projects -- keep the oldest per (user_id, name), delete rest
WITH duplicates AS (
  SELECT user_id, name
  FROM public.projects
  GROUP BY user_id, name
  HAVING COUNT(*) > 1
),
keep AS (
  SELECT p.id
  FROM public.projects p
  INNER JOIN duplicates d ON p.user_id = d.user_id AND p.name = d.name
  WHERE p.created_at = (
    SELECT MIN(p2.created_at)
    FROM public.projects p2
    WHERE p2.user_id = p.user_id AND p2.name = p.name
  )
)
DELETE FROM public.projects
WHERE id NOT IN (SELECT id FROM keep)
  AND (user_id, name) IN (SELECT user_id, name FROM duplicates);

-- Step 2: Add unique constraint to prevent future duplicates
CREATE UNIQUE INDEX idx_projects_user_name_unique ON public.projects (user_id, name);
