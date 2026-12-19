/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Duka OS Pro Barcode & QR Camera Scanner
 * Dual-Engine: Hardware-Accelerated Native BarcodeDetector + Tuned Html5Qrcode Fallback
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  X,
  RefreshCw,
  Flashlight,
  FlashlightOff,
  Upload,
  AlertCircle,
  CheckCircle2,
  Barcode,
  QrCode,
  Sparkles,
  Search,
  Volume2,
  VolumeX,
  Layers,
  Focus,
  ScanLine,
  ChevronDown,
  ChevronUp,
  ZoomIn
} from 'lucide-react';
import { playScanSound } from '../utils/audioBeep';

export interface CameraScannerProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (decodedText: string, options?: { keepOpen?: boolean }) => void;
  title?: string;
  subtitle?: string;
  language: 'EN' | 'SW';
  mode?: 'all' | 'product' | 'invoice';
  suggestedItems?: { label: string; code: string; type?: 'product' | 'invoice' }[];
  allowContinuousToggle?: boolean;
  continuousMode?: boolean;
  onContinuousModeChange?: (enabled: boolean) => void;
  lastScanLabel?: string | null;
  scanCount?: number;
}

type ReticleMode = 'auto' | 'barcode' | 'qr';
type EngineKind = 'native' | 'html5';

interface NativeBarcodeMatch {
  rawValue?: string;
  format?: string;
  boundingBox?: DOMRectReadOnly;
}

interface NativeBarcodeDetectorCtor {
  new (opts?: { formats: string[] }): {
    detect: (source: HTMLVideoElement | ImageBitmap | HTMLCanvasElement) => Promise<NativeBarcodeMatch[]>;
  };
  getSupportedFormats?: () => Promise<string[]>;
}

const WANTED_NATIVE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'code_93',
  'itf',
  'codabar',
  'qr_code',
  'data_matrix',
  'pdf417'
];

const HTML5_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.PDF_417
];

const DUPLICATE_COOLDOWN_MS = 1400;

function getNativeDetectorCtor(): NativeBarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }).BarcodeDetector;
  return ctor || null;
}

async function resolveSupportedNativeFormats(): Promise<string[] | null> {
  const Ctor = getNativeDetectorCtor();
  if (!Ctor) return null;
  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const supported = await Ctor.getSupportedFormats();
      const filtered = WANTED_NATIVE_FORMATS.filter(f => supported.includes(f));
      // Require both QR and at least one primary 1D retail format to use native engine directly
      if (filtered.includes('qr_code') && (filtered.includes('ean_13') || filtered.includes('code_128'))) {
        return filtered;
      }
      return null;
    }
    return ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'];
  } catch {
    return null;
  }
}

export default function CameraBarcodeScannerModal({
  isOpen,
  onClose,
  onScan,
  title,
  subtitle,
  language,
  mode = 'all',
  suggestedItems = [],
  allowContinuousToggle = false,
  continuousMode = false,
  onContinuousModeChange,
  lastScanLabel,
  scanCount = 0
}: CameraScannerProps) {
  const isSw = language === 'SW';
  const defaultReticle: ReticleMode = mode === 'product' ? 'barcode' : mode === 'invoice' ? 'qr' : 'auto';

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'denied' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [engineKind, setEngineKind] = useState<EngineKind>('native');
  const [reticleMode, setReticleMode] = useState<ReticleMode>(defaultReticle);
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [facingPreference, setFacingPreference] = useState<'environment' | 'user'>('environment');

  // Hardware capability controls
  const [torchSupported, setTorchSupported] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(null);
  const [zoomValue, setZoomValue] = useState(1);

  // User preferences & UI state
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('DukaOS_ScannerMuted') === '1';
    } catch {
      return false;
    }
  });
  const [localContinuous, setLocalContinuous] = useState(continuousMode);
  const [manualInput, setManualInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileNotice, setFileNotice] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [successFlashKey, setSuccessFlashKey] = useState(0);
  const [focusRing, setFocusRing] = useState<{ x: number; y: number; key: number } | null>(null);
  const [localScanCount, setLocalScanCount] = useState(0);

  const isContinuous = allowContinuousToggle ? (onContinuousModeChange ? continuousMode : localContinuous) : false;

  // Refs to avoid stale closures and prevent double camera initialization
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const rafRef = useRef<number | null>(null);
  const html5Ref = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef(false);
  const startSeqRef = useRef(0);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const closingAfterScanRef = useRef(false);
  const onScanRef = useRef(onScan);
  const isContinuousRef = useRef(isContinuous);
  const isMutedRef = useRef(isMuted);
  const reticleModeRef = useRef(reticleMode);
  const keyBufferRef = useRef<{ text: string; lastTime: number }>({ text: '', lastTime: 0 });

  onScanRef.current = onScan;
  isContinuousRef.current = isContinuous;
  isMutedRef.current = isMuted;
  reticleModeRef.current = reticleMode;

  const html5ContainerId = 'duka-pro-html5-viewport';

  useEffect(() => {
    setReticleMode(mode === 'product' ? 'barcode' : mode === 'invoice' ? 'qr' : 'auto');
  }, [mode, isOpen]);

  useEffect(() => {
    try {
      localStorage.setItem('DukaOS_ScannerMuted', isMuted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [isMuted]);

  const stopAllStreams = useCallback(async () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    trackRef.current = null;

    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }

    if (html5Ref.current) {
      const instance = html5Ref.current;
      html5Ref.current = null;
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // ignore teardown errors
      }
    }

    if (isMountedRef.current) {
      setIsTorchOn(false);
      setTorchSupported(false);
      setZoomRange(null);
      setZoomValue(1);
    }
  }, []);

  const inspectTrackCapabilities = useCallback((track: MediaStreamTrack | null) => {
    if (!track || typeof track.getCapabilities !== 'function') {
      setTorchSupported(false);
      setZoomRange(null);
      return;
    }
    try {
      const caps = track.getCapabilities() as MediaTrackCapabilities & {
        torch?: boolean;
        zoom?: { min?: number; max?: number; step?: number };
        focusMode?: string[];
      };
      setTorchSupported(Boolean(caps.torch));

      if (caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number' && caps.zoom.max > caps.zoom.min) {
        const min = caps.zoom.min;
        const max = Math.min(caps.zoom.max, 5);
        const step = caps.zoom.step && caps.zoom.step > 0 ? caps.zoom.step : 0.1;
        setZoomRange({ min, max, step });
        const settings = track.getSettings?.() as MediaTrackSettings & { zoom?: number };
        setZoomValue(typeof settings?.zoom === 'number' ? settings.zoom : Math.max(min, 1));
      } else {
        setZoomRange(null);
        setZoomValue(1);
      }

      // Enable continuous autofocus if supported for crisp small 1D barcodes
      if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
        void track
          .applyConstraints({ advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet] })
          .catch(() => {
            // ignore unsupported constraint
          });
      }
    } catch {
      setTorchSupported(false);
      setZoomRange(null);
    }
  }, []);

  const handleDecodedCode = useCallback(
    (rawCode: string, source: 'camera' | 'file' | 'manual' | 'hid' = 'camera') => {
      const code = (rawCode || '').trim();
      if (!code) return;

      const now = Date.now();
      // Strict anti-double-scan cooldown for live camera stream
      if (source === 'camera') {
        if (closingAfterScanRef.current) return;
        if (lastScanRef.current.code === code && now - lastScanRef.current.time < DUPLICATE_COOLDOWN_MS) {
          return;
        }
        // Prevent ultra-rapid accidental mis-reads of unrelated barcodes within 350ms
        if (isContinuousRef.current && now - lastScanRef.current.time < 420) {
          return;
        }
      }

      lastScanRef.current = { code, time: now };
      setLastScannedCode(code);
      setSuccessFlashKey(k => k + 1);
      setLocalScanCount(c => c + 1);
      setFileNotice('');

      const isInvoice =
        code.includes('POS-') ||
        code.includes('INV-') ||
        code.includes('VER-') ||
        code.includes('QT-') ||
        code.includes('type=receipt') ||
        code.includes('type=invoice') ||
        code.includes('type=quotation');

      playScanSound(isInvoice ? 'invoice' : 'success', isMutedRef.current);

      const keepOpen = isContinuousRef.current && !isInvoice && source === 'camera';
      if (!keepOpen && source === 'camera') {
        closingAfterScanRef.current = true;
      }

      onScanRef.current(code, { keepOpen });
    },
    []
  );

  const startScanner = useCallback(
    async (opts?: { deviceId?: string; facing?: 'environment' | 'user' }) => {
      const seq = ++startSeqRef.current;
      closingAfterScanRef.current = false;

      if (isMountedRef.current) {
        setCameraState('starting');
        setErrorMessage('');
      }

      await stopAllStreams();
      if (seq !== startSeqRef.current || !isMountedRef.current) return;

      const targetDeviceId = opts?.deviceId;
      const targetFacing = opts?.facing || facingPreference;

      // Helper to enumerate cameras asynchronously AFTER stream opens (so labels are unlocked and we never restart twice)
      const refreshCameraList = async () => {
        try {
          if (!navigator.mediaDevices?.enumerateDevices) return;
          const all = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = all
            .filter(d => d.kind === 'videoinput')
            .map((d, idx) => ({
              id: d.deviceId,
              label: d.label || (isSw ? `Kamera ${idx + 1}` : `Camera ${idx + 1}`)
            }));
          if (isMountedRef.current && seq === startSeqRef.current) {
            setCameras(videoInputs);
          }
        } catch {
          // ignore
        }
      };

      // 1. PRIMARY FAST ENGINE: Native GPU BarcodeDetector + Direct getUserMedia
      const nativeFormats = await resolveSupportedNativeFormats();
      if (seq !== startSeqRef.current || !isMountedRef.current) return;

      const NativeCtor = getNativeDetectorCtor();
      if (nativeFormats && NativeCtor && navigator.mediaDevices?.getUserMedia) {
        try {
          const videoConstraints: MediaTrackConstraints = targetDeviceId
            ? {
                deviceId: { exact: targetDeviceId },
                width: { ideal: 1920, min: 640 },
                height: { ideal: 1080, min: 480 }
              }
            : {
                facingMode: { ideal: targetFacing },
                width: { ideal: 1920, min: 640 },
                height: { ideal: 1080, min: 480 }
              };

          const stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: videoConstraints
          });

          if (seq !== startSeqRef.current || !isMountedRef.current) {
            stream.getTracks().forEach(t => t.stop());
            return;
          }

          streamRef.current = stream;
          const track = stream.getVideoTracks()[0] || null;
          trackRef.current = track;

          const activeId = track?.getSettings?.().deviceId || targetDeviceId || '';
          if (activeId) setActiveDeviceId(activeId);

          const videoEl = videoRef.current;
          if (!videoEl) {
            throw new Error('Video viewport not ready');
          }

          videoEl.srcObject = stream;
          videoEl.setAttribute('playsinline', 'true');
          videoEl.muted = true;
          await videoEl.play();

          if (seq !== startSeqRef.current || !isMountedRef.current) return;

          setEngineKind('native');
          setCameraState('active');
          inspectTrackCapabilities(track);
          void refreshCameraList();

          const detector = new NativeCtor({ formats: nativeFormats });
          let lastDetectMs = 0;
          let busy = false;

          const tick = (now: number) => {
            if (seq !== startSeqRef.current || !isMountedRef.current) return;
            rafRef.current = requestAnimationFrame(tick);

            if (busy || now - lastDetectMs < 48) return;
            if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) return;

            busy = true;
            lastDetectMs = now;
            detector
              .detect(videoEl)
              .then(matches => {
                if (seq !== startSeqRef.current || !isMountedRef.current) return;
                if (matches && matches.length > 0 && matches[0].rawValue) {
                  handleDecodedCode(matches[0].rawValue, 'camera');
                }
              })
              .catch(() => {
                // Skip transient frame decode errors
              })
              .finally(() => {
                busy = false;
              });
          };

          rafRef.current = requestAnimationFrame(tick);
          return;
        } catch (nativeErr) {
          // If permission was explicitly denied or no hardware exists, surface error immediately
          const msg = String(nativeErr);
          if (msg.includes('NotAllowedError') || msg.includes('Permission')) {
            if (isMountedRef.current && seq === startSeqRef.current) {
              setCameraState('denied');
              setErrorMessage(
                isSw
                  ? 'Ruhusa ya kamera imezuiliwa. Ruhusu kamera kwenye mipangilio ya kivinjari au pakia picha / andika msimbo hapa chini.'
                  : 'Camera permission was blocked. Enable camera access in browser settings, or upload a photo / type the code below.'
              );
            }
            return;
          }
          if (msg.includes('NotFoundError') || msg.includes('DevicesNotFoundError')) {
            if (isMountedRef.current && seq === startSeqRef.current) {
              setCameraState('error');
              setErrorMessage(
                isSw
                  ? 'Hakuna kamera iliyopatikana kwenye kifaa hiki.'
                  : 'No camera hardware was detected on this device.'
              );
            }
            return;
          }
          // Otherwise fall through gracefully to Html5Qrcode fallback
          await stopAllStreams();
          if (seq !== startSeqRef.current || !isMountedRef.current) return;
        }
      }

      // 2. FALLBACK ENGINE: Tuned Html5Qrcode (iOS Safari / Firefox / older browsers)
      try {
        const container = document.getElementById(html5ContainerId);
        if (!container) throw new Error('Scanner container missing');

        const html5QrCode = new Html5Qrcode(html5ContainerId, {
          formatsToSupport: HTML5_FORMATS,
          verbose: false,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true }
        });
        html5Ref.current = html5QrCode;

        const cameraSelector = targetDeviceId
          ? { deviceId: { exact: targetDeviceId } }
          : { facingMode: targetFacing };

        await html5QrCode.start(
          cameraSelector,
          {
            fps: 25,
            qrbox: (vw, vh) => {
              const rm = reticleModeRef.current;
              if (rm === 'barcode') {
                return {
                  width: Math.min(340, Math.max(220, Math.floor(vw * 0.84))),
                  height: Math.min(165, Math.max(115, Math.floor(vh * 0.36)))
                };
              }
              if (rm === 'qr') {
                const size = Math.min(260, Math.max(190, Math.floor(Math.min(vw, vh) * 0.72)));
                return { width: size, height: size };
              }
              return {
                width: Math.min(300, Math.max(210, Math.floor(vw * 0.8))),
                height: Math.min(220, Math.max(170, Math.floor(vh * 0.56)))
              };
            },
            disableFlip: false,
            videoConstraints: {
              facingMode: targetFacing,
              width: { ideal: 1280 },
              height: { ideal: 720 }
            }
          },
          decodedText => {
            handleDecodedCode(decodedText, 'camera');
          },
          () => {
            // Normal miss frame
          }
        );

        if (seq !== startSeqRef.current || !isMountedRef.current) {
          await stopAllStreams();
          return;
        }

        // Capture underlying video track so Torch, Zoom & Refocus work on Html5Qrcode too
        const videoEl = container.querySelector('video');
        if (videoEl && videoEl.srcObject instanceof MediaStream) {
          const track = videoEl.srcObject.getVideoTracks()[0] || null;
          trackRef.current = track;
          inspectTrackCapabilities(track);
          const id = track?.getSettings?.().deviceId;
          if (id) setActiveDeviceId(id);
        }

        setEngineKind('html5');
        setCameraState('active');
        void refreshCameraList();
      } catch (err) {
        const msg = String(err);
        if (!isMountedRef.current || seq !== startSeqRef.current) return;
        if (msg.includes('NotAllowedError') || msg.includes('Permission')) {
          setCameraState('denied');
          setErrorMessage(
            isSw
              ? 'Ruhusa ya kamera imezuiliwa. Ruhusu kamera kwenye mipangilio ya kivinjari au pakia picha / andika msimbo hapa chini.'
              : 'Camera permission was blocked. Enable camera access in browser settings, or upload a photo / type the code below.'
          );
        } else if (msg.includes('NotFoundError') || msg.includes('DevicesNotFoundError')) {
          setCameraState('error');
          setErrorMessage(
            isSw
              ? 'Hakuna kamera iliyopatikana kwenye kifaa hiki.'
              : 'No camera hardware was detected on this device.'
          );
        } else {
          setCameraState('error');
          setErrorMessage(
            isSw
              ? 'Kamera imeshindwa kuanza. Pakia picha ya barcode au andika msimbo hapa chini.'
              : 'Camera stream could not start. Upload a photo or enter the barcode manually below.'
          );
        }
      }
    },
    [facingPreference, handleDecodedCode, inspectTrackCapabilities, isSw, stopAllStreams]
  );

  // Single clean startup when modal opens (no double-restart!)
  useEffect(() => {
    isMountedRef.current = true;
    if (!isOpen) {
      startSeqRef.current += 1;
      void stopAllStreams();
      setCameraState('idle');
      return;
    }

    setLastScannedCode(null);
    setFileNotice('');
    setLocalScanCount(0);
    lastScanRef.current = { code: '', time: 0 };
    void startScanner({ facing: facingPreference });

    return () => {
      startSeqRef.current += 1;
      void stopAllStreams();
    };
    // Intentionally depend ONLY on isOpen so camera enumeration never restarts the stream
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Cleanup unmount flag
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // USB / Bluetooth Hardware Barcode Scanner keyboard wedge support while open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const now = Date.now();
      if (now - keyBufferRef.current.lastTime > 80) {
        keyBufferRef.current.text = '';
      }
      keyBufferRef.current.lastTime = now;
      if (e.key === 'Enter' && keyBufferRef.current.text.length >= 4) {
        e.preventDefault();
        const code = keyBufferRef.current.text;
        keyBufferRef.current.text = '';
        handleDecodedCode(code, 'hid');
      } else if (e.key.length === 1) {
        keyBufferRef.current.text += e.key;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleDecodedCode]);

  const handleToggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    const next = !isTorchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet]
      });
      setIsTorchOn(next);
    } catch {
      // ignore
    }
  };

  const handleApplyZoom = async (value: number) => {
    const track = trackRef.current;
    if (!track || !zoomRange) return;
    const clamped = Math.max(zoomRange.min, Math.min(zoomRange.max, value));
    setZoomValue(clamped);
    try {
      await track.applyConstraints({
        advanced: [{ zoom: clamped } as unknown as MediaTrackConstraintSet]
      });
    } catch {
      // ignore
    }
  };

  const handleFlipCamera = () => {
    if (cameras.length > 1) {
      const idx = cameras.findIndex(c => c.id === activeDeviceId);
      const nextCam = cameras[(idx + 1) % cameras.length];
      setActiveDeviceId(nextCam.id);
      void startScanner({ deviceId: nextCam.id });
    } else {
      const nextFacing = facingPreference === 'environment' ? 'user' : 'environment';
      setFacingPreference(nextFacing);
      void startScanner({ facing: nextFacing });
    }
  };

  const handleTapToFocus = (e: React.MouseEvent<HTMLDivElement>) => {
    if (cameraState !== 'active') return;
    const rect = e.currentTarget.getBoundingClientRect();
    setFocusRing({ x: e.clientX - rect.left, y: e.clientY - rect.top, key: Date.now() });

    const track = trackRef.current;
    if (!track || typeof track.getCapabilities !== 'function') return;
    try {
      const caps = track.getCapabilities() as MediaTrackCapabilities & { focusMode?: string[] };
      if (Array.isArray(caps.focusMode)) {
        if (caps.focusMode.includes('single-shot')) {
          void track
            .applyConstraints({ advanced: [{ focusMode: 'single-shot' } as unknown as MediaTrackConstraintSet] })
            .then(() => {
              if (caps.focusMode?.includes('continuous')) {
                setTimeout(() => {
                  void track
                    .applyConstraints({ advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet] })
                    .catch(() => {});
                }, 800);
              }
            })
            .catch(() => {});
        } else if (caps.focusMode.includes('continuous')) {
          void track
            .applyConstraints({ advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet] })
            .catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  };

  const handleContinuousToggle = () => {
    const next = !isContinuous;
    if (onContinuousModeChange) {
      onContinuousModeChange(next);
    } else {
      setLocalContinuous(next);
    }
    if (next) {
      closingAfterScanRef.current = false;
    }
  };

  const padImageFileWithQuietZone = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const pad = Math.max(48, Math.round(Math.max(img.width, img.height) * 0.16));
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
        canvas.toBlob(blob => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name || 'scan-padded.png', { type: 'image/png' }));
        }, 'image/png');
      };
      img.onerror = err => {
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

    setFileBusy(true);
    setFileNotice(isSw ? 'Inasoma picha ya msimbo...' : 'Scanning photo...');

    try {
      // 1. Native GPU BarcodeDetector first
      const NativeCtor = getNativeDetectorCtor();
      if (NativeCtor) {
        try {
          const detector = new NativeCtor({ formats: WANTED_NATIVE_FORMATS });
          const bitmap = await createImageBitmap(file);
          const matches = await detector.detect(bitmap);
          bitmap.close?.();
          if (matches && matches.length > 0 && matches[0].rawValue) {
            handleDecodedCode(matches[0].rawValue, 'file');
            return;
          }
        } catch {
          // Fall back to Html5Qrcode below
        }
      }

      // 2. Html5Qrcode direct + quiet-zone padded retry
      const tempScanner = new Html5Qrcode('duka-file-scan-temp', {
        formatsToSupport: HTML5_FORMATS,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false
      });

      try {
        const result = await tempScanner.scanFile(file, false);
        tempScanner.clear();
        if (result) {
          handleDecodedCode(result, 'file');
          return;
        }
      } catch {
        const padded = await padImageFileWithQuietZone(file);
        const paddedResult = await tempScanner.scanFile(padded, false);
        tempScanner.clear();
        if (paddedResult) {
          handleDecodedCode(paddedResult, 'file');
          return;
        }
      }

      setFileNotice(
        isSw ? 'Hakuna barcode/QR iliyoonekana kwenye picha.' : 'No barcode or QR code detected in that photo.'
      );
      playScanSound('error', isMutedRef.current);
    } catch {
      setFileNotice(
        isSw ? 'Hakuna barcode/QR iliyoonekana kwenye picha.' : 'No barcode or QR code detected in that photo.'
      );
      playScanSound('error', isMutedRef.current);
    } finally {
      setFileBusy(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    handleDecodedCode(cleaned, 'manual');
    setManualInput('');
  };

  if (!isOpen) return null;

  const displayCount = Math.max(scanCount, localScanCount);

  // Reticle dimensions based on selected scan shape
  const reticleClass =
    reticleMode === 'barcode'
      ? 'w-[84%] max-w-[330px] h-32 sm:h-36'
      : reticleMode === 'qr'
      ? 'w-56 h-56 sm:w-64 sm:h-64'
      : 'w-[78%] max-w-[290px] h-52 sm:h-56';

  const zoomPresets = zoomRange
    ? [1, 1.5, 2, 3].filter(z => z >= zoomRange.min && z <= zoomRange.max)
    : [];

  return (
    <div
      id="camera-barcode-modal-backdrop"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/90 sm:backdrop-blur-md p-0 sm:p-4 animate-fade-in"
    >
      <div
        id="camera-barcode-modal-content"
        className="relative w-full h-[100dvh] sm:h-[88vh] sm:max-h-[760px] sm:max-w-lg bg-slate-950 text-white sm:rounded-3xl sm:border sm:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Floating Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 bg-slate-950/95 border-b border-white/10 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-teal-600/20 border border-teal-400/30 text-teal-300 flex items-center justify-center shrink-0">
              {reticleMode === 'qr' ? <QrCode className="h-4 w-4" /> : <Barcode className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-white truncate leading-tight">
                  {title || (isSw ? 'Kichanganuzi cha Haraka (Pro)' : 'Pro Barcode & QR Scanner')}
                </h3>
                {cameraState === 'active' && (
                  <span className="hidden xs:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[9px] font-bold uppercase tracking-wide shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {engineKind === 'native' ? 'HD PRO' : 'LIVE'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {subtitle ||
                  (isSw
                    ? 'Elekeza msimbo ndani ya fremu — inasoma papo hapo'
                    : 'Point at any barcode or QR — instant auto-detect')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isSw ? 'Funga' : 'Close'}
            className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Selector Pills (Barcode Wide vs Auto vs QR Square) */}
        <div className="shrink-0 px-4 py-2 bg-slate-950 flex items-center justify-between gap-2 border-b border-white/5 z-20">
          <div className="inline-flex p-0.5 rounded-xl bg-white/5 border border-white/10">
            {(
              [
                { id: 'barcode', label: isSw ? 'Barcode' : 'Barcode', Icon: Barcode },
                { id: 'auto', label: isSw ? 'Zote' : 'Auto', Icon: ScanLine },
                { id: 'qr', label: 'QR', Icon: QrCode }
              ] as const
            ).map(tab => {
              const active = reticleMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReticleMode(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <tab.Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {allowContinuousToggle ? (
            <button
              type="button"
              onClick={handleContinuousToggle}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                isContinuous
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
              }`}
              title={
                isSw
                  ? 'Soma bidhaa nyingi mfululizo bila kufunga kamera'
                  : 'Keep scanning multiple items continuously'
              }
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{isSw ? 'Mfululizo' : 'Batch'}</span>
              {isContinuous && displayCount > 0 && (
                <span className="px-1.5 py-0 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black tabular-nums">
                  {displayCount}
                </span>
              )}
            </button>
          ) : (
            <span className="text-[10px] font-medium text-slate-400 inline-flex items-center gap-1">
              <Focus className="h-3.5 w-3.5 text-teal-400" />
              <span>{isSw ? 'Gusa kulenga' : 'Tap to focus'}</span>
            </span>
          )}
        </div>

        {/* Full-Bleed Camera Viewfinder */}
        <div
          onClick={handleTapToFocus}
          className="relative flex-1 min-h-[260px] bg-black overflow-hidden select-none flex items-center justify-center"
        >
          {/* Native video viewport (always mounted so ref is instant) */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`absolute inset-0 w-full h-full object-cover ${
              engineKind === 'native' && cameraState === 'active' ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          />

          {/* Html5Qrcode fallback viewport */}
          <div
            id={html5ContainerId}
            className={`absolute inset-0 w-full h-full overflow-hidden [&_video]:w-full [&_video]:h-full [&_video]:object-cover [&_#qr-shaded-region]:hidden ${
              engineKind === 'html5' && cameraState === 'active' ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          />

          {/* Offscreen decode container for uploaded photo files */}
          <div
            id="duka-file-scan-temp"
            className="fixed -left-[9999px] top-0 w-[360px] h-[360px] overflow-hidden opacity-0 pointer-events-none"
          />

          {/* Tap-to-focus ring feedback */}
          {focusRing && cameraState === 'active' && (
            <div
              key={focusRing.key}
              style={{ left: focusRing.x - 26, top: focusRing.y - 26 }}
              className="pointer-events-none absolute w-[52px] h-[52px] rounded-xl border-2 border-teal-300/90 shadow-[0_0_16px_rgba(45,212,191,0.65)] animate-ping z-20"
            />
          )}

          {/* Success flash overlay */}
          {successFlashKey > 0 && (
            <div
              key={successFlashKey}
              className="pointer-events-none absolute inset-0 bg-emerald-400/35 z-30 animate-scanner-flash"
            />
          )}

          {/* Modern Translucent Vignette + Glowing Reticle Frame */}
          {cameraState === 'active' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center z-10">
              <div
                className={`relative rounded-2xl transition-all duration-200 ${reticleClass}`}
                style={{ boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.52)' }}
              >
                {/* Thin crisp perimeter border */}
                <div className="absolute inset-0 rounded-2xl border border-white/25" />

                {/* Pro Emerald Corner Brackets */}
                <div className="absolute -top-0.5 -left-0.5 w-7 h-7 border-t-[3.5px] border-l-[3.5px] border-emerald-400 rounded-tl-2xl drop-shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
                <div className="absolute -top-0.5 -right-0.5 w-7 h-7 border-t-[3.5px] border-r-[3.5px] border-emerald-400 rounded-tr-2xl drop-shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
                <div className="absolute -bottom-0.5 -left-0.5 w-7 h-7 border-b-[3.5px] border-l-[3.5px] border-emerald-400 rounded-bl-2xl drop-shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
                <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 border-b-[3.5px] border-r-[3.5px] border-emerald-400 rounded-br-2xl drop-shadow-[0_0_8px_rgba(52,211,153,0.7)]" />

                {/* Smooth Full-Frame Live Laser Beam */}
                <div className="absolute inset-x-3 inset-y-3 overflow-hidden">
                  <div className="absolute inset-x-0 h-[3px] rounded-full bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_14px_rgba(52,211,153,0.95),0_0_28px_rgba(16,185,129,0.65)] animate-scanner-laser">
                    <div className="absolute inset-x-2 -top-4 h-4 bg-gradient-to-t from-emerald-400/25 to-transparent pointer-events-none" />
                    <div className="absolute inset-x-2 top-full h-4 bg-gradient-to-b from-emerald-400/25 to-transparent pointer-events-none" />
                  </div>
                </div>

                {/* Aim tip below frame */}
                <div className="absolute -bottom-8 inset-x-0 flex justify-center">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-slate-200 tracking-wide">
                    {reticleMode === 'barcode'
                      ? isSw ? 'Weka mistari ya barcode katikati' : 'Align barcode bars inside frame'
                      : reticleMode === 'qr'
                      ? isSw ? 'Weka QR code ndani ya mraba' : 'Center QR code inside square'
                      : isSw ? 'Barcode au QR — inasoma papo hapo' : 'Auto-detects Barcode & QR'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Starting Loader */}
          {cameraState === 'starting' && (
            <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-6 text-center z-20 gap-3">
              <div className="relative h-12 w-12 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-teal-500/20" />
                <div className="absolute inset-0 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
                <Camera className="h-5 w-5 text-teal-300" />
              </div>
              <p className="text-xs font-medium text-slate-300">
                {isSw ? 'Inawasha kamera ya HD...' : 'Starting HD camera...'}
              </p>
            </div>
          )}

          {/* Permission Denied / Hardware Error */}
          {(cameraState === 'denied' || cameraState === 'error') && (
            <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center z-20 gap-3.5">
              <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
                <AlertCircle className="h-7 w-7" />
              </div>
              <div className="space-y-1 max-w-xs">
                <h4 className="font-bold text-sm text-white">
                  {cameraState === 'denied'
                    ? isSw ? 'Ruhusa ya Kamera Imezuiliwa' : 'Camera Access Blocked'
                    : isSw ? 'Kamera Haipatikani' : 'Camera Unavailable'}
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">{errorMessage}</p>
              </div>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  void startScanner({ facing: facingPreference });
                }}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{isSw ? 'Jaribu Tena' : 'Retry Camera'}</span>
              </button>
            </div>
          )}

          {/* Instant Scanned Toast Floating Inside Viewfinder */}
          {lastScannedCode && (
            <div
              onClick={e => e.stopPropagation()}
              className="absolute top-3 inset-x-3 z-30 flex justify-center animate-scanner-pop"
            >
              <div className="max-w-full px-3 py-2 rounded-2xl bg-emerald-600/95 backdrop-blur-md text-white shadow-lg border border-emerald-300/40 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate leading-tight">
                    {lastScanLabel || lastScannedCode}
                  </div>
                  {lastScanLabel && (
                    <div className="text-[10px] font-mono text-emerald-100 truncate">
                      {lastScannedCode}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Floating Glassmorphic Zoom + Hardware Control Dock */}
          {cameraState === 'active' && (
            <div
              onClick={e => e.stopPropagation()}
              className="absolute bottom-3 inset-x-3 z-20 flex flex-col items-center gap-2"
            >
              {/* Zoom Quick Pills (only when hardware zoom is supported) */}
              {zoomRange && zoomPresets.length > 1 && (
                <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15">
                  <ZoomIn className="h-3.5 w-3.5 text-slate-300 ml-1" />
                  {zoomPresets.map(preset => {
                    const active = Math.abs(zoomValue - preset) < 0.2;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => void handleApplyZoom(preset)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums transition-colors cursor-pointer ${
                          active ? 'bg-emerald-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {preset}×
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Hardware Action Bar */}
              <div className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-2xl bg-slate-950/80 backdrop-blur-lg border border-white/15 shadow-xl">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    className={`h-9 px-3 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                      isTorchOn
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                    title={isSw ? 'Tochi / Mwanga' : 'Flashlight / Torch'}
                  >
                    {isTorchOn ? <FlashlightOff className="h-4 w-4" /> : <Flashlight className="h-4 w-4" />}
                    <span className="hidden xs:inline">{isSw ? 'Tochi' : 'Flash'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  title={isSw ? 'Badilisha Kamera' : 'Switch Camera'}
                >
                  <RefreshCw className="h-4 w-4" />
                  <span className="hidden xs:inline">{isSw ? 'Badili' : 'Flip'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsMuted(m => !m)}
                  className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                  title={isMuted ? (isSw ? 'Washa Sauti' : 'Unmute Beep') : (isSw ? 'Zima Sauti' : 'Mute Beep')}
                >
                  {isMuted ? <VolumeX className="h-4 w-4 text-slate-300" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
                </button>

                <label
                  className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  title={isSw ? 'Pakia Picha ya Barcode' : 'Scan from Photo'}
                >
                  {fileBusy ? (
                    <RefreshCw className="h-4 w-4 animate-spin text-teal-300" />
                  ) : (
                    <Upload className="h-4 w-4 text-teal-300" />
                  )}
                  <span className="hidden xs:inline">{isSw ? 'Picha' : 'Photo'}</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Compact Control Tray (Manual Entry + File Upload Fallback + Optional Test Chips) */}
        <div className="shrink-0 bg-slate-900 border-t border-white/10 px-4 py-3 space-y-2.5 z-20">
          {fileNotice && (
            <div className="text-[11px] text-amber-300 font-medium flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{fileNotice}</span>
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={manualInput}
                onChange={e => setManualInput(e.target.value)}
                placeholder={
                  mode === 'invoice'
                    ? isSw ? 'Weka namba ya risiti k.v. POS-...' : 'Enter receipt # e.g. POS-...'
                    : isSw ? 'Au andika barcode / SKU hapa...' : 'Or type barcode / SKU manually...'
                }
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-400"
              />
            </div>

            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer transition-colors shrink-0"
            >
              {isSw ? 'Weka' : 'Apply'}
            </button>

            {isContinuous && (
              <button
                type="button"
                onClick={onClose}
                className="h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer transition-colors shrink-0"
              >
                {isSw ? `Maliza${displayCount ? ` (${displayCount})` : ''}` : `Done${displayCount ? ` (${displayCount})` : ''}`}
              </button>
            )}
          </form>

          {/* Compact Footer Row: Photo button (when camera off) + Quick test chips toggle */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-3">
              {cameraState !== 'active' && (
                <label className="text-teal-300 hover:text-teal-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{isSw ? 'Pakia Picha' : 'Upload Photo'}</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
              )}
              {suggestedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSuggestions(s => !s)}
                  className="text-slate-400 hover:text-white font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Sparkles className="h-3 w-3 text-teal-400" />
                  <span>{isSw ? 'Mifano ya haraka' : 'Quick test codes'}</span>
                  {showSuggestions ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              )}
            </div>

            <span className="text-[10px] font-mono text-slate-500">
              {isSw ? 'USB / Kamera tayari' : 'Cam & USB ready'}
            </span>
          </div>

          {showSuggestions && suggestedItems.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 max-h-24 overflow-y-auto custom-scrollbar">
              {suggestedItems.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDecodedCode(item.code, 'manual')}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-teal-400 text-slate-200 text-[10px] font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="text-slate-400 max-w-[110px] truncate">{item.label}:</span>
                  <span className="text-teal-300">{item.code}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
