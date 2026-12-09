'use client';

import { useEffect, useId, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';
import { Camera, RefreshCw, ImageUp, VideoOff } from 'lucide-react';

interface CameraOption {
  id: string;
  label: string;
}

interface ScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onScanFailure?: (error: string) => void;
  paused?: boolean;
}

export default function Scanner({ onScanSuccess, onScanFailure, paused = false }: ScannerProps) {
  const rawId = useId();
  const readerId = `qr-reader-${rawId.replace(/:/g, '')}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onSuccessRef = useRef(onScanSuccess);
  const onFailureRef = useRef(onScanFailure);
  const scanLockedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [status, setStatus] = useState<'starting' | 'scanning' | 'stopped' | 'error'>('starting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    onSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  useEffect(() => {
    onFailureRef.current = onScanFailure;
  }, [onScanFailure]);

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      const state = instance.getState();
      if (state === Html5QrcodeScannerState.SCANNING || state === Html5QrcodeScannerState.PAUSED) {
        await instance.stop();
      }
    } catch {
      // Ignore stop race conditions when unmounting
    }
  }, []);

  const startScanner = useCallback(
    async (cameraIdOrConstraint?: string) => {
      const instance = scannerRef.current;
      if (!instance) return;

      scanLockedRef.current = false;
      setStatus('starting');
      setErrorMessage(null);

      await stopScanner();

      const target: string | MediaTrackConstraints = cameraIdOrConstraint
        ? cameraIdOrConstraint
        : { facingMode: 'environment' };

      try {
        await instance.start(
          target,
          {
            fps: 10,
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
              const size = Math.max(180, Math.min(280, Math.floor(minEdge * 0.72)));
              return { width: size, height: size };
            },
            aspectRatio: 1,
          },
          (decodedText) => {
            if (scanLockedRef.current) return;
            scanLockedRef.current = true;
            stopScanner().finally(() => {
              setStatus('stopped');
              onSuccessRef.current(decodedText);
            });
          },
          (errMsg) => {
            onFailureRef.current?.(errMsg);
          }
        );
        setStatus('scanning');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setStatus('error');
        setErrorMessage(
          msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')
            ? 'Izin kamera ditolak. Aktifkan izin kamera di browser atau gunakan Upload Foto QR.'
            : 'Kamera tidak dapat diakses. Pastikan memakai HTTPS / localhost atau gunakan Upload Foto QR.'
        );
      }
    },
    [stopScanner]
  );

  useEffect(() => {
    let cancelled = false;
    const instance = new Html5Qrcode(readerId, { verbose: false });
    scannerRef.current = instance;

    Html5Qrcode.getCameras()
      .then((devices) => {
        if (cancelled) return;
        const mapped = devices.map((d, idx) => ({
          id: d.id,
          label: d.label || `Camera ${idx + 1}`,
        }));
        setCameras(mapped);

        const preferred =
          mapped.find((c) => /back|rear|environment/i.test(c.label)) || mapped[0];

        if (preferred) {
          setSelectedCameraId(preferred.id);
          if (!paused) {
            startScanner(preferred.id);
          } else {
            setStatus('stopped');
          }
        } else if (!paused) {
          startScanner();
        } else {
          setStatus('stopped');
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (!paused) {
          startScanner();
        } else {
          setStatus('stopped');
        }
      });

    return () => {
      cancelled = true;
      stopScanner().finally(() => {
        try {
          instance.clear();
        } catch {
          // Ignore clear errors on unmount
        }
        scannerRef.current = null;
      });
    };
  }, [readerId, paused, startScanner, stopScanner]);

  const handleCameraChange = (newId: string) => {
    setSelectedCameraId(newId);
    startScanner(newId);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !scannerRef.current) return;

    setErrorMessage(null);
    await stopScanner();
    try {
      const decodedText = await scannerRef.current.scanFile(file, false);
      setStatus('stopped');
      onSuccessRef.current(decodedText);
    } catch {
      setStatus('error');
      setErrorMessage('QR Code tidak terbaca dari gambar tersebut. Coba foto yang lebih jelas.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative w-full max-w-sm mx-auto overflow-hidden rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-950 min-h-[260px] flex items-center justify-center">
        <div id={readerId} className="w-full [&_video]:w-full [&_video]:rounded-lg" />

        {status === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-white text-sm gap-2 pointer-events-none">
            <Camera className="animate-pulse text-blue-400" size={28} />
            <span>Membuka kamera...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-200 p-4 text-center gap-2">
            <VideoOff className="text-amber-400" size={28} />
            <p className="text-xs leading-relaxed">{errorMessage}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {cameras.length > 1 && (
          <select
            value={selectedCameraId}
            onChange={(e) => handleCameraChange(e.target.value)}
            className="text-xs px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 max-w-[180px]"
            aria-label="Pilih Kamera"
          >
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => startScanner(selectedCameraId || undefined)}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 transition"
        >
          <RefreshCw size={14} />
          {status === 'scanning' ? 'Restart Kamera' : 'Mulai Scan'}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition"
        >
          <ImageUp size={14} />
          Scan Foto QR
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileUpload}
          className="hidden"
        />
      </div>
    </div>
  );
}
