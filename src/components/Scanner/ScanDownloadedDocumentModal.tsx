import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  X,
  Check,
  RefreshCw,
  AlertCircle,
  ScanLine,
  ClipboardPaste,
  Layers,
  ArrowRight,
  RotateCcw,
  History as HistoryIcon,
  Trash2,
} from 'lucide-react';
import { UsulanDraftSnapshot } from '../../utils/draftUsulanHelper';
import {
  DrugCategory,
  MasterDrugItem,
  PriceOfferItem,
  PurchaseHistoryItem,
  SupplierItem,
} from '../../types';
import {
  scanDownloadedFile,
  reconcileScannedItems,
  ReconciledScannedItem,
  ScannedDocumentParseResult,
} from '../../utils/downloadedDocumentScanner';
import { formatMoney, parseFlexiblePrice } from '../../utils/numberParser';
import { PbfAutocompleteInput } from '../Common/PbfAutocompleteInput';

export interface ApplyScannedDocumentPayload {
  kategori: DrugCategory;
  targetPbf: string;
  applyTargetPbf: boolean;
  diskonCOD: number;
  applyCod: boolean;
  mode: 'replace' | 'append';
  items: ReconciledScannedItem[];
}

interface ScanDownloadedDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCategory: DrugCategory;
  existingRowCount: number;
  masterList: MasterDrugItem[];
  priceList: PriceOfferItem[];
  history: PurchaseHistoryItem[];
  suppliers: SupplierItem[];
  savedDrafts?: UsulanDraftSnapshot[];
  onRestoreDraftSnapshot?: (draft: UsulanDraftSnapshot) => void;
  onDeleteDraftSnapshot?: (id: string) => void;
  onApplyScannedDocument: (payload: ApplyScannedDocumentPayload) => void;
  onShowToast: (
    msg: string,
    type?: 'success' | 'warning' | 'error' | 'info',
    detail?: string
  ) => void;
}

const CATEGORY_OPTIONS: { value: DrugCategory; label: string }[] = [
  { value: 'reguler', label: 'Reguler' },
  { value: 'prekursor', label: 'Prekursor' },
  { value: 'oot', label: 'OOT' },
  { value: 'retur', label: 'Retur' },
];

const SOURCE_FORMAT_LABEL: Record<ScannedDocumentParseResult['sourceFormat'], string> = {
  image: 'Gambar (OCR AI)',
  pdf_text: 'PDF Dokumen',
  pdf_vision: 'PDF Scan (OCR AI)',
  excel: 'Excel / CSV',
  json: 'Draft JSON',
};

export const ScanDownloadedDocumentModal: React.FC<ScanDownloadedDocumentModalProps> = ({
  isOpen,
  onClose,
  activeCategory,
  existingRowCount,
  masterList,
  priceList,
  history,
  suppliers,
  savedDrafts = [],
  onRestoreDraftSnapshot,
  onDeleteDraftSnapshot,
  onApplyScannedDocument,
  onShowToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoFillOnUpload, setAutoFillOnUpload] = useState<boolean>(existingRowCount === 0);

  const [fileName, setFileName] = useState('');
  const [parsedMeta, setParsedMeta] = useState<ScannedDocumentParseResult | null>(null);
  const [items, setItems] = useState<ReconciledScannedItem[]>([]);

  // Editable apply options
  const [targetCategory, setTargetCategory] = useState<DrugCategory>(activeCategory);
  const [targetPbf, setTargetPbf] = useState('');
  const [applyTargetPbf, setApplyTargetPbf] = useState(true);
  const [diskonCOD, setDiskonCOD] = useState<number>(0);
  const [applyCod, setApplyCod] = useState(true);
  const [insertMode, setInsertMode] = useState<'replace' | 'append'>(
    existingRowCount > 0 ? 'append' : 'replace'
  );

  // Sync defaults cleanly whenever modal opens
  useEffect(() => {
    if (isOpen && !parsedMeta && !isProcessing) {
      setTargetCategory(activeCategory);
      setInsertMode(existingRowCount > 0 ? 'append' : 'replace');
      setAutoFillOnUpload(existingRowCount === 0);
      setErrorMessage(null);
    }
  }, [isOpen, activeCategory, existingRowCount, parsedMeta, isProcessing]);

  const resetScannerState = useCallback(() => {
    setIsProcessing(false);
    setProcessingLabel('');
    setErrorMessage(null);
    setFileName('');
    setParsedMeta(null);
    setItems([]);
    setTargetCategory(activeCategory);
    setTargetPbf('');
    setApplyTargetPbf(true);
    setDiskonCOD(0);
    setApplyCod(true);
    setInsertMode(existingRowCount > 0 ? 'append' : 'replace');
  }, [activeCategory, existingRowCount]);

  const handleClose = useCallback(() => {
    resetScannerState();
    onClose();
  }, [onClose, resetScannerState]);

  const processSelectedFile = useCallback(
    async (file: File) => {
      setErrorMessage(null);
      setIsProcessing(true);
      setFileName(file.name || 'Dokumen Tempelan');

      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json')) {
        setProcessingLabel('Membaca berkas Draft JSON & menyiapkan baris usulan...');
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
        setProcessingLabel('Membaca kolom & baris Excel lalu mencocokkan ke Master/Pricelist...');
      } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        setProcessingLabel('Mengekstrak teks PDF & mencocokkan SKU/harga...');
      } else {
        setProcessingLabel('Memindai gambar dokumen dengan Gemini Vision & mencocokkan ke Master...');
      }

      try {
        const parsed = await scanDownloadedFile(file);
        if (!parsed.rawItems || parsed.rawItems.length === 0) {
          throw new Error(
            'Tidak ada baris item obat yang berhasil terbaca dari berkas ini. Pastikan tabel Usulan/Perhitungan terlihat jelas.'
          );
        }

        const reconciled = reconcileScannedItems(parsed, masterList, priceList, history);
        if (reconciled.length === 0) {
          throw new Error('Baris obat ditemukan, namun tidak ada nama obat yang valid.');
        }

        const cleanPbf = parsed.targetPbf && parsed.targetPbf !== '-' ? parsed.targetPbf : '';
        const detectedCat = parsed.kategori || activeCategory;

        if (autoFillOnUpload) {
          onApplyScannedDocument({
            kategori: detectedCat,
            targetPbf: cleanPbf,
            applyTargetPbf: Boolean(cleanPbf),
            diskonCOD: parsed.diskonCOD || 0,
            applyCod: (parsed.diskonCOD || 0) > 0,
            mode: existingRowCount === 0 ? 'replace' : insertMode,
            items: reconciled,
          });
          resetScannerState();
          onClose();
          return;
        }

        setParsedMeta(parsed);
        setItems(reconciled);
        setTargetCategory(detectedCat);
        setTargetPbf(cleanPbf);
        setApplyTargetPbf(Boolean(cleanPbf));

        setDiskonCOD(parsed.diskonCOD || 0);
        setApplyCod(parsed.diskonCOD > 0);
        setInsertMode(existingRowCount > 0 ? 'append' : 'replace');

        onShowToast(
          `Berhasil memindai ${reconciled.length} item obat`,
          'success',
          `${file.name} (${SOURCE_FORMAT_LABEL[parsed.sourceFormat]})`
        );
      } catch (err: any) {
        console.error('Scan download error:', err);
        setErrorMessage(
          err?.message || 'Gagal memindai berkas hasil download. Silakan coba berkas lain.'
        );
      } finally {
        setIsProcessing(false);
        setProcessingLabel('');
      }
    },
    [
      activeCategory,
      autoFillOnUpload,
      existingRowCount,
      history,
      insertMode,
      masterList,
      onApplyScannedDocument,
      onClose,
      onShowToast,
      priceList,
      resetScannerState,
    ]
  );

  // Support Ctrl+V / Cmd+V screenshot paste while modal is open
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      if (isProcessing) return;
      const clipboardItems = e.clipboardData?.items;
      if (!clipboardItems) return;

      for (let i = 0; i < clipboardItems.length; i++) {
        const item = clipboardItems[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const ext = item.type.split('/')[1] || 'png';
            const pastedFile = new File([blob], `screenshot_usulan.${ext}`, { type: item.type });
            processSelectedFile(pastedFile);
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, isProcessing, processSelectedFile]);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isProcessing) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const handleUpdateItemField = (
    id: string,
    field: keyof ReconciledScannedItem,
    value: any
  ) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, [field]: value };

        if (field === 'hargaJadi') {
          const parsedHJ = parseFlexiblePrice(value);
          next.hargaJadi = parsedHJ;
          // If user overrides Harga Jadi manually, adjust HNA cleanly so Perhitungan & Usulan match 100%
          const isPpn = next.includePpn !== false;
          const discFactor = (100 - (next.diskonPct || 0)) / 100 || 1;
          const newHna = (parsedHJ / (isPpn ? 1.11 : 1)) / discFactor;
          next.hna = Math.round(newHna * 100) / 100;
          next.hnaPlusPpn = isPpn ? Math.round(newHna * 1.11 * 100) / 100 : next.hna;
        } else if (field === 'pesan') {
          next.pesan = Math.max(0, parseInt(String(value), 10) || 0);
        }
        return next;
      })
    );
  };

  const selectedItems = useMemo(() => items.filter((it) => it.selected), [items]);
  const allSelected = items.length > 0 && selectedItems.length === items.length;

  const toggleSelectAll = () => {
    const nextVal = !allSelected;
    setItems((prev) => prev.map((it) => ({ ...it, selected: nextVal })));
  };

  const summary = useMemo(() => {
    const subtotal = selectedItems.reduce(
      (sum, it) => sum + (it.hargaJadi || 0) * (it.pesan || 0),
      0
    );
    const codPct = applyCod ? diskonCOD || 0 : 0;
    const codNominal = subtotal * (codPct / 100);
    const grandTotal = Math.max(0, subtotal - codNominal);
    return { subtotal, codNominal, grandTotal };
  }, [selectedItems, applyCod, diskonCOD]);

  const handleConfirmApply = () => {
    if (selectedItems.length === 0) {
      onShowToast('Pilih minimal 1 baris obat untuk dimuat ke sheet.', 'warning');
      return;
    }

    onApplyScannedDocument({
      kategori: targetCategory,
      targetPbf: targetPbf.trim(),
      applyTargetPbf,
      diskonCOD: applyCod ? diskonCOD : 0,
      applyCod,
      mode: insertMode,
      items: selectedItems,
    });
    resetScannerState();
    onClose();
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/80 backdrop-blur-sm overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-download-modal-title"
    >
      <div className="bg-slate-900 border border-white/15 rounded-2xl w-full max-w-5xl max-h-[92dvh] flex flex-col text-white shadow-2xl my-auto overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
              <ScanLine className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="scan-download-modal-title"
                className="text-sm sm:text-base font-bold text-white truncate"
              >
                Scan Hasil Download (PNG, PDF, Excel)
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Muat ulang file Usulan / Perhitungan yang sudah diunduh ke sheet aktif untuk revisi cepat
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-rose-100">Gagal Memindai Dokumen</div>
                  <div className="text-rose-200/90 mt-0.5">{errorMessage}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={resetScannerState}
                className="px-3 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-100 font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Coba Berkas Lain</span>
              </button>
            </div>
          )}

          {/* 1. UPLOAD & PASTE ZONE (Visible before scan completes) */}
          {!parsedMeta && !isProcessing && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border border-dashed rounded-2xl p-6 sm:p-10 text-center cursor-pointer transition space-y-4 ${
                  isDragging
                    ? 'border-teal-400 bg-teal-500/10'
                    : 'border-white/20 hover:border-teal-400/60 bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center mx-auto text-teal-300">
                  <Upload className="w-6 h-6" />
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    Upload Draft atau File Hasil Download
                  </h3>
                  <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                    Mendukung ekspor Usulan &amp; Perhitungan format{' '}
                    <span className="text-slate-200 font-medium">PNG / JPG / WEBP</span>, dokumen{' '}
                    <span className="text-slate-200 font-medium">PDF</span>, spreadsheet{' '}
                    <span className="text-slate-200 font-medium">Excel (.xlsx / .csv)</span>, dan{' '}
                    <span className="text-slate-200 font-medium">Draft JSON</span>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="min-h-[44px] px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Pilih Berkas Draft / Download</span>
                  </button>
                </div>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="pt-1 flex items-center justify-center"
                >
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-white/5 border border-white/10">
                    <input
                      type="checkbox"
                      checked={autoFillOnUpload}
                      onChange={(e) => setAutoFillOnUpload(e.target.checked)}
                      className="rounded border-white/30 bg-slate-950 text-teal-500"
                    />
                    <span>Langsung isi otomatis ke sheet setelah upload (tanpa konfirmasi pratinjau)</span>
                  </label>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-300" />
                    PNG / JPG (Nama terpotong dicocokkan ke Master)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-rose-300" />
                    PDF Export &amp; Scan
                  </span>
                  <span className="flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                    Excel / Draft JSON
                  </span>
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <ClipboardPaste className="w-3.5 h-3.5 text-amber-300" />
                    Tempel screenshot langsung dengan Ctrl+V
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.xls,.csv,.json,image/*,application/pdf,application/json"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
              </div>

              {/* Saved Local Drafts (Auto-Snapshot Before Reset + Manual Drafts) */}
              {savedDrafts.length > 0 && onRestoreDraftSnapshot && (
                <div className="border border-white/10 rounded-2xl p-4 bg-white/[0.02] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                      <HistoryIcon className="w-4 h-4 text-teal-300" />
                      <span>Draft Tersimpan Lokal ({savedDrafts.length})</span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Otomatis dicadangkan sebelum Reset Sheet atau via Simpan Draft
                    </span>
                  </div>
                  <div className="divide-y divide-white/5 border border-white/10 rounded-xl overflow-hidden bg-slate-950/40">
                    {savedDrafts.map((draft) => (
                      <div
                        key={draft.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {draft.title}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-x-2">
                            <span>{draft.kategori.toUpperCase()}</span>
                            <span>&middot;</span>
                            <span>{draft.itemCount} item</span>
                            <span>&middot;</span>
                            <span>Rp {formatMoney(draft.totalEstimasi)}</span>
                            <span>&middot;</span>
                            <span className="text-slate-500">
                              {draft.source === 'auto_before_reset' ? 'Cadangan Sebelum Reset' : 'Draft Tersimpan'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreDraftSnapshot(draft);
                              handleClose();
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-teal-600/25 hover:bg-teal-600/40 text-teal-200 border border-teal-400/35 text-xs font-bold transition whitespace-nowrap cursor-pointer"
                          >
                            Muat Draft Ini
                          </button>
                          {onDeleteDraftSnapshot && (
                            <button
                              type="button"
                              onClick={() => onDeleteDraftSnapshot(draft.id)}
                              className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 transition flex items-center justify-center cursor-pointer"
                              title="Hapus draft ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. PROCESSING STATE */}
          {isProcessing && (
            <div className="py-14 px-6 text-center space-y-4 rounded-2xl border border-white/10 bg-slate-950/50">
              <div className="w-12 h-12 rounded-xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center mx-auto text-teal-300">
                <RefreshCw className="w-6 h-6 animate-spin" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white">Memproses &amp; Mencocokkan Dokumen</h3>
                <p className="text-xs text-slate-300">{processingLabel}</p>
                {fileName && (
                  <p className="text-[11px] text-slate-500 font-mono">{fileName}</p>
                )}
              </div>
            </div>
          )}

          {/* 3. PREVIEW & QUICK CORRECTION TABLE */}
          {parsedMeta && !isProcessing && (
            <div className="space-y-4">
              {/* Document Metadata Line */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 pb-2 border-b border-white/10">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-white">{fileName}</span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-teal-300 font-medium">
                    {SOURCE_FORMAT_LABEL[parsedMeta.sourceFormat]}
                  </span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="font-mono tabular-nums">{items.length} item terdeteksi</span>
                  {parsedMeta.tanggalDokumen && (
                    <>
                      <span className="text-slate-600">&bull;</span>
                      <span className="text-slate-400">{parsedMeta.tanggalDokumen}</span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={resetScannerState}
                  className="text-xs text-slate-300 hover:text-white font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ganti File</span>
                </button>
              </div>

              {/* Header Configuration Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                {/* Target Category */}
                <div className="lg:col-span-3 space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-300" />
                    <span>Kategori Sheet Tujuan</span>
                  </label>
                  <select
                    value={targetCategory}
                    onChange={(e) => setTargetCategory(e.target.value as DrugCategory)}
                    className="w-full min-h-[38px] bg-slate-950 border border-white/15 focus:border-teal-400 rounded-xl px-3 py-1.5 text-xs font-semibold text-white focus:outline-none"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Target PBF Order */}
                <div className="lg:col-span-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-slate-300">
                      PBF Tujuan Order
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={applyTargetPbf}
                        onChange={(e) => setApplyTargetPbf(e.target.checked)}
                        className="rounded border-white/20 bg-slate-950 text-teal-500"
                      />
                      <span>Terapkan ke sheet</span>
                    </label>
                  </div>
                  <PbfAutocompleteInput
                    value={targetPbf}
                    onChange={(val) => {
                      setTargetPbf(val);
                      if (val.trim()) setApplyTargetPbf(true);
                    }}
                    suppliers={suppliers}
                    priceList={priceList}
                    placeholder="Kosong / sesuai baris..."
                    theme="dark"
                    disabled={!applyTargetPbf}
                  />
                </div>

                {/* Diskon COD */}
                <div className="lg:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Diskon COD (%)
                    </label>
                    <label className="flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={applyCod}
                        onChange={(e) => setApplyCod(e.target.checked)}
                        className="rounded border-white/20 bg-slate-950 text-teal-500"
                      />
                      <span>Pakai</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    disabled={!applyCod}
                    value={diskonCOD}
                    onChange={(e) => setDiskonCOD(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full min-h-[38px] bg-slate-950 border border-white/15 focus:border-teal-400 disabled:opacity-50 rounded-xl px-3 py-1.5 text-xs font-mono tabular-nums font-bold text-white focus:outline-none text-right"
                  />
                </div>

                {/* Insertion Mode Choice: Replace vs Append */}
                <div className="lg:col-span-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-300">Mode Pengisian Sheet</span>
                    <span className="text-slate-400 font-mono tabular-nums">
                      {existingRowCount} baris aktif
                    </span>
                  </div>
                  <div className="grid grid-cols-2 p-1 bg-slate-950 border border-white/15 rounded-xl gap-1">
                    <button
                      type="button"
                      onClick={() => setInsertMode('replace')}
                      className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                        insertMode === 'replace'
                          ? 'bg-teal-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Ganti Isi Sheet
                    </button>
                    <button
                      type="button"
                      onClick={() => setInsertMode('append')}
                      className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                        insertMode === 'append'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Tambah Baris
                    </button>
                  </div>
                </div>
              </div>

              {/* Editable Preview Table */}
              <div className="border border-white/10 rounded-xl overflow-hidden bg-slate-950/40">
                <div className="overflow-x-auto max-h-[42vh] scrollbar-thin">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-950 text-slate-300 font-semibold sticky top-0 z-10 border-b border-white/10">
                      <tr>
                        <th className="p-2.5 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleSelectAll}
                            aria-label="Pilih semua item"
                            className="rounded border-white/30 bg-slate-900 text-teal-500 cursor-pointer"
                          />
                        </th>
                        <th className="p-2.5 min-w-[230px]">Nama Obat &amp; Pencocokan</th>
                        <th className="p-2.5 min-w-[95px]">Kemasan</th>
                        <th className="p-2.5 w-20 text-center">Stok</th>
                        <th className="p-2.5 w-24 text-center">Pesan</th>
                        <th className="p-2.5 min-w-[130px] text-right">Harga Jadi (Rp)</th>
                        <th className="p-2.5 min-w-[140px]">PBF Baris</th>
                        <th className="p-2.5 min-w-[125px] text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {items.map((item, idx) => {
                        const rowSubtotal = (item.hargaJadi || 0) * (item.pesan || 0);
                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors ${
                              item.selected ? 'hover:bg-white/[0.04]' : 'opacity-45 bg-slate-950/60'
                            }`}
                          >
                            <td className="p-2 text-center align-top pt-3">
                              <input
                                type="checkbox"
                                checked={item.selected}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'selected', e.target.checked)
                                }
                                aria-label={`Pilih ${item.nama}`}
                                className="rounded border-white/30 bg-slate-900 text-teal-500 cursor-pointer"
                              />
                            </td>

                            <td className="p-2 align-top space-y-1">
                              <input
                                type="text"
                                value={item.nama}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'nama', e.target.value)
                                }
                                className="w-full bg-white/5 border border-white/10 focus:border-teal-400 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none"
                              />
                              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
                                <span className="font-mono text-indigo-300">{item.sku}</span>
                                <span>&middot;</span>
                                <span
                                  className={
                                    item.matchSource === 'document_only'
                                      ? 'text-amber-300/90'
                                      : 'text-teal-300/90'
                                  }
                                >
                                  {item.matchNote}
                                </span>
                                {item.rawNama && item.rawNama !== item.nama && (
                                  <>
                                    <span>&middot;</span>
                                    <span className="text-slate-500">
                                      File: {item.rawNama}
                                    </span>
                                  </>
                                )}
                              </div>
                            </td>

                            <td className="p-2 align-top">
                              <input
                                type="text"
                                value={item.kemasan}
                                onChange={(e) => {
                                  handleUpdateItemField(item.id, 'kemasan', e.target.value);
                                  handleUpdateItemField(item.id, 'satuan', e.target.value);
                                }}
                                className="w-full bg-white/5 border border-white/10 focus:border-teal-400 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none"
                              />
                            </td>

                            <td className="p-2 align-top">
                              <input
                                type="text"
                                value={item.stok ?? ''}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'stok', e.target.value)
                                }
                                className="w-full bg-white/5 border border-white/10 focus:border-teal-400 rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums text-center text-slate-200 focus:outline-none"
                              />
                            </td>

                            <td className="p-2 align-top">
                              <input
                                type="number"
                                min="0"
                                value={item.pesan}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'pesan', e.target.value)
                                }
                                className="w-full bg-white/5 border border-white/10 focus:border-teal-400 rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums font-bold text-center text-teal-300 focus:outline-none"
                              />
                            </td>

                            <td className="p-2 align-top">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.hargaJadi}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'hargaJadi', e.target.value)
                                }
                                className="w-full bg-white/5 border border-white/10 focus:border-teal-400 rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums font-bold text-right text-white focus:outline-none"
                              />
                              <div className="text-[10px] text-slate-500 text-right mt-0.5 font-mono tabular-nums">
                                #{idx + 1} {item.includePpn ? 'PPN 11%' : 'Harga Jadi'}
                              </div>
                            </td>

                            <td className="p-2 align-top">
                              <input
                                type="text"
                                value={item.pbf}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'pbf', e.target.value)
                                }
                                placeholder="-"
                                className="w-full bg-white/5 border border-white/10 focus:border-teal-400 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none"
                              />
                            </td>

                            <td className="p-2 align-top text-right pt-3 font-mono tabular-nums font-bold text-white whitespace-nowrap">
                              Rp {formatMoney(rowSubtotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-white/10 bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          {parsedMeta ? (
            <>
              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
                <span>
                  <strong className="text-white">{selectedItems.length}</strong>/{items.length} item dipilih
                </span>
                <span className="text-slate-600">&bull;</span>
                <span>Subtotal Rp {formatMoney(summary.subtotal)}</span>
                {applyCod && diskonCOD > 0 && (
                  <>
                    <span className="text-slate-600">&bull;</span>
                    <span className="text-amber-300">COD {diskonCOD}%</span>
                  </>
                )}
                <span className="text-slate-600">&bull;</span>
                <span className="font-bold text-teal-300">
                  Estimasi Total Rp {formatMoney(summary.grandTotal)}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={resetScannerState}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Pindai File Lain
                </button>
                <button
                  type="button"
                  onClick={handleConfirmApply}
                  disabled={selectedItems.length === 0}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {insertMode === 'replace'
                      ? 'Ganti Isi Sheet & Edit'
                      : 'Tambahkan ke Sheet & Edit'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between w-full gap-3">
              <span className="text-xs text-slate-400">
                Data Riwayat Pembelian &amp; Master tetap utuh dan dicocokkan otomatis.
              </span>
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
