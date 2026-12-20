import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Search,
  CheckSquare,
  Square,
  Building,
  Calendar,
  Layers,
  Zap,
  ShoppingBag,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { DrugCategory, MasterDrugItem } from '../../types';
import { MissingMasterCandidate, convertMissingCandidateToMasterItem } from '../../utils/historyMasterSync';

interface BulkSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  missingItems: MissingMasterCandidate[];
  totalHistoryCount: number;
  uniqueHistoryCount: number;
  alreadyInMasterCount: number;
  onRegisterCandidates: (items: MasterDrugItem[]) => void;
}

export const BulkSyncModal: React.FC<BulkSyncModalProps> = ({
  isOpen,
  onClose,
  missingItems,
  totalHistoryCount,
  uniqueHistoryCount,
  alreadyInMasterCount,
  onRegisterCandidates,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<'all' | DrugCategory>('all');
  const [selectedTempIds, setSelectedTempIds] = useState<string[]>(() =>
    missingItems.map((item) => item.tempId)
  );

  // Sync selection if missing items change
  React.useEffect(() => {
    setSelectedTempIds(missingItems.map((item) => item.tempId));
  }, [missingItems]);

  const filteredCandidates = useMemo(() => {
    return missingItems.filter((item) => {
      const matchesCat = selectedCat === 'all' || item.kategori === selectedCat;
      const q = search.toLowerCase();
      const matchesSearch =
        item.nama.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.pbf.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [missingItems, search, selectedCat]);

  if (!isOpen) return null;

  const isAllFilteredSelected =
    filteredCandidates.length > 0 &&
    filteredCandidates.every((item) => selectedTempIds.includes(item.tempId));
  const isSomeSelected = selectedTempIds.length > 0 && !isAllFilteredSelected;

  const handleToggleSelectAll = () => {
    if (isAllFilteredSelected) {
      const filteredIds = new Set(filteredCandidates.map((i) => i.tempId));
      setSelectedTempIds((prev) => prev.filter((id) => !filteredIds.has(id)));
    } else {
      const newSelected = new Set(selectedTempIds);
      filteredCandidates.forEach((i) => newSelected.add(i.tempId));
      setSelectedTempIds(Array.from(newSelected));
    }
  };

  const handleToggleRow = (tempId: string) => {
    setSelectedTempIds((prev) =>
      prev.includes(tempId) ? prev.filter((id) => id !== tempId) : [...prev, tempId]
    );
  };

  const handleRegisterAll = () => {
    const masterItems = missingItems.map(convertMissingCandidateToMasterItem);
    onRegisterCandidates(masterItems);
    onClose();
  };

  const handleRegisterSelected = () => {
    const selectedSet = new Set(selectedTempIds);
    const toRegister = missingItems
      .filter((item) => selectedSet.has(item.tempId))
      .map(convertMissingCandidateToMasterItem);

    if (toRegister.length === 0) return;
    onRegisterCandidates(toRegister);
    onClose();
  };

  const modalContent = (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900 border border-indigo-500/30 rounded-3xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden text-slate-200">
        {/* Modal Header */}
        <div className="p-4 sm:p-6 border-b border-white/10 bg-gradient-to-r from-indigo-950/60 via-slate-900 to-purple-950/40 relative shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="p-2.5 sm:p-3 rounded-2xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 backdrop-blur-md shadow-lg shadow-indigo-500/15 shrink-0">
                <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-lg font-bold text-white flex flex-wrap items-center gap-2">
                  <span>Bulk Sync Riwayat ke Master SKU</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono whitespace-nowrap shrink-0">
                    1-Click Action
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Memindai riwayat transaksi dan mendaftarkan obat yang belum ada ke Master SKU secara otomatis.
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Sync Stats Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3">
              <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Total Entri Riwayat</p>
              <p className="text-sm sm:text-base font-black text-white font-mono mt-0.5">{totalHistoryCount}</p>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3">
              <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Obat Unik Riwayat</p>
              <p className="text-sm sm:text-base font-black text-sky-300 font-mono mt-0.5">{uniqueHistoryCount}</p>
            </div>
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-3">
              <p className="text-[10px] text-emerald-400 font-medium uppercase tracking-wider">Sudah Terdaftar</p>
              <p className="text-sm sm:text-base font-black text-emerald-300 font-mono mt-0.5">{alreadyInMasterCount}</p>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3">
              <p className="text-[10px] text-amber-400 font-medium uppercase tracking-wider">Perlu Didaftarkan</p>
              <p className="text-sm sm:text-base font-black text-amber-300 font-mono mt-0.5">{missingItems.length}</p>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="p-3.5 sm:p-5 border-b border-white/10 bg-slate-900/60 flex flex-col sm:flex-row gap-2.5 sm:gap-3 items-stretch sm:items-center justify-between shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Cari obat yang belum terdaftar..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-hidden focus:border-indigo-400"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {(['all', 'reguler', 'prekursor', 'oot', 'retur'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCat(cat)}
                className={`px-2.5 py-1.5 rounded-xl font-bold uppercase text-[10px] transition cursor-pointer whitespace-nowrap ${
                  selectedCat === cat
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 bg-white/5 hover:bg-white/10'
                }`}
              >
                {cat === 'all' ? 'Semua' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Candidate Items List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 scrollbar-thin">
          {missingItems.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-3">
              <div className="w-14 h-14 rounded-3xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-white">Semua Riwayat Sudah Terdaftar!</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Seluruh {uniqueHistoryCount} obat yang pernah dibeli dalam riwayat transaksi sudah sinkron dan terdaftar dengan baik di Master SKU.
              </p>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs">
              Tidak ada calon obat yang cocok dengan pencarian / filter kategori.
            </div>
          ) : (
            <>
              {/* Select All Row */}
              <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-400 border-b border-white/5 pb-2">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="flex items-center gap-2 hover:text-white transition cursor-pointer font-medium"
                >
                  {isAllFilteredSelected ? (
                    <CheckSquare className="w-4 h-4 text-indigo-400" />
                  ) : isSomeSelected ? (
                    <div className="w-4 h-4 border border-indigo-400 rounded bg-indigo-500/30 flex items-center justify-center">
                      <div className="w-2 h-0.5 bg-indigo-300" />
                    </div>
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                  <span>Pilih Semua ({filteredCandidates.length})</span>
                </button>
                <span className="text-[11px] font-mono">
                  {selectedTempIds.length} dari {missingItems.length} dipilih
                </span>
              </div>

              {/* Items Card List */}
              {filteredCandidates.map((item) => {
                const isSelected = selectedTempIds.includes(item.tempId);
                return (
                  <div
                    key={item.tempId}
                    onClick={() => handleToggleRow(item.tempId)}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-indigo-600/10 border-indigo-500/40 hover:bg-indigo-600/15'
                        : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleRow(item.tempId);
                        }}
                        className="p-1 hover:bg-white/10 rounded text-slate-400 hover:text-white transition mt-0.5 shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-indigo-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide ${
                              item.kategori === 'prekursor'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : item.kategori === 'oot'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : item.kategori === 'retur'
                                ? 'bg-orange-500/20 text-orange-300 border border-orange-500/30'
                                : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                            }`}
                          >
                            {item.kategori}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-indigo-300 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                            {item.sku}
                          </span>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                            <ShoppingBag className="w-3 h-3 text-slate-500" /> {item.historyCount}x Transaksi
                          </span>
                        </div>

                        <h4 className="text-sm font-bold text-white truncate" title={item.nama}>
                          {item.nama}
                        </h4>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                          <span className="flex items-center gap-1 text-amber-300/90 font-medium">
                            <Building className="w-3 h-3" /> {item.pbf || '-'}
                          </span>
                          <span className="flex items-center gap-1 font-mono text-slate-400">
                            <Calendar className="w-3 h-3 text-slate-500" /> {item.tanggal}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Price details */}
                    <div className="text-right shrink-0 sm:pl-4 sm:border-l sm:border-white/10 space-y-0.5 self-end sm:self-center">
                      <p className="text-[10px] text-slate-400 uppercase font-medium">Harga dari Riwayat</p>
                      {(() => {
                        const displayHarga = Math.round(item.historyHarga || item.hna || 0);
                        const roundedHna = Math.round(item.hna || 0);
                        const hasDistinctPpn = roundedHna > 0 && displayHarga > roundedHna;
                        return (
                          <>
                            <p className="text-sm font-black text-emerald-400 font-mono">
                              Rp {displayHarga.toLocaleString('id-ID')}
                              {hasDistinctPpn && (
                                <span className="text-[10px] text-emerald-300/70 font-normal ml-1">(+PPN)</span>
                              )}
                            </p>
                            {hasDistinctPpn && (
                              <p className="text-[10px] font-mono text-slate-400">
                                HNA: Rp {roundedHna.toLocaleString('id-ID')}
                              </p>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-5 border-t border-white/10 bg-slate-950/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {missingItems.length > 0
                ? `${selectedTempIds.length} dari ${missingItems.length} obat terpilih siap didaftarkan.`
                : 'Data sudah tersinkronisasi.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              Tutup
            </button>

            {missingItems.length > 0 && selectedTempIds.length > 0 && selectedTempIds.length < missingItems.length && (
              <button
                type="button"
                onClick={handleRegisterSelected}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-indigo-600/30 cursor-pointer flex items-center gap-1.5"
              >
                <span>Daftarkan Terpilih ({selectedTempIds.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {missingItems.length > 0 && (
              <button
                type="button"
                onClick={handleRegisterAll}
                className="px-4 sm:px-5 py-2.5 bg-gradient-to-r from-amber-500 via-amber-600 to-indigo-600 hover:from-amber-400 hover:to-indigo-500 text-white rounded-xl text-xs font-black transition shadow-xl shadow-amber-500/25 cursor-pointer flex items-center gap-1.5 transform active:scale-95"
              >
                <Zap className="w-4 h-4 text-amber-200 fill-amber-200 shrink-0" />
                <span>Daftarkan Semua ({missingItems.length} Obat)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
