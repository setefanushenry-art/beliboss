import { DrugCalculationRow, DrugCategory, MasterDrugItem, PriceOfferItem, PurchaseHistoryItem } from '../types';
import {
  compareMatchedRecords,
  findLastPurchaseInfo,
  isInvalidOrPlaceholderPbf,
  normalizeDrugName,
  normalizeToIsoDateString,
  parseFlexibleDateTimestamp,
  scoreDrugMatch,
} from './bestPriceHelper';

export interface PurchaseDateSummary {
  tgl: string; // YYYY-MM-DD
  formattedDate: string; // e.g. "23 Sep 2026"
  fullDateDisplay: string; // e.g. "Rabu, 23 September 2026"
  relativeText: string; // e.g. "Hari ini", "Kemarin", "3 hari lalu"
  itemCount: number;
  totalQty: number;
  totalNominal: number;
  uniqueDrugs: number;
  pbfList: string[];
  spList: string[];
  categories: Record<DrugCategory, number>;
  items: PurchaseHistoryItem[];
}

export interface OverallDateRecapSummary {
  totalDates: number;
  totalTransactions: number;
  totalSpending: number;
  latestDate: string;
  earliestDate: string;
  dateSummaries: PurchaseDateSummary[];
}

const INDONESIAN_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const INDONESIAN_MONTHS_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const INDONESIAN_DAYS = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
];

/**
 * Format date string (YYYY-MM-DD or ISO) into friendly Indonesian labels
 */
export function formatIndonesianDate(dateStr: string): {
  formattedDate: string;
  fullDateDisplay: string;
  relativeText: string;
} {
  if (!dateStr || dateStr.trim() === '' || dateStr === '-') {
    return {
      formattedDate: 'Tanpa Tanggal',
      fullDateDisplay: 'Tanggal Tidak Ditentukan',
      relativeText: '-',
    };
  }

  try {
    const normalizedIso = normalizeToIsoDateString(dateStr);
    const parts = (normalizedIso || dateStr).split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const dateObj = new Date(year, month, day);

      if (!isNaN(dateObj.getTime())) {
        const dayName = INDONESIAN_DAYS[dateObj.getDay()];
        const monthShort = INDONESIAN_MONTHS_SHORT[month] || '';
        const monthFull = INDONESIAN_MONTHS_FULL[month] || '';

        const formattedDate = `${day} ${monthShort} ${year}`;
        const fullDateDisplay = `${dayName}, ${day} ${monthFull} ${year}`;

        // Relative calculation
        const now = new Date();
        const todayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const targetZero = dateObj.getTime();
        const diffDays = Math.round((todayZero - targetZero) / (1000 * 60 * 60 * 24));

        let relativeText = '';
        if (diffDays === 0) {
          relativeText = 'Hari ini';
        } else if (diffDays === 1) {
          relativeText = 'Kemarin';
        } else if (diffDays === 2) {
          relativeText = '2 hari lalu';
        } else if (diffDays > 2 && diffDays <= 30) {
          relativeText = `${diffDays} hari lalu`;
        } else if (diffDays > 30 && diffDays <= 365) {
          const monthsAgo = Math.floor(diffDays / 30);
          relativeText = `${monthsAgo} bulan lalu`;
        } else if (diffDays > 365) {
          const yearsAgo = Math.floor(diffDays / 365);
          relativeText = `${yearsAgo} thn lalu`;
        } else if (diffDays < 0) {
          relativeText = 'Mendatang';
        }

        return { formattedDate, fullDateDisplay, relativeText };
      }
    }
  } catch {
    // Fallback
  }

  return {
    formattedDate: dateStr,
    fullDateDisplay: dateStr,
    relativeText: '',
  };
}

/**
 * Builds a comprehensive chronological recap of all purchase dates in history
 */
export function buildPurchaseDatesRecap(history: PurchaseHistoryItem[]): OverallDateRecapSummary {
  if (!history || history.length === 0) {
    return {
      totalDates: 0,
      totalTransactions: 0,
      totalSpending: 0,
      latestDate: '-',
      earliestDate: '-',
      dateSummaries: [],
    };
  }

  // Group items by date string
  const grouped = new Map<string, PurchaseHistoryItem[]>();

  history.forEach((item) => {
    const rawTgl = item.tgl && item.tgl.trim() !== '' && item.tgl.trim() !== '-'
      ? (normalizeToIsoDateString(item.tgl) || item.tgl.trim())
      : 'Tanpa Tanggal';
    const existing = grouped.get(rawTgl) || [];
    existing.push(item);
    grouped.set(rawTgl, existing);
  });

  // Sort dates descending (newest first)
  const sortedDates = Array.from(grouped.keys()).sort((a, b) => {
    if (a === 'Tanpa Tanggal') return 1;
    if (b === 'Tanpa Tanggal') return -1;
    const tA = parseFlexibleDateTimestamp(a);
    const tB = parseFlexibleDateTimestamp(b);
    if (tB !== tA) return tB - tA;
    return b.localeCompare(a);
  });

  let totalTransactions = 0;
  let totalSpending = 0;
  const dateSummaries: PurchaseDateSummary[] = [];

  sortedDates.forEach((dateKey) => {
    const items = grouped.get(dateKey) || [];
    const { formattedDate, fullDateDisplay, relativeText } = formatIndonesianDate(dateKey);

    const uniqueDrugNames = new Set<string>();
    const pbfs = new Set<string>();
    const sps = new Set<string>();
    const categories: Record<DrugCategory, number> = {
      reguler: 0,
      prekursor: 0,
      oot: 0,
      retur: 0,
    };

    let dateNominal = 0;
    let dateQty = 0;

    items.forEach((item) => {
      totalTransactions++;
      const nominal = item.total || (item.hpp || item.hna || 0) * (item.qty || 1);
      totalSpending += nominal;
      dateNominal += nominal;
      dateQty += item.qty || 0;

      if (item.nama) {
        uniqueDrugNames.add(normalizeDrugName(item.nama) || item.nama.toLowerCase());
      }
      if (item.pbf && item.pbf.trim() && item.pbf !== '-') {
        pbfs.add(item.pbf.trim());
      }
      if (item.noSp && item.noSp.trim() && item.noSp !== '-') {
        sps.add(item.noSp.trim());
      }
      const cat = item.kategori || 'reguler';
      if (categories[cat] !== undefined) {
        categories[cat]++;
      }
    });

    dateSummaries.push({
      tgl: dateKey,
      formattedDate,
      fullDateDisplay,
      relativeText,
      itemCount: items.length,
      totalQty: dateQty,
      totalNominal: dateNominal,
      uniqueDrugs: uniqueDrugNames.size,
      pbfList: Array.from(pbfs),
      spList: Array.from(sps),
      categories,
      items,
    });
  });

  const validDates = dateSummaries.filter((d) => d.tgl !== 'Tanpa Tanggal');
  const latestDate = validDates.length > 0 ? validDates[0].tgl : '-';
  const earliestDate = validDates.length > 0 ? validDates[validDates.length - 1].tgl : '-';

  return {
    totalDates: dateSummaries.length,
    totalTransactions,
    totalSpending,
    latestDate,
    earliestDate,
    dateSummaries,
  };
}

/**
 * Synchronizes all active Usulan SP rows across all categories with the
 * latest purchase dates recorded in the Purchase History.
 * Returns the updated rows and the number of rows successfully updated.
 */
export function syncHistoryDatesToProposalRows(
  rows: Record<DrugCategory, DrugCalculationRow[]>,
  history: PurchaseHistoryItem[],
  masterList: MasterDrugItem[] = [],
  priceList: PriceOfferItem[] = []
): {
  updatedRows: Record<DrugCategory, DrugCalculationRow[]>;
  updatedCount: number;
  affectedDrugNames: string[];
} {
  const categories: DrugCategory[] = ['reguler', 'prekursor', 'oot', 'retur'];
  const newRows: Record<DrugCategory, DrugCalculationRow[]> = {
    reguler: [],
    prekursor: [],
    oot: [],
    retur: [],
  };

  let updatedCount = 0;
  const affectedDrugNames: string[] = [];

  categories.forEach((cat) => {
    const catRows = rows[cat] || [];
    newRows[cat] = catRows.map((row) => {
      if (!row.nama || row.nama.trim().length < 2 || row.isBarangBaru) {
        return row;
      }

      const last = findLastPurchaseInfo(
        {
          sku: row.sku,
          nama: row.nama,
          satuan: row.satuan,
          kemasan: row.kemasan,
          bentukSediaan: row.bentukSediaan,
          isBarangBaru: row.isBarangBaru,
        },
        history,
        masterList,
        priceList
      );

      let changed = false;
      const nextRow: DrugCalculationRow = { ...row };

      if (row.tanggalOverride === undefined || row.tanggalOverride === null) {
        const nextTgl = last.tanggal && last.tanggal !== '-' ? last.tanggal : '';
        const prevTglNorm = normalizeToIsoDateString(row.tanggal) || (row.tanggal || '').trim();
        const nextTglNorm = normalizeToIsoDateString(nextTgl) || nextTgl;
        if (prevTglNorm !== nextTglNorm) {
          nextRow.tanggal = nextTgl;
          changed = true;
        }
      }

      if (row.pbfTerakhirOverride === undefined || row.pbfTerakhirOverride === null) {
        const nextPbf =
          last.pbf && last.pbf !== '-' && !isInvalidOrPlaceholderPbf(last.pbf) ? last.pbf : '';
        if ((row.pbfTerakhir || '').trim() !== nextPbf) {
          nextRow.pbfTerakhir = nextPbf;
          changed = true;
        }
      }

      if (row.historyHargaOverride === undefined || row.historyHargaOverride === null) {
        const nextHist = last.historyHarga > 0 ? last.historyHarga : 0;
        if (Math.abs((row.historyHarga || 0) - nextHist) > 0.01) {
          nextRow.historyHarga = nextHist;
          changed = true;
        }
      }

      if (changed) {
        updatedCount++;
        if (!affectedDrugNames.includes(row.nama)) {
          affectedDrugNames.push(row.nama);
        }
        return nextRow;
      }

      return row;
    });
  });

  return {
    updatedRows: newRows,
    updatedCount,
    affectedDrugNames,
  };
}

export interface DrugPurchaseDateRecord {
  id: string;
  tgl: string; // YYYY-MM-DD
  formattedDate: string;
  fullDateDisplay: string;
  relativeText: string;
  pbf: string;
  noSp?: string;
  kategori: DrugCategory;
  hna?: number;
  diskon?: number;
  hpp?: number;
  qty: number;
  total: number;
  satuan?: string;
  bentukSediaan?: string;
  priceDiffFromPrevious?: number; // difference compared to subsequent chronologically older purchase
}

export interface DrugPurchaseHistoryRecap {
  drugName: string;
  sku?: string;
  satuan?: string;
  totalPurchases: number;
  totalQtyPurchased: number;
  totalNominalSpent: number;
  latestPurchaseDate: string;
  earliestPurchaseDate: string;
  primaryPbf: string;
  latestHpp: number;
  records: DrugPurchaseDateRecord[];
}

/**
 * Extracts and calculates the purchase dates history for a specific drug.
 */
export function getDrugPurchaseDateHistory(
  drugName: string,
  sku: string | undefined,
  history: PurchaseHistoryItem[],
  drugDetails?: { satuan?: string; kemasan?: string; bentukSediaan?: string }
): DrugPurchaseHistoryRecap {
  if (!drugName || !history || history.length === 0) {
    return {
      drugName: drugName || 'Obat',
      sku,
      totalPurchases: 0,
      totalQtyPurchased: 0,
      totalNominalSpent: 0,
      latestPurchaseDate: '-',
      earliestPurchaseDate: '-',
      primaryPbf: '-',
      latestHpp: 0,
      records: [],
    };
  }

  // Filter history items matching this drug + kemasan/dosage form accurately
  const matchingEntries: { item: PurchaseHistoryItem; score: number; idx: number }[] = [];
  history.forEach((item, idx) => {
    const score = scoreDrugMatch(
      {
        sku,
        nama: drugName,
        satuan: drugDetails?.satuan,
        kemasan: drugDetails?.kemasan,
        bentukSediaan: drugDetails?.bentukSediaan,
      },
      { sku: item.sku, nama: item.nama, satuan: item.satuan, bentukSediaan: item.bentukSediaan }
    );
    if (score >= 0.78) {
      matchingEntries.push({ item, score, idx });
    }
  });

  // Sort descending by matched tier, date (newest first), then creation timestamp
  matchingEntries.sort((a, b) =>
    compareMatchedRecords(a.item.tgl, a.item.id, a.idx, a.score, b.item.tgl, b.item.id, b.idx, b.score)
  );
  const sorted = matchingEntries.map((e) => e.item);

  let totalQtyPurchased = 0;
  let totalNominalSpent = 0;
  const pbfCounts = new Map<string, number>();

  const records: DrugPurchaseDateRecord[] = sorted.map((item, index) => {
    const { formattedDate, fullDateDisplay, relativeText } = formatIndonesianDate(item.tgl || '');
    const hpp = item.hpp || item.hna || 0;
    const qty = item.qty || 0;
    const total = item.total || hpp * (qty || 1);

    totalQtyPurchased += qty;
    totalNominalSpent += total;

    if (item.pbf && item.pbf.trim() && item.pbf !== '-') {
      const p = item.pbf.trim();
      pbfCounts.set(p, (pbfCounts.get(p) || 0) + 1);
    }

    // Calculate price difference with the next item (which is older)
    let priceDiffFromPrevious: number | undefined;
    if (index < sorted.length - 1) {
      const olderHpp = sorted[index + 1].hpp || sorted[index + 1].hna || 0;
      if (olderHpp > 0 && hpp > 0) {
        priceDiffFromPrevious = hpp - olderHpp;
      }
    }

    return {
      id: item.id,
      tgl: item.tgl || '-',
      formattedDate,
      fullDateDisplay,
      relativeText,
      pbf: item.pbf || '-',
      noSp: item.noSp,
      kategori: item.kategori,
      hna: item.hna,
      diskon: item.diskon,
      hpp,
      qty,
      total,
      satuan: item.satuan,
      bentukSediaan: item.bentukSediaan,
      priceDiffFromPrevious,
    };
  });

  // Determine primary PBF
  let primaryPbf = '-';
  let maxPbfCount = 0;
  pbfCounts.forEach((count, pbf) => {
    if (count > maxPbfCount) {
      maxPbfCount = count;
      primaryPbf = pbf;
    }
  });

  const latestPurchaseDate = records.length > 0 ? records[0].tgl : '-';
  const earliestPurchaseDate = records.length > 0 ? records[records.length - 1].tgl : '-';
  const latestHpp = records.length > 0 ? records[0].hpp || 0 : 0;
  const recapSatuan = records.find((r) => r.satuan && r.satuan !== '-')?.satuan;

  return {
    drugName,
    sku: sku || (records.length > 0 ? records[0].noSp : undefined),
    satuan: recapSatuan,
    totalPurchases: records.length,
    totalQtyPurchased,
    totalNominalSpent,
    latestPurchaseDate,
    earliestPurchaseDate,
    primaryPbf,
    latestHpp,
    records,
  };
}
