'use client';

import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download } from 'lucide-react';

interface QRGeneratorProps {
  value: string;
  size?: number;
  showDownload?: boolean;
  label?: string;
}

export default function QRGenerator({
  value,
  size = 128,
  showDownload = false,
  label,
}: QRGeneratorProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadPng = () => {
    const svg = wrapperRef.current?.querySelector('svg');
    if (!svg || !value) return;

    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const padding = 24;
      const labelHeight = label ? 28 : 0;
      const canvasSize = Math.max(size, 240);
      const canvas = document.createElement('canvas');
      canvas.width = canvasSize + padding * 2;
      canvas.height = canvasSize + padding * 2 + labelHeight;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, padding, padding, canvasSize, canvasSize);

        if (label) {
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 14px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(label, canvas.width / 2, canvasSize + padding + 20);
        }

        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `QR-${value.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={wrapperRef} className="flex justify-center bg-white p-4 rounded-lg shadow-sm">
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
