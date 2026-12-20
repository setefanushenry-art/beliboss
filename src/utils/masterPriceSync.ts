import { DrugCategory, MasterDrugItem, PriceOfferItem, VALID_EXPENSE_CATEGORIES } from '../types';
import { generateSKU } from './db';
import {
  getLocalIsoDateString,
  normalizeDrugName,
  parseDrugNameAndDosage,
  resolveEffectiveDosageDescriptor,
  scoreDrugMatch,
} from './bestPriceHelper';

/**
 * Strictly normalizes category input against the approved List Kategori Pengeluaran.
 * Approved categories: 'reguler' | 'prekursor' | 'oot' | 'retur'.
 * Renames any "retur barang" to "retur".
 * If input is not in the list, maps to a valid list category.
 */
export function normalizeExpenseCategory(raw: string | undefined | null): DrugCategory {
  if (!raw) return 'reguler';
  const clean = raw.toString().trim().toLowerCase();

  // Specifically handle "retur barang" -> "retur" as requested
  if (clean.includes('retur') || clean.includes('return') || clean.includes('pengembalian')) {
    return 'retur';
  }

  if (clean === 'prekursor' || clean.includes('prekursor')) {
    return 'prekursor';
  }

  if (clean === 'oot' || clean.includes('obat-obat tertentu') || clean.includes('obat tertentu') || clean.includes('tertentu')) {
    return 'oot';
  }

  // Any other category not in the expense category list falls back strictly to 'reguler'
  return 'reguler';
}

/**
 * Infer drug category from drug name keywords or notes.
 * Strictly guarantees output belongs to VALID_EXPENSE_CATEGORIES.
 */
export function inferDrugCategory(name: string): DrugCategory {
  const norm = (name || '').toLowerCase();

  // Retur keywords (converts 'retur barang' to 'retur')
  if (norm.includes('retur') || norm.includes('return') || norm.includes('pengembalian')) {
    return 'retur';
  }

  // Prekursor keywords (BPOM regulations)
  const prekursorKeywords = [
    'pseudoephedrine',
    'pseudoefedrin',
    'ephedrine',
    'efedrin',
    'phenylpropanolamine',
    'fenilpropanolamin',
    'ppa',
    'norephedrine',
    'ergotamine',
    'ergometrine',
    'permanganat',
  ];
  if (prekursorKeywords.some((k) => norm.includes(k))) {
    return 'prekursor';
  }

  // Obat-Obat Tertentu (OOT) keywords (BPOM regulations)
  const ootKeywords = [
    'tramadol',
    'trihexyphenidyl',
    'triheksifenidil',
    'thp',
    'dextromethorphan',
    'dekstrometorfan',
    'dmp',
    'haloperidol',
    'chlorpromazine',
    'klorpromazin',
    'amitriptyline',
    'amitriptilin',
  ];
  if (ootKeywords.some((k) => norm.includes(k))) {
    return 'oot';
  }

  return 'reguler';
}

/**
 * Find matching Master Drug for a Price Offer
 */
export function findMatchingMasterItem(
  offer: PriceOfferItem,
  masterList: MasterDrugItem[]
): MasterDrugItem | undefined {
  if (!offer.nama) return undefined;

  let bestMatch: MasterDrugItem | undefined = undefined;
  let bestScore = 0;

  for (const m of masterList) {
    const score = scoreDrugMatch(
      { sku: offer.sku, nama: offer.nama },
      {
        sku: m.sku,
        nama: m.nama,
        satuan: m.satuan,
        kemasan: m.kemasan,
        bentukSediaan: m.bentukSediaan,
      }
    );
    if (score >= 0.78 && score > bestScore) {
      bestScore = score;
      bestMatch = m;
    }
  }

  return bestMatch;
}

/**
 * Checks if a distributor / PBF name is invalid, empty, or a generic placeholder.
 * Strictly filters out words like 'Distributor', 'Distributor Utama', 'PBF', '-', etc.
 */
export function isInvalidOrPlaceholderPbf(pbf: string | undefined | null): boolean {
  if (!pbf) return true;
  const trimmed = pbf.trim().toLowerCase();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed === '--' ||
    trimmed === 'n/a' ||
    trimmed === 'na' ||
    trimmed === 'null' ||
    trimmed === 'undefined' ||
    trimmed === 'distributor' ||
    trimmed === 'distributor utama' ||
    trimmed === 'distributor terpilih' ||
    trimmed === 'distributor pbf' ||
    trimmed === 'pbf rekomendasi' ||
    trimmed === 'pbf terpilih' ||
    trimmed === 'pbf' ||
    trimmed === 'tanpa pbf' ||
    trimmed === 'belum diatur' ||
    trimmed === 'supplier' ||
    trimmed === 'suplier'
  ) {
    return true;
  }
  return false;
}

/**
 * Checks if a price offer is valid.
 * An offer is ONLY valid if:
 * 1. It has a non-empty medicine name
 * 2. It has an HNA > 0 (strictly positive price, Rp 0 is not a valid quote)
 * 3. It has a real, user-inputted distributor name (not a generic placeholder)
 */
export function isValidPriceOffer(offer: PriceOfferItem | undefined | null): boolean {
  if (!offer) return false;
  if (!offer.nama || offer.nama.trim().length === 0) return false;
  if (typeof offer.hna !== 'number' || isNaN(offer.hna) || offer.hna <= 0) return false;
  if (isInvalidOrPlaceholderPbf(offer.pbf)) return false;
  return true;
}

/**
 * Find matching Price Offer for a Master Item & PBF.
 * By default filters for valid offers with HNA > 0 and real PBF.
 */
export function findMatchingPriceOffers(
  master: MasterDrugItem,
  priceList: PriceOfferItem[],
  onlyValid = true
): PriceOfferItem[] {
  if (!master.nama) return [];

  const scored: { pl: PriceOfferItem; score: number }[] = [];
  priceList.forEach((pl) => {
    if (onlyValid && !isValidPriceOffer(pl)) return;
    const score = scoreDrugMatch(
      {
        sku: master.sku,
        nama: master.nama,
        satuan: master.satuan,
        kemasan: master.kemasan,
        bentukSediaan: master.bentukSediaan,
      },
      { sku: pl.sku, nama: pl.nama }
    );
    if (score >= 0.78) {
      scored.push({ pl, score });
    }
  });

  if (scored.some((s) => s.score >= 0.85)) {
    return scored.filter((s) => s.score >= 0.85).map((s) => s.pl);
  }
  return scored.map((s) => s.pl);
}

/**
 * Synchronize a single Price Offer into Master List
 * If drug exists in Master: updates SKU, and updates HNA/PBF if better price
 * If drug doesn't exist: automatically registers it in Master List
 */
export function syncOfferToMaster(
  offer: PriceOfferItem,
  currentMasterList: MasterDrugItem[],
  options: { autoCreateMaster?: boolean; updateHnaIfCheaper?: boolean } = {}
): {
  updatedMasterList: MasterDrugItem[];
  matchedMasterItem?: MasterDrugItem;
  createdNewMaster: boolean;
  syncedOffer: PriceOfferItem;
} {
  const { autoCreateMaster = true, updateHnaIfCheaper = true } = options;
  const masterListCopy = [...currentMasterList];
  const matched = findMatchingMasterItem(offer, masterListCopy);
  const today = getLocalIsoDateString();

  let createdNewMaster = false;
  let syncedOffer = { ...offer };
  let targetMaster: MasterDrugItem | undefined = matched;

  // If the offer has an invalid placeholder PBF or non-positive HNA, don't allow it to corrupt Master
  const isOfferValid = isValidPriceOffer(offer);

  if (matched) {
    // Keep SKU synced
    syncedOffer.sku = matched.sku;

    const matchedIdx = masterListCopy.findIndex((m) => m.id === matched.id);
    if (matchedIdx !== -1) {
      const existing = masterListCopy[matchedIdx];
      const offerHpp = offer.hpp || (offer.hna - offer.hna * (offer.diskon / 100)) * 1.11;
      const currentMasterHpp = (existing.hna || 0) * 1.11;

      // Update master price ONLY if offer is valid and cheaper, or if existing master had no valid price/PBF
      const existingHasNoPbf = isInvalidOrPlaceholderPbf(existing.pbf);
      const shouldUpdatePrice =
        isOfferValid &&
        offer.hna > 0 &&
        updateHnaIfCheaper &&
        (existing.hna <= 0 || offerHpp < currentMasterHpp || existingHasNoPbf);

      if (shouldUpdatePrice) {
        const computedFallbackHistoryHpp =
          existing.historyHarga > 0
            ? existing.historyHarga
            : Math.round(offerHpp * 100) / 100;
        const existingValidTgl =
          existing.tanggal && existing.tanggal.trim() !== '' && existing.tanggal.trim() !== '-'
            ? existing.tanggal.trim()
            : '';
        masterListCopy[matchedIdx] = {
          ...existing,
          historyHarga: computedFallbackHistoryHpp,
          hna: offer.hna,
          pbf: !isInvalidOrPlaceholderPbf(offer.pbf) ? offer.pbf.trim() : existing.pbf,
          tanggal: existingValidTgl || offer.tglUpdate || today,
        };
        targetMaster = masterListCopy[matchedIdx];
      }
    }
  } else if (autoCreateMaster && offer.nama.trim().length > 1 && isOfferValid) {
    // Auto-create new Master item only if offer has valid data
    const inferredCategory = inferDrugCategory(offer.nama);
    const newSku = offer.sku && offer.sku.startsWith('SKU-') ? offer.sku : generateSKU(inferredCategory);
    syncedOffer.sku = newSku;

    const newMasterItem: MasterDrugItem = {
      id: 'm_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      sku: newSku,
      nama: offer.nama.trim(),
      kategori: inferredCategory,
      pabrik: '-',
      kemasan: 'Box',
      pbf: !isInvalidOrPlaceholderPbf(offer.pbf) ? offer.pbf.trim() : '-',
      hna: offer.hna > 0 ? offer.hna : 0,
      historyHarga: offer.hpp > 0 ? Math.round(offer.hpp * 100) / 100 : (offer.hna > 0 ? Math.round(offer.hna * ((100 - (offer.diskon || 0)) / 100) * 1.11 * 100) / 100 : 0),
      tanggal: offer.tglUpdate || today,
      stok: offer.stok || 0,
      minStok: 5,
      satuan: 'Box',
    };

    masterListCopy.unshift(newMasterItem);
    targetMaster = newMasterItem;
    createdNewMaster = true;
  }

  return {
    updatedMasterList: masterListCopy,
    matchedMasterItem: targetMaster,
    createdNewMaster,
    syncedOffer,
  };
}

/**
 * Synchronize a Master Item into Price List
 * If Master has a valid user-inputted PBF and HNA > 0, ensures Price List has this distributor quotation
 */
export function syncMasterToPriceList(
  master: MasterDrugItem,
  currentPriceList: PriceOfferItem[]
): {
  updatedPriceList: PriceOfferItem[];
  createdOffer: boolean;
  updatedOffer: boolean;
} {
  // Purge any corrupted offers with placeholder PBF or 0 price
  const priceListCopy = currentPriceList.filter((p) => isValidPriceOffer(p));
  const today = getLocalIsoDateString();

  // Also update SKU & name for all matching price offers
  const matchingOffers = findMatchingPriceOffers(master, priceListCopy, false);
  let updatedOffer = false;

  matchingOffers.forEach((offer) => {
    const idx = priceListCopy.findIndex((p) => p.id === offer.id);
    if (idx !== -1) {
      priceListCopy[idx] = {
        ...priceListCopy[idx],
        sku: master.sku,
        nama: master.nama,
      };
      updatedOffer = true;
    }
  });

  // If Master has a valid PBF and valid HNA > 0, ensure Price List has a quotation
  let createdOffer = false;
  if (master.hna > 0 && !isInvalidOrPlaceholderPbf(master.pbf)) {
    const effectivePbf = master.pbf.trim();

    const existingPbfOffer = priceListCopy.find(
      (p) =>
        (p.sku === master.sku || normalizeDrugName(p.nama) === normalizeDrugName(master.nama)) &&
        p.pbf.toLowerCase().trim() === effectivePbf.toLowerCase().trim()
    );

    if (existingPbfOffer) {
      // Update existing PBF quotation
      const idx = priceListCopy.findIndex((p) => p.id === existingPbfOffer.id);
      if (idx !== -1) {
        const diskon = priceListCopy[idx].diskon || 0;
        const diskonRp = master.hna * (diskon / 100);
        const hpp = (master.hna - diskonRp) * 1.11;

        priceListCopy[idx] = {
          ...priceListCopy[idx],
          sku: master.sku,
          nama: master.nama,
          pbf: effectivePbf,
          hna: master.hna,
          hpp,
          tglUpdate: master.tanggal || today,
        };
        updatedOffer = true;
      }
    } else {
      // Create new PBF quotation with the user-inputted distributor
      const hpp = master.hna * 1.11;
      priceListCopy.unshift({
        id: 'pl_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        sku: master.sku,
        nama: master.nama,
        pbf: effectivePbf,
        hna: master.hna,
        diskon: 0,
        hpp,
        stok: master.stok || 0,
        tglUpdate: master.tanggal || today,
        catatan: 'Sinkronisasi dari Master Obat',
      });
      createdOffer = true;
    }
  }

  return {
    updatedPriceList: priceListCopy,
    createdOffer,
    updatedOffer,
  };
}

/**
 * Full Bidirectional Synchronization
 * - Matches all SKUs
 * - Cleans corrupted placeholder distributors and 0-price quotes
 * - Creates missing Master items from Price List
 * - Creates/updates Price List entries from Master
 * - Updates Master HNA to lowest active valid PBF price
 */
export function performFullMasterPriceSync(
  masterList: MasterDrugItem[],
  priceList: PriceOfferItem[]
): {
  syncedMasterList: MasterDrugItem[];
  syncedPriceList: PriceOfferItem[];
  stats: {
    totalMaster: number;
    totalOffers: number;
    newlyAddedToMaster: number;
    newlyAddedToPriceList: number;
    masterPricesOptimized: number;
    skusUnified: number;
  };
} {
  let currentMaster = [...masterList];
  // Filter out any garbage/placeholder offers
  let currentPrice = priceList.filter((p) => isValidPriceOffer(p));
  let newlyAddedToMaster = 0;
  let newlyAddedToPriceList = 0;
  let masterPricesOptimized = 0;
  let skusUnified = 0;
  const today = getLocalIsoDateString();

  // Step 1: Process each valid Price Offer -> match to Master or create Master item
  currentPrice = currentPrice.map((offer) => {
    const matched = findMatchingMasterItem(offer, currentMaster);
    if (matched) {
      if (offer.sku !== matched.sku) {
        skusUnified++;
      }
      return { ...offer, sku: matched.sku };
    } else if (offer.nama.trim().length > 1 && isValidPriceOffer(offer)) {
      // Create in Master
      const cat = inferDrugCategory(offer.nama);
      const sku = offer.sku && offer.sku.startsWith('SKU-') ? offer.sku : generateSKU(cat);
      const newMaster: MasterDrugItem = {
        id: 'm_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        sku,
        nama: offer.nama.trim(),
        kategori: cat,
        pabrik: '-',
        kemasan: 'Box',
        pbf: !isInvalidOrPlaceholderPbf(offer.pbf) ? offer.pbf.trim() : '-',
        hna: offer.hna > 0 ? offer.hna : 0,
        historyHarga: offer.hpp > 0 ? Math.round(offer.hpp * 100) / 100 : (offer.hna > 0 ? Math.round(offer.hna * ((100 - (offer.diskon || 0)) / 100) * 1.11 * 100) / 100 : 0),
        tanggal: offer.tglUpdate || today,
        stok: offer.stok || 0,
        minStok: 5,
        satuan: 'Box',
      };
      currentMaster.push(newMaster);
      newlyAddedToMaster++;
      return { ...offer, sku };
    }
    return offer;
  });

  // Step 2: Process each Master Item -> sync to Price List and find best PBF price
  currentMaster = currentMaster.map((master) => {
    // If master PBF was corrupted with 'Distributor' or placeholder, clean it
    let cleanMaster = { ...master };
    if (isInvalidOrPlaceholderPbf(cleanMaster.pbf)) {
      cleanMaster.pbf = '-';
    }

    // Find all valid price offers for this drug
    const offers = findMatchingPriceOffers(cleanMaster, currentPrice, true);

    if (offers.length > 0) {
      // Find lowest HPP offer among valid offers
      const sortedOffers = [...offers].sort((a, b) => a.hpp - b.hpp);
      const bestOffer = sortedOffers[0];
      const masterHpp = (cleanMaster.hna || 0) * 1.11;

      // Update only if bestOffer is valid, has positive HPP, and is cheaper (or cleanMaster has no PBF)
      if (
        isValidPriceOffer(bestOffer) &&
        bestOffer.hpp > 0 &&
        (cleanMaster.hna <= 0 || bestOffer.hpp < masterHpp || cleanMaster.pbf === '-')
      ) {
        masterPricesOptimized++;
        const preservedHistoryHarga =
          cleanMaster.historyHarga > 0
            ? cleanMaster.historyHarga
            : Math.round(bestOffer.hpp * 100) / 100;
        const preservedTanggal =
          cleanMaster.tanggal && cleanMaster.tanggal.trim() !== '' && cleanMaster.tanggal.trim() !== '-'
            ? cleanMaster.tanggal.trim()
            : (bestOffer.tglUpdate || today);
        return {
          ...cleanMaster,
          pbf: bestOffer.pbf.trim(),
          historyHarga: preservedHistoryHarga,
          hna: bestOffer.hna,
          tanggal: preservedTanggal,
        };
      }
    } else if (!isInvalidOrPlaceholderPbf(cleanMaster.pbf) && cleanMaster.hna > 0) {
      // Ensure master has at least one offer in price list
      const hpp = cleanMaster.hna * 1.11;
      const alreadyHas = currentPrice.some(
        (p) =>
          (p.sku === cleanMaster.sku || normalizeDrugName(p.nama) === normalizeDrugName(cleanMaster.nama)) &&
          p.pbf.toLowerCase().trim() === cleanMaster.pbf.toLowerCase().trim()
      );
      if (!alreadyHas) {
        currentPrice.push({
          id: 'pl_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          sku: cleanMaster.sku,
          nama: cleanMaster.nama,
          pbf: cleanMaster.pbf.trim(),
          hna: cleanMaster.hna,
          diskon: 0,
          hpp,
          stok: cleanMaster.stok || 0,
          tglUpdate: cleanMaster.tanggal || today,
          catatan: 'Sinkronisasi dari Master Obat',
        });
        newlyAddedToPriceList++;
      }
    }

    return cleanMaster;
  });

  return {
    syncedMasterList: currentMaster,
    syncedPriceList: currentPrice,
    stats: {
      totalMaster: currentMaster.length,
      totalOffers: currentPrice.length,
      newlyAddedToMaster,
      newlyAddedToPriceList,
      masterPricesOptimized,
      skusUnified,
    },
  };
}

/**
 * Grouped Drug Model for organized Price List presentation
 */
export interface GroupedPriceListDrug {
  key: string;
  nama: string;
  sku: string;
  kategori: DrugCategory;
  masterItem?: MasterDrugItem;
  offersCount: number;
  offers: (PriceOfferItem & { isLowest: boolean; savingsRp: number })[];
  lowestOffer: PriceOfferItem;
  highestOffer: PriceOfferItem;
  lowestHpp: number;
  highestHpp: number;
  priceSpreadRp: number;
  priceSpreadPct: number;
  masterHpp: number;
  savingsVsMasterRp: number;
  savingsVsMasterPct: number;
  isMasterCheaper: boolean;
  totalPbfStock: number;
}

/**
 * Group Price List by Drug / Master SKU
 * - Ensures only valid offers (with positive prices and valid, non-placeholder PBF) are displayed.
 * - Guarantees that any user-inputted distributor & price from the Master Drug List is included in the comparison!
 * - Never shows fake "Distributor, Rp 0" as the lowest offer!
 */
export function groupPriceListByDrug(
  priceList: PriceOfferItem[],
  masterList: MasterDrugItem[]
): GroupedPriceListDrug[] {
  const map = new Map<string, PriceOfferItem[]>();
  const today = getLocalIsoDateString();

  // 1. Filter out invalid or placeholder offers
  const validOffers = (priceList || []).filter((offer) => isValidPriceOffer(offer));

  // 2. Group valid price list items by drug SKU or normalized name
  validOffers.forEach((offer) => {
    if (!offer.nama) return;
    const key = offer.sku && offer.sku.startsWith('SKU-') ? offer.sku : normalizeDrugName(offer.nama);
    const list = map.get(key) || [];
    list.push(offer);
    map.set(key, list);
  });

  // 3. For EVERY Master Drug item, guarantee that its user-inputted distributor is included
  masterList.forEach((master) => {
    const key = master.sku || normalizeDrugName(master.nama);
    const currentList = map.get(key) || [];

    // If master has a valid, non-placeholder PBF and HNA > 0, make sure it is in currentList
    if (master.hna > 0 && !isInvalidOrPlaceholderPbf(master.pbf)) {
      const pbfClean = master.pbf.trim();
      const alreadyHasOfferFromThisPbf = currentList.some(
        (o) => o.pbf.trim().toLowerCase() === pbfClean.toLowerCase()
      );
      if (!alreadyHasOfferFromThisPbf) {
        currentList.push({
          id: 'm_sync_' + master.id,
          sku: master.sku,
          nama: master.nama,
          pbf: pbfClean,
          hna: master.hna,
          diskon: 0,
          hpp: Math.round(master.hna * 1.11),
          stok: master.stok || 0,
          tglUpdate: master.tanggal || today,
          catatan: 'Sinkronisasi dari Master Obat',
        });
      }
    }

    // Even if it has no offers yet, put in map so Master drug can be represented
    if (!map.has(key)) {
      map.set(key, currentList);
    }
  });

  const result: GroupedPriceListDrug[] = [];

  map.forEach((offers, key) => {
    // Find master drug
    const firstOffer = offers[0];
    const master =
      masterList.find((m) => m.sku === key) ||
      (firstOffer?.sku ? masterList.find((m) => m.sku === firstOffer.sku) : undefined) ||
      (firstOffer?.nama ? masterList.find((m) => normalizeDrugName(m.nama) === normalizeDrugName(firstOffer.nama)) : undefined) ||
      (firstOffer ? findMatchingMasterItem(firstOffer, masterList) : undefined);

    const nama = master ? master.nama : (firstOffer?.nama || key);
    const sku = master ? master.sku : (firstOffer?.sku || 'SKU-BELUM-TERDAFTAR');
    const kategori: DrugCategory = master ? master.kategori : inferDrugCategory(nama);
    const masterHpp = master ? Math.round((master.hna || 0) * 1.11) : 0;

    // Filter offers again to ensure only strictly valid offers
    const validDrugOffers = offers.filter((o) => isValidPriceOffer(o));

    if (validDrugOffers.length === 0) {
      // If no valid price offers exist, construct a clean fallback representation using master data if available
      const fallbackPbf = (master && !isInvalidOrPlaceholderPbf(master.pbf)) ? master.pbf.trim() : '-';
      const fallbackHna = master?.hna || 0;
      const fallbackHpp = masterHpp;
      const dummyOffer: PriceOfferItem = {
        id: 'no_offer_' + (master?.id || key),
        sku,
        nama,
        pbf: fallbackPbf,
        hna: fallbackHna,
        diskon: 0,
        hpp: fallbackHpp,
        stok: master?.stok || 0,
        tglUpdate: master?.tanggal || today,
        catatan: fallbackPbf !== '-' ? 'Data PBF dari Master Obat' : 'Belum ada data penawaran PBF',
      };

      result.push({
        key,
        nama,
        sku,
        kategori,
        masterItem: master,
        offersCount: 0,
        offers: [],
        lowestOffer: dummyOffer,
        highestOffer: dummyOffer,
        lowestHpp: fallbackHpp,
        highestHpp: fallbackHpp,
        priceSpreadRp: 0,
        priceSpreadPct: 0,
        masterHpp,
        savingsVsMasterRp: 0,
        savingsVsMasterPct: 0,
        isMasterCheaper: true,
        totalPbfStock: master?.stok || 0,
      });
      return;
    }

    // Sort valid offers ascending by HPP
    const sorted = [...validDrugOffers].sort((a, b) => a.hpp - b.hpp);
    const lowestOffer = sorted[0];
    const highestOffer = sorted[sorted.length - 1];
    const lowestHpp = Math.round(lowestOffer.hpp);
    const highestHpp = Math.round(highestOffer.hpp);
    const priceSpreadRp = Math.max(0, highestHpp - lowestHpp);
    const priceSpreadPct = highestHpp > 0 ? (priceSpreadRp / highestHpp) * 100 : 0;

    const savingsVsMasterRp = masterHpp > 0 && lowestHpp < masterHpp ? masterHpp - lowestHpp : 0;
    const savingsVsMasterPct = masterHpp > 0 ? (savingsVsMasterRp / masterHpp) * 100 : 0;
    const isMasterCheaper = masterHpp > 0 && masterHpp <= lowestHpp;

    const totalPbfStock = validDrugOffers.reduce((acc, curr) => acc + (curr.stok || 0), 0);

    const enrichedOffers = sorted.map((o) => ({
      ...o,
      isLowest: o.id === lowestOffer.id,
      savingsRp: Math.max(0, highestHpp - Math.round(o.hpp)),
    }));

    result.push({
      key,
      nama,
      sku,
      kategori,
      masterItem: master,
      offersCount: validDrugOffers.length,
      offers: enrichedOffers,
      lowestOffer,
      highestOffer,
      lowestHpp,
      highestHpp,
      priceSpreadRp,
      priceSpreadPct,
      masterHpp,
      savingsVsMasterRp,
      savingsVsMasterPct,
      isMasterCheaper,
      totalPbfStock,
    });
  });

  // Sort by drug name
  result.sort((a, b) => a.nama.localeCompare(b.nama));
  return result;
}

/**
 * Group Price List by Distributor / PBF
 */
export interface GroupedPriceListPbf {
  pbfName: string;
  contact?: string;
  offersCount: number;
  offers: PriceOfferItem[];
  avgDiscount: number;
  totalStock: number;
  lowestPriceCount: number;
}

export function groupPriceListByPbf(
  priceList: PriceOfferItem[],
  masterList: MasterDrugItem[]
): GroupedPriceListPbf[] {
  const pbfMap = new Map<string, PriceOfferItem[]>();
  const lowestHppByDrug = new Map<string, number>();

  // Filter only strictly valid offers
  const validOffers = (priceList || []).filter((p) => isValidPriceOffer(p));

  // Determine lowest HPP per drug
  validOffers.forEach((p) => {
    const key = normalizeDrugName(p.nama);
    const currentMin = lowestHppByDrug.get(key) ?? Infinity;
    if (p.hpp < currentMin) {
      lowestHppByDrug.set(key, p.hpp);
    }
  });

  // Group by PBF (strictly excluding placeholder words)
  validOffers.forEach((offer) => {
    if (isInvalidOrPlaceholderPbf(offer.pbf)) return;
    const pbf = offer.pbf.trim();
    const list = pbfMap.get(pbf) || [];
    list.push(offer);
    pbfMap.set(pbf, list);
  });

  const result: GroupedPriceListPbf[] = [];

  pbfMap.forEach((offers, pbfName) => {
    const contact = offers.find((o) => o.kontakPbf)?.kontakPbf;
    const totalDiscount = offers.reduce((sum, o) => sum + (o.diskon || 0), 0);
    const avgDiscount = offers.length > 0 ? totalDiscount / offers.length : 0;
    const totalStock = offers.reduce((sum, o) => sum + (o.stok || 0), 0);

    let lowestPriceCount = 0;
    offers.forEach((o) => {
      const key = normalizeDrugName(o.nama);
      const lowest = lowestHppByDrug.get(key);
      if (lowest !== undefined && Math.abs(o.hpp - lowest) < 1) {
        lowestPriceCount++;
      }
    });

    result.push({
      pbfName,
      contact,
      offersCount: offers.length,
      offers: offers.sort((a, b) => a.nama.localeCompare(b.nama)),
      avgDiscount,
      totalStock,
      lowestPriceCount,
    });
  });

  // Sort by count descending
  result.sort((a, b) => b.offersCount - a.offersCount);
  return result;
}

/**
 * Summary stats for Master and Price List sync
 */
export function getMasterPriceSyncSummary(
  masterList: MasterDrugItem[],
  priceList: PriceOfferItem[]
) {
  let syncedMasterCount = 0;
  let cheaperOfferCount = 0;
  let totalSavingsPotentialRp = 0;

  const masterDetails = masterList.map((m) => {
    const offers = findMatchingPriceOffers(m, priceList);
    const hasOffers = offers.length > 0;
    if (hasOffers) syncedMasterCount++;

    let lowestHpp = (m.hna || 0) * 1.11;
    let bestPbf = m.pbf;
    let savingsRp = 0;
    let savingsPct = 0;
    let hasCheaperOffer = false;

    if (hasOffers) {
      const sorted = [...offers].sort((a, b) => a.hpp - b.hpp);
      const best = sorted[0];
      lowestHpp = Math.round(best.hpp);
      bestPbf = best.pbf;

      const currentMasterHpp = Math.round((m.hna || 0) * 1.11);
      if (lowestHpp < currentMasterHpp) {
        hasCheaperOffer = true;
        cheaperOfferCount++;
        savingsRp = currentMasterHpp - lowestHpp;
        savingsPct = (savingsRp / currentMasterHpp) * 100;
        totalSavingsPotentialRp += savingsRp;
      }
    }

    return {
      masterItem: m,
      offersCount: offers.length,
      offers,
      lowestHpp,
      bestPbf,
      hasOffers,
      hasCheaperOffer,
      savingsRp,
      savingsPct,
    };
  });

  const syncPercentage = masterList.length > 0 ? Math.round((syncedMasterCount / masterList.length) * 100) : 0;

  return {
    totalMaster: masterList.length,
    totalPriceOffers: priceList.length,
    syncedMasterCount,
    syncPercentage,
    cheaperOfferCount,
    totalSavingsPotentialRp,
    masterDetails,
  };
}

export interface DrugSuggestion {
  nama: string;
  sku: string;
  kategori: DrugCategory;
  pabrik: string;
  kemasan: string;
  satuan: string;
  pbf: string;
  hna: number;
  diskon: number;
  stok: number;
  source: 'master' | 'pricelist' | 'both';
  offersCount: number;
  matchedMaster?: MasterDrugItem;
  matchedOffer?: PriceOfferItem;
}

/**
 * Quick search across both Master Data and Price List to provide instant
 * cross-filling recommendations when adding or editing medicines.
 */
export function searchDrugSuggestions(
  query: string,
  masterList: MasterDrugItem[],
  priceList: PriceOfferItem[],
  limit = 8
): DrugSuggestion[] {
  if (!query || query.trim().length < 1) return [];
  const q = query.trim().toLowerCase();
  const suggestions: DrugSuggestion[] = [];
  const seenKeys = new Set<string>();

  // 1. Search Master Items
  masterList.forEach((m) => {
    const matchName = m.nama.toLowerCase().includes(q);
    const matchSku = m.sku && m.sku.toLowerCase().includes(q);
    const matchPabrik = m.pabrik && m.pabrik.toLowerCase().includes(q);
    const matchPbf = m.pbf && m.pbf.toLowerCase().includes(q);

    if (matchName || matchSku || matchPabrik || matchPbf) {
      const matchingOffers = findMatchingPriceOffers(m, priceList, true);
      const sortedOffers = [...matchingOffers].sort((a, b) => a.hpp - b.hpp);
      const bestOffer = sortedOffers[0];

      const mClean = normalizeDrugName(parseDrugNameAndDosage(m.nama).cleanNama) || normalizeDrugName(m.nama);
      const mDesc = resolveEffectiveDosageDescriptor({ nama: m.nama, satuan: m.satuan, kemasan: m.kemasan });
      const norm = `${mClean}__${mDesc.clinicalForm || mDesc.containerUnit || ''}`;
      seenKeys.add(norm);

      const validMasterPbf = !isInvalidOrPlaceholderPbf(m.pbf) ? m.pbf.trim() : '-';
      const bestPbf = bestOffer && !isInvalidOrPlaceholderPbf(bestOffer.pbf) ? bestOffer.pbf.trim() : validMasterPbf;
      const bestHna = bestOffer && bestOffer.hna > 0 ? bestOffer.hna : m.hna || 0;

      suggestions.push({
        nama: m.nama,
        sku: m.sku,
        kategori: m.kategori || 'reguler',
        pabrik: m.pabrik || '-',
        kemasan: m.kemasan || 'Box',
        satuan: m.satuan || 'Box',
        pbf: bestPbf,
        hna: bestHna,
        diskon: bestOffer ? bestOffer.diskon : 0,
        stok: m.stok || (bestOffer?.stok ?? 0),
        source: matchingOffers.length > 0 ? 'both' : 'master',
        offersCount: matchingOffers.length,
        matchedMaster: m,
        matchedOffer: bestOffer,
      });
    }
  });

  // 2. Search Price List Items not yet included (strictly valid offers only)
  priceList.forEach((p) => {
    if (!isValidPriceOffer(p)) return;
    const pClean = normalizeDrugName(parseDrugNameAndDosage(p.nama).cleanNama) || normalizeDrugName(p.nama);
    const pDesc = resolveEffectiveDosageDescriptor({ nama: p.nama });
    const norm = `${pClean}__${pDesc.clinicalForm || pDesc.containerUnit || ''}`;
    if (!seenKeys.has(norm)) {
      const matchName = p.nama.toLowerCase().includes(q);
      const matchPbf = p.pbf && p.pbf.toLowerCase().includes(q);
      const matchSku = p.sku && p.sku.toLowerCase().includes(q);

      if (matchName || matchPbf || matchSku) {
        const matched = findMatchingMasterItem(p, masterList);
        seenKeys.add(norm);

        suggestions.push({
          nama: p.nama,
          sku: p.sku || (matched ? matched.sku : generateSKU(inferDrugCategory(p.nama))),
          kategori: matched ? matched.kategori : inferDrugCategory(p.nama),
          pabrik: matched ? matched.pabrik : '-',
          kemasan: matched ? matched.kemasan : 'Box',
          satuan: matched ? matched.satuan : 'Box',
          pbf: p.pbf.trim(),
          hna: p.hna,
          diskon: p.diskon || 0,
          stok: p.stok || (matched?.stok ?? 0),
          source: matched ? 'both' : 'pricelist',
          offersCount: 1,
          matchedMaster: matched,
          matchedOffer: p,
        });
      }
    }
  });

  return suggestions.slice(0, limit);
}

