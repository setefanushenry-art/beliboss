import React, { useState, useEffect, useRef } from 'react';
import {
  Zap,
  Plus,
  RotateCcw,
  Sparkles,
  FileText,
  FileSpreadsheet,
  ArrowUp,
  X,
  Printer,
  CheckCircle2,
} from 'lucide-react';

export interface QuickActionSpeedDialProps {
  /**
   * Action to add a new row
   */
  onAddRow: () => void;
  /**
   * Action to trigger Auto Best-Price optimization
   */
  onAutoBestPrice: () => void;
  /**
   * Action to clear the sheet (triggers confirmation)
   */
  onClearSheet: () => void;
  /**
   * Current view context
   */
  viewType: 'perhitungan' | 'usulan';
  /**
   * Optional action to switch to the sibling view (Perhitungan <-> Usulan)
   */
  onSwitchView?: () => void;
  /**
   * Optional action to commit history / save
   */
  onCommitHistory?: () => void;
  /**
   * Optional action to print or export SP
   */
  onExportOrPrint?: () => void;
  /**
   * Optional extra CSS class
   */
  className?: string;
}

export const QuickActionSpeedDial: React.FC<QuickActionSpeedDialProps> = ({
  onAddRow,
  onAutoBestPrice,
  onClearSheet,
  viewType,
  onSwitchView,
  onCommitHistory,
  onExportOrPrint,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close speed dial when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleAction = (callback: () => void) => {
    setIsOpen(false);
    callback();
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Light Backdrop to dismiss speed dial when clicking outside */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 transition-opacity duration-75 no-print"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Speed Dial Container */}
      <div
        ref={containerRef}
        className={`fixed bottom-20 right-4 sm:bottom-24 sm:right-6 z-50 flex flex-col items-end no-print select-none ${className}`}
      >
        {/* Speed Dial Action Items (Expanded Upwards) */}
        {isOpen && (
          <div className="flex flex-col items-end gap-2.5 mb-3 animate-in fade-in slide-in-from-bottom-3 duration-100">
            {/* 1. Tambah Baris Obat */}
            <div className="flex items-center gap-2.5 group">
              <span className="bg-slate-900 text-white border border-white/10 px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg shadow-black/40 pointer-events-none whitespace-nowrap">
                + Tambah Baris Obat
              </span>
              <button
                type="button"
                onClick={() => handleAction(onAddRow)}
                title="Tambah 1 baris obat baru ke lembar kerja"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 border border-emerald-400/40 flex items-center justify-center transition-all duration-75 active:scale-90 hover:scale-105 cursor-pointer"
              >
                <Plus className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
              </button>
            </div>

            {/* 2. Auto Best-Price Optimization */}
            <div className="flex items-center gap-2.5 group">
              <span className="bg-slate-900 text-white border border-white/10 px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg shadow-black/40 pointer-events-none whitespace-nowrap flex items-center gap-1.5">
                <span className="text-amber-400">⚡</span>
                <span>Auto Best-Price (PBF Termurah)</span>
              </span>
              <button
                type="button"
                onClick={() => handleAction(onAutoBestPrice)}
                title="Optimasi otomatis seluruh harga & diskon ke penawaran PBF termurah"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/30 border border-amber-300/50 flex items-center justify-center transition-all duration-75 active:scale-90 hover:scale-105 cursor-pointer font-black"
              >
                <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
            </div>

            {/* 3. Kosongkan Lembar Kerja (Reset) */}
            <div className="flex items-center gap-2.5 group">
              <span className="bg-slate-900 text-white border border-white/10 px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg shadow-black/40 pointer-events-none whitespace-nowrap">
                Kosongkan Lembar Kerja
              </span>
              <button
                type="button"
                onClick={() => handleAction(onClearSheet)}
                title="Kosongkan seluruh baris obat di kategori aktif ini"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30 border border-rose-400/40 flex items-center justify-center transition-all duration-75 active:scale-90 hover:scale-105 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* 4. Context Action: Switch View or Print */}
            {onSwitchView && (
              <div className="flex items-center gap-2.5 group">
                <span className="bg-slate-900 text-white border border-white/10 px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg shadow-black/40 pointer-events-none whitespace-nowrap">
                  {viewType === 'perhitungan' ? 'Buka Lembar Usulan SP' : 'Buka Perhitungan Obat'}
                </span>
                <button
                  type="button"
                  onClick={() => handleAction(onSwitchView)}
                  title={viewType === 'perhitungan' ? 'Menuju lembar Usulan Surat Pesanan' : 'Menuju lembar Perhitungan Obat'}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 border border-indigo-400/40 flex items-center justify-center transition-all duration-75 active:scale-90 hover:scale-105 cursor-pointer"
                >
                  {viewType === 'perhitungan' ? (
                    <FileText className="w-5 h-5" />
                  ) : (
                    <FileSpreadsheet className="w-5 h-5" />
                  )}
                </button>
              </div>
            )}

            {/* 5. Simpan Transaksi atau Cetak */}
            {viewType === 'perhitungan' && onCommitHistory && (
              <div className="flex items-center gap-2.5 group">
                <span className="bg-slate-900 text-white border border-white/10 px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg shadow-black/40 pointer-events-none whitespace-nowrap">
                  Simpan Transaksi Pengadaan
                </span>
                <button
                  type="button"
                  onClick={() => handleAction(onCommitHistory)}
                  title="Simpan data pengadaan ini ke Riwayat Transaksi"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white shadow-lg shadow-teal-600/30 border border-teal-400/40 flex items-center justify-center transition-all duration-75 active:scale-90 hover:scale-105 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                </button>
              </div>
            )}

            {viewType === 'usulan' && onExportOrPrint && (
              <div className="flex items-center gap-2.5 group">
                <span className="bg-slate-900 text-white border border-white/10 px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg shadow-black/40 pointer-events-none whitespace-nowrap">
                  Cetak / Simpan PDF SP
                </span>
                <button
                  type="button"
                  onClick={() => handleAction(onExportOrPrint)}
                  title="Cetak langsung atau simpan format PDF Surat Pesanan"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white shadow-lg shadow-teal-600/30 border border-teal-400/40 flex items-center justify-center transition-all duration-75 active:scale-90 hover:scale-105 cursor-pointer"
                >
                  <Printer className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* 6. Scroll to Top Quick Action */}
            <div className="flex items-center gap-2.5 group">
              <span className="bg-slate-900 text-slate-300 border border-white/10 px-2.5 py-1 rounded-xl text-[11px] font-medium shadow-lg shadow-black/40 pointer-events-none whitespace-nowrap">
                Ke Bagian Atas
              </span>
              <button
                type="button"
                onClick={() => handleAction(scrollToTop)}
                title="Gulir langsung ke bagian atas halaman"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white shadow-md border border-white/10 flex items-center justify-center transition-all duration-75 active:scale-90 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Primary Floating Action Button (FAB) */}
        <button
          type="button"
          id={`speed-dial-toggle-${viewType}`}
          onClick={() => setIsOpen((prev) => !prev)}
          title={isOpen ? 'Tutup Aksi Cepat' : 'Aksi Cepat: Tambah Baris, Auto Best-Price, Reset'}
          className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shadow-2xl transition-all duration-100 active:scale-90 hover:scale-105 cursor-pointer border ${
            isOpen
              ? 'bg-slate-800 text-white border-white/20 rotate-90 shadow-slate-900/80'
              : 'bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-600 text-white border-indigo-400/40 shadow-indigo-600/40 hover:shadow-indigo-600/60'
          }`}
          aria-expanded={isOpen}
          aria-label="Menu Aksi Cepat"
        >
          {isOpen ? (
            <X className="w-6 h-6 sm:w-7 sm:h-7" />
          ) : (
            <div className="relative flex items-center justify-center">
              <Zap className="w-6 h-6 sm:w-7 sm:h-7 fill-white/20" />
              {/* Subtle indicator dot */}
              <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400 border border-slate-900" />
              </span>
            </div>
          )}
        </button>
      </div>
    </>
  );
};
