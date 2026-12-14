'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Printer,
  Download,
  Search,
  ArrowUpDown,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';
import { useAssets } from '@/lib/AssetContext';
import QRGenerator from '@/components/QRGenerator';
import ChecklistActions from '@/components/ChecklistActions';
import { getAssetDetailHref } from '@/lib/utils';
import { downloadQrSheetsPng, downloadSingleQrPng } from '@/lib/qrDownload';

type SortOption = 'ID_ASC' | 'ID_DESC' | 'NAME_ASC' | 'NAME_DESC' | 'FLOOR_ASC' | 'CATEGORY_ASC';

export default function PrintQRCodes() {
  const { assets, isLoading } = useAssets();

  const [search, setSearch] = useState('');
  const [filterFloor, setFilterFloor] = useState<string>('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('ID_ASC');
  const [columns, setColumns] = useState<3 | 4>(4);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDownloadingSheet, setIsDownloadingSheet] = useState(false);

  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const filteredAndSortedAssets = useMemo(() => {
    const query = search.trim().toLowerCase();

    const filtered = assets.filter((asset) => {
      if (!asset) return false;
      if (filterFloor !== 'ALL' && asset.floor.toString() !== filterFloor) return false;
      if (filterCategory !== 'ALL' && asset.category !== filterCategory) return false;
      if (filterStatus !== 'ALL' && asset.status !== filterStatus) return false;
      if (query) {
        const matchName = asset.name.toLowerCase().includes(query);
        const matchId = asset.id.toLowerCase().includes(query);
        if (!matchName && !matchId) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'ID_ASC':
          return a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
        case 'ID_DESC':
          return b.id.localeCompare(a.id, undefined, { numeric: true, sensitivity: 'base' });
        case 'NAME_ASC':
          return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
        case 'NAME_DESC':
          return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' });
        case 'FLOOR_ASC':
          if (a.floor !== b.floor) return a.floor - b.floor;
          return a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
        case 'CATEGORY_ASC':
          if (a.category !== b.category) return a.category.localeCompare(b.category);
          return a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
        default:
          return 0;
      }
    });
  }, [assets, search, filterFloor, filterCategory, filterStatus, sortBy]);

  const filteredIds = useMemo(
    () => filteredAndSortedAssets.map((a) => a.id),
    [filteredAndSortedAssets]
  );

  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => filteredIds.includes(id)),
    [selectedIds, filteredIds]
  );

  const targetAssets = useMemo(() => {
    if (activeSelectedIds.length > 0) {
      const selectedSet = new Set(activeSelectedIds);
      return filteredAndSortedAssets.filter((a) => selectedSet.has(a.id));
    }
    return filteredAndSortedAssets;
  }, [activeSelectedIds, filteredAndSortedAssets]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleResetFilters = () => {
    setSearch('');
    setFilterFloor('ALL');
    setFilterCategory('ALL');
    setFilterStatus('ALL');
    setSortBy('ID_ASC');
    setSelectedIds([]);
  };

  const handleDownloadSingle = async (assetId: string, assetName: string) => {
    const svg = cardRefs.current[assetId]?.querySelector('svg');
    if (!svg) return;
    await downloadSingleQrPng(svg, assetId, assetName);
  };

  const handleDownloadSheets = async () => {
    if (targetAssets.length === 0 || isDownloadingSheet) return;
    setIsDownloadingSheet(true);
    try {
      const items = targetAssets
        .map((asset) => {
          const svg = cardRefs.current[asset.id]?.querySelector('svg');
          if (!svg) return null;
          return { id: asset.id, name: asset.name, svg };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      await downloadQrSheetsPng(items, columns);
    } finally {
      setIsDownloadingSheet(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition"
          >
            <ArrowLeft size={18} className="mr-1.5" /> Back to Dashboard
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleDownloadSheets}
            disabled={targetAssets.length === 0 || isDownloadingSheet}
            className="flex-1 sm:flex-initial bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-semibold transition inline-flex items-center justify-center gap-2 shadow-sm"
          >
            <Download size={16} />
            {isDownloadingSheet
              ? 'Generating...'
              : `Download Sheet PNG (${targetAssets.length})`}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={targetAssets.length === 0}
            className="flex-1 sm:flex-initial bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-semibold transition inline-flex items-center justify-center gap-2 shadow-sm"
          >
            <Printer size={16} />
            Print / PDF ({targetAssets.length})
          </button>
        </div>
      </div>

      {/* Filter, Sort & Selection Controls */}
      <div className="print:hidden bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau ID asset..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={filterFloor}
            onChange={(e) => setFilterFloor(e.target.value)}
            aria-label="Filter Floor"
            className="md:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Floors</option>
            <option value="1">Lantai 1 - Kinder</option>
            <option value="2">Lantai 2 - Junior</option>
            <option value="3">Lantai 3 - Coder</option>
          </select>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filter Category"
            className="md:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Categories</option>
            <option value="KIT">SPIKE Box (KIT)</option>
            <option value="SINGLE">Single Unit</option>
            <option value="FURNITURE">Furniture</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="Filter Status"
            className="md:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Status</option>
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="BORROWED">BORROWED</option>
            <option value="MAINTENANCE">MAINTENANCE</option>
          </select>

          <div className="md:col-span-2 relative flex items-center">
            <ArrowUpDown className="absolute left-3 text-slate-400 pointer-events-none" size={14} />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort Assets"
              className="w-full pl-8 pr-2 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ID_ASC">Sort: ID (A-Z)</option>
              <option value="ID_DESC">Sort: ID (Z-A)</option>
              <option value="NAME_ASC">Sort: Nama (A-Z)</option>
              <option value="NAME_DESC">Sort: Nama (Z-A)</option>
              <option value="FLOOR_ASC">Sort: Lantai (1-3)</option>
              <option value="CATEGORY_ASC">Sort: Kategori</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <ChecklistActions
              onCheckAll={() => setSelectedIds(filteredIds)}
              onUncheckAll={() => setSelectedIds([])}
              allChecked={
                filteredIds.length > 0 && activeSelectedIds.length === filteredIds.length
              }
              noneChecked={activeSelectedIds.length === 0}
              tone="blue"
            />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {activeSelectedIds.length > 0
                ? `${activeSelectedIds.length} dari ${filteredIds.length} stiker dipilih`
                : `Menampilkan ${filteredIds.length} stiker (semua terfilter siap print/download)`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setColumns(3)}
                className={`px-2.5 py-1.5 font-semibold transition ${
                  columns === 3
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                3 Kolom
              </button>
              <button
                type="button"
                onClick={() => setColumns(4)}
                className={`px-2.5 py-1.5 font-semibold transition ${
                  columns === 4
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                4 Kolom
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
            >
              <RotateCcw size={13} /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* Sticker Grid */}
      {isLoading ? (
        <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Memuat QR Code asset...
        </div>
      ) : filteredAndSortedAssets.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          Tidak ada asset yang cocok dengan filter.
        </div>
      ) : (
        <div
          className={`grid grid-cols-2 sm:grid-cols-3 gap-3 ${
            columns === 3
              ? 'md:grid-cols-3 print:grid-cols-3 print:gap-3'
              : 'md:grid-cols-4 print:grid-cols-4 print:gap-2.5'
          }`}
        >
          {filteredAndSortedAssets.map((asset) => {
            const isSelected = activeSelectedIds.includes(asset.id);
            const hideInPrint = activeSelectedIds.length > 0 && !isSelected;

            return (
              <div
                key={asset.id}
                ref={(el) => {
                  cardRefs.current[asset.id] = el;
                }}
                className={`qr-sticker-card border rounded-xl p-3 flex flex-col items-center text-center bg-white dark:bg-slate-900 print:bg-white print:border-dashed print:border-slate-300 print:rounded-md print:p-2.5 shadow-sm print:shadow-none transition ${
                  isSelected
                    ? 'border-blue-500 ring-2 ring-blue-500/20'
                    : 'border-slate-200 dark:border-slate-800'
                } ${hideInPrint ? 'print:hidden opacity-60' : ''}`}
              >
                {/* Screen-only selection + quick meta */}
                <div className="print:hidden w-full flex items-center justify-between gap-1 mb-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(asset.id)}
                      className="w-3.5 h-3.5 text-blue-600 rounded focus:ring-blue-500"
                    />
                    <span>Pilih</span>
                  </label>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    L{asset.floor} • {asset.category}
                  </span>
                </div>

                {/* Simple Printable Sticker Content: QR + Asset Name + Asset ID */}
                <QRGenerator
                  value={asset.id}
                  size={columns === 3 ? 118 : 96}
                  compact
                />
                <p className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-100 print:text-slate-900 leading-tight line-clamp-2 w-full">
                  {asset.name}
                </p>
                <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 print:text-slate-700 break-all w-full">
                  {asset.id}
                </p>

                {/* Screen-only actions */}
                <div className="print:hidden mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 w-full flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownloadSingle(asset.id, asset.name)}
                    className="flex-1 inline-flex items-center justify-center gap-1 text-[11px] font-semibold px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
                  >
                    <Download size={12} /> PNG
                  </button>
                  <Link
                    href={getAssetDetailHref(asset.id)}
                    className="inline-flex items-center justify-center p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-400 transition"
                    title="Buka detail asset"
                  >
                    <ExternalLink size={13} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
