'use client';
import { useState } from 'react';
import { useAssets } from '@/lib/AssetContext';
import Link from 'next/link';
import { ArrowLeft, History, Filter, RefreshCw, AlertTriangle } from 'lucide-react';
import { getAssetDetailHref } from '@/lib/utils';

interface SessionAssetEntry {
  assetName: string;
  assetId: string;
  checkoutMissing: string[];
  checkinMissing: string[];
}

interface BorrowSession {
  id: string;
  borrowerName: string;
  type: 'INTERNAL' | 'EXTERNAL';
  checkoutTime: string;
  checkinTime?: string;
  assets: SessionAssetEntry[];
}

export default function HistoryPage() {
  const { assets, isLoading, syncError, refreshAssets } = useAssets();

  const [filterType, setFilterType] = useState<'ALL' | 'THIS_WEEK' | 'THIS_MONTH'>('ALL');

  // Extract all logs and group them by session (borrowerName + checkout minute)
  const groupedLogs = assets.reduce<Record<string, BorrowSession>>((acc, asset) => {
    if (asset.logs && asset.logs.length > 0) {
      asset.logs.forEach((log) => {
        const timeKey = new Date(log.checkoutTime).toISOString().slice(0, 16);
        const groupKey = `${log.borrowerName}_${timeKey}`;

        if (!acc[groupKey]) {
          acc[groupKey] = {
            id: groupKey,
            borrowerName: log.borrowerName,
            type: log.type,
            checkoutTime: log.checkoutTime,
            checkinTime: log.checkinTime,
            assets: [],
          };
        }

        acc[groupKey].assets.push({
          assetName: asset.name,
          assetId: asset.id,
          checkoutMissing: log.checkoutMissingComponents || [],
          checkinMissing: log.missingComponents || [],
        });

        if (!log.checkinTime) {
          acc[groupKey].checkinTime = undefined;
        }
      });
    }
    return acc;
  }, {});

  const allSessions = Object.values(groupedLogs).sort(
    (a, b) => new Date(b.checkoutTime).getTime() - new Date(a.checkoutTime).getTime()
  );

  const filteredSessions = allSessions.filter((session) => {
    if (filterType === 'ALL') return true;

    const logDate = new Date(session.checkoutTime);
    const now = new Date();

    if (filterType === 'THIS_MONTH') {
      return logDate.getMonth() === now.getMonth() && logDate.getFullYear() === now.getFullYear();
    }

    if (filterType === 'THIS_WEEK') {
      const diffTime = Math.abs(now.getTime() - logDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays <= 7;
    }

    return true;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center">
            <History className="mr-2 text-blue-600 dark:text-blue-400" /> History Peminjaman
          </h1>
        </div>
        <button
          type="button"
          onClick={() => refreshAssets()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
          Refresh Supabase
        </button>
      </div>

      {syncError && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 p-4 rounded-xl flex items-start gap-2.5 text-sm">
          <AlertTriangle className="shrink-0 mt-0.5" size={18} />
          <span>{syncError}</span>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 flex items-center gap-4 transition-colors">
        <Filter className="text-slate-400" size={20} />
        <select
          className="p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm transition-colors"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as 'ALL' | 'THIS_WEEK' | 'THIS_MONTH')}
        >
          <option value="ALL">Semua Waktu</option>
          <option value="THIS_WEEK">7 Hari Terakhir</option>
          <option value="THIS_MONTH">Bulan Ini</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4 transition-colors">
        {isLoading ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-10">
            Memuat history dari Supabase...
          </p>
        ) : filteredSessions.length === 0 ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-10">
            Belum ada riwayat peminjaman.
          </p>
        ) : (
          filteredSessions.map((session) => (
            <div
              key={session.id}
              className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden hover:shadow-md transition bg-white dark:bg-slate-900"
            >
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between md:items-start gap-2">
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 text-lg">
                    {session.borrowerName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="inline-block px-2.5 py-1 text-xs font-semibold bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/50 rounded-full">
                      Meminjam {session.assets.length} Item
                    </span>
                    <span className="inline-block px-2 py-0.5 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded">
                      {session.type}
                    </span>
                  </div>
                </div>

                <div className="text-left md:text-right text-sm space-y-1">
                  <p className="text-slate-700 dark:text-slate-300">
                    <span className="font-medium text-slate-500 dark:text-slate-400">Pinjam:</span>{' '}
                    {new Date(session.checkoutTime).toLocaleDateString()}{' '}
                    {new Date(session.checkoutTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  {session.checkinTime ? (
                    <p className="text-green-700 dark:text-green-400">
                      <span className="font-medium">Kembali:</span>{' '}
                      {new Date(session.checkinTime).toLocaleDateString()}{' '}
                      {new Date(session.checkinTime).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  ) : (
                    <p className="text-amber-600 dark:text-amber-400 font-bold">Sedang Dipinjam</p>
                  )}
                </div>
              </div>

              <div className="p-4 bg-white dark:bg-slate-900 space-y-3">
                {session.assets.map((a, index) => (
                  <div
                    key={index}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 last:border-0 pb-2 last:pb-0"
                  >
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      <Link
                        href={getAssetDetailHref(a.assetId)}
                        className="hover:underline text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {a.assetName}{' '}
                        <span className="text-xs font-mono text-slate-400">({a.assetId})</span>
                      </Link>
                    </p>

                    <div className="text-xs">
                      {a.checkoutMissing.length > 0 || a.checkinMissing.length > 0 ? (
                        <div className="space-y-1">
                          {a.checkoutMissing.length > 0 && (
                            <span className="block text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-1 rounded border border-amber-100 dark:border-amber-900/40">
                              <span className="font-bold">Minus (Awal):</span>{' '}
                              {a.checkoutMissing.join(', ')}
                            </span>
                          )}
                          {a.checkinMissing.length > 0 && (
                            <span className="block text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-2 py-1 rounded border border-red-100 dark:border-red-900/40">
                              <span className="font-bold">Minus (Akhir):</span>{' '}
                              {a.checkinMissing.join(', ')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800 px-2 py-1 rounded border border-slate-100 dark:border-slate-700">
                          Tidak ada minus
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
