import React, { useState, useMemo } from 'react';
import {
  Calendar,
  X,
  Building,
  FileSpreadsheet,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  Package,
  Zap,
  Tag,
  Search,
  Trash2,
} from 'lucide-react';
import { PurchaseHistoryItem, DrugCalculationRow } from '../../types';
import { getDrugPurchaseDateHistory } from '../../utils/historyDateRecap';

export interface DrugDateHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  drugName: string | null;
  sku?: string | null;
  drugSku?: string | null;
  satuan?: string | null;
  history: PurchaseHistoryItem[];
  proposalRows?: DrugCalculationRow[];
  onApplyDateToUsulan?: (
    drugName: string,
    date: string,
    sku?: string,
    pbf?: string,
    hpp?: number
  ) => void;
  onFilterTableByDate?: (date: string) => void;
  onFilterTableByDrug?: (drugName: string) => void;
  onDeleteHistoryRecord?: (
    id: string,
    drugName: string,
    date: string,
    sp?: string
  ) => void;
}

export const DrugDateHistoryModal: React.FC<DrugDateHistoryModalProps> = ({
  isOpen,
  onClose,
  drugName,
  sku,
  drugSku,
  satuan,
  history,
  proposalRows = [],
  onApplyDateToUsulan,
  onFilterTableByDate,
  onFilterTableByDrug,
  onDeleteHistoryRecord,
}) => {
  const activeSku = sku || drugSku || undefined;
  const [itemToDelete, setItemToDelete] = useState<{
    id: string;
    drugName: string;
    date: string;
    pbf: string;
    sp?: string;
    qty: number;
  } | null>(null);

  const recap = useMemo(() => {
    if (!drugName) return null;
    return getDrugPurchaseDateHistory(drugName, activeSku, history, {
      satuan: satuan || undefined,
    });
  }, [drugName, activeSku, satuan, history]);

  if (!isOpen || !drugName || !recap) return null;

  const handleApply = (date: string, pbf?: string, hpp?: number) => {
    if (onApplyDateToUsulan) {
      onApplyDateToUsulan(drugName, date, activeSku, pbf, hpp);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-white/[0.02] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-2xl bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-lg shadow-sky-500/10 shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-sky-400">
                  Menu Riwayat Tanggal
                </span>
                {recap.sku && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    {recap.sku}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white mt-0.5 leading-snug flex items-center gap-2 flex-wrap">
                <span>{recap.drugName}</span>
                {recap.satuan && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    {recap.satuan}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Daftar semua tanggal riwayat transaksi pembelian untuk obat ini
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
            title="Tutup dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drug Metrics Banner */}
        <div className="p-4 bg-white/[0.015] border-b border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-white/5 border border-white/5 rounded-2xl p-2.5">
            <span className="text-[10px] text-slate-400 block uppercase font-medium">Total Pembelian</span>
            <span className="text-base font-black text-white font-mono">{recap.totalPurchases} kali</span>
          </div>

          <div className="bg-white/5 border border-white/5 rounded-2xl p-2.5">
            <span className="text-[10px] text-slate-400 block uppercase font-medium">Total Kuantitas</span>
            <span className="text-base font-black text-sky-300 font-mono">{recap.totalQtyPurchased.toLocaleString('id-ID')} unit</span>
          </div>

          <div className="bg-white/5 border border-white/5 rounded-2xl p-2.5">
            <span className="text-[10px] text-slate-400 block uppercase font-medium">Pembelian Terakhir</span>
            <span className="text-xs font-bold text-white font-mono block mt-0.5 truncate" title={recap.latestPurchaseDate}>
              {recap.latestPurchaseDate}
            </span>
          </div>

          <div className="bg-white/5 border border-white/5 rounded-2xl p-2.5">
            <span className="text-[10px] text-slate-400 block uppercase font-medium">HPP Terakhir</span>
            <span className="text-base font-black text-emerald-400 font-mono">
              Rp {recap.latestHpp.toLocaleString('id-ID')}
            </span>
          </div>
        </div>

        {/* Timeline list of dates */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 scrollbar-thin">
          {recap.records.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <Calendar className="w-10 h-10 mx-auto text-slate-600 mb-2" />
              <p className="text-sm font-semibold">Belum ada riwayat tanggal pembelian untuk obat ini.</p>
            </div>
          ) : (
            recap.records.map((rec, idx) => {
              const isLatest = idx === 0;

              return (
                <div
                  key={rec.id || idx}
                  className={`bg-white/[0.03] border rounded-2xl p-3.5 sm:p-4 transition hover:bg-white/[0.05] ${
                    isLatest
                      ? 'border-sky-500/40 bg-sky-500/[0.03]'
                      : 'border-white/10'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    {/* Left: Date Display */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 text-center font-mono shrink-0 min-w-[50px]">
                        <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-sans">
                          {rec.formattedDate.split(' ')[1] || 'TGL'}
                        </span>
                        <span className="block text-base font-black text-sky-200 leading-tight">
                          {rec.formattedDate.split(' ')[0] || '-'}
                        </span>
                      </div>

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">
                            {rec.tgl}
                          </span>
                          <span className="text-xs text-slate-300">
                            • {rec.fullDateDisplay}
                          </span>
                          {rec.relativeText && (
                            <span className="px-2 py-0.2 rounded-full text-[9px] font-semibold bg-white/10 text-sky-300 font-mono">
                              {rec.relativeText}
                            </span>
                          )}
                          {isLatest && (
                            <span className="px-2 py-0.2 rounded-full text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              Terbaru
                            </span>
                          )}
                        </div>

                        {/* Distributor & SP Info */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="text-amber-300 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20 flex items-center gap-1">
                            <Building className="w-3 h-3" />
                            {rec.pbf}
                          </span>

                          {rec.noSp && (
                            <span className="font-mono text-slate-300 bg-white/5 px-2 py-0.5 rounded-lg flex items-center gap-1">
                              <FileSpreadsheet className="w-3 h-3 text-sky-400" />
                              {rec.noSp}
                            </span>
                          )}

                          <span className="text-slate-300 bg-white/5 px-2 py-0.5 rounded-lg flex items-center gap-1 font-mono">
                            <Package className="w-3 h-3 text-indigo-400" />
                            Qty: {rec.qty} {rec.satuan || 'unit'}
                          </span>
                          {rec.satuan && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                              {rec.satuan}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Middle: Price Info & Trend */}
                    <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 border-white/5 pt-2 sm:pt-0">
                      <div className="text-left sm:text-right">
                        <div className="flex items-center gap-1.5 sm:justify-end">
                          <span className="text-xs font-mono font-bold text-emerald-400">
                            Rp {(rec.hpp || 0).toLocaleString('id-ID')}
                          </span>
                          {rec.priceDiffFromPrevious !== undefined && (
                            <span
                              className={`text-[10px] font-mono flex items-center gap-0.5 font-bold ${
                                rec.priceDiffFromPrevious > 0
                                  ? 'text-rose-400'
                                  : rec.priceDiffFromPrevious < 0
                                  ? 'text-emerald-400'
                                  : 'text-slate-400'
                              }`}
                              title={
                                rec.priceDiffFromPrevious > 0
                                  ? `Harga naik Rp ${Math.abs(rec.priceDiffFromPrevious).toLocaleString('id-ID')} dibanding pembelian sebelumnya`
                                  : rec.priceDiffFromPrevious < 0
                                  ? `Harga turun Rp ${Math.abs(rec.priceDiffFromPrevious).toLocaleString('id-ID')} dibanding pembelian sebelumnya`
                                  : 'Harga sama dengan pembelian sebelumnya'
                              }
                            >
                              {rec.priceDiffFromPrevious > 0 ? (
                                <TrendingUp className="w-3 h-3" />
                              ) : rec.priceDiffFromPrevious < 0 ? (
                                <TrendingDown className="w-3 h-3" />
                              ) : (
                                <Minus className="w-3 h-3" />
                              )}
                              <span>
                                {rec.priceDiffFromPrevious !== 0
                                  ? `${rec.priceDiffFromPrevious > 0 ? '+' : ''}${rec.priceDiffFromPrevious.toLocaleString('id-ID')}`
                                  : 'Tetap'}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono">
                          Total: Rp {(rec.total || 0).toLocaleString('id-ID')}
                        </p>
                      </div>

                      {/* Action Buttons: Apply date & Delete duplicate */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleApply(rec.tgl, rec.pbf, rec.hpp)}
                          className="px-3 py-1.5 bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/40 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                          title="Terapkan tanggal dan data pembelian ini ke baris obat di Usulan SP"
                        >
                          <Zap className="w-3 h-3 text-amber-300 fill-amber-300" />
                          <span>Pilih Tanggal Ini</span>
                        </button>

                        {onDeleteHistoryRecord && (
                          <button
                            type="button"
                            onClick={() =>
                              setItemToDelete({
                                id: rec.id,
                                drugName: recap.drugName,
                                date: rec.tgl,
                                pbf: rec.pbf,
                                sp: rec.noSp,
                                qty: rec.qty,
                              })
                            }
                            className="p-1.5 bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 hover:text-rose-200 border border-rose-500/30 rounded-xl transition cursor-pointer flex items-center justify-center active:scale-95"
                            title="Hapus riwayat tanggal ini (hapus jika kedobelan simpan)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-white/10 bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            {onFilterTableByDrug && (
              <button
                type="button"
                onClick={() => {
                  onFilterTableByDrug(recap.drugName);
                  onClose();
                }}
                className="px-3 py-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl border border-white/10 transition cursor-pointer flex items-center gap-1.5 font-semibold"
              >
                <Search className="w-3.5 h-3.5 text-sky-400" />
                <span>Filter Riwayat Obat Ini</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {recap.records.length > 0 && onApplyDateToUsulan && (
              <button
                type="button"
                onClick={() => {
                  const latest = recap.records[0];
                  handleApply(latest.tgl, latest.pbf, latest.hpp);
                  onClose();
                }}
                className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-bold rounded-xl shadow-lg shadow-sky-500/20 transition cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                <span>Terapkan Tanggal Terakhir ({recap.latestPurchaseDate})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white/10 hover:bg-white/15 text-slate-200 rounded-xl font-semibold transition cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>

        {/* Confirmation Modal for deleting duplicate history record */}
        {itemToDelete && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-150">
            <div className="bg-slate-900 border border-rose-500/40 rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-rose-500/20 text-rose-400 rounded-2xl border border-rose-500/40 shadow-lg shadow-rose-500/10">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">Hapus Riwayat Tanggal Ini?</h4>
                  <p className="text-xs text-slate-400">Hapus obat yang kedobelan simpan di riwayat</p>
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 text-xs space-y-1.5 font-mono text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">Obat:</span>
                  <strong className="text-white text-right">{itemToDelete.drugName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tanggal:</span>
                  <span className="text-sky-300 font-bold">{itemToDelete.date}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Distributor:</span>
                  <span className="text-amber-300">{itemToDelete.pbf}</span>
                </div>
                {itemToDelete.sp && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">No. SP:</span>
                    <span className="text-indigo-300">{itemToDelete.sp}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-400">Kuantitas:</span>
                  <span className="text-emerald-300 font-bold">{itemToDelete.qty} unit</span>
                </div>
              </div>

              <p className="text-xs text-rose-300 bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/20 leading-relaxed">
                Entri riwayat tanggal ini akan dihapus dari Riwayat Pembelian. Gunakan ini untuk membersihkan obat yang tidak sengaja tersimpan dua kali.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setItemToDelete(null)}
                  className="px-4 py-2 bg-white/10 hover:bg-white/15 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onDeleteHistoryRecord) {
                      onDeleteHistoryRecord(itemToDelete.id, itemToDelete.drugName, itemToDelete.date, itemToDelete.sp);
                    }
                    setItemToDelete(null);
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer transition shadow-lg shadow-rose-600/30 flex items-center gap-1.5 active:scale-95"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Ya, Hapus Data Ini</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
