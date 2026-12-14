'use client';
import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Asset, BorrowLog, DamageReport } from '@/types';
import { initialData } from './data';
import { supabase } from './supabase';

export interface SyncResult {
  ok: boolean;
  error?: string;
}

interface SupabaseAssetRow {
  id: string;
  data: Omit<Asset, 'id'> & Partial<Pick<Asset, 'id'>>;
}

interface BorrowHistoryRow {
  id: string;
  asset_id: string;
  asset_name: string;
  borrow_type: 'INTERNAL' | 'EXTERNAL';
  borrower_name: string;
  destination: string | null;
  checkout_time: string;
  checkin_time: string | null;
  checkout_missing_components: string[] | null;
  missing_components: string[] | null;
}

interface AssetContextType {
  assets: Asset[];
  addAsset: (newAsset: Asset) => Promise<SyncResult>;
  updateAssetStatus: (id: string, status: Asset['status']) => Promise<SyncResult>;
  updateAssetMaintenanceLocation: (id: string, location: 'DI_CABANG' | 'SEDANG_DIPERBAIKI') => Promise<SyncResult>;
  updateAssetWithLog: (
    id: string,
    status: Asset['status'],
    log?: BorrowLog,
    missingComponents?: string[]
  ) => Promise<SyncResult>;
  updateMultipleAssetsWithLog: (
    updates: { id: string; status: Asset['status']; log?: BorrowLog; missingComponents?: string[] }[]
  ) => Promise<SyncResult>;
  reportAssetDamage: (
    id: string,
    report: DamageReport,
    changeStatusToMaintenance?: boolean
  ) => Promise<SyncResult>;
  getAssetById: (id: string) => Asset | undefined;
  refreshAssets: () => Promise<void>;
  resetData: () => Promise<void>;
  isLoading: boolean;
  syncError: string | null;
  clearSyncError: () => void;
}

const STORAGE_KEY = 'amtc-assets-v3';
const AssetContext = createContext<AssetContextType | undefined>(undefined);

function rowToBorrowLog(row: BorrowHistoryRow): BorrowLog {
  return {
    id: row.id,
    type: row.borrow_type === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
    borrowerName: row.borrower_name,
    destination: row.destination ?? undefined,
    checkoutTime: row.checkout_time,
    checkinTime: row.checkin_time ?? undefined,
    checkoutMissingComponents: Array.isArray(row.checkout_missing_components)
      ? row.checkout_missing_components
      : [],
    missingComponents: Array.isArray(row.missing_components) ? row.missing_components : [],
  };
}

function borrowLogToRow(asset: Asset, log: BorrowLog): BorrowHistoryRow {
  return {
    id: log.id,
    asset_id: asset.id,
    asset_name: asset.name,
    borrow_type: log.type,
    borrower_name: log.borrowerName,
    destination: log.destination ?? null,
    checkout_time: log.checkoutTime,
    checkin_time: log.checkinTime ?? null,
    checkout_missing_components: log.checkoutMissingComponents ?? [],
    missing_components: log.missingComponents ?? [],
  };
}

function findOpenLogIndex(logs: BorrowLog[]): number {
  for (let i = logs.length - 1; i >= 0; i--) {
    if (!logs[i].checkinTime) {
      return i;
    }
  }
  return -1;
}

async function loadFromSupabase(): Promise<{ assets: Asset[]; error: string | null }> {
  const [assetsRes, historyRes] = await Promise.all([
    supabase.from('assets').select('*'),
    supabase.from('borrow_history').select('*').order('checkout_time', { ascending: true }),
  ]);

  if (assetsRes.error || !assetsRes.data || assetsRes.data.length === 0) {
    const saved = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    const fallbackAssets: Asset[] = saved ? (JSON.parse(saved) as Asset[]) : initialData;
    return {
      assets: fallbackAssets,
      error: assetsRes.error ? `Supabase assets error: ${assetsRes.error.message}` : null,
    };
  }

  const historyByAsset: Record<string, BorrowLog[]> = {};
  let historyError: string | null = null;

  if (historyRes.error) {
    historyError = `Supabase borrow_history error: ${historyRes.error.message}. Pastikan sudah menjalankan supabase_schema.sql.`;
  } else if (historyRes.data) {
    for (const row of historyRes.data as BorrowHistoryRow[]) {
      if (!historyByAsset[row.asset_id]) {
        historyByAsset[row.asset_id] = [];
      }
      historyByAsset[row.asset_id].push(rowToBorrowLog(row));
    }
  }

  const parsedAssets = (assetsRes.data as SupabaseAssetRow[]).map((row) => {
    const baseAsset = {
      ...row.data,
      id: row.id,
    } as Asset;

    if (historyRes.error) {
      return baseAsset;
    }

    const dbLogs = historyByAsset[row.id] ?? [];
    const hasOpenDbLog = dbLogs.some((l) => !l.checkinTime);

    return {
      ...baseAsset,
      // Keep status consistent if borrow_history clearly shows an active borrow
      status:
        baseAsset.status === 'MAINTENANCE'
          ? 'MAINTENANCE'
          : hasOpenDbLog
          ? 'BORROWED'
          : baseAsset.status,
      logs: dbLogs,
    } as Asset;
  });

  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedAssets));
  }

  return { assets: parsedAssets, error: historyError };
}

export function AssetProvider({ children }: { children: ReactNode }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  const refreshAssets = useCallback(async () => {
    setIsLoading(true);
    const result = await loadFromSupabase();
    setAssets(result.assets);
    setSyncError(result.error);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    loadFromSupabase().then((result) => {
      if (!active) return;
      setAssets(result.assets);
      setSyncError(result.error);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const persistLocal = (nextAssets: Asset[]) => {
    setAssets(nextAssets);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextAssets));
    }
  };

  const upsertSingleAsset = async (asset: Asset): Promise<SyncResult> => {
    const { error } = await supabase.from('assets').upsert({ id: asset.id, data: asset });
    if (error) {
      const msg = `Gagal simpan asset ke Supabase: ${error.message}`;
      setSyncError(msg);
      return { ok: false, error: msg };
    }
    return { ok: true };
  };

  const updateAssetStatus = async (id: string, status: Asset['status']): Promise<SyncResult> => {
    let updatedAsset: Asset | undefined;
    const nextAssets = assets.map((a) => {
      if (a.id !== id) return a;
      updatedAsset = {
        ...a,
        status,
        maintenanceLocation: status === 'MAINTENANCE' ? 'DI_CABANG' : undefined,
      };
      return updatedAsset;
    });
    persistLocal(nextAssets);
    if (!updatedAsset) return { ok: false, error: 'Asset tidak ditemukan' };
    setSyncError(null);
    return upsertSingleAsset(updatedAsset);
  };

  const updateAssetMaintenanceLocation = async (
    id: string,
    location: 'DI_CABANG' | 'SEDANG_DIPERBAIKI'
  ): Promise<SyncResult> => {
    let updatedAsset: Asset | undefined;
    const nextAssets = assets.map((a) => {
      if (a.id !== id) return a;
      updatedAsset = { ...a, maintenanceLocation: location };
      return updatedAsset;
    });
    persistLocal(nextAssets);
    if (!updatedAsset) return { ok: false, error: 'Asset tidak ditemukan' };
    setSyncError(null);
    return upsertSingleAsset(updatedAsset);
  };

  const updateMultipleAssetsWithLog = async (
    updates: { id: string; status: Asset['status']; log?: BorrowLog; missingComponents?: string[] }[]
  ): Promise<SyncResult> => {
    const changedAssets: Asset[] = [];
    const logsToInsert: BorrowHistoryRow[] = [];
    const logsToClose: { asset: Asset; log: BorrowLog }[] = [];

    const nextAssets = assets.map((a) => {
      const update = updates.find((u) => u.id === a.id);
      if (!update) return a;

      const updatedLogs = [...(a.logs || [])];

      if (update.log) {
        updatedLogs.push(update.log);
        logsToInsert.push(borrowLogToRow(a, update.log));
      } else if (update.status === 'AVAILABLE' && updatedLogs.length > 0) {
        const openLogIndex = findOpenLogIndex(updatedLogs);
        if (openLogIndex !== -1) {
          const closedLog: BorrowLog = {
            ...updatedLogs[openLogIndex],
            checkinTime: new Date().toISOString(),
            missingComponents: update.missingComponents || [],
          };
          updatedLogs[openLogIndex] = closedLog;
          logsToClose.push({ asset: a, log: closedLog });
        }
      }

      const updatedAsset = { ...a, status: update.status, logs: updatedLogs };
      changedAssets.push(updatedAsset);
      return updatedAsset;
    });

    persistLocal(nextAssets);
    setSyncError(null);

    if (changedAssets.length === 0) {
      return { ok: false, error: 'Tidak ada asset yang diupdate' };
    }

    // 1. Upsert changed assets first so foreign keys on borrow_history are always satisfied
    const assetRows = changedAssets.map((a) => ({ id: a.id, data: a }));
    const { error: assetErr } = await supabase.from('assets').upsert(assetRows);
    if (assetErr) {
      const msg = `Gagal simpan status asset ke Supabase: ${assetErr.message}`;
      setSyncError(msg);
      return { ok: false, error: msg };
    }

    // 2. Insert new checkout records into borrow_history
    if (logsToInsert.length > 0) {
      const { error: insertErr } = await supabase.from('borrow_history').insert(logsToInsert);
      if (insertErr) {
        const msg = `Gagal simpan borrowing history ke Supabase: ${insertErr.message}`;
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    // 3. Update (or upsert fallback) returned records in borrow_history
    for (const item of logsToClose) {
      const { data: updatedRows, error: updateErr } = await supabase
        .from('borrow_history')
        .update({
          checkin_time: item.log.checkinTime,
          missing_components: item.log.missingComponents ?? [],
        })
        .eq('id', item.log.id)
        .select('id');

      if (updateErr) {
        const msg = `Gagal update pengembalian di Supabase: ${updateErr.message}`;
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      if (!updatedRows || updatedRows.length === 0) {
        const { error: fallbackErr } = await supabase
          .from('borrow_history')
          .upsert(borrowLogToRow(item.asset, item.log));
        if (fallbackErr) {
          const msg = `Gagal simpan riwayat pengembalian ke Supabase: ${fallbackErr.message}`;
          setSyncError(msg);
          return { ok: false, error: msg };
        }
      }
    }

    return { ok: true };
  };

  const updateAssetWithLog = async (
    id: string,
    status: Asset['status'],
    newLog?: BorrowLog,
    missingComponents?: string[]
  ): Promise<SyncResult> => {
    return updateMultipleAssetsWithLog([{ id, status, log: newLog, missingComponents }]);
  };

  const reportAssetDamage = async (
    id: string,
    report: DamageReport,
    changeStatusToMaintenance: boolean = false
  ): Promise<SyncResult> => {
    let updatedAsset: Asset | undefined;
    const nextAssets = assets.map((a) => {
      if (a.id !== id) return a;
      const updatedReports = [...(a.damageReports || []), report];
      updatedAsset = {
        ...a,
        damageReports: updatedReports,
        status: changeStatusToMaintenance ? 'MAINTENANCE' : a.status,
        maintenanceLocation: changeStatusToMaintenance ? 'DI_CABANG' : a.maintenanceLocation,
      };
      return updatedAsset;
    });
    persistLocal(nextAssets);
    if (!updatedAsset) return { ok: false, error: 'Asset tidak ditemukan' };
    setSyncError(null);
    return upsertSingleAsset(updatedAsset);
  };

  const getAssetById = (id: string) => assets.find((a) => a.id === id);

  const addAsset = async (newAsset: Asset): Promise<SyncResult> => {
    const trimmedId = newAsset.id.trim();
    if (!trimmedId) {
      return { ok: false, error: 'Asset ID tidak boleh kosong.' };
    }

    const exists = assets.some(
      (a) => a.id.trim().toLowerCase() === trimmedId.toLowerCase()
    );
    if (exists) {
      return { ok: false, error: `Asset dengan ID "${trimmedId}" sudah ada.` };
    }

    const normalizedAsset: Asset = {
      ...newAsset,
      id: trimmedId,
      name: newAsset.name.trim(),
    };

    const nextAssets = [normalizedAsset, ...assets];
    persistLocal(nextAssets);
    setSyncError(null);
    return upsertSingleAsset(normalizedAsset);
  };

  const resetData = async () => {
    setIsLoading(true);
    setSyncError(null);
    persistLocal(initialData);
    const rows = initialData.map((a) => ({ id: a.id, data: a }));
    const { error: assetErr } = await supabase.from('assets').upsert(rows);
    const { error: histErr } = await supabase.from('borrow_history').delete().neq('id', '');
    if (assetErr || histErr) {
      setSyncError(
        `Reset Supabase warning: ${assetErr?.message || histErr?.message}`
      );
    }
    setIsLoading(false);
  };

  return (
    <AssetContext.Provider
      value={{
        assets,
        addAsset,
        updateAssetStatus,
        updateAssetMaintenanceLocation,
        updateAssetWithLog,
        updateMultipleAssetsWithLog,
        reportAssetDamage,
        getAssetById,
        refreshAssets,
        resetData,
        isLoading,
        syncError,
        clearSyncError: () => setSyncError(null),
      }}
    >
      {children}
    </AssetContext.Provider>
  );
}

export function useAssets() {
  const context = useContext(AssetContext);
  if (context === undefined) {
    throw new Error('useAssets must be used within an AssetProvider');
  }
  return context;
}
