/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { 
  Camera, 
  X, 
  RefreshCw, 
  Flashlight, 
  Upload, 
  AlertCircle, 
  CheckCircle2, 
  Barcode, 
  QrCode, 
  Sparkles,
  Search
} from 'lucide-react';
import { playScanSound } from '../utils/audioBeep';

export interface CameraScannerProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void;
  title?: string;
  subtitle?: string;
  language: 'EN' | 'SW';
  mode?: 'all' | 'product' | 'invoice';
  suggestedItems?: { label: string; code: string; type?: 'product' | 'invoice' }[];
}

export default function CameraBarcodeScannerModal({
  isOpen,
  onClose,
  onScan,
  title,
  subtitle,
  language,
  mode = 'all',
  suggestedItems = []
}: CameraScannerProps) {
  const [cameraPermissionState, setCameraPermissionState] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isStoppingRef = useRef(false);
  const html5QrCodeId = 'duka-camera-viewport';

  useEffect(() => {
    if (!isOpen) {
      stopScanner();
      return;
    }

    setLastScannedCode(null);
    setErrorMessage('');
    startScanner();

    return () => {
      stopScanner();
    };
  }, [isOpen, selectedCameraId]);

  const stopScanner = async () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    try {
      if (scannerRef.current) {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
        scannerRef.current = null;
      }
    } catch (err) {
      console.warn('Scanner cleanup note:', err);
    } finally {
      isStoppingRef.current = false;
      setIsTorchOn(false);
      setTorchSupported(false);
    }
  };

  const startScanner = async () => {
    setCameraPermissionState('requesting');
    setStatusMessage(
      language === 'SW' ? 'Inawasha kamera na kuthibitisha ruhusa...' : 'Initializing camera & permissions...'
    );

    try {
      // 1. Enumerate video devices
      const devices = await Html5Qrcode.getCameras();
      if (devices && devices.length > 0) {
        setCameras(devices);
        if (!selectedCameraId) {
          // Prefer back camera if found
          const backCam = devices.find(d => 
            d.label.toLowerCase().includes('back') || 
            d.label.toLowerCase().includes('rear') ||
            d.label.toLowerCase().includes('environment')
          );
          setSelectedCameraId(backCam ? backCam.id : devices[0].id);
        }
      }

      // 2. Initialize instance
      await stopScanner();
      isStoppingRef.current = false;

      const formatsToSupport = [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.DATA_MATRIX
      ];

      const html5QrCode = new Html5Qrcode(html5QrCodeId, {
        formatsToSupport,
        verbose: false,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true
        }
      });
      scannerRef.current = html5QrCode;

      const cameraConfig = selectedCameraId
        ? { deviceId: { exact: selectedCameraId } }
        : { facingMode: 'environment' };

      await html5QrCode.start(
        cameraConfig,
        {
          fps: 20,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const boxSize = Math.min(260, Math.max(185, Math.floor(minEdge * 0.8)));
            return {
              width: boxSize,
              height: boxSize
            };
          },
          aspectRatio: 1.0,
          disableFlip: false
        },
        (decodedText) => {
          handleSuccessfulScan(decodedText);
        },
        () => {
          // Frame decode miss - normal continuous scanning loop
        }
      );

      setCameraPermissionState('granted');
      setStatusMessage(
        language === 'SW'
          ? 'Kamera ipo tayari. Weka msimbo ndani ya kisanduku chekundu.'
          : 'Camera ready. Align barcode or QR inside target area.'
      );

      // Check if torch/flashlight is supported
      try {
        const capabilities = (html5QrCode as unknown as { getRunningTrackCapabilities?: () => { torch?: boolean } }).getRunningTrackCapabilities?.();
        if (capabilities && 'torch' in capabilities && capabilities.torch) {
          setTorchSupported(true);
        }
      } catch {
        // Torch capability check fallback
      }

    } catch (err: unknown) {
      console.error('Camera startup error:', err);
      const errorStr = String(err);
      if (errorStr.includes('NotAllowedError') || errorStr.includes('Permission')) {
        setCameraPermissionState('denied');
        setErrorMessage(
          language === 'SW'
            ? 'Ruhusa ya kamera imezuiliwa. Tafadhali ruhusu kamera katika kivinjari chako au tumia picha/namba hapa chini.'
            : 'Camera permission denied. Please allow camera access in browser settings or enter code manually.'
        );
      } else if (errorStr.includes('NotFoundError') || errorStr.includes('DevicesNotFoundError')) {
        setCameraPermissionState('error');
        setErrorMessage(
          language === 'SW'
            ? 'Hakuna kamera iliyopatikana kwenye kifaa hiki.'
            : 'No camera hardware found on this device.'
        );
      } else {
        setCameraPermissionState('error');
        setErrorMessage(
          language === 'SW'
            ? 'Kamera imeshindwa kuanza. Unaweza kupakia picha au kuandika msimbo moja kwa moja.'
            : 'Camera stream could not start. You can upload a photo or enter the code directly.'
        );
      }
    }
  };

  const handleSuccessfulScan = (decodedText: string) => {
    if (!decodedText || decodedText === lastScannedCode) return;
    setLastScannedCode(decodedText);

    // Audio feedback
    const isInvoice = decodedText.includes('POS-') || decodedText.includes('INV-') || decodedText.includes('VER-') || decodedText.includes('type=receipt') || decodedText.includes('type=invoice');
    playScanSound(isInvoice ? 'invoice' : 'success');

    // Trigger parent callback
    onScan(decodedText);
  };

  const toggleTorch = async () => {
    if (!scannerRef.current || !torchSupported) return;
    try {
      const nextTorch = !isTorchOn;
      await (scannerRef.current as unknown as { applyVideoConstraints: (c: { advanced: { torch: boolean }[] }) => Promise<void> }).applyVideoConstraints({
        advanced: [{ torch: nextTorch }]
      });
      setIsTorchOn(nextTorch);
    } catch (e) {
      console.warn('Failed to toggle torch:', e);
    }
  };

  const padImageFileWithQuietZone = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const pad = Math.max(48, Math.round(Math.max(img.width, img.height) * 0.15));
        const canvas = document.createElement('canvas');
        canvas.width = img.width + pad * 2;
        canvas.height = img.height + pad * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, pad, pad);
        canvas.toBlob((blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name || 'qr-padded.png', { type: 'image/png' }));
        }, 'image/png');
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(language === 'SW' ? 'Inasoma picha ya msimbo...' : 'Scanning image for barcode/QR...');
    setErrorMessage('');

    // 1. Try native hardware BarcodeDetector API first if available in browser
    try {
      const NativeDetector = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats: string[] }) => {
          detect: (source: ImageBitmap) => Promise<{ rawValue?: string }[]>;
        };
      }).BarcodeDetector;

      if (NativeDetector) {
        const detector = new NativeDetector({
          formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_39', 'data_matrix']
        });
        const bitmap = await createImageBitmap(file);
        const matches = await detector.detect(bitmap);
        if (matches && matches.length > 0 && matches[0].rawValue) {
          handleSuccessfulScan(matches[0].rawValue);
          return;
        }
      }
    } catch {
      // Fallback to Html5Qrcode below
    }

    // 2. Try Html5Qrcode on original file, then on quiet-zone padded file
    try {
      const tempScanner = new Html5Qrcode('duka-file-scan-temp', {
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false
      });
      try {
        const result = await tempScanner.scanFile(file, false);
        tempScanner.clear();
        if (result) {
          handleSuccessfulScan(result);
          return;
        }
      } catch {
        const paddedFile = await padImageFileWithQuietZone(file);
        const paddedResult = await tempScanner.scanFile(paddedFile, false);
        tempScanner.clear();
        if (paddedResult) {
          handleSuccessfulScan(paddedResult);
          return;
        }
      }
    } catch {
      setStatusMessage(
        language === 'SW'
          ? 'Hakuna msimbo uliotambuliwa kwenye picha hiyo.'
          : 'No valid barcode or QR code detected in that image.'
      );
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleSuccessfulScan(manualInput.trim());
    setManualInput('');
  };

  if (!isOpen) return null;

  return (
    <div 
      id="camera-barcode-modal-backdrop"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
    >
      <div 
        id="camera-barcode-modal-content"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden flex flex-col text-slate-900 dark:text-white max-h-[92vh]"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-sm">
              {mode === 'invoice' ? <QrCode className="h-4 w-4" /> : <Barcode className="h-4 w-4" />}
            </div>
            <div>
              <h3 className="font-sans font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white leading-none">
                {title || (language === 'SW' ? 'Kichanganuzi cha Msimbo (Camera Scanner)' : 'QR & Barcode Camera Scanner')}
              </h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-none">
                {subtitle || (
                  mode === 'invoice'
                    ? (language === 'SW' ? 'Lenga risiti au ankara ili kuithibitisha' : 'Scan receipt or invoice QR to verify')
                    : mode === 'product'
                    ? (language === 'SW' ? 'Lenga msimbo wa bidhaa kuongeza stoki' : 'Scan product barcode to catalog or stock')
                    : (language === 'SW' ? 'Lenga msimbo wa bidhaa au QR ya risiti' : 'Scan product barcode or invoice QR')
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scanner Viewport Area */}
        <div className="relative bg-black flex flex-col items-center justify-center overflow-hidden min-h-[260px] sm:min-h-[300px]">
          {/* HTML5-QRCode Render Container */}
          <div 
            id={html5QrCodeId} 
            className="w-full h-full min-h-[260px] sm:min-h-[300px] overflow-hidden flex items-center justify-center [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
          />

          {/* Offscreen temporary container for file scanning (must have non-zero layout dimensions for canvas decoding) */}
          <div id="duka-file-scan-temp" className="fixed -left-[9999px] top-0 w-[360px] h-[360px] overflow-hidden opacity-0 pointer-events-none" />

          {/* Overlay Targeting Reticle / Frame when camera is active */}
          {cameraPermissionState === 'granted' && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6">
              <div className="w-56 h-56 border-2 border-emerald-500/80 rounded-2xl relative shadow-[0_0_20px_rgba(16,185,129,0.3)]">
                {/* Laser animation line */}
                <div className="absolute inset-x-2 top-1/2 h-0.5 bg-red-500 shadow-[0_0_10px_rgba(239,68,68,1)] animate-bounce" />
                
                {/* Visual Reticle Corner Brackets */}
                <div className="absolute -top-1 -left-1 w-4 h-4 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                <div className="absolute -top-1 -right-1 w-4 h-4 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />

                {/* Subtitle tag */}
                <div className="absolute -bottom-7 inset-x-0 text-center">
                  <span className="bg-black/70 backdrop-blur-sm text-emerald-400 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border border-emerald-500/30">
                    {mode === 'invoice' ? 'INVOICE / RECEIPT QR' : 'BARCODE / QR DETECTOR'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Camera Permission Denied or Not Found Overlay */}
          {(cameraPermissionState === 'denied' || cameraPermissionState === 'error') && (
            <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
              <div className="p-3 bg-red-500/20 text-red-400 rounded-2xl border border-red-500/30">
                <AlertCircle className="h-8 w-8" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs uppercase tracking-wider text-red-400">
                  {cameraPermissionState === 'denied'
                    ? (language === 'SW' ? 'Ruhusa ya Kamera Imezuiliwa' : 'Camera Access Blocked')
                    : (language === 'SW' ? 'Hitilafu ya Kamera' : 'Camera Unavailable')}
                </h4>
                <p className="text-[11px] text-slate-300 mt-1 max-w-xs leading-relaxed">
                  {errorMessage}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={startScanner}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] uppercase flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{language === 'SW' ? 'Jaribu Tena' : 'Retry Permission'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Camera Requesting / Starting spinner */}
          {cameraPermissionState === 'requesting' && (
            <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center p-6 text-center text-white space-y-2">
              <div className="w-8 h-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-mono text-slate-300 animate-pulse">{statusMessage}</p>
            </div>
          )}

          {/* Real-time Hardware Controls Overlay (Camera switcher & Torch) */}
          {cameraPermissionState === 'granted' && (
            <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-auto z-10">
              {/* Camera Switcher */}
              {cameras.length > 1 ? (
                <div className="bg-black/60 backdrop-blur-md rounded-lg p-1 border border-white/10 flex items-center gap-1">
                  <Camera className="h-3.5 w-3.5 text-white/70 ml-1" />
                  <select
                    value={selectedCameraId}
                    onChange={(e) => setSelectedCameraId(e.target.value)}
                    className="bg-transparent text-white text-[10px] font-bold py-0.5 px-1 rounded focus:outline-none cursor-pointer"
                  >
                    {cameras.map((c, idx) => (
                      <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                        {c.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="bg-black/60 backdrop-blur-md rounded-lg px-2 py-1 border border-white/10 text-[9px] font-mono text-emerald-400 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>LIVE CAMERA</span>
                </div>
              )}

              {/* Torch button if supported */}
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`p-1.5 rounded-lg border backdrop-blur-md transition-all cursor-pointer ${
                    isTorchOn
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                      : 'bg-black/60 text-white border-white/20 hover:bg-black/80'
                  }`}
                  title="Flashlight / Torch"
                >
                  <Flashlight className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scan Status Toast / Confirmation */}
        {lastScannedCode && (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border-y border-emerald-200 dark:border-emerald-800/60 p-2.5 px-4 flex items-center justify-between text-xs animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <span className="font-extrabold text-[10px] uppercase text-emerald-700 dark:text-emerald-300">
                  {language === 'SW' ? 'Msimbo Umesomwa (Scanned):' : 'Scanned Code Detected:'}
                </span>
                <div className="font-mono font-black text-slate-900 dark:text-white text-xs">
                  {lastScannedCode}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastScannedCode(null)}
              className="text-[10px] text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 font-bold underline cursor-pointer"
            >
              {language === 'SW' ? 'Soma Nyingine' : 'Scan Next'}
            </button>
          </div>
        )}

        {/* Auxiliary Controls: Image Upload & Manual Barcode Entry */}
        <div className="p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 overflow-y-auto max-h-56">
          
          {/* Manual Input Row */}
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder={
                  mode === 'invoice'
                    ? (language === 'SW' ? 'Au weka Namba ya Risiti k.v. POS-...' : 'Or enter Invoice # e.g. POS-...')
                    : (language === 'SW' ? 'Au andika msimbo k.v. 60098000...' : 'Or type barcode/SKU manually...')
                }
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-mono font-medium focus:outline-none focus:ring-1 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-[10px] uppercase rounded-lg cursor-pointer transition-colors shadow-sm"
            >
              {language === 'SW' ? 'Weka' : 'Apply'}
            </button>
          </form>

          {/* Photo File Upload + Quick Sample Codes */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/60">
            <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-colors">
              <Upload className="h-3.5 w-3.5" />
              <span>{language === 'SW' ? 'Pakia Picha ya Msimbo' : 'Scan from Photo File'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>

            <span className="text-[10px] font-mono text-slate-400">
              {cameras.length > 0 ? `${cameras.length} Cam(s)` : 'No Cam'}
            </span>
          </div>

          {/* Quick Demo Test Buttons (for quick testing when physical label isn't present) */}
          {suggestedItems && suggestedItems.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-amber-500" />
                <span>{language === 'SW' ? 'Mifano ya Jaribio la Haraka:' : 'One-Tap Test Barcodes:'}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {suggestedItems.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSuccessfulScan(item.code)}
                    className="px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-[9.5px] font-mono font-bold flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                    title={`Test scan: ${item.code}`}
                  >
                    <span className="text-[8.5px] text-slate-400">{item.label}:</span>
                    <span>{item.code}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-950">
          <span className="text-[9px] text-slate-400 font-mono">
            DUKA OS Scanner v2.0 • Hardware Cam Ready
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-extrabold text-[10px] uppercase cursor-pointer transition-colors"
          >
            {language === 'SW' ? 'Funga' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
