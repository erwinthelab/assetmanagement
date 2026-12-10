-- Run this SQL in your Supabase SQL Editor to create/update the required tables and policies

CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY,
    data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS borrow_history (
    id TEXT PRIMARY KEY,
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_borrow_history_asset_id ON borrow_history(asset_id);
CREATE INDEX IF NOT EXISTS idx_borrow_history_checkout_time ON borrow_history(checkout_time DESC);

-- Enable Row Level Security with policies for client-side access
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read" ON assets;
DROP POLICY IF EXISTS "Allow all insert" ON assets;
DROP POLICY IF EXISTS "Allow all update" ON assets;
CREATE POLICY "Allow all read" ON assets FOR SELECT USING (true);
CREATE POLICY "Allow all insert" ON assets FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all update" ON assets FOR UPDATE USING (true) WITH CHECK (true);

ALTER TABLE borrow_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all borrow_history select" ON borrow_history;
DROP POLICY IF EXISTS "Allow all borrow_history insert" ON borrow_history;
DROP POLICY IF EXISTS "Allow all borrow_history update" ON borrow_history;
DROP POLICY IF EXISTS "Allow all borrow_history delete" ON borrow_history;
CREATE POLICY "Allow all borrow_history select" ON borrow_history FOR SELECT USING (true);
CREATE POLICY "Allow all borrow_history insert" ON borrow_history FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow all borrow_history update" ON borrow_history FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow all borrow_history delete" ON borrow_history FOR DELETE USING (true);
