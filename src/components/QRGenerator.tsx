'use client';

import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download } from 'lucide-react';
import { downloadSingleQrPng } from '@/lib/qrDownload';

interface QRGeneratorProps {
  value: string;
  size?: number;
  showDownload?: boolean;
  label?: string;
  assetName?: string;
  compact?: boolean;
}

export default function QRGenerator({
  value,
  size = 128,
  showDownload = false,
  label,
  assetName,
  compact = false,
}: QRGeneratorProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadPng = async () => {
    const svg = wrapperRef.current?.querySelector('svg');
    if (!svg || !value) return;
    await downloadSingleQrPng(svg, label || value, assetName);
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        ref={wrapperRef}
        className={`flex justify-center bg-white rounded-lg ${
          compact ? 'p-1.5' : 'p-4 shadow-sm'
        }`}
      >
        <QRCodeSVG value={value || ' '} size={size} />
      </div>
      {showDownload && value && (
        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition"
        >
          <Download size={14} />
          Download QR PNG
        </button>
      )}
    </div>
  );
}
