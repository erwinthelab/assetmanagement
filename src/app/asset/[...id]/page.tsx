'use client';

import { useState, Suspense } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useAssets } from '@/lib/AssetContext';
import {
  ArrowLeft,
  CheckCircle,
  AlertTriangle,
  Box,
  Wrench,
  Clock,
  History,
  QrCode,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { BorrowLog } from '@/types';
import ChecklistActions from '@/components/ChecklistActions';
import QRGenerator from '@/components/QRGenerator';

function AssetDetailContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const fromScan = searchParams.get('scan') === '1';

  const rawSegments = Array.isArray(params.id)
    ? params.id
    : params.id
    ? [params.id]
    : [];
  const decodedId = rawSegments.map((seg) => decodeURIComponent(seg)).join('/');

  const { assets, getAssetById, updateAssetWithLog, reportAssetDamage, isLoading, syncError } = useAssets();

  const asset =
    getAssetById(decodedId) ||
    assets.find((a) => a.id.trim().toLowerCase() === decodedId.trim().toLowerCase());

  const [reportMode, setReportMode] = useState(false);
  const [reportNote, setReportNote] = useState('');

  // Borrow Flow state: null means follow `?scan=1` default for current status
  const [modeOverride, setModeOverride] = useState<'checkout' | 'checkin' | 'none' | null>(null);
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowType, setBorrowType] = useState<'INTERNAL' | 'EXTERNAL'>('INTERNAL');

  // Checked components (present/good)
  const [presentCompsCheckout, setPresentCompsCheckout] = useState<string[]>([]);
  const [returnedCompsCheckin, setReturnedCompsCheckin] = useState<string[]>([]);

  // Feedback banner after action
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showQr, setShowQr] = useState(false);

  // Damage Report state
  const [damagedComponents, setDamagedComponents] = useState<string[]>([]);
  const [reportWholeAsset, setReportWholeAsset] = useState<boolean>(false);

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto p-10 text-center text-slate-500 dark:text-slate-400">
        Memuat detail asset...
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="max-w-md mx-auto text-center py-12 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Asset Not Found</h2>
        <p className="text-slate-500 dark:text-slate-400 mt-2 mb-6 text-sm">
          Tidak ada asset dengan ID: <span className="font-mono font-semibold">{decodedId}</span>
        </p>
        <div className="flex justify-center gap-4 text-sm">
          <Link href="/scanner" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
            Scan Ulang
          </Link>
          <Link href="/dashboard" className="text-slate-600 dark:text-slate-400 hover:underline font-medium">
            Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const checkoutMode =
    asset.status === 'AVAILABLE' &&
    (modeOverride === 'checkout' || (modeOverride === null && fromScan && !actionNotice));
  const checkinMode =
    asset.status === 'BORROWED' &&
    (modeOverride === 'checkin' || (modeOverride === null && fromScan && !actionNotice));

  const activeLog = [...(asset.logs || [])].reverse().find((l) => !l.checkinTime);
  const latestLog = asset.logs && asset.logs.length > 0 ? asset.logs[asset.logs.length - 1] : undefined;

  const isKit = asset.category === 'KIT' && 'components' in asset;
  const totalKitComponents = isKit ? asset.components.length : 0;

  const allComponentNames = isKit ? asset.components.map((c) => c.name) : [];

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setActionError(null);

    let actualMissingCheckout: string[] = [];
    if (isKit) {
      actualMissingCheckout = asset.components
        .filter((c) => !presentCompsCheckout.includes(c.name))
        .map((c) => c.name);
    }
    const newLog: BorrowLog = {
      id: crypto.randomUUID(),
      type: borrowType,
      borrowerName: borrowerName.trim(),
      checkoutTime: new Date().toISOString(),
      checkoutMissingComponents: actualMissingCheckout,
    };
    const res = await updateAssetWithLog(asset.id, 'BORROWED', newLog);
    setIsSaving(false);

    if (!res.ok) {
      setActionError(res.error || 'Gagal menyimpan peminjaman ke Supabase.');
      return;
    }

    setModeOverride('none');
    setBorrowerName('');
    setPresentCompsCheckout([]);
    setActionNotice(
      `Berhasil meminjam ${asset.name} atas nama ${newLog.borrowerName}. Tersimpan di Supabase History.`
    );
  };

  const handleCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setActionError(null);

    let actualMissing: string[] = [];
    if (isKit) {
      actualMissing = asset.components
        .filter((c) => !returnedCompsCheckin.includes(c.name))
        .map((c) => c.name);
    }
    const res = await updateAssetWithLog(asset.id, 'AVAILABLE', undefined, actualMissing);
    setIsSaving(false);

    if (!res.ok) {
      setActionError(res.error || 'Gagal menyimpan pengembalian ke Supabase.');
      return;
    }

    setModeOverride('none');
    setReturnedCompsCheckin([]);
    setActionNotice(
      actualMissing.length > 0
        ? `${asset.name} dikembalikan dengan catatan minus: ${actualMissing.join(', ')}. Tersimpan di Supabase.`
        : `${asset.name} berhasil dikembalikan lengkap! Tersimpan di Supabase History.`
    );
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setActionError(null);

    const isWholeAsset = asset.category !== 'KIT' || reportWholeAsset || damagedComponents.length === 0;

    const res = await reportAssetDamage(
      asset.id,
      {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        components: isWholeAsset ? [] : damagedComponents,
        note: reportNote,
      },
      isWholeAsset
    );
    setIsSaving(false);

    if (!res.ok) {
      setActionError(res.error || 'Gagal mengirim laporan ke Supabase.');
      return;
    }

    setReportMode(false);
    setDamagedComponents([]);
    setReportWholeAsset(false);
    setReportNote('');
    setActionNotice(`Laporan kerusakan untuk ${asset.name} berhasil dikirim.`);
  };

  const uncheckedCheckoutNames = isKit
    ? asset.components.filter((c) => !presentCompsCheckout.includes(c.name)).map((c) => c.name)
    : [];

  const uncheckedCheckinNames = isKit
    ? asset.components.filter((c) => !returnedCompsCheckin.includes(c.name)).map((c) => c.name)
    : [];

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.back()}
          className="flex items-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition text-sm font-medium"
        >
          <ArrowLeft size={18} className="mr-2" /> Back
        </button>
        <div className="flex items-center gap-3 text-sm">
          <Link
            href="/scanner"
            className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline font-medium"
          >
            <QrCode size={16} /> Scan Lagi
          </Link>
          <Link
            href="/history"
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:underline font-medium"
          >
            <History size={16} /> History
          </Link>
        </div>
      </div>

      {(actionError || syncError) && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-200 p-4 rounded-xl flex items-start gap-2.5 text-sm">
          <AlertTriangle className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" size={18} />
          <span>{actionError || syncError}</span>
        </div>
      )}

      {actionNotice && (
        <div className="bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-900/50 text-green-800 dark:text-green-200 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm font-medium">
            <CheckCircle className="shrink-0 mt-0.5 text-green-600 dark:text-green-400" size={18} />
            <span>{actionNotice}</span>
          </div>
          <Link
            href="/history"
            className="shrink-0 text-xs font-bold px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white transition text-center"
          >
            Lihat History
          </Link>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 transition-colors">
        <div className="flex justify-between items-start mb-6">
          <div>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400 tracking-wider uppercase mb-1 block">
              {asset.category} ASSET
            </span>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">{asset.name}</h1>
            <p className="text-slate-500 dark:text-slate-400 font-mono mt-1">{asset.id}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span
              className={`px-3 py-1.5 text-sm font-semibold rounded-lg border ${
                asset.status === 'AVAILABLE'
                  ? 'bg-green-100 dark:bg-green-950/60 text-green-700 dark:text-green-300 border-green-200 dark:border-green-900/40'
                  : asset.status === 'BORROWED'
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/40'
                  : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/40'
              }`}
            >
              {asset.status}
            </span>
            <button
              type="button"
              onClick={() => setShowQr((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition"
            >
              <QrCode size={13} />
              {showQr ? 'Tutup QR' : 'Lihat QR'}
            </button>
          </div>
        </div>

        {showQr && (
          <div className="mb-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-col items-center">
            <QRGenerator
              value={asset.id}
              size={150}
              showDownload
              label={asset.id}
              assetName={asset.name}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-100 dark:border-slate-800 mb-6 text-sm">
          <div>
            <span className="text-slate-400 dark:text-slate-500 block mb-1">Location</span>
            <span className="font-medium text-slate-700 dark:text-slate-200">Lantai {asset.floor}</span>
          </div>
          {asset.category === 'SINGLE' && 'specifications' in asset && (
            <div>
              <span className="text-slate-400 dark:text-slate-500 block mb-1">Specifications</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{asset.specifications}</span>
            </div>
          )}
          {asset.category === 'SINGLE' && 'pic' in asset && asset.pic && (
            <div>
              <span className="text-slate-400 dark:text-slate-500 block mb-1">PIC</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{asset.pic}</span>
            </div>
          )}
          {asset.category === 'FURNITURE' && 'color' in asset && (
            <div>
              <span className="text-slate-400 dark:text-slate-500 block mb-1">Color</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{asset.color}</span>
            </div>
          )}
        </div>

        {/* Active / Previous Borrow Summary Banner when BORROWED */}
        {asset.status === 'BORROWED' && (
          <div className="mb-6 p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/30 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2">
                <User size={16} /> History Peminjaman Saat Ini
              </h3>
              {activeLog && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                  {activeLog.type}
                </span>
              )}
            </div>

            {activeLog ? (
              <div className="text-sm text-amber-900/90 dark:text-amber-200 space-y-1">
                <p>
                  <span className="text-amber-700 dark:text-amber-400">Peminjam:</span>{' '}
                  <strong>{activeLog.borrowerName}</strong>
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Waktu Pinjam: {new Date(activeLog.checkoutTime).toLocaleDateString()}{' '}
                  {new Date(activeLog.checkoutTime).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
                {activeLog.checkoutMissingComponents && activeLog.checkoutMissingComponents.length > 0 ? (
                  <p className="text-xs text-red-700 dark:text-red-300 bg-red-100/80 dark:bg-red-950/50 px-2.5 py-1.5 rounded-md border border-red-200 dark:border-red-900/50 mt-1">
                    <strong>Minus saat awal pinjam:</strong>{' '}
                    {activeLog.checkoutMissingComponents.join(', ')}
                  </p>
                ) : (
                  <p className="text-xs text-green-700 dark:text-green-300 font-medium">
                    Kelengkapan awal: Lengkap semua saat dipinjam
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Asset berstatus BORROWED{' '}
                {'pic' in asset && asset.pic ? `(PIC: ${asset.pic})` : ''}. Klik Kembalikan untuk
                mencatat pengembalian.
              </p>
            )}
          </div>
        )}

        {/* Maintenance banner */}
        {asset.status === 'MAINTENANCE' && (
          <div className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex items-center justify-between gap-3">
            <div className="text-sm text-red-800 dark:text-red-300">
              <p className="font-bold">Asset sedang dalam Maintenance</p>
              <p className="text-xs mt-0.5">
                Lokasi: {asset.maintenanceLocation === 'SEDANG_DIPERBAIKI' ? 'Sedang Diperbaiki' : 'Di Cabang'}
              </p>
            </div>
            <Link
              href="/maintenance"
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition"
            >
              Kelola Maintenance
            </Link>
          </div>
        )}

        {isKit && !checkinMode && !checkoutMode && (
          <div className="mb-6 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-lg border border-slate-200 dark:border-slate-700">
            <h3 className="font-bold text-slate-700 dark:text-slate-200 mb-3 flex items-center">
              <Box size={18} className="mr-2 text-blue-500" /> Component Checklist
            </h3>
            <ul className="space-y-2">
              {asset.components.map((comp) => (
                <li key={comp.id} className="flex justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">{comp.name}</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">x{comp.quantity}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {asset.status === 'AVAILABLE' && !checkoutMode && (
            <button
              onClick={() => {
                setActionNotice(null);
                setModeOverride('checkout');
              }}
              className="flex-1 min-w-[140px] bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-medium transition flex justify-center items-center shadow-sm"
            >
              <CheckCircle size={18} className="mr-2" /> Pinjam (Checkout)
            </button>
          )}
          {asset.status === 'BORROWED' && !checkinMode && (
            <button
              onClick={() => {
                setActionNotice(null);
                setModeOverride('checkin');
              }}
              className="flex-1 min-w-[140px] bg-green-600 hover:bg-green-700 text-white py-3 rounded-lg font-medium transition flex justify-center items-center shadow-sm"
            >
              <CheckCircle size={18} className="mr-2" /> Kembalikan (Check-in)
            </button>
          )}

          {!reportMode && !checkoutMode && !checkinMode && (
            <button
              onClick={() => setReportMode(true)}
              className="flex-1 min-w-[140px] bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-3 rounded-lg font-medium transition flex justify-center items-center border border-slate-200/80 dark:border-slate-700"
            >
              <AlertTriangle size={18} className="mr-2 text-amber-500" /> Report Damage
            </button>
          )}
        </div>

        {/* CHECKOUT / PINJAM FORM */}
        {checkoutMode && asset.status === 'AVAILABLE' && (
          <form
            onSubmit={handleCheckout}
            className="mt-6 p-4 border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 rounded-lg animate-in fade-in slide-in-from-top-2"
          >
            <h3 className="font-bold text-blue-800 dark:text-blue-300 mb-4">
              Form Peminjaman — {asset.name}
            </h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-blue-900 dark:text-blue-200 mb-1">
                Peminjam (Nama / Kelas / Staff)
              </label>
              <input
                type="text"
                required
                className="w-full p-2.5 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                placeholder="Contoh: Budi - Kelas 3 / Cabang BSD"
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-blue-900 dark:text-blue-200 mb-1">
                Tipe Peminjaman
              </label>
              <select
                className="w-full p-2.5 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={borrowType}
                onChange={(e) => setBorrowType(e.target.value as 'INTERNAL' | 'EXTERNAL')}
              >
                <option value="INTERNAL">Internal (Dipakai saat kelas)</option>
                <option value="EXTERNAL">External (Dipinjam cabang lain / dibawa pulang)</option>
              </select>
            </div>

            {isKit && (
              <div className="mb-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="block text-sm font-medium text-blue-900 dark:text-blue-200">
                    Centang Kelengkapan Awal ({presentCompsCheckout.length}/{totalKitComponents})
                  </label>
                  <ChecklistActions
                    onCheckAll={() => setPresentCompsCheckout(allComponentNames)}
                    onUncheckAll={() => setPresentCompsCheckout([])}
                    allChecked={presentCompsCheckout.length === totalKitComponents}
                    noneChecked={presentCompsCheckout.length === 0}
                    tone="blue"
                  />
                </div>
                <div className="space-y-2 bg-white dark:bg-slate-800/90 p-3 rounded-lg border border-blue-100 dark:border-slate-700">
                  {asset.components.map((comp) => (
                    <label
                      key={comp.id}
                      className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                        checked={presentCompsCheckout.includes(comp.name)}
                        onChange={(e) => {
                          if (e.target.checked)
                            setPresentCompsCheckout([...presentCompsCheckout, comp.name]);
                          else
                            setPresentCompsCheckout(
                              presentCompsCheckout.filter((m) => m !== comp.name)
                            );
                        }}
                      />
                      <span>
                        {comp.name} (x{comp.quantity})
                      </span>
                    </label>
                  ))}
                </div>
                {uncheckedCheckoutNames.length > 0 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-2">
                    * Tidak dicentang (dicatat sebagai minus awal): {uncheckedCheckoutNames.join(', ')}
                  </p>
                )}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition shadow-sm"
              >
                {isSaving ? 'Menyimpan...' : 'Pinjam Sekarang'}
              </button>
              <button
                type="button"
                onClick={() => setModeOverride('none')}
                className="bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {/* CHECKIN / KEMBALIKAN FORM */}
        {checkinMode && asset.status === 'BORROWED' && (
          <form
            onSubmit={handleCheckin}
            className="mt-6 p-4 border border-green-200 dark:border-green-900/60 bg-green-50 dark:bg-green-950/30 rounded-lg animate-in fade-in slide-in-from-top-2"
          >
            <h3 className="font-bold text-green-800 dark:text-green-300 mb-3">
              Form Pengembalian — {asset.name}
            </h3>

            {isKit && (
              <div className="mb-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="block text-sm font-medium text-green-900 dark:text-green-200">
                    Centang Komponen yang Kembali ({returnedCompsCheckin.length}/{totalKitComponents})
                  </label>
                  <ChecklistActions
                    onCheckAll={() => setReturnedCompsCheckin(allComponentNames)}
                    onUncheckAll={() => setReturnedCompsCheckin([])}
                    allChecked={returnedCompsCheckin.length === totalKitComponents}
                    noneChecked={returnedCompsCheckin.length === 0}
                    tone="green"
                  />
                </div>
                <div className="space-y-2 bg-white dark:bg-slate-800/90 p-3 rounded-lg border border-green-100 dark:border-slate-700">
                  {asset.components.map((comp) => {
                    const wasMissingAtCheckout = activeLog?.checkoutMissingComponents?.includes(comp.name);
                    return (
                      <label
                        key={comp.id}
                        className="flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            className="w-4 h-4 text-green-600 rounded focus:ring-green-500"
                            checked={returnedCompsCheckin.includes(comp.name)}
                            onChange={(e) => {
                              if (e.target.checked)
                                setReturnedCompsCheckin([...returnedCompsCheckin, comp.name]);
                              else
                                setReturnedCompsCheckin(
                                  returnedCompsCheckin.filter((m) => m !== comp.name)
                                );
                            }}
                          />
                          <span>
                            {comp.name} (x{comp.quantity})
                          </span>
                        </span>
                        {wasMissingAtCheckout && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300">
                            Minus awal
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                {uncheckedCheckinNames.length > 0 && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-2">
                    * Tidak dicentang (dicatat sebagai minus saat kembali):{' '}
                    {uncheckedCheckinNames.join(', ')}
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition shadow-sm"
              >
                {isSaving ? 'Menyimpan...' : 'Kembalikan & Simpan History'}
              </button>
              <button
                type="button"
                onClick={() => setModeOverride('none')}
                className="bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {reportMode && (
          <form
            onSubmit={handleReport}
            className="mt-6 p-4 border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 rounded-lg animate-in fade-in slide-in-from-top-2"
          >
            <h3 className="font-bold text-red-800 dark:text-red-300 flex items-center mb-4">
              <Wrench size={18} className="mr-2" /> File Damage Report
            </h3>

            {isKit && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-red-900 dark:text-red-200 mb-2">
                  Bagian yang rusak (Opsional)
                </label>

                <div className="mb-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-red-800 dark:text-red-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reportWholeAsset}
                      onChange={(e) => setReportWholeAsset(e.target.checked)}
                      className="w-4 h-4 text-red-600 rounded focus:ring-red-500"
                    />
                    Rusak 1 Box / Keseluruhan (Akan mengubah status menjadi Maintenance)
                  </label>
                </div>

                {!reportWholeAsset && (
                  <div className="space-y-2 bg-white dark:bg-slate-800/90 p-3 rounded-lg border border-red-100 dark:border-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pilih komponen yang rusak (status box tetap tersedia/dipinjam):
                      </p>
                      <ChecklistActions
                        onCheckAll={() => setDamagedComponents(allComponentNames)}
                        onUncheckAll={() => setDamagedComponents([])}
                        allChecked={damagedComponents.length === totalKitComponents}
                        noneChecked={damagedComponents.length === 0}
                        tone="red"
                        size="xs"
                      />
                    </div>
                    {asset.components.map((comp) => (
                      <label
                        key={comp.id}
                        className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          className="w-4 h-4 text-red-600 rounded focus:ring-red-500"
                          checked={damagedComponents.includes(comp.name)}
                          onChange={(e) => {
                            if (e.target.checked)
                              setDamagedComponents([...damagedComponents, comp.name]);
                            else
                              setDamagedComponents(
                                damagedComponents.filter((m) => m !== comp.name)
                              );
                          }}
                        />
                        <span>
                          {comp.name} (x{comp.quantity})
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mb-4">
              <label className="block text-sm font-medium text-red-900 dark:text-red-200 mb-1">
                Chronology / Details / Alasan Rusak
              </label>
              <textarea
                required
                className="w-full p-3 bg-white dark:bg-slate-800 border border-red-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:ring-2 focus:ring-red-500 focus:outline-none"
                rows={3}
                placeholder="What happened to the asset? (e.g. Kabel putus, motor tidak menyala)"
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
              ></textarea>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-red-900 dark:text-red-200 mb-1">
                Photo Evidence (Optional)
              </label>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="w-full text-sm text-slate-500 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-red-100 dark:file:bg-red-950 file:text-red-700 dark:file:text-red-300 hover:file:bg-red-200"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition shadow-sm"
              >
                Submit Report
              </button>
              <button
                type="button"
                onClick={() => setReportMode(false)}
                className="bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {latestLog && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 transition-colors">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center">
              <Clock size={18} className="mr-2 text-blue-500" /> Log Peminjaman ({asset.logs!.length})
            </h3>
            <Link href="/history" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Semua History →
            </Link>
          </div>
          <div className="space-y-4">
            {[...asset.logs!].reverse().map((log) => (
              <div key={log.id} className="border-l-2 border-blue-500 pl-4 py-1 text-sm">
                <div className="flex justify-between items-start gap-2">
                  <strong className="text-slate-800 dark:text-slate-100">
                    {log.borrowerName}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                      {log.type}
                    </span>
                  </strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {new Date(log.checkoutTime).toLocaleDateString()}{' '}
                    {new Date(log.checkoutTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="text-slate-600 dark:text-slate-300 mt-1 space-y-1">
                  {log.checkoutMissingComponents && log.checkoutMissingComponents.length > 0 && (
                    <span className="block text-amber-700 dark:text-amber-400 text-xs font-medium">
                      Minus Awal: {log.checkoutMissingComponents.join(', ')}
                    </span>
                  )}
                  {log.checkinTime ? (
                    <span className="block">
                      Dikembalikan pada {new Date(log.checkinTime).toLocaleDateString()}{' '}
                      {new Date(log.checkinTime).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {log.missingComponents && log.missingComponents.length > 0 && (
                        <span className="block mt-1 text-red-600 dark:text-red-400 font-medium">
                          Minus Kembali: {log.missingComponents.join(', ')}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="block text-amber-600 dark:text-amber-400 font-medium">
                      Sedang dipinjam
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AssetDetail() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-slate-500 dark:text-slate-400">
          Loading asset details...
        </div>
      }
    >
      <AssetDetailContent />
    </Suspense>
  );
}
