import React, { useEffect, useState } from 'react';
import {
  X,
  Package,
  Activity,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  CheckCircle2,
  Sparkles,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { DrugCategory, SubNavTab } from '../../types';
import { formatMoney } from '../../utils/numberParser';

export interface CategorySummaryInfo {
  category: DrugCategory;
  name: string;
  shortDesc: string;
  badge: string;
  itemCount: number;
  totalEstimasi: number;
}

interface BerandaBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentCategory: DrugCategory;
  currentSubTab: SubNavTab;
  onSelectCategoryAndSubTab: (category: DrugCategory, subTab: SubNavTab) => void;
  categorySummaries?: Partial<Record<DrugCategory, { itemCount: number; totalEstimasi: number }>>;
}

export const BerandaBottomSheet: React.FC<BerandaBottomSheetProps> = ({
  isOpen,
  onClose,
  currentCategory,
  currentSubTab,
  onSelectCategoryAndSubTab,
  categorySummaries,
}) => {
  // Accordion state to expand/collapse categories (active is open by default)
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    reguler: true,
    prekursor: true,
    oot: true,
  });

  // Ensure active category is expanded when opening
  useEffect(() => {
    if (isOpen) {
      setExpandedCategories((prev) => ({
        ...prev,
        [currentCategory]: true,
      }));
    }
  }, [isOpen, currentCategory]);

  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleAccordion = (cat: DrugCategory, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedCategories((prev) => ({
      ...prev,
      [cat]: !prev[cat],
    }));
  };

  const handleSelect = (cat: DrugCategory, subTab: SubNavTab) => {
    onSelectCategoryAndSubTab(cat, subTab);
    onClose();
  };

  const categoriesConfig: Array<{
    id: DrugCategory;
    num: string;
    title: string;
    legalNote: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    accentColor: string;
    activeBorder: string;
    bgGradient: string;
    badgeStyle: string;
    subTabs: Array<{
      id: SubNavTab;
      stepNum: string;
      label: string;
      sublabel: string;
      icon: React.ComponentType<{ className?: string }>;
    }>;
  }> = [
    {
      id: 'reguler',
      num: '1',
      title: 'Reguler',
      legalNote: 'Standar SP BPOM',
      description: 'Obat Bebas, Bebas Terbatas, & Keras Non-Prekursor / Non-OOT',
      icon: Package,
      accentColor: 'text-indigo-400',
      activeBorder: 'border-indigo-500/50 bg-indigo-500/10',
      bgGradient: 'from-indigo-600/15 via-blue-600/10 to-transparent',
      badgeStyle: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
      subTabs: [
        {
          id: 'perhitungan',
          stepNum: '1.1',
          label: 'Perhitungan Obat Reguler',
          sublabel: 'Kalkulasi HNA, PPN 11%, Diskon, HPP & Rekanan PBF',
          icon: FileSpreadsheet,
        },
        {
          id: 'usulan',
          stepNum: '1.2',
          label: 'Usulan SP Reguler',
          sublabel: 'Surat Pesanan Obat Reguler standar siap cetak / PDF',
          icon: FileText,
        },
      ],
    },
    {
      id: 'prekursor',
      num: '2',
      title: 'Prekusor',
      legalNote: 'SP Khusus Prekursor',
      description: 'Zat Aktif Prekursor Farmasi (Pseudoefedrin, Efedrin, Ergometrin, dll.)',
      icon: Activity,
      accentColor: 'text-amber-400',
      activeBorder: 'border-amber-500/50 bg-amber-500/10',
      bgGradient: 'from-amber-600/15 via-orange-600/10 to-transparent',
      badgeStyle: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      subTabs: [
        {
          id: 'perhitungan',
          stepNum: '2.1',
          label: 'Perhitungan Obat Prekursor',
          sublabel: 'Kalkulasi dosis dan harga khusus golongan Prekursor',
          icon: FileSpreadsheet,
        },
        {
          id: 'usulan',
          stepNum: '2.2',
          label: 'Usulan SP Khusus Prekursor',
          sublabel: 'Dokumen Surat Pesanan Khusus resmi Prekursor Farmasi BPOM',
          icon: FileText,
        },
      ],
    },
    {
      id: 'oot',
      num: '3',
      title: 'OOT',
      legalNote: 'SP Khusus OOT BPOM',
      description: 'Obat-Obat Tertentu (Tramadol, Triheksifenidil, Klorpromazin, Amitriptilin, dll.)',
      icon: AlertTriangle,
      accentColor: 'text-rose-400',
      activeBorder: 'border-rose-500/50 bg-rose-500/10',
      bgGradient: 'from-rose-600/15 via-red-600/10 to-transparent',
      badgeStyle: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
      subTabs: [
        {
          id: 'perhitungan',
          stepNum: '3.1',
          label: 'Perhitungan Obat OOT',
          sublabel: 'Kalkulasi alokasi & harga khusus golongan OOT',
          icon: FileSpreadsheet,
        },
        {
          id: 'usulan',
          stepNum: '3.2',
          label: 'Usulan SP Khusus OOT',
          sublabel: 'Dokumen Surat Pesanan Khusus resmi OOT format BPOM',
          icon: FileText,
        },
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex flex-col justify-end transition-opacity duration-200 no-print animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottom-sheet-title"
    >
      <div
        className="w-full max-w-xl mx-auto bg-slate-900 border-t border-white/10 rounded-t-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
        style={{ paddingBottom: 'calc(var(--sab, 0px) + 1.25rem)' }}
      >
        {/* Drag Handle Bar */}
        <div className="pt-3 pb-1 cursor-grab active:cursor-grabbing flex justify-center">
          <div className="w-12 h-1.5 bg-white/20 hover:bg-white/30 rounded-full transition-colors" />
        </div>

        {/* Modal Header */}
        <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/30 to-purple-600/30 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shadow-md">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 id="bottom-sheet-title" className="text-sm font-black text-white tracking-tight flex items-center gap-2">
                <span>Daftar Menu Beranda</span>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/10 text-slate-300 font-normal">
                  Menu Bertingkat
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 leading-tight">
                Pilih kategori obat &amp; jenis alur dokumen Surat Pesanan (SP)
              </p>
            </div>
          </div>

          {/* Close Button in Header */}
          <button
            onClick={onClose}
            aria-label="Tutup menu modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer border border-transparent hover:border-white/10"
            title="Tutup Menu (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Nested Hierarchical Menu */}
        <div className="overflow-y-auto px-4 py-3 space-y-3.5 scrollbar-thin scrollbar-thumb-slate-700">
          {categoriesConfig.map((cat) => {
            const Icon = cat.icon;
            const isCurrentCategory = currentCategory === cat.id;
            const isExpanded = !!expandedCategories[cat.id];
            const summary = categorySummaries?.[cat.id];
            const count = summary?.itemCount ?? 0;
            const total = summary?.totalEstimasi ?? 0;

            return (
              <div
                key={cat.id}
                className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                  isCurrentCategory
                    ? `${cat.activeBorder} shadow-lg shadow-black/40`
                    : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                }`}
              >
                {/* Level 1: Category Header Card */}
                <div
                  className={`p-3.5 flex items-center justify-between gap-2.5 cursor-pointer bg-gradient-to-r ${cat.bgGradient} transition-colors`}
                  onClick={(e) => toggleAccordion(cat.id, e)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        isCurrentCategory
                          ? 'bg-white/15 border-white/30 text-white shadow-inner'
                          : 'bg-black/30 border-white/10 text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-400">
                          {cat.num}.
                        </span>
                        <h3 className="text-sm font-black text-white tracking-tight truncate">
                          {cat.title}
                        </h3>
                        {isCurrentCategory && (
                          <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            Aktif
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {cat.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right hidden xs:block">
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${cat.badgeStyle}`}>
                        {count} item
                      </span>
                      {total > 0 && (
                        <div className="text-[10px] font-mono font-bold text-slate-300 mt-0.5">
                          Rp {formatMoney(total)}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => toggleAccordion(cat.id, e)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                      title={isExpanded ? 'Tutup sub-menu' : 'Buka sub-menu'}
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Level 2: Nested Sub-items (Tingkat 2 Alur Dokumen) */}
                {isExpanded && (
                  <div className="px-3 pb-3 pt-1 border-t border-white/5 bg-black/20 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 pt-1">
                      Alur Dokumen ({cat.title}):
                    </div>

                    <div className="space-y-1 pl-1">
                      {cat.subTabs.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = isCurrentCategory && currentSubTab === sub.id;

                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleSelect(cat.id, sub.id)}
                            className={`w-full p-2.5 rounded-xl border text-left transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer group ${
                              isSubActive
                                ? 'bg-indigo-600/30 border-indigo-400/50 text-white shadow-md'
                                : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/[0.07] hover:border-white/15 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {/* Connector indicator dot */}
                              <div
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isSubActive ? 'bg-indigo-400 ring-4 ring-indigo-500/20' : 'bg-slate-600'
                                }`}
                              />

                              <div
                                className={`p-1.5 rounded-lg shrink-0 ${
                                  isSubActive
                                    ? 'bg-indigo-500 text-white'
                                    : 'bg-white/5 text-slate-400 group-hover:text-slate-200'
                                }`}
                              >
                                <SubIcon className="w-3.5 h-3.5" />
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-mono text-slate-400 font-bold">
                                    {sub.stepNum}
                                  </span>
                                  <span className="text-xs font-bold truncate">
                                    {sub.label}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                  {sub.sublabel}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {isSubActive ? (
                                <span className="flex items-center gap-1 text-[10px] font-bold text-indigo-300 bg-indigo-500/20 px-2 py-0.5 rounded-md border border-indigo-400/30">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Sedang Dibuka</span>
                                </span>
                              ) : (
                                <div className="p-1 rounded-lg text-slate-500 group-hover:text-white group-hover:bg-white/10 transition-colors">
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="px-5 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px]">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>Beliboss: Transaksi &amp; SP Otomatis</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
