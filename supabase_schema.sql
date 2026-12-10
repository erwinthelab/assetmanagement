-- Run this SQL in your Supabase SQL Editor to create/update the required tables, grants, and RLS policies

CREATE TABLE IF NOT EXISTS public.assets (
    id TEXT PRIMARY KEY,
    data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.borrow_history (
    id TEXT PRIMARY KEY,
    asset_id TEXT NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
    asset_name TEXT NOT NULL,
    borrow_type TEXT NOT NULL DEFAULT 'INTERNAL',
    borrower_name TEXT NOT NULL,
    destination TEXT,
    checkout_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    checkin_time TIMESTAMPTZ,
    checkout_missing_components JSONB NOT NULL DEFAULT '[]'::jsonb,
    missing_components JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_borrow_history_asset_id ON public.borrow_history(asset_id);
CREATE INDEX IF NOT EXISTS idx_borrow_history_checkout_time ON public.borrow_history(checkout_time DESC);

-- Grant table privileges to Supabase API roles (fixes "permission denied for table borrow_history")
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.assets TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.borrow_history TO anon, authenticated;

-- Enable Row Level Security with policies for client-side access
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read" ON public.assets;
DROP POLICY IF EXISTS "Allow all insert" ON public.assets;
DROP POLICY IF EXISTS "Allow all update" ON public.assets;
CREATE POLICY "Allow all read" ON public.assets FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow all insert" ON public.assets FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Allow all update" ON public.assets FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.borrow_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all borrow_history select" ON public.borrow_history;
DROP POLICY IF EXISTS "Allow all borrow_history insert" ON public.borrow_history;
DROP POLICY IF EXISTS "Allow all borrow_history update" ON public.borrow_history;
DROP POLICY IF EXISTS "Allow all borrow_history delete" ON public.borrow_history;
CREATE POLICY "Allow all borrow_history select" ON public.borrow_history FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow all borrow_history insert" ON public.borrow_history FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Allow all borrow_history update" ON public.borrow_history FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow all borrow_history delete" ON public.borrow_history FOR DELETE TO anon, authenticated USING (true);

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
