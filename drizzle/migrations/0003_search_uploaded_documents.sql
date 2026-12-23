-- Lets doctors search the PDFs that admins indexed. Safe to run more than once.
-- The documents tables stay closed to doctors: these two functions return only what a
-- search needs, and never file names, storage paths or who uploaded a document.

CREATE OR REPLACE FUNCTION public.can_search_documents()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.is_active_user()
    AND NOT EXISTS (
      SELECT 1 FROM public.user_permissions WHERE user_id = auth.uid() AND NOT can_search
    )
$$;

CREATE OR REPLACE FUNCTION public.searchable_documents()
RETURNS TABLE (id uuid, title text, version integer, indexed_at timestamptz, chunk_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT d.id, d.title, d.version, d.indexed_at, d.chunk_count
  FROM public.documents d
  WHERE d.status::text = 'indexed' AND public.can_search_documents()
  ORDER BY d.id
$$;

CREATE OR REPLACE FUNCTION public.searchable_passages(p_document_id uuid, p_from integer)
RETURNS TABLE (page integer, content text, embedding bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.page, c.content, c.embedding
  FROM public.document_chunks c
  JOIN public.documents d ON d.id = c.document_id
  WHERE d.id = p_document_id AND d.status::text = 'indexed' AND public.can_search_documents()
  ORDER BY c.chunk_index, c.id
  OFFSET greatest(p_from, 0) LIMIT 500
$$;

REVOKE ALL ON FUNCTION public.can_search_documents() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.searchable_documents() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.searchable_passages(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_search_documents() TO authenticated;
GRANT EXECUTE ON FUNCTION public.searchable_documents() TO authenticated;
GRANT EXECUTE ON FUNCTION public.searchable_passages(uuid, integer) TO authenticated;
