'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import Scanner from '@/components/Scanner';
import { useAssets } from '@/lib/AssetContext';
import { extractAssetIdFromScan, findAssetByScan, getAssetDetailHref } from '@/lib/utils';
import { AlertCircle, CheckCircle2, Search, ArrowRight } from 'lucide-react';

export default function ScannerPage() {
  const router = useRouter();
  const { assets, isLoading } = useAssets();
  const [error, setError] = useState<string | null>(null);
  const [matchedName, setMatchedName] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState('');
  const [scannerKey, setScannerKey] = useState(0);

  const resolveAndRedirect = useCallback(
    (rawText: string) => {
      setError(null);
      const asset = findAssetByScan(assets, rawText);
      if (asset) {
        setMatchedName(`${asset.name} (${asset.id})`);
        router.push(getAssetDetailHref(asset.id, { fromScan: true }));
        return;
      }

      const extracted = extractAssetIdFromScan(rawText);
      setMatchedName(null);
      setError(
        `QR "${extracted || rawText}" tidak ditemukan di daftar asset. Pastikan stiker QR sesuai ID asset.`
      );
    },
    [assets, router]
  );

  const handleScanFailure = useCallback(() => {
    // Routine frame without QR code
  }, []);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    resolveAndRedirect(manualQuery);
  };

  const quickSuggestions = manualQuery.trim()
    ? assets
        .filter((a) => {
          const q = manualQuery.trim().toLowerCase();
          return a.id.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
        })
        .slice(0, 5)
    : [];

  return (
    <div className="max-w-md mx-auto space-y-5">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Scan Asset QR</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Arahkan kamera ke stiker QR barang untuk langsung Pinjam atau Kembalikan.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 transition-colors">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
            Memuat data asset...
          </div>
        ) : (
          <Scanner
            key={scannerKey}
            onScanSuccess={resolveAndRedirect}
            onScanFailure={handleScanFailure}
          />
        )}
      </div>

      {matchedName && (
        <div className="bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-900/40 p-4 rounded-lg flex gap-3 items-center">
          <CheckCircle2 className="shrink-0" size={18} />
          <p className="text-sm font-medium">Terdeteksi: {matchedName}. Membuka item...</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/40 p-4 rounded-lg space-y-3">
          <div className="flex gap-3 items-start">
            <AlertCircle className="shrink-0 mt-0.5" size={18} />
            <p className="text-sm">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setScannerKey((k) => k + 1);
            }}
            className="w-full py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white transition"
          >
            Scan Ulang
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Atau Cari / Input ID Manual
        </p>
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="Contoh: SPK-BOX-05 / KG/TAB/08/CE"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={!manualQuery.trim() || isLoading}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition"
          >
            Buka
          </button>
        </form>

        {quickSuggestions.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {quickSuggestions.map((asset) => (
              <li key={asset.id}>
                <button
                  type="button"
                  onClick={() => router.push(getAssetDetailHref(asset.id, { fromScan: true }))}
                  className="w-full px-3 py-2.5 text-left flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/70 transition"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      {asset.name}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {asset.id}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        asset.status === 'AVAILABLE'
                          ? 'bg-green-100 dark:bg-green-950/60 text-green-700 dark:text-green-300'
                          : asset.status === 'BORROWED'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {asset.status}
                    </span>
                    <ArrowRight size={14} className="text-slate-400" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
