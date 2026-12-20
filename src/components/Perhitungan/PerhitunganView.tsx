import React, { useState, useDeferredValue } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  Copy,
  ArrowUpDown,
  Calculator,
  Percent,
  CheckCircle,
  FileSpreadsheet,
  AlertCircle,
  HelpCircle,
  TrendingDown,
  Tag,
  Search,
  Zap,
  Building,
  Check,
  Smartphone,
  Table,
  Minus,
  ChevronRight,
  Info,
  Truck,
  Pill,
  CheckCircle2,
  Layers,
  ArrowUp,
  ChevronDown,
  Scale,
  ScanLine,
} from 'lucide-react';
import { ScrollToTopButton } from '../Common/ScrollToTopButton';
import { QuickActionSpeedDial } from '../Common/QuickActionSpeedDial';
import { DrugCalculationRow, DrugCategory, MasterDrugItem, PriceOfferItem, PurchaseHistoryItem, SupplierItem } from '../../types';
import {
  findBestPriceForDrug,
  getDrugSuggestionsWithBestPrice,
  parseDrugNameAndDosage,
  findLastPurchaseInfo,
  getEffectiveHistoryInfo,
  scoreDrugMatch,
  GENERIC_PACKAGING_UNITS,
  DrugSuggestionItem,
} from '../../utils/bestPriceHelper';
import { formatMoney, parseFlexiblePrice } from '../../utils/numberParser';
import { NominalInput, PercentageInput } from '../Common/NominalInput';
import { PbfAutocompleteInput } from '../Common/PbfAutocompleteInput';
import { SatuanAutocompleteInput } from '../Common/SatuanAutocompleteInput';
import { BentukSediaanInput } from '../Common/BentukSediaanInput';

interface PerhitunganViewProps {
  category: DrugCategory;
  rows: DrugCalculationRow[];
  diskonCOD: number;
  masterList: MasterDrugItem[];
  priceList: PriceOfferItem[];
  history?: PurchaseHistoryItem[];
  suppliers?: SupplierItem[];
  unitsList?: string[];
  allDistinctUnits?: string[];
  targetPbf?: string;
  onUpdateTargetPbf?: (pbfName: string) => void;
  onApplyTargetPbfToAllRows?: (pbfName: string) => void;
  onSaveUnit?: (unit: string) => void;
  onAutoRegisterPbf?: (pbfName: string) => void;
  onOpenUnitsManager?: () => void;
  onUpdateRow: (id: string, field: keyof DrugCalculationRow, value: any) => void;
  onAddRow: (presetPbf?: string) => void;
  onRemoveRow: (id: string) => void;
  onDuplicateRow: (row: DrugCalculationRow) => void;
  onUpdateDiskonCOD: (val: number) => void;
  onSelectMasterDrug: (rowId: string, master: MasterDrugItem) => void;
  onApplyAllBestPrices?: () => void;
  onResetSheet?: () => void;
  onSwitchToUsulan: () => void;
  onCommitHistory: () => void;
  onOpenCategoryMenu?: () => void;
  onOpenScanDownloadModal?: () => void;
}

interface InlinePriceListComparisonProps {
  row: DrugCalculationRow;
  priceList: PriceOfferItem[];
  onUpdateRow: (id: string, field: keyof DrugCalculationRow, value: any) => void;
}

const InlinePriceListComparison: React.FC<InlinePriceListComparisonProps> = React.memo(({
  row,
  priceList,
  onUpdateRow,
}) => {
  const isPpn = row.includePpn !== false;
  const currentDiskonRp = (row.hna || 0) * ((row.diskonPct || 0) / 100);
  const currentNettoHna = (row.hna || 0) - currentDiskonRp;
  const currentHpp = isPpn ? Math.round(currentNettoHna * 1.11 * 100) / 100 : currentNettoHna;

  const matchResult = React.useMemo(
    () =>
      findBestPriceForDrug(
        row.nama || '',
        priceList,
        row.hna,
        row.diskonPct,
        row.pbf,
        {
          sku: row.sku,
          satuan: row.satuan,
          kemasan: row.kemasan,
          bentukSediaan: row.bentukSediaan,
        }
      ),
    [row.nama, row.hna, row.diskonPct, row.pbf, row.sku, row.satuan, row.kemasan, row.bentukSediaan, priceList]
  );
  const offers = matchResult?.allOffers || [];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="p-1 rounded-lg bg-teal-500/20 text-teal-300 border border-teal-500/30 flex items-center justify-center">
            <Scale className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-bold text-teal-200">
            Perbandingan Penawaran PBF Price List untuk &ldquo;{row.nama}&rdquo;:
          </span>
          <span className="text-[11px] text-slate-300 font-mono">
            PBF Saat Ini:{' '}
            <strong className="text-white">
              {row.pbf || 'Belum dipilih'} (HPP: Rp {formatMoney(currentHpp)})
            </strong>
          </span>
        </div>
        {offers.length > 0 && (
          <span className="text-[11px] text-teal-300 font-medium">
            {offers.length} penawaran distributor ditemukan
          </span>
        )}
      </div>

      {offers.length === 0 ? (
        <div className="text-[11px] text-slate-400 italic py-1.5 flex items-center gap-1.5 bg-white/5 rounded-xl px-3 border border-white/5">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>
            Belum ada penawaran distributor lain di Price List untuk obat ini. Anda dapat menambahkan data penawaran di tab Price List.
          </span>
        </div>
      ) : (
        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5 pt-0.5 scrollbar-thin">
          {offers.map((offer, oIdx) => {
            const isCurrentPbf =
              Boolean(row.pbf) &&
              offer.pbf.trim().toLowerCase() === (row.pbf || '').trim().toLowerCase();
            const offerNetto = offer.hna * ((100 - (offer.diskon || 0)) / 100);
            const offerHpp = isPpn ? Math.round(offerNetto * 1.11) : Math.round(offerNetto);
            const diffRp = Math.round(currentHpp - offerHpp);
            const diffPct =
              currentHpp > 0 ? Math.round((Math.abs(diffRp) / currentHpp) * 100) : 0;
            const isCheaper = diffRp > 50;
            const isBest = oIdx === 0;

            return (
              <div
                key={offer.id || `${offer.pbf}_${oIdx}`}
                className={`p-2.5 rounded-xl border text-xs flex flex-col justify-between gap-2 min-w-[220px] max-w-xs shrink-0 transition ${
                  isBest
                    ? 'bg-gradient-to-br from-teal-950/70 to-slate-900 border-teal-400/50 shadow-md shadow-teal-950/40'
                    : isCurrentPbf
                    ? 'bg-indigo-950/50 border-indigo-400/50'
                    : 'bg-white/5 border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div>
                    <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                      <span className="truncate max-w-[125px]" title={offer.pbf}>
                        {offer.pbf}
                      </span>
                      {isBest && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-amber-400 text-slate-950">
                          TERMURAH ⭐
                        </span>
                      )}
                      {isCurrentPbf && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-400/30">
                          TERPILIH ✓
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-300 font-mono mt-0.5">
                      HNA: Rp {formatMoney(offer.hna)} &bull; Disc: {offer.diskon || 0}%
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-emerald-300 text-xs">
                      Rp {formatMoney(offerHpp)}
                    </div>
                    {isCheaper ? (
                      <span className="text-[9px] font-bold text-emerald-300 bg-emerald-500/20 px-1 py-0.2 rounded">
                        Hemat Rp {formatMoney(diffRp)} (-{diffPct}%)
                      </span>
                    ) : isCurrentPbf ? (
                      <span className="text-[9px] text-slate-400">Harga Aktif</span>
                    ) : (
                      <span className="text-[9px] text-rose-300 bg-rose-500/10 px-1 py-0.2 rounded">
                        +Rp {formatMoney(Math.abs(diffRp))} (+{diffPct}%)
                      </span>
                    )}
                  </div>
                </div>

                {!isCurrentPbf ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateRow(row.id, 'pbf', offer.pbf);
                      onUpdateRow(row.id, 'hna', offer.hna);
                      onUpdateRow(row.id, 'diskonPct', offer.diskon || 0);
                      const newPbfNote = `PBF: ${offer.pbf} (HNA Rp ${formatMoney(offer.hna)}${offer.diskon ? ` Disc ${offer.diskon}%` : ''})`;
                      onUpdateRow(row.id, 'catatan', newPbfNote);
                    }}
                    className="w-full py-1 px-2 rounded-lg text-[10px] font-bold bg-teal-500/20 hover:bg-teal-500/35 text-teal-200 border border-teal-400/40 transition cursor-pointer flex items-center justify-center gap-1 active:scale-95 shadow-xs"
                    title={`Ganti distributor ke ${offer.pbf} (HNA Rp ${formatMoney(offer.hna)})`}
                  >
                    <Zap className="w-3 h-3 text-amber-300 fill-amber-300" />
                    <span>Ganti ke PBF Ini</span>
                  </button>
                ) : (
                  <div className="text-center py-1 text-[10px] text-indigo-300 font-semibold bg-indigo-500/15 rounded-lg border border-indigo-500/30">
                    Sedang Digunakan
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

export const PerhitunganView: React.FC<PerhitunganViewProps> = ({
  category,
  rows,
  diskonCOD,
  masterList,
  priceList,
  history = [],
  suppliers = [],
  unitsList = [],
  allDistinctUnits = [],
  targetPbf = '',
  onUpdateTargetPbf,
  onApplyTargetPbfToAllRows,
  onSaveUnit,
  onAutoRegisterPbf,
  onOpenUnitsManager,
  onUpdateRow,
  onAddRow,
  onRemoveRow,
  onDuplicateRow,
  onUpdateDiskonCOD,
  onSelectMasterDrug,
  onApplyAllBestPrices,
  onResetSheet,
  onSwitchToUsulan,
  onCommitHistory,
  onOpenCategoryMenu,
  onOpenScanDownloadModal,
}) => {
  const [activeSearchRowId, setActiveSearchRowId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'auto' | 'table' | 'card'>('auto');
  const [showCompareOffers, setShowCompareOffers] = useState<boolean>(false);
  const [bulkPbfInput, setBulkPbfInput] = useState(targetPbf || '');

  // Keep bulkPbfInput in sync if targetPbf changes from outside
  React.useEffect(() => {
    if (targetPbf) {
      setBulkPbfInput(targetPbf);
    }
  }, [targetPbf]);

  // Bulk set PBF across all rows and auto-sync priceList
  const handleApplyBulkPbf = (pbfToApply?: string) => {
    const selectedPbf = (pbfToApply !== undefined ? pbfToApply : bulkPbfInput).trim();
    if (!selectedPbf) return;

    if (onApplyTargetPbfToAllRows) {
      onApplyTargetPbfToAllRows(selectedPbf);
    } else {
      // Direct local update across ALL rows (including empty ones!)
      const targetLower = selectedPbf.toLowerCase();
      rows.forEach((row) => {
        const updates: Partial<DrugCalculationRow> = {
          pbf: selectedPbf,
        };
        // Auto-sync with priceList if available (respecting dosage form & kemasan)
        if (row.nama && row.nama.trim().length > 0 && priceList && priceList.length > 0) {
          let matchedOffer: PriceOfferItem | undefined;
          let bestOfferScore = 0;
          priceList.forEach((pl) => {
            if ((pl.pbf || '').trim().toLowerCase() !== targetLower || pl.hna <= 0) return;
            const score = scoreDrugMatch(
              { sku: row.sku, nama: row.nama, satuan: row.satuan, kemasan: row.kemasan, bentukSediaan: row.bentukSediaan },
              { sku: pl.sku, nama: pl.nama }
            );
            if (score >= 0.78 && score > bestOfferScore) {
              bestOfferScore = score;
              matchedOffer = pl;
            }
          });
          if (matchedOffer) {
            const disc = (matchedOffer as any).diskonPct ?? matchedOffer.diskon ?? 0;
            const isPpn = row.includePpn !== false;
            const hnaPlusPpn = isPpn ? Math.round(matchedOffer.hna * 1.11 * 100) / 100 : matchedOffer.hna;
            const discFactor = (100 - disc) / 100;
            const nettoHna = matchedOffer.hna * discFactor;
            const newHargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;
            updates.hna = matchedOffer.hna;
            updates.diskonPct = disc;
            updates.hnaPlusPpn = hnaPlusPpn;
            updates.hargaJadi = newHargaJadi;
            if (matchedOffer.sku && !row.sku) updates.sku = matchedOffer.sku;
          }
        }
        (onUpdateRow as any)(row.id, updates);
      });
    }

    if (onUpdateTargetPbf) {
      onUpdateTargetPbf(selectedPbf);
    }
    setBulkPbfInput(selectedPbf);
  };

  const handleClearBulkPbf = () => {
    if (onApplyTargetPbfToAllRows) {
      onApplyTargetPbfToAllRows('-');
    } else {
      rows.forEach((row) => {
        onUpdateRow(row.id, 'pbf', '');
      });
    }
    if (onUpdateTargetPbf) {
      onUpdateTargetPbf('');
    }
    setBulkPbfInput('');
  };

  // Top distinct registered PBF names for quick 1-click pills
  const availablePbfList = React.useMemo(() => {
    const set = new Set<string>();
    suppliers.forEach((s) => {
      if (s.nama && s.nama.trim()) set.add(s.nama.trim());
    });
    priceList.forEach((p) => {
      if (p.pbf && p.pbf.trim()) set.add(p.pbf.trim());
    });
    rows.forEach((r) => {
      if (r.pbf && r.pbf.trim()) set.add(r.pbf.trim());
    });
    return Array.from(set).filter(Boolean).slice(0, 8);
  }, [suppliers, priceList, rows]);

  // Handle HNA + PPN Input (calculates HNA = hnaPlusPpn / 1.11 if PPN is active)
  const handleHnaPlusPpnChange = (id: string, val: number, isPpn: boolean = true) => {
    const rawNum = typeof val === 'number' && !isNaN(val) ? Math.round(val * 100) / 100 : 0;
    const hna = isPpn ? Math.round((rawNum / 1.11) * 100) / 100 : rawNum;
    onUpdateRow(id, 'hnaPlusPpn', rawNum);
    onUpdateRow(id, 'hna', hna);
  };

  // Handle HNA Input (calculates HNA + PPN = hna * 1.11 if PPN is active)
  const handleHnaChange = (id: string, val: number, isPpn: boolean = true) => {
    const rawNum = typeof val === 'number' && !isNaN(val) ? Math.round(val * 100) / 100 : 0;
    const hnaPlusPpn = isPpn ? Math.round(rawNum * 1.11 * 100) / 100 : rawNum;
    onUpdateRow(id, 'hna', rawNum);
    onUpdateRow(id, 'hnaPlusPpn', hnaPlusPpn);
  };

  // Toggle PPN 11% vs Harga Jadi (Tanpa PPN)
  const handleTogglePpn = (row: DrugCalculationRow) => {
    const currentIsPpn = row.includePpn !== false;
    const nextIsPpn = !currentIsPpn;
    onUpdateRow(row.id, 'includePpn', nextIsPpn);
    if (!nextIsPpn) {
      // Switched to Tanpa PPN (Harga Jadi): HNA + PPN equals HNA
      onUpdateRow(row.id, 'hnaPlusPpn', row.hna || 0);
    } else {
      // Switched to Kena PPN 11%: HNA + PPN = HNA * 1.11
      onUpdateRow(row.id, 'hnaPlusPpn', Math.round((row.hna || 0) * 1.11 * 100) / 100);
    }
  };

  // Memoized totals, best-price comparisons, and per-row history metadata
  const {
    totalHna,
    totalPpn,
    totalSubtotal,
    nonPpnItemCount,
    totalPlusPpn,
    codDiscountRp,
    grandTotalEstimasi,
    betterPriceCount,
    rowAnalyticsMap,
  } = React.useMemo(() => {
    let sumHna = 0;
    let sumPpn = 0;
    let sumSubtotal = 0;
    let nonPpnCount = 0;
    let betterCount = 0;

    const map = new Map<
      string,
      {
        isPpn: boolean;
        diskonRp: number;
        hnaStlhDiskon: number;
        hpp: number;
        subtotal: number;
        bestResult: ReturnType<typeof findBestPriceForDrug> | null;
        hasBetterOffer: boolean;
        effHist: ReturnType<typeof getEffectiveHistoryInfo>;
      }
    >();

    rows.forEach((r) => {
      const isPpn = r.includePpn !== false;
      const diskonRp = (r.hna || 0) * ((r.diskonPct || 0) / 100);
      const hnaStlhDiskon = (r.hna || 0) - diskonRp;
      const hpp = isPpn ? hnaStlhDiskon * 1.11 : hnaStlhDiskon;
      const subtotal = hpp * (r.beli || 0);

      const rowHnaTotal = hnaStlhDiskon * (r.beli || 0);
      sumHna += rowHnaTotal;
      if (isPpn) {
        sumPpn += rowHnaTotal * 0.11;
      } else {
        nonPpnCount++;
      }
      sumSubtotal += subtotal;

      const bestResult =
        r.nama && r.nama.trim().length > 1
          ? findBestPriceForDrug(r.nama, priceList, r.hna, r.diskonPct, r.pbf, {
              sku: r.sku,
              satuan: r.satuan,
              kemasan: r.kemasan,
              bentukSediaan: r.bentukSediaan,
            })
          : null;
      const hasBetterOffer = Boolean(
        bestResult && bestResult.hasMatch && !bestResult.isCurrentBest && bestResult.bestOffer
      );
      if (hasBetterOffer) betterCount++;

      const effHist = getEffectiveHistoryInfo(r, history, masterList, priceList);

      map.set(r.id, {
        isPpn,
        diskonRp,
        hnaStlhDiskon,
        hpp,
        subtotal,
        bestResult,
        hasBetterOffer,
        effHist,
      });
    });

    const plusPpn = sumHna + sumPpn;
    const codRp = plusPpn * ((diskonCOD || 0) / 100);
    const grandTotal = plusPpn - codRp;

    return {
      totalHna: sumHna,
      totalPpn: sumPpn,
      totalSubtotal: sumSubtotal,
      nonPpnItemCount: nonPpnCount,
      totalPlusPpn: plusPpn,
      codDiscountRp: codRp,
      grandTotalEstimasi: grandTotal,
      betterPriceCount: betterCount,
      rowAnalyticsMap: map,
    };
  }, [rows, priceList, history, masterList, diskonCOD]);

  const deferredSearchTerm = useDeferredValue(searchTerm);

  // Autocomplete Suggestions with calculated HPP & real purchase history
  const currentSuggestions: DrugSuggestionItem[] = React.useMemo(
    () =>
      activeSearchRowId && deferredSearchTerm.trim().length > 0
        ? getDrugSuggestionsWithBestPrice(deferredSearchTerm, masterList, priceList, history)
        : [],
    [activeSearchRowId, deferredSearchTerm, masterList, priceList, history]
  );

  const handleSelectSuggestion = (
    rowId: string,
    suggestion: DrugSuggestionItem,
    selectedOfferIdx: number = 0
  ) => {
    const currentRow = rows.find((r) => r.id === rowId);
    const effectiveTargetPbf = (currentRow?.pbf || targetPbf || bulkPbfInput || '').trim();
    const hasActivePbf = effectiveTargetPbf && effectiveTargetPbf !== '-';

    // If an active PBF is specified, check if this suggestion has an offer from that specific PBF!
    let offer = suggestion.offers[selectedOfferIdx];
    if (hasActivePbf && suggestion.offers && suggestion.offers.length > 0) {
      const pbfOffer = suggestion.offers.find(
        (o) => (o.pbf || '').trim().toLowerCase() === effectiveTargetPbf.toLowerCase()
      );
      if (pbfOffer) {
        offer = pbfOffer;
      }
    }

    const finalDrugName = suggestion.nama || suggestion.cleanNama;
    const sediaanOrSatuan = suggestion.satuan || suggestion.dosageForm || '';

    // Obtain last purchase information from history and master to extract riwayat diskon, previous price, and last date
    const lastPurchase = findLastPurchaseInfo(
      {
        nama: finalDrugName,
        sku: suggestion.sku,
        satuan: sediaanOrSatuan,
      },
      history,
      masterList,
      priceList
    );

    const hna = offer && offer.hna > 0 ? offer.hna : (suggestion.bestHna > 0 ? suggestion.bestHna : (lastPurchase.hna || 0));
    // Discount hierarchy: specific PBF offer diskon -> suggestion bestDiskon -> last purchase history diskon
    let diskon = offer ? offer.diskon : suggestion.bestDiskon;
    if ((diskon === undefined || diskon === 0) && lastPurchase.diskon && lastPurchase.diskon > 0) {
      diskon = lastPurchase.diskon;
    }

    const pbf = hasActivePbf ? effectiveTargetPbf : (offer ? offer.pbf : (suggestion.bestPbf || lastPurchase.pbf || 'Distributor Utama'));

    const isPpn = currentRow ? currentRow.includePpn !== false : true;
    const discFactor = (100 - (diskon || 0)) / 100;
    const nettoHna = hna * discFactor;
    const hargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;
    const hnaPlusPpn = isPpn ? Math.round(hna * 1.11 * 100) / 100 : hna;

    const pbfNote = `PBF: ${pbf} (HNA Rp ${formatMoney(hna)}${diskon > 0 ? ` Disc ${diskon}%` : ''})`;
    const catatan =
      !currentRow?.catatan || currentRow.catatan.includes('PBF Termurah:') || currentRow.catatan.includes('Saran PBF:') || currentRow.catatan.includes('PBF:')
        ? pbfNote
        : currentRow.catatan;

    // Find master record if available for additional details like manufacturer and stock
    let matchedMaster: MasterDrugItem | undefined;
    let bestMasterScore = 0;
    masterList.forEach((m) => {
      const s = scoreDrugMatch(
        { sku: suggestion.sku, nama: finalDrugName, satuan: sediaanOrSatuan, bentukSediaan: suggestion.dosageForm },
        { sku: m.sku, nama: m.nama, satuan: m.satuan, kemasan: m.kemasan, bentukSediaan: m.bentukSediaan }
      );
      if (s >= 0.78 && s > bestMasterScore) {
        bestMasterScore = s;
        matchedMaster = m;
      }
    });

    const resolvedLastPbf =
      lastPurchase.pbf && lastPurchase.pbf !== '-'
        ? lastPurchase.pbf
        : '';
    const resolvedLastTgl =
      lastPurchase.tanggal && lastPurchase.tanggal !== '-'
        ? lastPurchase.tanggal
        : '';
    const resolvedHistHarga =
      lastPurchase.historyHarga > 0
        ? lastPurchase.historyHarga
        : 0;

    const resolvedForm = suggestion.dosageForm || matchedMaster?.bentukSediaan || sediaanOrSatuan || matchedMaster?.satuan || 'Tablet';
    const masterKemasanLower = (matchedMaster?.kemasan || '').trim().toLowerCase();
    const resolvedKemasan =
      matchedMaster?.kemasan && !GENERIC_PACKAGING_UNITS.has(masterKemasanLower) && masterKemasanLower !== '-'
        ? matchedMaster.kemasan
        : (suggestion.dosageForm || sediaanOrSatuan || matchedMaster?.kemasan || 'Box');

    const updates: Partial<DrugCalculationRow> = {
      nama: finalDrugName,
      sku: suggestion.sku || matchedMaster?.sku || currentRow?.sku || '',
      bentukSediaan: resolvedForm,
      kemasan: resolvedKemasan,
      satuan: sediaanOrSatuan || matchedMaster?.satuan || 'Box',
      pabrik: suggestion.pabrik || matchedMaster?.pabrik || '-',
      hna,
      hnaPlusPpn,
      diskonPct: diskon,
      hargaJadi,
      pbf,
      pbfTerakhir: resolvedLastPbf,
      tanggal: resolvedLastTgl,
      historyHarga: resolvedHistHarga,
      pbfTerakhirOverride: undefined,
      tanggalOverride: undefined,
      historyHargaOverride: undefined,
      isBarangBaru: false,
      catatan,
      stok: offer?.stok ?? suggestion.bestStock ?? (matchedMaster?.stok ?? 0),
      minta: currentRow?.minta && currentRow.minta > 0 ? currentRow.minta : 1,
      beli: currentRow?.beli && currentRow.beli > 0 ? currentRow.beli : 1,
    };

    (onUpdateRow as any)(rowId, updates);
    setActiveSearchRowId(null);
  };

  const handleDrugNameBlur = (row: DrugCalculationRow) => {
    // Autosearch and sync all drug columns & discount history on blur/enter
    if (!row.nama || row.nama.trim().length < 2) return;

    let cleanInputName = row.nama.trim();
    let explicitSatuan = '';
    if (cleanInputName.includes(';') || cleanInputName.includes(',')) {
      const parts = cleanInputName.split(/[;,]/);
      cleanInputName = (parts[0] || '').trim();
      explicitSatuan = (parts[1] || '').trim();
    }

    // Detect physical dosage form without destroying the user's drug name
    const parsed = parseDrugNameAndDosage(cleanInputName);
    const effectiveName = parsed.cleanNama || cleanInputName;
    const cleanDrug = effectiveName.trim().toLowerCase();
    const rawDrug = cleanInputName.toLowerCase();

    const updates: Partial<DrugCalculationRow> = {};

    if (explicitSatuan) {
      updates.nama = cleanInputName;
      updates.satuan = explicitSatuan;
      updates.bentukSediaan = explicitSatuan;
      updates.kemasan = explicitSatuan;
    }

    // Auto-populate bentukSediaan and satuan/kemasan
    const sediaan = explicitSatuan || parsed.dosageForm || '';
    if (sediaan) {
      if (!row.bentukSediaan) updates.bentukSediaan = sediaan;
      if (!row.satuan) updates.satuan = sediaan;
      if (!row.kemasan) updates.kemasan = sediaan;
    }

    const effectivePbf = (row.pbf || targetPbf || bulkPbfInput || '').trim();
    const hasActivePbf = effectivePbf && effectivePbf !== '-';

    if (hasActivePbf && (!row.pbf || row.pbf === '-')) {
      updates.pbf = effectivePbf;
    }

    // Check Master List for SKU, pabrik, hna, stok (strictly form-aware via scoreDrugMatch)
    const targetDescForBlur = {
      sku: row.sku,
      nama: cleanInputName,
      satuan: updates.satuan || row.satuan,
      kemasan: updates.kemasan || row.kemasan,
      bentukSediaan: updates.bentukSediaan || row.bentukSediaan,
    };

    let matchedMaster: MasterDrugItem | undefined;
    let bestMasterScore = 0;
    masterList.forEach((m) => {
      const s = scoreDrugMatch(targetDescForBlur, {
        sku: m.sku,
        nama: m.nama,
        satuan: m.satuan,
        kemasan: m.kemasan,
        bentukSediaan: m.bentukSediaan,
      });
      if (s >= 0.78 && s > bestMasterScore) {
        bestMasterScore = s;
        matchedMaster = m;
      }
    });

    if (matchedMaster) {
      if (!row.sku && matchedMaster.sku) updates.sku = matchedMaster.sku;
      if (!row.pabrik && matchedMaster.pabrik) updates.pabrik = matchedMaster.pabrik;
      if (!row.bentukSediaan && matchedMaster.satuan) updates.bentukSediaan = matchedMaster.satuan;
      if (!row.kemasan && matchedMaster.kemasan) updates.kemasan = matchedMaster.kemasan;
      if (!row.satuan && matchedMaster.satuan) updates.satuan = matchedMaster.satuan;
      if (row.stok === undefined && matchedMaster.stok !== undefined) updates.stok = matchedMaster.stok;
    }

    // Check last purchase info to get true purchase history & discount
    const lastPurchase = findLastPurchaseInfo(
      {
        ...row,
        sku: updates.sku || row.sku,
        nama: cleanInputName,
        satuan: updates.satuan || row.satuan,
        kemasan: updates.kemasan || row.kemasan,
        bentukSediaan: updates.bentukSediaan || row.bentukSediaan,
      },
      history,
      masterList,
      priceList
    );

    // Auto-populate last purchase date, history price, and last PBF strictly from Riwayat before today
    if (!row.isBarangBaru) {
      if (row.tanggalOverride === undefined || row.tanggalOverride === null) {
        updates.tanggal = lastPurchase.tanggal && lastPurchase.tanggal !== '-' ? lastPurchase.tanggal : '';
      }
      if (row.historyHargaOverride === undefined || row.historyHargaOverride === null) {
        updates.historyHarga = lastPurchase.historyHarga > 0 ? lastPurchase.historyHarga : 0;
      }
      if (row.pbfTerakhirOverride === undefined || row.pbfTerakhirOverride === null) {
        updates.pbfTerakhir = lastPurchase.pbf && lastPurchase.pbf !== '-' ? lastPurchase.pbf : '';
      }
    }

    // 1. If an active PBF is set, prioritize finding an offer from this specific PBF!
    let matchedOfferFromActivePbf: PriceOfferItem | undefined;
    if (hasActivePbf && priceList && priceList.length > 0) {
      const pbfKey = effectivePbf.toLowerCase();
      let bestOfferScore = 0;
      priceList.forEach((pl) => {
        const plPbf = (pl.pbf || '').trim().toLowerCase();
        if (plPbf !== pbfKey || pl.hna <= 0) return;
        const plName = (pl.nama || (pl as any).namaObat || '').trim();
        const s = scoreDrugMatch(
          {
            sku: updates.sku || row.sku,
            nama: cleanInputName,
            satuan: updates.satuan || row.satuan,
            kemasan: updates.kemasan || row.kemasan,
            bentukSediaan: updates.bentukSediaan || row.bentukSediaan,
          },
          { sku: pl.sku, nama: plName }
        );
        if (s >= 0.78 && s > bestOfferScore) {
          bestOfferScore = s;
          matchedOfferFromActivePbf = pl;
        }
      });
    }

    if (matchedOfferFromActivePbf) {
      const isPpn = row.includePpn !== false;
      const disc = (matchedOfferFromActivePbf as any).diskonPct ?? matchedOfferFromActivePbf.diskon ?? 0;
      const hnaPlusPpn = isPpn ? Math.round(matchedOfferFromActivePbf.hna * 1.11 * 100) / 100 : matchedOfferFromActivePbf.hna;
      const discFactor = (100 - disc) / 100;
      const nettoHna = matchedOfferFromActivePbf.hna * discFactor;
      const hargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;

      updates.pbf = effectivePbf;
      updates.hna = matchedOfferFromActivePbf.hna;
      updates.diskonPct = disc;
      updates.hnaPlusPpn = hnaPlusPpn;
      updates.hargaJadi = hargaJadi;
      if (matchedOfferFromActivePbf.sku && !row.sku) {
        updates.sku = matchedOfferFromActivePbf.sku;
      }
      if (!row.catatan) {
        updates.catatan = `PBF: ${effectivePbf} (HNA Rp ${formatMoney(matchedOfferFromActivePbf.hna)}${disc > 0 ? ` Disc ${disc}%` : ''})`;
      }
    } else {
      // 2. Check best price across all PBFs or from purchase history / master
      const bestResult = findBestPriceForDrug(
        cleanInputName || row.nama,
        priceList,
        row.hna,
        row.diskonPct,
        effectivePbf || row.pbf,
        {
          sku: updates.sku || row.sku,
          satuan: updates.satuan || row.satuan,
          kemasan: updates.kemasan || row.kemasan,
          bentukSediaan: updates.bentukSediaan || row.bentukSediaan,
        }
      );

      if (bestResult && bestResult.hasMatch) {
        const isPpn = row.includePpn !== false;
        let effectiveDisc = bestResult.bestDiskon;
        if (effectiveDisc === 0 && lastPurchase.diskon && lastPurchase.diskon > 0) {
          effectiveDisc = lastPurchase.diskon;
        }
        const discFactor = (100 - effectiveDisc) / 100;
        const nettoHna = bestResult.bestHna * discFactor;
        const hargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;

        if (!hasActivePbf) {
          if (!row.pbf || !row.hna || row.hna === 0) {
            updates.hna = bestResult.bestHna;
            updates.hnaPlusPpn = isPpn ? Math.round(bestResult.bestHna * 1.11 * 100) / 100 : bestResult.bestHna;
            updates.diskonPct = effectiveDisc;
            updates.hargaJadi = hargaJadi;
            updates.pbf = bestResult.bestPbfName;
            if (bestResult.bestOffer?.sku && !row.sku) updates.sku = bestResult.bestOffer.sku;
            if (!row.catatan) {
              updates.catatan = `Saran PBF: ${bestResult.bestPbfName} (Termurah di Pricelist)`;
            }
          }
        } else {
          updates.pbf = effectivePbf;
          if (!row.hna || row.hna === 0) {
            updates.hna = bestResult.bestHna;
            updates.hnaPlusPpn = isPpn ? Math.round(bestResult.bestHna * 1.11 * 100) / 100 : bestResult.bestHna;
            updates.diskonPct = effectiveDisc;
            updates.hargaJadi = hargaJadi;
            if (!row.catatan) {
              updates.catatan = `PBF: ${effectivePbf} (Estimasi pricelist: ${bestResult.bestPbfName})`;
            }
          }
        }
      } else if (matchedMaster && (!row.hna || row.hna === 0)) {
        // Adopt master prices and riwayat diskon
        const isPpn = row.includePpn !== false;
        let disc = lastPurchase.diskon || 0;
        if (disc === 0 && matchedMaster.historyHarga > 0 && matchedMaster.hna > 0 && matchedMaster.historyHarga < matchedMaster.hna * 1.11) {
          disc = Math.max(0, Math.round(((matchedMaster.hna * 1.11 - matchedMaster.historyHarga) / (matchedMaster.hna * 1.11)) * 1000) / 10);
        }
        const discFactor = (100 - disc) / 100;
        const nettoHna = matchedMaster.hna * discFactor;
        const hargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;

        updates.hna = matchedMaster.hna;
        updates.hnaPlusPpn = isPpn ? Math.round(matchedMaster.hna * 1.11 * 100) / 100 : matchedMaster.hna;
        updates.diskonPct = disc;
        updates.hargaJadi = hargaJadi;
        if (!row.pbf) {
          updates.pbf = hasActivePbf ? effectivePbf : (matchedMaster.pbf || 'Distributor Utama');
        }
      } else if (hasActivePbf && !row.pbf) {
        updates.pbf = effectivePbf;
      }
    }

    if (Object.keys(updates).length > 0) {
      (onUpdateRow as any)(row.id, updates);
    }
  };

  const activeNamedRowsCount = rows.filter((r) => r.nama && r.nama.trim().length > 0).length;

  return (
    <div className="space-y-4">
      {/* FITUR PENYETELAN PBF KOLEKTIF SERENTAK (OTOMATIS 1 KALI INPUT UNTUK SEMUA BARIS) */}
      <div className="bg-gradient-to-r from-indigo-950/70 via-slate-900/80 to-indigo-950/70 border border-indigo-500/30 rounded-3xl p-4 sm:p-5 backdrop-blur-2xl shadow-2xl space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/40 flex items-center justify-center shrink-0 shadow-inner">
              <Truck className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-wide flex items-center gap-2">
                  <span>Setel Distributor (PBF) Serentak untuk Semua Baris</span>
                </h3>
                <span className="text-[10px] bg-indigo-500/25 text-indigo-200 px-2.5 py-0.5 rounded-full border border-indigo-400/30 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-indigo-300" /> 1x Input Otomatis
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Ketik atau pilih PBF sekali saja, seluruh {activeNamedRowsCount > 0 ? `${activeNamedRowsCount} baris obat aktif` : 'baris obat pada lembar ini'} langsung otomatis disetel dan disinkronkan dengan penawaran harga.
              </p>
            </div>
          </div>

          {targetPbf && targetPbf !== '-' && (
            <div className="flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs px-3 py-1.5 rounded-xl shadow-xs">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-bold truncate max-w-[220px]">PBF Aktif: {targetPbf}</span>
            </div>
          )}
        </div>

        {/* Control Bar: PBF Search + Apply Button + Reset */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 min-w-[260px]">
            <PbfAutocompleteInput
              value={bulkPbfInput}
              onChange={(val) => setBulkPbfInput(val)}
              onSelectSupplier={(s) => {
                setBulkPbfInput(s.nama);
                handleApplyBulkPbf(s.nama);
              }}
              onAutoRegisterPbf={onAutoRegisterPbf}
              suppliers={suppliers}
              priceList={priceList}
              placeholder="Ketik / cari nama PBF (contoh: PT. Kimia Farma, Enseval, Mensa, APL)..."
              compact={false}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleApplyBulkPbf()}
              disabled={!bulkPbfInput.trim()}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition shadow-lg cursor-pointer min-h-[40px] ${
                bulkPbfInput.trim()
                  ? 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white shadow-indigo-500/25 border border-indigo-400/40 active:scale-95'
                  : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
              }`}
              title="Terapkan nama PBF ini ke semua baris obat dalam sheet perhitungan ini"
            >
              <Zap className="w-4 h-4 text-amber-300" />
              <span>Terapkan ke Semua Baris</span>
            </button>

            {targetPbf && targetPbf !== '-' && (
              <button
                type="button"
                onClick={handleClearBulkPbf}
                className="px-3 py-2.5 bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 rounded-xl text-xs font-semibold transition cursor-pointer min-h-[40px] flex items-center gap-1.5"
                title="Kosongkan PBF pada seluruh baris obat"
              >
                <Minus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset PBF</span>
              </button>
            )}
          </div>
        </div>

        {targetPbf && targetPbf !== '-' && (
          <p className="text-[11px] text-emerald-300/90 flex items-center gap-1.5 pt-0.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>PBF <strong>"{targetPbf}"</strong> aktif &amp; otomatis diterapkan ke setiap baris baru yang ditambahkan.</span>
          </p>
        )}

        {/* Quick Chips of Registered PBFs */}
        {availablePbfList.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] text-slate-400 font-medium mr-1 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" /> Pilihan Cepat PBF:
            </span>
            {availablePbfList.map((pbfName) => {
              const currentPbfStr = (typeof targetPbf === 'string' ? targetPbf : '') || (typeof bulkPbfInput === 'string' ? bulkPbfInput : '');
              const isCurrent = currentPbfStr.trim().toLowerCase() === pbfName.toLowerCase();
              return (
                <button
                  key={pbfName}
                  type="button"
                  onClick={() => {
                    setBulkPbfInput(pbfName);
                    handleApplyBulkPbf(pbfName);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer active:scale-95 flex items-center gap-1.5 ${
                    isCurrent
                      ? 'bg-indigo-600 text-white border-indigo-400 shadow-xs'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span>{pbfName}</span>
                  {isCurrent && <Check className="w-3 h-3 text-white" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 1. INTERACTIVE MATRIX / CARD SPREADSHEET */}
      <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 rounded-3xl overflow-hidden shadow-2xl">
        {/* Header info bar */}
        <div className="bg-white/[0.06] backdrop-blur-md px-4 py-3 border-b border-white/10 flex flex-wrap justify-between items-center gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {onOpenCategoryMenu ? (
              <button
                type="button"
                onClick={onOpenCategoryMenu}
                title="Buka Menu Bertingkat Kategori SP (Reguler, Prekursor, OOT)"
                className={`px-3 py-1.5 rounded-xl font-bold uppercase tracking-wider text-[10px] backdrop-blur-md transition flex items-center gap-1.5 cursor-pointer border shadow-md hover:scale-105 active:scale-95 ${
                  category === 'prekursor'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                    : category === 'oot'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30'
                    : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40 hover:bg-indigo-500/30'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Kategori: {category}</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
            ) : (
              <span
                className={`px-3 py-1 rounded-full font-bold uppercase tracking-wider text-[10px] backdrop-blur-md ${
                  category === 'prekursor'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : category === 'oot'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/30'
                }`}
              >
                Kategori: {category}
              </span>
            )}
            <span className="text-slate-300 font-medium">
              Sheet Perhitungan &bull; {rows.length} Baris Obat
            </span>
          </div>

          <div className="flex items-center gap-2 text-slate-300 flex-wrap">
            {/* View Mode Switcher (Mobile Card vs Table) */}
            <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-0.5 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'card' || (viewMode === 'auto' && typeof window !== 'undefined' && window.innerWidth < 640)
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Tampilan Kartu Ramah Layar Smartphone (Touch-Friendly)"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">Kartu HP</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'table' || (viewMode === 'auto' && typeof window !== 'undefined' && window.innerWidth >= 640)
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Tampilan Tabel Spreadsheet Lengkap"
              >
                <Table className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">Tabel</span>
              </button>
            </div>

            {/* Toggle View: Bandingkan Penawaran PBF Price List */}
            <button
              type="button"
              onClick={() => setShowCompareOffers((prev) => !prev)}
              className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer backdrop-blur-md active:scale-95 ${
                showCompareOffers
                  ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white border-teal-300/40 shadow-md shadow-teal-500/25 ring-2 ring-teal-400/30'
                  : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10 hover:text-white'
              }`}
              title="Bandingkan langsung baris obat saat ini dengan harga penawaran PBF terbaik lainnya dari daftar Price List tanpa harus keluar ke tab Komparasi"
            >
              <Scale className="w-3.5 h-3.5 text-teal-300" />
              <span>Bandingkan PBF</span>
              {showCompareOffers ? (
                <span className="bg-emerald-300 text-slate-950 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                  AKTIF
                </span>
              ) : (
                <span className="bg-white/10 text-slate-400 text-[10px] px-1.5 py-0.2 rounded-full font-semibold">
                  OFF
                </span>
              )}
            </button>

            {/* Scan Hasil Download Button */}
            {onOpenScanDownloadModal && (
              <button
                type="button"
                id="perhitungan-scan-download-btn"
                onClick={onOpenScanDownloadModal}
                className="flex items-center gap-1.5 text-xs bg-teal-600/25 hover:bg-teal-600/40 text-teal-200 border border-teal-400/35 px-3 py-1.5 rounded-xl font-bold transition cursor-pointer backdrop-blur-md whitespace-nowrap shrink-0"
                title="Pindai ulang file hasil download (PNG, JPG, PDF, atau Excel) untuk revisi cepat tanpa mengetik ulang"
              >
                <ScanLine className="w-3.5 h-3.5 text-teal-300" />
                <span>Scan Hasil Download</span>
              </button>
            )}

            {/* Auto Best Price Button */}
            {onApplyAllBestPrices && (
              <button
                type="button"
                onClick={onApplyAllBestPrices}
                className="flex items-center gap-1.5 text-xs bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-400 hover:to-indigo-500 text-white px-3 py-1.5 rounded-xl font-bold border border-amber-300/30 shadow-md shadow-indigo-500/20 transition cursor-pointer backdrop-blur-md whitespace-nowrap shrink-0"
                title="Terapkan harga dan distributor termurah dari data Komparasi PBF ke seluruh obat di lembar ini"
              >
                <Zap className="w-3.5 h-3.5 text-amber-200" />
                <span>Auto Best-Price</span>
                {betterPriceCount > 0 && (
                  <span className="bg-amber-300 text-slate-950 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                    {betterPriceCount} Lebih Murah
                  </span>
                )}
              </button>
            )}

            <span className="hidden md:flex items-center gap-1.5 text-[11px] bg-white/5 px-2.5 py-1 rounded-xl border border-white/10 backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Auto SKU &amp; Sync Master
            </span>
          </div>
        </div>

        {/* 2. CARD VIEW (FOR MOBILE OR WHEN USER SELECTS CARD MODE) */}
        {(viewMode === 'card' || (viewMode === 'auto' && typeof window !== 'undefined' && window.innerWidth < 640)) && (
          <div className="p-3 sm:p-4 space-y-3.5 sm:hidden">
            {rows.map((row, idx) => {
              const meta = rowAnalyticsMap.get(row.id);
              const isPpn = meta ? meta.isPpn : row.includePpn !== false;
              const diskonRp = meta ? meta.diskonRp : 0;
              const hnaStlhDiskon = meta ? meta.hnaStlhDiskon : 0;
              const hpp = meta ? meta.hpp : 0;
              const subtotal = meta ? meta.subtotal : 0;
              const bestResult = meta ? meta.bestResult : null;
              const hasBetterOffer = meta ? meta.hasBetterOffer : false;
              const effHist = meta?.effHist;

              return (
                <div
                  key={row.id}
                  className="bg-slate-900/70 border border-white/10 rounded-2xl p-3.5 space-y-3 shadow-md relative"
                >
                  {/* Top card header */}
                  <div className="flex justify-between items-center gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-300 font-mono font-bold text-xs flex items-center justify-center border border-indigo-400/30">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={row.sku || ''}
                        onChange={(e) => onUpdateRow(row.id, 'sku', e.target.value)}
                        placeholder="SKU"
                        className="p-1 bg-white/5 border border-white/10 rounded-lg text-indigo-300 font-mono font-bold text-[10px] max-w-[120px]"
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDuplicateRow(row)}
                        title="Duplikasi Baris"
                        className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition min-w-[36px] min-h-[36px] flex items-center justify-center"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRow(row.id)}
                        title="Hapus Baris"
                        className="p-2 text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 rounded-xl transition min-w-[36px] min-h-[36px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Drug Name Input with Smart HPP Autocomplete */}
                  <div className="relative">
                    <label className="block text-[10px] text-slate-400 font-medium mb-1">
                      NAMA OBAT &amp; SPESIFIKASI:
                    </label>
                    <input
                      type="text"
                      value={row.nama || ''}
                      onChange={(e) => {
                        onUpdateRow(row.id, 'nama', e.target.value);
                        setSearchTerm(e.target.value);
                        setActiveSearchRowId(row.id);
                      }}
                      onFocus={() => {
                        setActiveSearchRowId(row.id);
                        setSearchTerm(row.nama || '');
                      }}
                      onBlur={() => handleDrugNameBlur(row)}
                      placeholder="Ketik nama obat / dosis..."
                      className="w-full p-2.5 bg-white/5 border border-white/10 rounded-xl text-white font-semibold text-sm focus:outline-hidden focus:border-indigo-400 focus:bg-white/10"
                    />

                    {/* Best Price Available Banner on Card */}
                    {hasBetterOffer && bestResult?.bestOffer && (
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs bg-emerald-950/60 border border-emerald-500/30 rounded-xl p-2 text-emerald-300">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="text-[11px] leading-tight">
                            <strong>{bestResult.bestPbfName}</strong> HPP: Rp {formatMoney(bestResult.bestHpp)} &bull; Hemat Rp {formatMoney(bestResult.savingsRp)}/u
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const isRowPpn = row.includePpn !== false;
                            onUpdateRow(row.id, 'hna', bestResult.bestHna);
                            onUpdateRow(row.id, 'hnaPlusPpn', isRowPpn ? Math.round(bestResult.bestHna * 1.11 * 100) / 100 : bestResult.bestHna);
                            onUpdateRow(row.id, 'diskonPct', bestResult.bestDiskon);
                            onUpdateRow(row.id, 'pbf', bestResult.bestPbfName);
                            if (bestResult.bestOffer?.sku) onUpdateRow(row.id, 'sku', bestResult.bestOffer.sku);
                            onUpdateRow(
                              row.id,
                              'catatan',
                              `PBF Termurah: ${bestResult.bestPbfName} (HNA Rp ${formatMoney(bestResult.bestHna)}${bestResult.bestDiskon > 0 ? ` Disc ${bestResult.bestDiskon}%` : ''})`
                            );
                          }}
                          className="px-2.5 py-1 bg-emerald-500/40 hover:bg-emerald-500/60 text-white rounded-lg font-bold text-xs shrink-0"
                        >
                          Pakai
                        </button>
                      </div>
                    )}

                    {/* Autocomplete Dropdown Popup */}
                    {activeSearchRowId === row.id && currentSuggestions.length > 0 && (
                      <div className="absolute left-0 top-full mt-1 z-30 w-full bg-slate-900/95 backdrop-blur-2xl border border-white/20 rounded-2xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto">
                        <div className="p-2 bg-white/5 border-b border-white/10 text-[11px] font-bold text-indigo-300 flex justify-between items-center">
                          <span className="flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> SARAN OBAT &amp; HPP TERMURAH
                            <span className="text-[9px] font-normal text-indigo-200/70 bg-indigo-500/20 px-1.5 py-0.5 rounded border border-indigo-400/20">
                              Bentuk fisik dipisah otomatis
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveSearchRowId(null)}
                            className="text-slate-400 hover:text-white p-1"
                          >
                            &times;
                          </button>
                        </div>
                        {currentSuggestions.map((sug) => (
                          <div
                            key={sug.id}
                            className="border-b border-white/5 p-2.5 hover:bg-white/5 transition"
                          >
                            <div
                              onClick={() => handleSelectSuggestion(row.id, sug, 0)}
                              className="cursor-pointer"
                            >
                              <div className="flex justify-between items-start gap-1.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-white text-xs">
                                    {sug.cleanNama || sug.nama}
                                  </span>
                                  {sug.dosageForm && (
                                    <span className="text-[10px] px-1.5 py-0.2 rounded-md font-semibold bg-indigo-500/25 text-indigo-200 border border-indigo-400/30 shadow-xs">
                                      {sug.dosageForm}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-indigo-300 font-mono shrink-0">
                                  {sug.sku}
                                </span>
                              </div>

                              {/* Accurate HPP & Diskon Breakdown in Card View */}
                              <div className="mt-1.5 flex flex-col gap-1 text-[11px] bg-emerald-950/70 border border-emerald-500/40 rounded-xl p-2.5 text-emerald-200">
                                <div className="flex items-center justify-between gap-1 flex-wrap">
                                  <div className="flex items-center gap-1 font-bold text-emerald-300">
                                    <span>✨ HPP:</span>
                                    <span className="font-mono text-white text-xs bg-emerald-500/20 px-1.5 py-0.5 rounded border border-emerald-400/40">
                                      Rp {Number(sug.bestHpp).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                    </span>
                                    <span className="text-[9px] text-emerald-400 font-normal">
                                      {sug.bestDiskon > 0 ? '(HNA Netto + PPN 11%)' : '(HNA + PPN 11%)'}
                                    </span>
                                  </div>
                                  <span className="font-bold text-[10px] bg-indigo-500/30 text-indigo-200 px-2 py-0.5 rounded-md border border-indigo-400/30">
                                    {sug.bestPbf}
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-300 pt-1 border-t border-emerald-500/25 font-mono">
                                  <div>
                                    <span className="text-slate-400 block text-[9px]">HNA KATALOG:</span>
                                    <span className="text-white font-semibold">Rp {Number(sug.bestHna).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 block text-[9px]">RIWAYAT DISKON:</span>
                                    <span className={sug.bestDiskon > 0 ? "text-amber-300 font-bold" : "text-slate-400"}>
                                      {sug.bestDiskon > 0 ? `${sug.bestDiskon}% (-Rp ${Number(sug.bestDiskonRp || 0).toLocaleString('id-ID')})` : '0%'}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 block text-[9px]">HNA NETTO (STLH DISK):</span>
                                    <span className="text-emerald-300 font-semibold">Rp {Number(sug.bestNettoHna || sug.bestHna).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 block text-[9px]">BRUTO HNA+PPN (11%):</span>
                                    <span className="text-slate-300">Rp {Number(sug.bestHnaPlusPpn || (sug.bestHna * 1.11)).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</span>
                                  </div>
                                </div>
                                <div className="text-[9px] text-emerald-400/90 pt-0.5 flex items-center justify-between">
                                  <span>💡 Klik untuk mengisi otomatis seluruh kolom baris obat</span>
                                </div>
                              </div>
                            </div>

                            {/* Multiple PBF offers selector */}
                            {sug.offers.length > 1 && (
                              <div className="mt-2 pt-1 border-t border-white/5">
                                <span className="text-[9px] text-slate-400 block mb-1">
                                  PILIH DISTRIBUTOR / PBF LAIN:
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  {sug.offers.map((off, oIdx) => (
                                    <button
                                      key={oIdx}
                                      type="button"
                                      onClick={() => handleSelectSuggestion(row.id, sug, oIdx)}
                                      className={`text-[10px] px-2 py-0.5 rounded-md font-mono border transition ${
                                        off.isBestHpp
                                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                                      }`}
                                    >
                                      {off.pbf}: Rp {formatMoney(off.hpp)}
                                      {off.diskon > 0 ? ` (-${off.diskon}%)` : ''}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Manual Bentuk Sediaan Selector (Sirup, Tablet, Drop, dll.) */}
                  <div className="pt-0.5">
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-[10px] text-slate-400 font-medium flex items-center gap-1">
                        <Pill className="w-3 h-3 text-indigo-400" />
                        <span>BENTUK SEDIAAN (SIRUP / TABLET / DLL):</span>
                      </label>
                      <span className="text-[9px] text-indigo-300/80 font-mono">
                        Bebas Ketik / Pilih
                      </span>
                    </div>
                    <BentukSediaanInput
                      value={row.bentukSediaan || ''}
                      onChange={(val) => {
                        const updates: Partial<DrugCalculationRow> = { bentukSediaan: val };
                        if (!row.satuan && !row.kemasan) {
                          updates.satuan = val;
                          updates.kemasan = val;
                        }
                        (onUpdateRow as any)(row.id, updates);
                      }}
                      onApplyToName={(sediaan) => {
                        if (!row.nama.toLowerCase().includes(sediaan.toLowerCase())) {
                          onUpdateRow(row.id, 'nama', `${row.nama.trim()} (${sediaan})`);
                        }
                      }}
                      placeholder="Ketik atau pilih sediaan (Sirup, Tablet, Drop, dll)..."
                      compact={false}
                      showQuickChips={true}
                    />
                  </div>

                  {/* Quantity Stepper, Satuan & PBF Input */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="block text-[10px] text-slate-400 font-medium mb-1">
                        JUMLAH BELI (QTY):
                      </label>
                      <div className="flex items-center bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            const newQty = Math.max(0, (row.beli || 0) - 1);
                            onUpdateRow(row.id, 'beli', newQty);
                            onUpdateRow(row.id, 'minta', newQty);
                          }}
                          className="px-3 py-2.5 text-slate-300 hover:bg-white/10 active:bg-white/20 min-h-[44px] min-w-[44px] flex items-center justify-center font-bold text-base cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min="0"
                          value={row.beli ?? 0}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            onUpdateRow(row.id, 'beli', val);
                            onUpdateRow(row.id, 'minta', val);
                          }}
                          className="w-full text-center font-mono font-extrabold text-indigo-200 text-sm bg-transparent focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const newQty = (row.beli || 0) + 1;
                            onUpdateRow(row.id, 'beli', newQty);
                            onUpdateRow(row.id, 'minta', newQty);
                          }}
                          className="px-3 py-2.5 text-slate-300 hover:bg-white/10 active:bg-white/20 min-h-[44px] min-w-[44px] flex items-center justify-center font-bold text-base cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 font-medium mb-1">
                        SATUAN KEMASAN:
                      </label>
                      <SatuanAutocompleteInput
                        value={row.kemasan || (row as any).satuan || ''}
                        onChange={(val) => {
                          (onUpdateRow as any)(row.id, {
                            kemasan: val,
                            satuan: val,
                          });
                        }}
                        onSaveUnit={onSaveUnit}
                        unitsList={unitsList}
                        allDistinctUnits={allDistinctUnits}
                        placeholder="Box/Strip/Btl..."
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <label className="block text-[10px] text-slate-400 font-medium">
                            DISTRIBUTOR (PBF):
                          </label>
                          {(() => {
                            const displayLastPbf = effHist?.effectivePbfTerakhir;
                            return displayLastPbf && displayLastPbf !== '-' ? (
                              <span
                                className="text-[9px] text-teal-300 bg-teal-500/15 border border-teal-500/30 px-1.5 py-0.2 rounded font-semibold truncate max-w-[130px]"
                                title={`PBF Terakhir Beli (Riwayat < Hari Ini): ${displayLastPbf}`}
                              >
                                Terakhir: {displayLastPbf}
                              </span>
                            ) : null;
                          })()}
                        </div>
                        {row.pbf && (
                          <button
                            type="button"
                            onClick={() => handleApplyBulkPbf(row.pbf)}
                            className="text-[9px] text-indigo-300 hover:text-white bg-indigo-500/20 hover:bg-indigo-600 px-1.5 py-0.2 rounded border border-indigo-400/30 transition flex items-center gap-0.5 font-semibold cursor-pointer"
                            title={`Terapkan "${row.pbf}" ke semua baris obat`}
                          >
                            <Zap className="w-2.5 h-2.5 text-amber-300" />
                            <span>Setel ke Semua Baris</span>
                          </button>
                        )}
                      </div>
                      <PbfAutocompleteInput
                        value={row.pbf || ''}
                        onChange={(val) => {
                          const trimmed = val.trim();
                          if (!trimmed) {
                            onUpdateRow(row.id, 'pbf', '');
                            return;
                          }
                          const pbfKey = trimmed.toLowerCase();
                          let offer: PriceOfferItem | undefined;
                          let bestScore = 0;
                          priceList?.forEach((pl) => {
                            if ((pl.pbf || '').trim().toLowerCase() !== pbfKey || pl.hna <= 0) return;
                            const plName = (pl.nama || (pl as any).namaObat || '').trim();
                            const s = scoreDrugMatch(
                              { sku: row.sku, nama: row.nama, satuan: row.satuan, kemasan: row.kemasan, bentukSediaan: row.bentukSediaan },
                              { sku: pl.sku, nama: plName }
                            );
                            if (s >= 0.78 && s > bestScore) {
                              bestScore = s;
                              offer = pl;
                            }
                          });

                          if (offer) {
                            const disc = (offer as any).diskonPct ?? offer.diskon ?? 0;
                            const isPpn = row.includePpn !== false;
                            const hnaPlusPpn = isPpn ? Math.round(offer.hna * 1.11 * 100) / 100 : offer.hna;
                            const discFactor = (100 - disc) / 100;
                            const nettoHna = offer.hna * discFactor;
                            const newHargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;
                            (onUpdateRow as any)(row.id, {
                              pbf: trimmed,
                              hna: offer.hna,
                              diskonPct: disc,
                              hnaPlusPpn,
                              hargaJadi: newHargaJadi,
                            });
                          } else {
                            onUpdateRow(row.id, 'pbf', trimmed);
                          }
                        }}
                        onAutoRegisterPbf={onAutoRegisterPbf}
                        onSelectOffer={(offer) => {
                          const isPpn = row.includePpn !== false;
                          const hnaPlusPpn = isPpn ? Math.round(offer.hna * 1.11 * 100) / 100 : offer.hna;
                          const discFactor = (100 - offer.diskonPct) / 100;
                          const nettoHna = offer.hna * discFactor;
                          const newHargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;
                          (onUpdateRow as any)(row.id, {
                            pbf: offer.pbf,
                            hna: offer.hna,
                            diskonPct: offer.diskonPct,
                            hnaPlusPpn,
                            hargaJadi: newHargaJadi,
                          });
                        }}
                        suppliers={suppliers}
                        priceList={priceList}
                        drugName={row.nama}
                        drugKemasan={row.kemasan}
                        drugSatuan={row.satuan}
                        drugBentukSediaan={row.bentukSediaan}
                        drugSku={row.sku}
                        placeholder="Cari / pilih distributor PBF..."
                      />
                    </div>
                  </div>

                  {/* Keterangan / Catatan SP (Disinkronkan dengan Rekomendasi PBF) */}
                  <div className="pt-1">
                    <label className="block text-[10px] text-slate-400 font-medium mb-1">
                      KETERANGAN / CATATAN SP:
                    </label>
                    <input
                      type="text"
                      value={row.catatan || ''}
                      onChange={(e) => onUpdateRow(row.id, 'catatan', e.target.value)}
                      placeholder="Contoh: Saran PBF termurah / Kebutuhan cito..."
                      className="w-full p-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-xs min-h-[40px] focus:outline-hidden focus:border-indigo-400 focus:bg-white/10"
                    />
                  </div>

                  {/* PPN 11% vs HARGA JADI (NON-PPN) TOGGLE BAR */}
                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                      <Tag className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Kalkulasi HPP &amp; PPN:</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePpn(row)}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold flex items-center gap-1.5 border shadow-sm transition cursor-pointer active:scale-95 ${
                        isPpn
                          ? 'bg-indigo-600/30 text-indigo-200 border-indigo-400/50 hover:bg-indigo-600/40'
                          : 'bg-amber-500/25 text-amber-200 border-amber-400/50 hover:bg-amber-500/35'
                      }`}
                      title={
                        isPpn
                          ? 'Item ini dikenakan PPN 11%. Klik jika distributor memberikan Harga Jadi / Tanpa PPN'
                          : 'Item ini menggunakan Harga Jadi (Tanpa PPN). Klik untuk mengaktifkan perhitungan PPN 11%'
                      }
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isPpn ? 'bg-emerald-400 shadow-xs shadow-emerald-400' : 'bg-amber-400 shadow-xs shadow-amber-400'
                        }`}
                      />
                      <span>{isPpn ? '✓ Kena PPN 11%' : '✕ Harga Jadi (Non-PPN)'}</span>
                    </button>
                  </div>

                  {/* Price inputs: HNA+PPN, HNA Satuan, Diskon, and HPP Final */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5 text-xs">
                    {/* HNA + PPN */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[9px] text-indigo-300 font-bold">
                          HNA + PPN {isPpn ? '(11%)' : ''}
                        </label>
                        <span className="text-[8px] text-slate-400 font-mono">
                          {isPpn ? 'Auto &rarr; HNA' : 'Harga Jadi'}
                        </span>
                      </div>
                      <NominalInput
                        value={
                          row.hnaPlusPpn !== undefined && row.hnaPlusPpn > 0
                            ? row.hnaPlusPpn
                            : (isPpn ? Math.round((row.hna || 0) * 1.11 * 100) / 100 : (row.hna || 0))
                        }
                        onChange={(val) => handleHnaPlusPpnChange(row.id, val, isPpn)}
                        placeholder="0"
                        size="sm"
                        prefix="Rp"
                      />
                    </div>

                    {/* HNA SATUAN */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[9px] text-slate-300 font-bold">
                          HNA SATUAN {isPpn ? '(DPP)' : ''}
                        </label>
                        <span className="text-[8px] text-slate-400 font-mono">
                          {isPpn ? 'Auto &rarr; +11%' : 'Sama Netto'}
                        </span>
                      </div>
                      <NominalInput
                        value={row.hna || 0}
                        onChange={(val) => handleHnaChange(row.id, val, isPpn)}
                        placeholder="0"
                        size="sm"
                        prefix="Rp"
                      />
                    </div>

                    {/* DISKON (%) */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[9px] text-slate-300 font-bold">DISKON (%)</label>
                        {diskonRp > 0 && (
                          <span className="text-[8px] text-rose-300 font-mono">
                            -Rp {formatMoney(diskonRp)}
                          </span>
                        )}
                      </div>
                      <PercentageInput
                        value={row.diskonPct ?? 0}
                        onChange={(val) => onUpdateRow(row.id, 'diskonPct', val)}
                        placeholder="0"
                        size="sm"
                      />
                    </div>

                    {/* HPP (HASIL AKHIR) */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[9px] text-slate-300 font-bold">
                          {isPpn ? 'HPP (+PPN 11%)' : 'HPP (Harga Jadi)'}
                        </label>
                        <span
                          className={`text-[8px] font-bold font-mono px-1 rounded ${
                            isPpn ? 'text-indigo-300 bg-indigo-500/20' : 'text-amber-300 bg-amber-500/20'
                          }`}
                        >
                          {isPpn ? '+11%' : '0% PPN'}
                        </span>
                      </div>
                      <div
                        className={`w-full py-1.5 px-2 rounded-xl text-right font-mono font-extrabold text-xs truncate flex items-center justify-end min-h-[34px] border ${
                          isPpn
                            ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-200'
                            : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                        }`}
                      >
                        Rp {formatMoney(hpp)}
                      </div>
                    </div>
                  </div>

                  {/* Subtotal bar at bottom of card */}
                  <div className="flex justify-between items-center pt-2 border-t border-white/10 bg-white/[0.02] p-2 rounded-xl">
                    <span className="text-xs text-slate-300 font-medium">
                      Subtotal {isPpn ? '(+PPN)' : '(Harga Jadi)'}:
                    </span>
                    <span className="text-base font-mono font-extrabold text-white">
                      Rp {formatMoney(subtotal)}
                    </span>
                  </div>

                  {/* Inline PBF Comparison Panel if Toggle is Active */}
                  {showCompareOffers && row.nama && row.nama.trim().length > 1 && (
                    <div className="mt-3 p-3 rounded-2xl bg-slate-900/90 border border-teal-500/40 shadow-inner">
                      <InlinePriceListComparison
                        row={row}
                        priceList={priceList}
                        onUpdateRow={onUpdateRow}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 3. SPREADSHEET MATRIX TABLE (DESKTOP & WHEN USER CHOOSES TABLE VIEW) */}
        {(viewMode === 'table' || (viewMode === 'auto' && (typeof window === 'undefined' || window.innerWidth >= 640))) && (
          <div className="overflow-x-auto max-h-[58vh] scrollbar-thin">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-950/80 backdrop-blur-xl text-slate-200 font-semibold sticky top-0 z-10 border-b border-white/10">
                <tr>
                  <th className="p-3 text-center w-10">NO</th>
                  <th className="p-3 min-w-[115px]">KODE SKU</th>
                  <th className="p-3 min-w-[290px]">NAMA OBAT &amp; BENTUK SEDIAAN</th>
                  <th className="p-3 text-right min-w-[120px]">HNA + PPN (Rp)</th>
                  <th className="p-3 text-right min-w-[120px]">HNA SATUAN (Rp)</th>
                  <th className="p-3 text-center min-w-[85px]">DISKON (%)</th>
                  <th className="p-3 text-right min-w-[105px]">POTONGAN (Rp)</th>
                  <th className="p-3 text-right min-w-[115px]">HNA STLH DISK</th>
                  <th className="p-3 text-right min-w-[140px]">HPP &amp; PPN</th>
                  <th className="p-3 text-center min-w-[90px]">MINTA / BELI</th>
                  <th className="p-3 text-right min-w-[130px]">SUBTOTAL (Rp)</th>
                  <th className="p-3 min-w-[210px]">DISTRIBUTOR (PBF)</th>
                  <th className="p-3 min-w-[150px]">KETERANGAN SP</th>
                  <th className="p-3 text-center w-16">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rows.map((row, idx) => {
                  const meta = rowAnalyticsMap.get(row.id);
                  const isPpn = meta ? meta.isPpn : row.includePpn !== false;
                  const diskonRp = meta ? meta.diskonRp : 0;
                  const hnaStlhDiskon = meta ? meta.hnaStlhDiskon : 0;
                  const hpp = meta ? meta.hpp : 0;
                  const subtotal = meta ? meta.subtotal : 0;
                  const bestResult = meta ? meta.bestResult : null;
                  const hasBetterOffer = meta ? meta.hasBetterOffer : false;
                  const effHist = meta?.effHist;

                  return (
                    <React.Fragment key={row.id}>
                      <tr className="hover:bg-white/[0.05] transition-colors group">
                        {/* Index */}
                        <td className="p-2.5 text-center font-bold text-slate-400 font-mono">
                          {idx + 1}
                        </td>

                      {/* SKU */}
                      <td className="p-2.5">
                        <input
                          type="text"
                          value={row.sku || ''}
                          onChange={(e) => onUpdateRow(row.id, 'sku', e.target.value)}
                          placeholder="SKU-..."
                          className="w-full p-2 bg-slate-900/70 border border-white/10 rounded-xl text-indigo-300 font-mono font-bold text-[11px] focus:outline-hidden focus:border-indigo-400 focus:bg-slate-900"
                        />
                      </td>

                      {/* Nama Obat & Smart Autocomplete */}
                      <td className="p-2.5 relative">
                        <div className="relative">
                          <input
                            type="text"
                            value={row.nama || ''}
                            onChange={(e) => {
                              onUpdateRow(row.id, 'nama', e.target.value);
                              setSearchTerm(e.target.value);
                              setActiveSearchRowId(row.id);
                            }}
                            onFocus={() => {
                              setActiveSearchRowId(row.id);
                              setSearchTerm(row.nama || '');
                            }}
                            onBlur={() => handleDrugNameBlur(row)}
                            placeholder="Ketik nama obat..."
                            className="w-full p-2 bg-slate-900/70 border border-white/10 rounded-xl text-white font-medium focus:outline-hidden focus:border-indigo-400 focus:bg-slate-900"
                          />

                          {/* Best Price Available Mini Badge */}
                          {hasBetterOffer && bestResult?.bestOffer && (
                            <div className="mt-1 flex items-center justify-between gap-1 text-[10px] bg-emerald-950/60 border border-emerald-500/30 rounded-lg px-2 py-0.5 text-emerald-300">
                              <div className="flex items-center gap-1 truncate">
                                <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
                                <span className="truncate">
                                  <strong>{bestResult.bestPbfName}</strong>: Rp {formatMoney(bestResult.bestHna)}
                                  {bestResult.bestDiskon > 0 ? ` (${bestResult.bestDiskon}%)` : ''} &bull; Hemat Rp {formatMoney(bestResult.savingsRp)}/u
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const isRowPpn = row.includePpn !== false;
                                  onUpdateRow(row.id, 'hna', bestResult.bestHna);
                                  onUpdateRow(row.id, 'hnaPlusPpn', isRowPpn ? Math.round(bestResult.bestHna * 1.11 * 100) / 100 : bestResult.bestHna);
                                  onUpdateRow(row.id, 'diskonPct', bestResult.bestDiskon);
                                  onUpdateRow(row.id, 'pbf', bestResult.bestPbfName);
                                  if (bestResult.bestOffer?.sku) onUpdateRow(row.id, 'sku', bestResult.bestOffer.sku);
                                  onUpdateRow(
                                    row.id,
                                    'catatan',
                                    `PBF Termurah: ${bestResult.bestPbfName} (HNA Rp ${formatMoney(bestResult.bestHna)}${bestResult.bestDiskon > 0 ? ` Disc ${bestResult.bestDiskon}%` : ''})`
                                  );
                                }}
                                title="Terapkan harga termurah dari PBF ini"
                                className="px-1.5 py-0.5 bg-emerald-500/30 hover:bg-emerald-500/50 text-white rounded font-bold transition cursor-pointer text-[9px] shrink-0"
                              >
                                Pakai
                              </button>
                            </div>
                          )}

                          {/* Autocomplete Dropdown Popup */}
                          {activeSearchRowId === row.id && currentSuggestions.length > 0 && (
                            <div className="absolute left-0 top-full mt-1 z-30 w-80 bg-slate-900/95 backdrop-blur-2xl border border-white/20 rounded-2xl shadow-2xl overflow-hidden max-h-56 overflow-y-auto">
                              <div className="p-2 bg-white/5 border-b border-white/10 text-[10px] font-bold text-indigo-300 flex justify-between items-center">
                                <span className="flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5 text-amber-400" /> SARAN OBAT &amp; HPP TERMURAH
                                  <span className="text-[8px] font-normal text-indigo-200/70 bg-indigo-500/20 px-1 py-0.2 rounded border border-indigo-400/20">
                                    Bentuk fisik terpisah
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setActiveSearchRowId(null)}
                                  className="text-slate-400 hover:text-white p-0.5"
                                >
                                  &times;
                                </button>
                              </div>
                              {currentSuggestions.map((sug) => (
                                <div
                                  key={sug.id}
                                  className="p-2.5 border-b border-white/5 hover:bg-white/5 transition"
                                >
                                  <div
                                    onClick={() => handleSelectSuggestion(row.id, sug, 0)}
                                    className="cursor-pointer"
                                  >
                                    <div className="flex items-center justify-between gap-1.5">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-indigo-200 text-xs">
                                          {sug.cleanNama || sug.nama}
                                        </span>
                                        {sug.dosageForm && (
                                          <span className="text-[10px] px-1.5 py-0.2 rounded-md font-semibold bg-indigo-500/25 text-indigo-200 border border-indigo-400/30 shadow-xs">
                                            {sug.dosageForm}
                                          </span>
                                        )}
                                      </div>
                                      <span className="text-[10px] font-mono text-slate-300 shrink-0">
                                        {sug.sku}
                                      </span>
                                    </div>

                                    {/* Accurate HPP & Diskon Breakdown in Table View */}
                                    <div className="mt-1 flex flex-col gap-1 text-[10px] bg-emerald-950/70 border border-emerald-500/40 rounded-xl p-2 text-emerald-200">
                                      <div className="flex items-center justify-between gap-1 flex-wrap">
                                        <div className="flex items-center gap-1 font-bold text-emerald-300">
                                          <span>✨ HPP:</span>
                                          <span className="font-mono text-white text-xs bg-emerald-500/20 px-1.5 py-0.5 rounded border border-emerald-400/40">
                                            Rp {Number(sug.bestHpp).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                          </span>
                                          <span className="text-[9px] text-emerald-400 font-normal">
                                            {sug.bestDiskon > 0 ? '(HNA Netto + PPN 11%)' : '(HNA + PPN 11%)'}
                                          </span>
                                        </div>
                                        <span className="font-bold text-[9px] bg-indigo-500/30 text-indigo-200 px-1.5 py-0.5 rounded border border-indigo-400/30">
                                          {sug.bestPbf}
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-2 gap-1 text-[9px] text-slate-300 pt-1 border-t border-emerald-500/25 font-mono">
                                        <div>
                                          <span className="text-slate-400 block text-[8px]">HNA KATALOG:</span>
                                          <span className="text-white font-semibold">Rp {Number(sug.bestHna).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</span>
                                        </div>
                                        <div>
                                          <span className="text-slate-400 block text-[8px]">RIWAYAT DISKON:</span>
                                          <span className={sug.bestDiskon > 0 ? "text-amber-300 font-bold" : "text-slate-400"}>
                                            {sug.bestDiskon > 0 ? `${sug.bestDiskon}% (-Rp ${Number(sug.bestDiskonRp || 0).toLocaleString('id-ID')})` : '0%'}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="text-slate-400 block text-[8px]">HNA NETTO:</span>
                                          <span className="text-emerald-300 font-semibold">Rp {Number(sug.bestNettoHna || sug.bestHna).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</span>
                                        </div>
                                        <div>
                                          <span className="text-slate-400 block text-[8px]">BRUTO HNA+PPN:</span>
                                          <span className="text-slate-300">Rp {Number(sug.bestHnaPlusPpn || (sug.bestHna * 1.11)).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</span>
                                        </div>
                                      </div>
                                      <div className="text-[8px] text-emerald-400/90 pt-0.5 flex items-center justify-between">
                                        <span>💡 Klik untuk mengisi otomatis seluruh kolom</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Multi PBF choices */}
                                  {sug.offers.length > 1 && (
                                    <div className="mt-1.5 pt-1 border-t border-white/5">
                                      <span className="text-[9px] text-slate-400 block mb-1">
                                        Opsi Distributor Lain:
                                      </span>
                                      <div className="flex flex-wrap gap-1">
                                        {sug.offers.map((off, oIdx) => (
                                          <button
                                            key={oIdx}
                                            type="button"
                                            onClick={() => handleSelectSuggestion(row.id, sug, oIdx)}
                                            className={`text-[9px] px-1.5 py-0.5 rounded font-mono border transition ${
                                              off.isBestHpp
                                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                                                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                                            }`}
                                          >
                                            {off.pbf}: Rp {formatMoney(off.hpp)}
                                            {off.diskon > 0 ? ` (-${off.diskon}%)` : ''}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Manual Bentuk Sediaan (Sirup, Tablet, Drop, dll) */}
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <div className="flex-1 min-w-[140px]">
                              <BentukSediaanInput
                                value={row.bentukSediaan || ''}
                                onChange={(val) => {
                                  const updates: Partial<DrugCalculationRow> = { bentukSediaan: val };
                                  if (!row.satuan && !row.kemasan) {
                                    updates.satuan = val;
                                    updates.kemasan = val;
                                  }
                                  (onUpdateRow as any)(row.id, updates);
                                }}
                                onApplyToName={(sediaan) => {
                                  if (!row.nama.toLowerCase().includes(sediaan.toLowerCase())) {
                                    onUpdateRow(row.id, 'nama', `${row.nama.trim()} (${sediaan})`);
                                  }
                                }}
                                placeholder="Bentuk sediaan (Tab/Sirup/dll)..."
                                compact={true}
                                showQuickChips={false}
                              />
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              {['Tab', 'Sirup', 'Cap'].map((short) => {
                                const full = short === 'Tab' ? 'Tablet' : short === 'Sirup' ? 'Sirup' : 'Kapsul';
                                const isSel = (row.bentukSediaan || '').toLowerCase() === full.toLowerCase();
                                return (
                                  <button
                                    key={short}
                                    type="button"
                                    onClick={() => {
                                      const updates: Partial<DrugCalculationRow> = { bentukSediaan: full };
                                      if (!row.satuan && !row.kemasan) {
                                        updates.satuan = full;
                                        updates.kemasan = full;
                                      }
                                      (onUpdateRow as any)(row.id, updates);
                                    }}
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border transition cursor-pointer ${
                                      isSel
                                        ? 'bg-indigo-600 text-white border-indigo-400'
                                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10 hover:text-white'
                                    }`}
                                    title={`Pilih cepat ${full}`}
                                  >
                                    {short}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* HNA + PPN */}
                      <td className="p-2 text-right">
                        <NominalInput
                          value={
                            row.hnaPlusPpn !== undefined && row.hnaPlusPpn > 0
                              ? row.hnaPlusPpn
                              : (isPpn ? Math.round((row.hna || 0) * 1.11 * 100) / 100 : (row.hna || 0))
                          }
                          onChange={(val) => handleHnaPlusPpnChange(row.id, val, isPpn)}
                          placeholder="0"
                          size="sm"
                          prefix="Rp"
                        />
                      </td>

                      {/* HNA Satuan */}
                      <td className="p-2 text-right">
                        <NominalInput
                          value={row.hna || 0}
                          onChange={(val) => handleHnaChange(row.id, val, isPpn)}
                          placeholder="0"
                          size="sm"
                          prefix="Rp"
                        />
                      </td>

                      {/* Diskon % */}
                      <td className="p-2 text-center">
                        <PercentageInput
                          value={row.diskonPct ?? 0}
                          onChange={(val) => onUpdateRow(row.id, 'diskonPct', val)}
                          placeholder="0"
                          size="sm"
                          className="w-16"
                        />
                      </td>

                      {/* Potongan Rp */}
                      <td className="p-2.5 text-right font-mono text-slate-400">
                        Rp {formatMoney(diskonRp)}
                      </td>

                      {/* HNA Setelah Diskon */}
                      <td className="p-2.5 text-right font-mono text-slate-200 font-medium">
                        Rp {formatMoney(hnaStlhDiskon)}
                      </td>

                      {/* HPP (+PPN 11% / Harga Jadi) with PPN Toggle Button */}
                      <td className={`p-2.5 text-right font-mono font-bold border rounded-xl ${
                        isPpn
                          ? 'text-indigo-300 bg-indigo-500/10 border-indigo-500/20'
                          : 'text-amber-300 bg-amber-500/10 border-amber-500/20'
                      }`}>
                        <div className="flex flex-col items-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleTogglePpn(row)}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border transition cursor-pointer flex items-center gap-1 active:scale-95 ${
                              isPpn
                                ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/40 hover:bg-indigo-500/40'
                                : 'bg-amber-500/25 text-amber-200 border-amber-400/40 hover:bg-amber-500/40'
                            }`}
                            title={
                              isPpn
                                ? 'Kena PPN 11%. Klik untuk mengubah ke Harga Jadi (Tanpa PPN)'
                                : 'Harga Jadi (Tanpa PPN). Klik untuk mengaktifkan perhitungan PPN 11%'
                            }
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${isPpn ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                            <span>{isPpn ? 'PPN 11%' : 'Harga Jadi'}</span>
                          </button>
                          <span>
                            Rp {formatMoney(hpp)}
                          </span>
                        </div>
                      </td>

                      {/* Minta / Beli Qty */}
                      <td className="p-2.5 text-center">
                        <input
                          type="number"
                          min="0"
                          value={row.beli ?? 0}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            onUpdateRow(row.id, 'beli', val);
                            onUpdateRow(row.id, 'minta', val);
                          }}
                          className="w-16 p-2 bg-indigo-500/20 border border-indigo-400/40 rounded-xl text-center font-mono font-extrabold text-indigo-200 focus:outline-hidden focus:border-indigo-300"
                        />
                      </td>

                      {/* Subtotal */}
                      <td className="p-2.5 text-right font-mono font-extrabold text-white">
                        Rp {formatMoney(subtotal)}
                      </td>

                      {/* Distributor (PBF) dedicated column */}
                      <td className="p-2.5">
                        <div className="space-y-1 min-w-[200px]">
                          {(() => {
                            const displayLastPbf = effHist?.effectivePbfTerakhir;
                            return displayLastPbf && displayLastPbf !== '-' ? (
                              <div className="flex items-center gap-1 text-[10px] text-teal-300 bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/20">
                                <span className="text-slate-400">PBF Terakhir:</span>
                                <span className="font-semibold text-teal-200 truncate">{displayLastPbf}</span>
                              </div>
                            ) : null;
                          })()}
                          <div className="flex items-center gap-1">
                            <div className="flex-1">
                              <PbfAutocompleteInput
                                value={row.pbf || ''}
                                onChange={(val) => {
                                  const trimmed = val.trim();
                                  if (!trimmed) {
                                    onUpdateRow(row.id, 'pbf', '');
                                    return;
                                  }
                                  const pbfKey = trimmed.toLowerCase();
                                  let offer: PriceOfferItem | undefined;
                                  let bestScore = 0;
                                  priceList?.forEach((pl) => {
                                    if ((pl.pbf || '').trim().toLowerCase() !== pbfKey || pl.hna <= 0) return;
                                    const plName = (pl.nama || (pl as any).namaObat || '').trim();
                                    const s = scoreDrugMatch(
                                      { sku: row.sku, nama: row.nama, satuan: row.satuan, kemasan: row.kemasan, bentukSediaan: row.bentukSediaan },
                                      { sku: pl.sku, nama: plName }
                                    );
                                    if (s >= 0.78 && s > bestScore) {
                                      bestScore = s;
                                      offer = pl;
                                    }
                                  });

                                  if (offer) {
                                    const disc = (offer as any).diskonPct ?? offer.diskon ?? 0;
                                    const isPpn = row.includePpn !== false;
                                    const hnaPlusPpn = isPpn ? Math.round(offer.hna * 1.11 * 100) / 100 : offer.hna;
                                    const discFactor = (100 - disc) / 100;
                                    const nettoHna = offer.hna * discFactor;
                                    const newHargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;
                                    (onUpdateRow as any)(row.id, {
                                      pbf: trimmed,
                                      hna: offer.hna,
                                      diskonPct: disc,
                                      hnaPlusPpn,
                                      hargaJadi: newHargaJadi,
                                    });
                                  } else {
                                    onUpdateRow(row.id, 'pbf', trimmed);
                                  }
                                }}
                                onAutoRegisterPbf={onAutoRegisterPbf}
                                onSelectOffer={(offer) => {
                                  const isPpn = row.includePpn !== false;
                                  const hnaPlusPpn = isPpn ? Math.round(offer.hna * 1.11 * 100) / 100 : offer.hna;
                                  const discFactor = (100 - offer.diskonPct) / 100;
                                  const nettoHna = offer.hna * discFactor;
                                  const newHargaJadi = Math.round((isPpn ? nettoHna * 1.11 : nettoHna) * 100) / 100;
                                  (onUpdateRow as any)(row.id, {
                                    pbf: offer.pbf,
                                    hna: offer.hna,
                                    diskonPct: offer.diskonPct,
                                    hnaPlusPpn,
                                    hargaJadi: newHargaJadi,
                                  });
                                }}
                                suppliers={suppliers}
                                priceList={priceList}
                                drugName={row.nama}
                                drugKemasan={row.kemasan}
                                drugSatuan={row.satuan}
                                drugBentukSediaan={row.bentukSediaan}
                                drugSku={row.sku}
                                compact={true}
                                placeholder="Pilih PBF..."
                              />
                            </div>
                            {row.pbf && (
                              <button
                                type="button"
                                onClick={() => handleApplyBulkPbf(row.pbf)}
                                title={`Terapkan "${row.pbf}" ke semua baris obat`}
                                className="p-1.5 bg-indigo-500/20 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg border border-indigo-400/30 transition cursor-pointer shrink-0"
                              >
                                <Zap className="w-3.5 h-3.5 text-amber-300" />
                              </button>
                            )}
                          </div>
                          {row.pbf && (
                            <div className="flex items-center justify-between text-[9px] text-slate-400 px-0.5">
                              <span className="truncate max-w-[120px] text-indigo-300 font-medium">{row.pbf}</span>
                              <button
                                type="button"
                                onClick={() => handleApplyBulkPbf(row.pbf)}
                                className="text-indigo-400 hover:text-indigo-200 underline font-semibold cursor-pointer"
                              >
                                Setel Semua
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Keterangan SP */}
                      <td className="p-2.5">
                        <div className="min-w-[140px]">
                          <input
                            type="text"
                            value={row.catatan || ''}
                            onChange={(e) => onUpdateRow(row.id, 'catatan', e.target.value)}
                            placeholder="Catatan SP..."
                            className="w-full p-2 bg-slate-900/70 border border-white/10 rounded-xl text-slate-200 text-xs focus:outline-hidden focus:border-indigo-400 focus:bg-slate-900"
                          />
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="p-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onDuplicateRow(row)}
                            title="Duplikasi Baris"
                            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveRow(row.id)}
                            title="Hapus Baris"
                            className="p-1.5 text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Inline PBF Comparison Sub-row if Toggle is Active */}
                    {showCompareOffers && row.nama && row.nama.trim().length > 1 && (
                      <tr className="bg-slate-900/80 border-b border-teal-500/30">
                        <td colSpan={14} className="px-4 py-3 bg-slate-950/60 shadow-inner">
                          <InlinePriceListComparison
                            row={row}
                            priceList={priceList}
                            onUpdateRow={onUpdateRow}
                          />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Quick Add Row footer */}
        <div className="p-3.5 bg-white/[0.03] backdrop-blur-md border-t border-white/10 flex justify-between items-center">
          <button
            type="button"
            onClick={() => {
              const pbfStr = (typeof bulkPbfInput === 'string' && bulkPbfInput.trim()) || (typeof targetPbf === 'string' && targetPbf.trim()) || '';
              onAddRow(pbfStr);
            }}
            className="px-4 py-2 bg-indigo-600/90 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition shadow-lg shadow-indigo-500/20 border border-indigo-400/30 cursor-pointer backdrop-blur-md min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Baris Baru</span>
            {(() => {
              const activePbfBadge = (typeof bulkPbfInput === 'string' && bulkPbfInput.trim()) || (typeof targetPbf === 'string' && targetPbf.trim()) || '';
              if (activePbfBadge && activePbfBadge !== '-') {
                return (
                  <span className="text-[10px] bg-indigo-900/70 text-indigo-200 px-2 py-0.5 rounded-md border border-indigo-400/40">
                    PBF: {activePbfBadge}
                  </span>
                );
              }
              return null;
            })()}
          </button>

          <span className="text-slate-400 text-xs hidden sm:inline">
            Tekan Tab untuk berpindah antar kolom input
          </span>
        </div>
      </div>

      {/* 2. AUTOMATION GUIDE & TOTALS DASHBOARD */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-16 sm:pb-0">
        {/* Left Card: Tips & Formula Info */}
        <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 rounded-3xl p-5 space-y-3.5 text-xs shadow-2xl">
          <h3 className="font-bold text-white flex items-center gap-2 border-b border-white/10 pb-2.5 text-sm">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Otomatisasi &amp; Saran HPP Farmasi
          </h3>
          <ul className="space-y-2.5 text-slate-300">
            <li className="flex items-start gap-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0 shadow-xs shadow-emerald-400" />
              <span>
                <strong>Saran HPP Termurah Otomatis:</strong> Saat mengetik nama obat, sistem secara cerdas menghitung <code>(HNA - Diskon) &times; 1.11</code> dari seluruh data penawaran PBF dan mengutamakan distributor dengan HPP terendah.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400 mt-1.5 shrink-0 shadow-xs shadow-indigo-400" />
              <span>
                <strong>Sinkronisasi 2 Arah HNA &amp; PPN:</strong> Pada mode HP maupun Tabel, input <em>HNA+PPN</em> otomatis menghitung <em>HNA Satuan (/ 1.11)</em>, dan sebaliknya input <em>HNA</em> otomatis menghitung <em>HNA+PPN (* 1.11)</em>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-2 h-2 rounded-full bg-amber-400 mt-1.5 shrink-0 shadow-xs shadow-amber-400" />
              <span>
                <strong>Opsi PPN 11% vs Harga Jadi:</strong> Distributor tertentu menyediakan harga jadi (sudah netto tanpa PPN). Anda cukup mengklik tombol <em>PPN 11% / Harga Jadi</em> pada baris obat untuk memilih kalkulasi dengan atau tanpa PPN.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0 shadow-xs shadow-emerald-400" />
              <span>
                <strong>Mode Tampilan Fleksibel:</strong> Tersedia pilihan <em>Mode Kartu HP</em> untuk pengisian nyaman di smartphone dan <em>Mode Tabel</em> untuk layar laptop/PC.
              </span>
            </li>
          </ul>
        </div>

        {/* Right Card: Totals & Calculation Summary */}
        <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 rounded-3xl p-5 space-y-3.5 text-xs shadow-2xl">
          <div className="flex justify-between items-center border-b border-white/10 pb-2.5">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Calculator className="w-4 h-4 text-indigo-400" />
              Ringkasan Estimasi Biaya Pengadaan
            </h3>
            <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold backdrop-blur-md border ${
              nonPpnItemCount > 0
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30'
            }`}>
              {nonPpnItemCount > 0 ? `${nonPpnItemCount} Item Harga Jadi` : 'PPN 11% Aktif'}
            </span>
          </div>

          <div className="space-y-2 text-slate-300">
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Total HNA (Setelah Diskon Item):</span>
              <span className="font-mono font-semibold text-white">
                Rp {formatMoney(totalHna)}
              </span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-slate-400">Total PPN Masukan:</span>
              <span className="font-mono font-semibold text-indigo-300">
                Rp {formatMoney(totalPpn)}
              </span>
            </div>

            {/* Diskon COD / Tunai */}
            <div className="flex justify-between items-center pt-2 border-t border-white/10">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Diskon Pembayaran Tunai (COD):</span>
                <div className="flex items-center w-20">
                  <PercentageInput
                    value={diskonCOD ?? 0}
                    onChange={onUpdateDiskonCOD}
                    placeholder="0"
                    size="sm"
                  />
                </div>
              </div>
              <span className="font-mono font-semibold text-rose-400">
                - Rp {formatMoney(codDiscountRp)}
              </span>
            </div>

            {/* Grand Total Highlight */}
            <div className="flex justify-between items-center p-4 bg-gradient-to-r from-indigo-500/20 via-purple-500/20 to-indigo-500/20 border border-indigo-400/30 rounded-2xl mt-2 backdrop-blur-xl shadow-lg shadow-indigo-500/10">
              <div>
                <span className="text-[10px] text-indigo-200 uppercase tracking-wider font-bold block">
                  TOTAL ESTIMASI BELANJA AKHIR:
                </span>
                <span className="text-xs text-slate-300">Sudah Termasuk PPN &amp; Diskon COD</span>
              </div>
              <span className="text-xl font-black text-white font-mono drop-shadow-md">
                Rp {formatMoney(grandTotalEstimasi)}
              </span>
            </div>
          </div>

          {/* Quick Action Navigation */}
          <div className="flex gap-2.5 pt-2">
            <button
              onClick={onSwitchToUsulan}
              className="flex-1 py-2.5 bg-indigo-600/90 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 border border-indigo-400/30 transition cursor-pointer backdrop-blur-md min-h-[44px]"
            >
              <span>Lihat Usulan Pembelian &rarr;</span>
            </button>
            <button
              onClick={onCommitHistory}
              className="py-2.5 px-4 bg-white/5 hover:bg-white/15 text-slate-200 hover:text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 transition border border-white/10 backdrop-blur-md cursor-pointer min-h-[44px]"
            >
              <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>Simpan Riwayat</span>
            </button>
          </div>

          {/* Tombol Intuitif Kembali ke Atas (Bawah Halaman Perhitungan) */}
          <div className="pt-4 pb-1 border-t border-white/10 mt-3 flex justify-center no-print">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="w-full sm:w-auto px-6 py-3 bg-white/5 hover:bg-white/15 text-slate-200 hover:text-white border border-white/10 hover:border-indigo-400/50 rounded-2xl text-xs font-bold flex items-center justify-center gap-3 shadow-xl transition-all active:scale-95 cursor-pointer backdrop-blur-md group"
              title="Kembali ke bagian paling atas lembar perhitungan obat"
            >
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 group-hover:bg-indigo-600 flex items-center justify-center text-indigo-300 group-hover:text-white transition-colors">
                <ArrowUp className="w-4 h-4 transition-transform group-hover:-translate-y-0.5" />
              </div>
              <div className="text-left">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <span>Kembali ke Atas</span>
                  <span className="text-[10px] text-indigo-300 font-normal group-hover:text-white">(&uarr; Scroll to Top)</span>
                </div>
                <div className="text-[10px] text-slate-400 font-normal">
                  Menuju bagian atas tabel &amp; input obat tanpa perlu scroll manual
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Floating Action Button (FAB) Scroll to Top */}
      <ScrollToTopButton label="Ke Atas" />

      {/* Floating Quick Action Speed Dial (Bottom-Right Corner) */}
      <QuickActionSpeedDial
        viewType="perhitungan"
        onAddRow={() => onAddRow()}
        onAutoBestPrice={() => onApplyAllBestPrices && onApplyAllBestPrices()}
        onClearSheet={() => {
          if (onResetSheet) {
            onResetSheet();
          } else {
            rows.forEach((r) => onRemoveRow(r.id));
            onAddRow();
          }
        }}
        onSwitchView={onSwitchToUsulan}
        onCommitHistory={onCommitHistory}
      />
    </div>
  );
};
