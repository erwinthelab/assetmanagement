'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  X,
  Box,
  Laptop,
  Grid2x2,
  Plus,
  Trash2,
  RotateCcw,
  QrCode,
  CheckCircle2,
  Sparkles,
  Printer,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { Asset, AssetCategory, ChildComponent } from '@/types';
import { DEFAULT_SPIKE_COMPONENTS } from '@/lib/data';
import { useAssets } from '@/lib/AssetContext';
import { getAssetDetailHref } from '@/lib/utils';
import QRGenerator from './QRGenerator';

interface AddAssetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function detectCategoryFromText(text: string): AssetCategory | null {
  const lower = text.toLowerCase();
  if (/\b(spike|spk)\b|spike|spk-box/.test(lower)) return 'KIT';
  if (/\b(kursi|meja|chair|table|furn|lemari|rak)\b/.test(lower)) return 'FURNITURE';
  if (/\b(tablet|laptop|tab|lpt|ipad|pc|monitor|projector)\b/.test(lower)) return 'SINGLE';
  return null;
}

function generateSuggestedId(category: AssetCategory, existingAssets: Asset[]): string {
  const existingIds = new Set(existingAssets.map((a) => a.id.toUpperCase()));

  if (category === 'KIT') {
    let num = 1;
    while (existingIds.has(`SPK-BOX-${num.toString().padStart(2, '0')}`)) {
      num += 1;
    }
    return `SPK-BOX-${num.toString().padStart(2, '0')}`;
  }

  if (category === 'FURNITURE') {
    let num = 1;
    while (existingIds.has(`FURN-${num.toString().padStart(3, '0')}`)) {
      num += 1;
    }
    return `FURN-${num.toString().padStart(3, '0')}`;
  }

  let num = 1;
  while (existingIds.has(`UNIT-${num.toString().padStart(3, '0')}`)) {
    num += 1;
  }
  return `UNIT-${num.toString().padStart(3, '0')}`;
}

export default function AddAssetModal({ isOpen, onClose }: AddAssetModalProps) {
  const { assets, addAsset } = useAssets();

  const [category, setCategory] = useState<AssetCategory>('KIT');
  const [manualCategory, setManualCategory] = useState(false);
  const [autoDetectedLabel, setAutoDetectedLabel] = useState<string | null>(null);

  const [id, setId] = useState(() => generateSuggestedId('KIT', assets));
  const [name, setName] = useState('');
  const [floor, setFloor] = useState<1 | 2 | 3>(1);
  const [notes, setNotes] = useState('');

  // SPIKE Box (KIT) components
  const [components, setComponents] = useState<ChildComponent[]>(() =>
    DEFAULT_SPIKE_COMPONENTS.map((c) => ({ ...c }))
  );

  // SINGLE fields
  const [specifications, setSpecifications] = useState('');
  const [pic, setPic] = useState('');

  // FURNITURE fields
  const [color, setColor] = useState('');
  const [quantity, setQuantity] = useState(1);

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdAsset, setCreatedAsset] = useState<Asset | null>(null);

  if (!isOpen) return null;

  const resetForm = (targetCat: AssetCategory = 'KIT') => {
    setCategory(targetCat);
    setManualCategory(false);
    setAutoDetectedLabel(null);
    setId(generateSuggestedId(targetCat, assets));
    setName('');
    setFloor(1);
    setNotes('');
    setComponents(DEFAULT_SPIKE_COMPONENTS.map((c) => ({ ...c })));
    setSpecifications('');
    setPic('');
    setColor('');
    setQuantity(1);
    setError(null);
    setCreatedAsset(null);
  };

  const handleCategoryPick = (nextCat: AssetCategory) => {
    setManualCategory(true);
    setAutoDetectedLabel(null);
    setCategory(nextCat);
    // Update ID prefix automatically if it was still an auto-suggested placeholder
    if (/^(SPK-BOX-|UNIT-|FURN-)/.test(id)) {
      setId(generateSuggestedId(nextCat, assets));
    }
  };

  const applyAutoDetect = (nextName: string, nextId: string) => {
    if (manualCategory) return;
    const detected = detectCategoryFromText(`${nextName} ${nextId}`);
    if (detected && detected !== category) {
      setCategory(detected);
      setAutoDetectedLabel(
        detected === 'KIT'
          ? 'Terdeteksi sebagai SPIKE Box (detail komponen aktif)'
          : detected === 'FURNITURE'
          ? 'Terdeteksi sebagai Furniture'
          : 'Terdeteksi sebagai Single Unit'
      );
    } else if (detected === 'KIT') {
      setAutoDetectedLabel('Terdeteksi sebagai SPIKE Box (detail komponen aktif)');
    } else {
      setAutoDetectedLabel(null);
    }
  };

  const handleAddComponent = () => {
    setComponents((prev) => [
      ...prev,
      { id: `c-${Date.now()}-${prev.length + 1}`, name: '', quantity: 1 },
    ]);
  };

  const handleUpdateComponent = (idx: number, field: 'name' | 'quantity', val: string | number) => {
    setComponents((prev) =>
      prev.map((comp, i) => (i === idx ? { ...comp, [field]: val } : comp))
    );
  };

  const handleRemoveComponent = (idx: number) => {
    setComponents((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const trimmedId = id.trim();
    const trimmedName = name.trim();
    if (!trimmedId || !trimmedName) {
      setError('Asset ID dan Nama Asset wajib diisi.');
      return;
    }

    let newAsset: Asset;
    if (category === 'KIT') {
      const validComponents = components
        .map((c, idx) => ({
          id: c.id || `c${idx + 1}`,
          name: c.name.trim(),
          quantity: Math.max(1, Number(c.quantity) || 1),
        }))
        .filter((c) => c.name.length > 0);

      if (validComponents.length === 0) {
        setError('SPIKE Box minimal harus memiliki 1 detail komponen.');
        return;
      }

      newAsset = {
        id: trimmedId,
        name: trimmedName,
        category: 'KIT',
        floor,
        status: 'AVAILABLE',
        components: validComponents,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
    } else if (category === 'SINGLE') {
      newAsset = {
        id: trimmedId,
        name: trimmedName,
        category: 'SINGLE',
        floor,
        status: 'AVAILABLE',
        specifications: specifications.trim() || '-',
        ...(pic.trim() ? { pic: pic.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
    } else {
      newAsset = {
        id: trimmedId,
        name: trimmedName,
        category: 'FURNITURE',
        floor,
        status: 'AVAILABLE',
        color: color.trim() || '-',
        quantity: Math.max(1, Number(quantity) || 1),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
    }

    setIsSaving(true);
    setError(null);
    const res = await addAsset(newAsset);
    setIsSaving(false);

    if (!res.ok) {
      setError(res.error || 'Gagal menyimpan asset baru ke Supabase.');
      return;
    }

    setCreatedAsset(newAsset);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-asset-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="text-blue-600 dark:text-blue-400" size={20} />
            <h2 id="add-asset-title" className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {createdAsset ? 'Asset & QR Code Siap!' : 'Add New Asset'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {createdAsset ? (
          <div className="p-6 space-y-5 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-100 dark:bg-green-950/60 text-green-700 dark:text-green-300 text-xs font-semibold border border-green-200 dark:border-green-900/50">
              <CheckCircle2 size={15} />
              Tersimpan ke Supabase & QR Code Otomatis Aktif
            </div>

            <div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                {createdAsset.name}
              </h3>
              <p className="text-sm font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                {createdAsset.id} • Lantai {createdAsset.floor} •{' '}
                {createdAsset.category === 'KIT'
                  ? `SPIKE Box (${createdAsset.components.length} komponen)`
                  : createdAsset.category}
              </p>
            </div>

            <div className="inline-block p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
              <QRGenerator
                value={createdAsset.id}
                size={180}
                showDownload
                label={createdAsset.id}
                assetName={createdAsset.name}
              />
            </div>

            {createdAsset.category === 'KIT' && (
              <div className="text-left bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 rounded-xl p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 mb-2">
                  Detail Komponen SPIKE Box ({createdAsset.components.length})
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {createdAsset.components.map((c) => (
                    <div key={c.id} className="flex justify-between bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded border border-blue-100 dark:border-slate-700">
                      <span className="truncate">{c.name}</span>
                      <span className="font-semibold ml-2">x{c.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
              <Link
                href={getAssetDetailHref(createdAsset.id)}
                onClick={onClose}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
              >
                Buka Card <ArrowRight size={15} />
              </Link>
              <Link
                href="/print"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold border border-slate-200 dark:border-slate-700 transition"
              >
                <Printer size={15} /> Semua QR
              </Link>
              <button
                type="button"
                onClick={() => resetForm(createdAsset.category)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-sm font-semibold transition"
              >
                <Plus size={15} /> Add Lagi
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-5">
            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm flex items-start gap-2">
                <AlertTriangle size={17} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Category Selector */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Jenis Asset (SPIKE Box vs Non-SPIKE)
                </label>
                {autoDetectedLabel && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300">
                    <Sparkles size={11} /> {autoDetectedLabel}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleCategoryPick('KIT')}
                  className={`p-3 rounded-xl border text-left transition ${
                    category === 'KIT'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Box size={18} className="mb-1" />
                  <p className="text-xs font-bold">SPIKE Box</p>
                  <p className="text-[10px] opacity-75">Ada detail komponen</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleCategoryPick('SINGLE')}
                  className={`p-3 rounded-xl border text-left transition ${
                    category === 'SINGLE'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Laptop size={18} className="mb-1" />
                  <p className="text-xs font-bold">Single Unit</p>
                  <p className="text-[10px] opacity-75">Tablet / Laptop / Unit</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleCategoryPick('FURNITURE')}
                  className={`p-3 rounded-xl border text-left transition ${
                    category === 'FURNITURE'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Grid2x2 size={18} className="mb-1" />
                  <p className="text-xs font-bold">Furniture</p>
                  <p className="text-[10px] opacity-75">Meja / Kursi / dll</p>
                </button>
              </div>
            </div>

            {/* Basic Info + Live QR Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-start bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Nama Asset *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      applyAutoDetect(e.target.value, id);
                    }}
                    placeholder={
                      category === 'KIT'
                        ? 'Contoh: SPIKE BOX 15'
                        : category === 'SINGLE'
                        ? 'Contoh: Tablet Kinder 15'
                        : 'Contoh: Kursi Anak Biru'
                    }
                    className="w-full p-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Asset ID (Isi QR Code) *
                      </label>
                      <button
                        type="button"
                        onClick={() => setId(generateSuggestedId(category, assets))}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Auto ID
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={id}
                      onChange={(e) => {
                        setId(e.target.value);
                        applyAutoDetect(name, e.target.value);
                      }}
                      placeholder="SPK-BOX-15"
                      className="w-full p-2.5 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Lantai *
                    </label>
                    <select
                      value={floor}
                      onChange={(e) => setFloor(Number(e.target.value) as 1 | 2 | 3)}
                      className="w-full p-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value={1}>Lantai 1 - Kinder</option>
                      <option value={2}>Lantai 2 - Junior</option>
                      <option value={3}>Lantai 3 - Coder</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Live QR Preview
                </span>
                <QRGenerator value={id.trim() || 'NEW-ASSET'} size={92} />
              </div>
            </div>

            {/* SPIKE Box Details */}
            {category === 'KIT' && (
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-blue-900 dark:text-blue-200">
                      Detail Komponen SPIKE Box ({components.length})
                    </h3>
                    <p className="text-xs text-blue-700/80 dark:text-blue-300/80">
                      Komponen ini akan dipakai untuk checklist saat pinjam & kembali.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setComponents(DEFAULT_SPIKE_COMPONENTS.map((c) => ({ ...c })))
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-blue-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                    >
                      <RotateCcw size={13} /> Default SPIKE
                    </button>
                    <button
                      type="button"
                      onClick={handleAddComponent}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition"
                    >
                      <Plus size={13} /> Tambah
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {components.map((comp, idx) => (
                    <div key={comp.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        value={comp.name}
                        onChange={(e) => handleUpdateComponent(idx, 'name', e.target.value)}
                        placeholder="Nama komponen"
                        className="flex-1 p-2 text-xs bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                      <input
                        type="number"
                        min={1}
                        value={comp.quantity}
                        onChange={(e) =>
                          handleUpdateComponent(idx, 'quantity', Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-16 p-2 text-xs text-center bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        aria-label="Quantity"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveComponent(idx)}
                        disabled={components.length <= 1}
                        className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg disabled:opacity-30 transition"
                        aria-label="Hapus komponen"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SINGLE Unit Details */}
            {category === 'SINGLE' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Specifications *
                  </label>
                  <input
                    type="text"
                    required
                    value={specifications}
                    onChange={(e) => setSpecifications(e.target.value)}
                    placeholder="Contoh: Lenovo Thinkpad X390 / RAM 8GB"
                    className="w-full p-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    PIC (Opsional)
                  </label>
                  <input
                    type="text"
                    value={pic}
                    onChange={(e) => setPic(e.target.value)}
                    placeholder="Contoh: Erwin"
                    className="w-full p-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* FURNITURE Details */}
            {category === 'FURNITURE' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Warna (Color) *
                  </label>
                  <input
                    type="text"
                    required
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="Contoh: Biru / Wood"
                    className="w-full p-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Jumlah (Quantity) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full p-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Catatan Tambahan (Opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Kondisi baru, atau catatan khusus"
                className="w-full p-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-sm font-bold transition shadow-sm flex items-center justify-center gap-2"
              >
                <QrCode size={16} />
                {isSaving ? 'Menyimpan...' : 'Simpan Asset & Buat QR Code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
              >
                Batal
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
