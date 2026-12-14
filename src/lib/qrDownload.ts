'use client';

function loadSvgAsImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  maxWidth: number
) {
  let output = text;
  while (ctx.measureText(output).width > maxWidth && output.length > 3) {
    output = `${output.slice(0, -2)}…`;
  }
  ctx.fillText(output, centerX, y);
}

/**
 * Downloads a simple, compact PNG sticker containing only the QR code and which asset it belongs to.
 */
export async function downloadSingleQrPng(
  svg: SVGSVGElement,
  assetId: string,
  assetName?: string
): Promise<void> {
  const img = await loadSvgAsImage(svg);
  const qrSize = 260;
  const padding = 20;
  const footerHeight = assetName ? 50 : 28;

  const canvas = document.createElement('canvas');
  canvas.width = qrSize + padding * 2;
  canvas.height = qrSize + padding * 2 + footerHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, padding, padding, qrSize, qrSize);

  const centerX = canvas.width / 2;
  const maxWidth = canvas.width - 24;

  if (assetName) {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    drawFittedText(ctx, assetName, centerX, qrSize + padding + 22, maxWidth);

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px monospace';
    drawFittedText(ctx, assetId, centerX, qrSize + padding + 42, maxWidth);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    drawFittedText(ctx, assetId, centerX, qrSize + padding + 20, maxWidth);
  }

  const safeId = assetId.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(canvas.toDataURL('image/png'), `QR-${safeId}.png`);
}

export interface PrintableQrItem {
  id: string;
  name: string;
  svg: SVGSVGElement;
}

/**
 * Renders clean A4-proportioned PNG sticker sheet(s) so stickers never get sliced across page breaks.
 */
export async function downloadQrSheetsPng(
  items: PrintableQrItem[],
  columns: 3 | 4 = 4
): Promise<number> {
  if (items.length === 0) return 0;

  // A4 at ~150 DPI: 1240 x 1754 px
  const pageWidth = 1240;
  const pageHeight = 1754;
  const margin = 48;
  const gap = 20;
  const rows = columns === 3 ? 4 : 5;
  const perPage = columns * rows;

  const cellWidth = Math.floor((pageWidth - margin * 2 - gap * (columns - 1)) / columns);
  const cellHeight = Math.floor((pageHeight - margin * 2 - gap * (rows - 1)) / rows);

  const totalPages = Math.ceil(items.length / perPage);

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const chunk = items.slice(pageIdx * perPage, (pageIdx + 1) * perPage);
    const canvas = document.createElement('canvas');
    canvas.width = pageWidth;
    canvas.height = pageHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageWidth, pageHeight);

    const loadedImages = await Promise.all(chunk.map((item) => loadSvgAsImage(item.svg)));

    chunk.forEach((item, idx) => {
      const col = idx % columns;
      const row = Math.floor(idx / columns);
      const x = margin + col * (cellWidth + gap);
      const y = margin + row * (cellHeight + gap);

      // Subtle cut border
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x, y, cellWidth, cellHeight);
      ctx.restore();

      const labelArea = 56;
      const qrSize = Math.min(cellWidth - 36, cellHeight - labelArea - 24);
      const qrX = x + Math.floor((cellWidth - qrSize) / 2);
      const qrY = y + 14;

      ctx.drawImage(loadedImages[idx], qrX, qrY, qrSize, qrSize);

      const centerX = x + cellWidth / 2;
      const maxTextWidth = cellWidth - 20;

      ctx.fillStyle = '#0f172a';
      ctx.font = columns === 3 ? 'bold 17px sans-serif' : 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      drawFittedText(ctx, item.name, centerX, qrY + qrSize + 24, maxTextWidth);

      ctx.fillStyle = '#475569';
      ctx.font = columns === 3 ? '600 14px monospace' : '600 12px monospace';
      drawFittedText(ctx, item.id, centerX, qrY + qrSize + 44, maxTextWidth);
    });

    const suffix = totalPages > 1 ? `-page-${pageIdx + 1}` : '';
    triggerDownload(canvas.toDataURL('image/png'), `AMTC-QR-Sheet${suffix}.png`);
  }

  return totalPages;
}
