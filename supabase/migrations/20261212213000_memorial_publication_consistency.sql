ALTER TABLE public.memorials
ADD CONSTRAINT memorials_publication_consistency
CHECK (
    is_published IS NOT TRUE
    OR is_draft IS FALSE
);
