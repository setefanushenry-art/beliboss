import { DrugCategory, MasterDrugItem, PurchaseHistoryItem } from '../types';
import { generateSKU } from './db';
import {
  compareMatchedRecords,
  getLocalIsoDateString,
  isInvalidOrPlaceholderPbf,
  normalizeDrugName,
  normalizeToIsoDateString,
  parseDrugNameAndDosage,
  resolveEffectiveDosageDescriptor,
  scoreDrugMatch,
} from './bestPriceHelper';
import { inferDrugCategory } from './masterPriceSync';

export interface MissingMasterCandidate {
  tempId: string;
  sku: string;
  nama: string;
  kategori: DrugCategory;
  pabrik: string;
  kemasan: string;
  pbf: string;
  hna: number;
  historyHarga: number;
  tanggal: string;
  stok: number;
  minStok: number;
  satuan: string;
  bentukSediaan?: string;
  // History scanning metadata
  historyCount: number;
  latestTgl: string;
  latestPbf: string;
  latestHna: number;
  latestHpp: number;
  historyIds: string[];
}

export interface HistoryScanSummary {
  totalHistoryEntries: number;
  uniqueHistoryDrugs: number;
  alreadyInMasterCount: number;
  missingItems: MissingMasterCandidate[];
  isFullySynced: boolean;
}

/**
 * Scans all purchase history entries and identifies items missing from the Master SKU list.
 * Deduplicates repeated purchases of the same drug and compiles the latest price, PBF,
 * and date into a ready-to-register MasterDrugItem candidate.
 */
export function scanMissingMasterFromHistory(
  history: PurchaseHistoryItem[],
  masterList: MasterDrugItem[]
): HistoryScanSummary {
  if (!history || history.length === 0) {
    return {
      totalHistoryEntries: 0,
      uniqueHistoryDrugs: 0,
      alreadyInMasterCount: 0,
      missingItems: [],
      isFullySynced: true,
    };
  }

  // 1. Build SKU set for uniqueness checks
  const masterSkuSet = new Set<string>();
  masterList.forEach((m) => {
    if (m.sku && m.sku.trim()) {
      masterSkuSet.add(m.sku.trim().toLowerCase());
    }
  });

  // Helper to determine if a history item matches any existing master item (strictly form-aware)
  const checkIsItemInMaster = (h: PurchaseHistoryItem): boolean => {
    for (const m of masterList) {
      const score = scoreDrugMatch(
        { sku: h.sku, nama: h.nama, satuan: h.satuan, bentukSediaan: h.bentukSediaan },
        { sku: m.sku, nama: m.nama, satuan: m.satuan, kemasan: m.kemasan, bentukSediaan: m.bentukSediaan }
      );
      if (score >= 0.78) {
        return true;
      }
    }
    return false;
  };

  // 2. Group history entries by normalized clean name + dosage form so Tablet & Sirup stay separate
  const groupedHistory = new Map<string, PurchaseHistoryItem[]>();

  history.forEach((h) => {
    if (!h.nama || !h.nama.trim()) return;
    const parsed = parseDrugNameAndDosage(h.nama);
    const desc = resolveEffectiveDosageDescriptor({
      nama: h.nama,
      satuan: h.satuan,
      bentukSediaan: h.bentukSediaan,
    });
    const cleanKey = normalizeDrugName(parsed.cleanNama) || h.nama.trim().toLowerCase();
    const formKey = desc.clinicalForm || desc.containerUnit || '';
    const key = `${cleanKey}__${formKey}`;
    const existing = groupedHistory.get(key) || [];
    existing.push(h);
    groupedHistory.set(key, existing);
  });

  const uniqueHistoryDrugs = groupedHistory.size;
  let alreadyInMasterCount = 0;
  const missingItems: MissingMasterCandidate[] = [];

  // Used to prevent SKU collisions when generating new SKUs
  const usedSkus = new Set<string>(masterSkuSet);

  groupedHistory.forEach((entries) => {
    // Check if any of these entries match master
    const hasMasterMatch = entries.some(checkIsItemInMaster);

    if (hasMasterMatch) {
      alreadyInMasterCount++;
      return;
    }

    // Sort entries by date descending (with flexible date parser & creation timestamp tie-breaker)
    const sorted = entries
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) =>
        compareMatchedRecords(a.item.tgl, a.item.id, a.idx, 1, b.item.tgl, b.item.id, b.idx, 1)
      )
      .map((e) => e.item);

    const latest = sorted[0];

    // Find best drug name (prefer longest or best capitalized)
    const bestName = entries.reduce((prev, curr) => {
      return (curr.nama || '').trim().length > (prev || '').trim().length ? curr.nama.trim() : prev;
    }, latest.nama.trim());

    // Resolve category
    const category: DrugCategory = latest.kategori || inferDrugCategory(bestName) || 'reguler';

    // Find latest valid PBF
    let validPbf = '';
    for (const item of sorted) {
      if (item.pbf && !isInvalidOrPlaceholderPbf(item.pbf)) {
        validPbf = item.pbf.trim();
        break;
      }
    }

    // Find latest valid HNA and HPP
    let latestHna = 0;
    let latestHpp = 0;
    for (const item of sorted) {
      if (item.hna && item.hna > 0 && latestHna === 0) {
        latestHna = item.hna;
      }
      if (item.hpp && item.hpp > 0 && latestHpp === 0) {
        latestHpp = item.hpp;
      }
      if (latestHna > 0 && latestHpp > 0) break;
    }

    // If HPP not recorded but HNA exists
    if (latestHpp === 0 && latestHna > 0) {
      const diskon = latest.diskon || 0;
      latestHpp = Math.round(latestHna * ((100 - diskon) / 100) * 1.11);
    }

    // Find if any entry already has a valid SKU format
    let assignedSku = '';
    for (const item of sorted) {
      if (item.sku && item.sku.trim() && item.sku.startsWith('SKU-')) {
        const skuTrimmed = item.sku.trim().toUpperCase();
        if (!usedSkus.has(skuTrimmed.toLowerCase())) {
          assignedSku = skuTrimmed;
          break;
        }
      }
    }

    if (!assignedSku) {
      // Generate clean new SKU and ensure uniqueness
      let attempts = 0;
      do {
        assignedSku = generateSKU(category, bestName);
        attempts++;
      } while (usedSkus.has(assignedSku.toLowerCase()) && attempts < 10);
    }

    usedSkus.add(assignedSku.toLowerCase());

    const latestTgl = normalizeToIsoDateString(latest.tgl) || getLocalIsoDateString();

    const resolvedDesc = resolveEffectiveDosageDescriptor({
      nama: bestName,
      satuan: latest.satuan,
      bentukSediaan: latest.bentukSediaan,
    });
    const resolvedUnit = resolvedDesc.displayLabel || latest.satuan || 'Box';

    missingItems.push({
      tempId: 'sync_cand_' + Math.random().toString(36).substring(2, 9),
      sku: assignedSku,
      nama: bestName,
      kategori: category,
      pabrik: '-',
      kemasan: resolvedUnit,
      pbf: validPbf || '-',
      hna: latestHna,
      historyHarga: latestHpp > 0 ? latestHpp : latestHna,
      tanggal: latestTgl,
      stok: 0,
      minStok: 5,
      satuan: latest.satuan || resolvedUnit || 'Box',
      bentukSediaan: resolvedDesc.clinicalForm || latest.bentukSediaan || '',
      historyCount: entries.length,
      latestTgl,
      latestPbf: validPbf || '-',
      latestHna,
      latestHpp,
      historyIds: entries.map((e) => e.id),
    });
  });

  // Sort missing items by transaction count desc, then alphabetically by name
  missingItems.sort((a, b) => {
    if (b.historyCount !== a.historyCount) {
      return b.historyCount - a.historyCount;
    }
    return a.nama.localeCompare(b.nama);
  });

  return {
    totalHistoryEntries: history.length,
    uniqueHistoryDrugs,
    alreadyInMasterCount,
    missingItems,
    isFullySynced: missingItems.length === 0,
  };
}

/**
 * Converts a MissingMasterCandidate into a ready-to-save MasterDrugItem
 */
export function convertMissingCandidateToMasterItem(candidate: MissingMasterCandidate): MasterDrugItem {
  return {
    id: 'm_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    sku: candidate.sku || generateSKU(candidate.kategori, candidate.nama),
    nama: candidate.nama.trim(),
    kategori: candidate.kategori || 'reguler',
    pabrik: candidate.pabrik || '-',
    kemasan: candidate.kemasan || '-',
    pbf: !isInvalidOrPlaceholderPbf(candidate.pbf) ? candidate.pbf.trim() : '-',
    hna: candidate.hna || 0,
    historyHarga: candidate.historyHarga || candidate.hna || 0,
    tanggal: candidate.tanggal || getLocalIsoDateString(),
    stok: candidate.stok ?? 0,
    minStok: candidate.minStok ?? 5,
    satuan: candidate.satuan || 'Box',
    bentukSediaan: candidate.bentukSediaan || '',
    includePpn: true,
  };
}
