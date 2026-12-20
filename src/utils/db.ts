import { AppStateData, DefektaItem, DrugCalculationRow, DrugCategory, MasterDrugItem, PriceOfferItem, PurchaseHistoryItem, LocalVaultFile, PharmacyProfile, SupplierItem, UsulanObatItem } from '../types';

export const DEFAULT_OUTLETS_LIST: string[] = [];

export const DEFAULT_USULAN_OBAT_ITEMS: UsulanObatItem[] = [];

export const DEFAULT_PHARMACY_PROFILES: PharmacyProfile[] = [
  {
    id: 'apt_1',
    namaApotek: 'Apotek Sehat Sejahtera',
    alamatApotek: 'Jl. Merdeka No. 45, Jakarta Pusat',
    sipaNo: '19880412/SIPA_31.71/2024/2.1',
    namaApoteker: 'apt. Setefanus Henry, S.Farm.',
    telepon: '021-3456789 / 0812-9988-7766',
    siaNo: '503/0012/SIA/DPMPTSP/2023',
    kota: 'Jakarta Pusat',
    isDefault: true,
  },
];

export const DEFAULT_SUPPLIERS: SupplierItem[] = [];

export const DEFAULT_DEFEKTA_ITEMS: DefektaItem[] = [];

export const DEFAULT_UNITS_LIST: string[] = [
  'Box',
  'Botol',
  'Strip',
  'Tablet',
  'Kapsul',
  'Tube',
  'Vial',
  'Ampul',
  'Pcs',
  'Sachet',
  'Roll',
  'Pot',
  'Supp',
  'Blister',
  'Flash',
  'Pen',
  'Pack',
  'Jerigen',
  'Plester',
  'Kaplet',
  'Flacon',
  'Doos',
];

export const DEFAULT_INITIAL_STATE: AppStateData = {
  rows: {
    reguler: [],
    prekursor: [],
    oot: [],
    retur: [],
  },
  diskonCOD: {
    reguler: 0,
    prekursor: 0,
    oot: 0,
    retur: 0,
  },
  targetPbfOrder: {
    reguler: '',
    prekursor: '',
    oot: '',
    retur: '',
  },
  masterList: [],
  defektaList: [],
  priceList: [],
  history: [],
  vaultFiles: [],
  usulanObatList: [],
  outletsList: [],
  pharmacyProfiles: DEFAULT_PHARMACY_PROFILES,
  activePharmacyId: 'apt_1',
  suppliers: [],
  unitsList: DEFAULT_UNITS_LIST,
  settings: {
    namaApotek: 'Apotek Sehat Sejahtera',
    alamatApotek: 'Jl. Merdeka No. 45, Jakarta Pusat',
    sipaNo: '19880412/SIPA_31.71/2024/2.1',
    namaApoteker: 'apt. Setefanus Henry, S.Farm.',
    autoSaveInterval: 30,
    ppnRate: 11,
  },
};

const STORAGE_KEY = 'apotek_pembelian_obat_v4';

const DUMMY_SAMPLE_IDS = new Set([
  'r_reg_1', 'r_reg_2', 'r_reg_3',
  'r_pre_1', 'r_pre_2',
  'r_oot_1', 'r_oot_2',
  'r_ret_1',
  'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8',
  'def_1', 'def_2', 'def_3',
  'pl1', 'pl2', 'pl3', 'pl4', 'pl5',
  'h1', 'h2', 'h3',
  'usul_1', 'usul_2', 'usul_3', 'usul_4', 'usul_5', 'usul_6',
  'sup_1', 'sup_2', 'sup_3', 'sup_4', 'sup_5', 'sup_6',
  'vf_1', 'vf_2',
  'apt_2', 'apt_3',
]);

const SAMPLE_OUTLETS = new Set([
  'Apotek Sehat Sejahtera (Pusat)',
  'Apotek Farma Medika 24',
  'Klinik Pratama Sentosa',
  'Apotek Cabang Sudirman',
  'Depo Rawat Jalan',
  'Instalasi Farmasi IGD',
]);

export function loadAppState(): AppStateData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const profiles: PharmacyProfile[] = (parsed.pharmacyProfiles && parsed.pharmacyProfiles.length > 0
        ? parsed.pharmacyProfiles
        : DEFAULT_PHARMACY_PROFILES
      ).filter((p: PharmacyProfile) => !DUMMY_SAMPLE_IDS.has(p.id));
      
      const activeId = parsed.activePharmacyId || profiles[0]?.id || 'apt_1';
      const activeProfile = profiles.find((p) => p.id === activeId) || profiles[0];

      const isInvalidPbf = (name: string | undefined | null) => {
        if (!name) return true;
        const norm = name.trim().toLowerCase();
        return (
          !norm ||
          norm === '-' ||
          norm === '--' ||
          norm === 'n/a' ||
          norm === 'distributor' ||
          norm === 'distributor utama' ||
          norm === 'distributor terpilih' ||
          norm === 'distributor pbf' ||
          norm === 'pbf' ||
          norm === 'tanpa pbf'
        );
      };

      // Clean loaded suppliers to remove uninputted/placeholder distributors and sample suppliers
      const rawSuppliers: SupplierItem[] = Array.isArray(parsed.suppliers) ? parsed.suppliers : [];
      const cleanSuppliers = rawSuppliers.filter((s) => !isInvalidPbf(s.nama) && !DUMMY_SAMPLE_IDS.has(s.id));

      // Clean loaded master list
      const rawMaster: MasterDrugItem[] = Array.isArray(parsed.masterList) ? parsed.masterList : [];
      const cleanMaster = rawMaster
        .filter((m) => !DUMMY_SAMPLE_IDS.has(m.id))
        .map((m) => ({
          ...m,
          pbf: isInvalidPbf(m.pbf) ? '-' : m.pbf.trim(),
          kategori: (m.kategori as any) === 'retur barang' ? 'retur' : m.kategori || 'reguler',
        }));

      // Clean loaded price list
      const rawPriceList: PriceOfferItem[] = Array.isArray(parsed.priceList) ? parsed.priceList : [];
      const cleanPriceList = rawPriceList.filter((p) => p.hna > 0 && !isInvalidPbf(p.pbf) && !DUMMY_SAMPLE_IDS.has(p.id));

      // Clean history categories
      const rawHistory: PurchaseHistoryItem[] = Array.isArray(parsed.history) ? parsed.history : [];
      const cleanHistory = rawHistory
        .filter((h) => !DUMMY_SAMPLE_IDS.has(h.id))
        .map((h) => ({
          ...h,
          kategori: (h.kategori as any) === 'retur barang' ? 'retur' : h.kategori || 'reguler',
        }));

      // Clean rows (calculation sheets)
      const cleanRows: Record<DrugCategory, DrugCalculationRow[]> = {
        reguler: Array.isArray(parsed.rows?.reguler)
          ? parsed.rows.reguler.filter((r: DrugCalculationRow) => !DUMMY_SAMPLE_IDS.has(r.id))
          : [],
        prekursor: Array.isArray(parsed.rows?.prekursor)
          ? parsed.rows.prekursor.filter((r: DrugCalculationRow) => !DUMMY_SAMPLE_IDS.has(r.id))
          : [],
        oot: Array.isArray(parsed.rows?.oot)
          ? parsed.rows.oot.filter((r: DrugCalculationRow) => !DUMMY_SAMPLE_IDS.has(r.id))
          : [],
        retur: Array.isArray(parsed.rows?.retur)
          ? parsed.rows.retur.filter((r: DrugCalculationRow) => !DUMMY_SAMPLE_IDS.has(r.id))
          : [],
      };

      const cleanDefekta: DefektaItem[] = (Array.isArray(parsed.defektaList) ? parsed.defektaList : [])
        .filter((d: DefektaItem) => !DUMMY_SAMPLE_IDS.has(d.id));

      const cleanUsulan: UsulanObatItem[] = (Array.isArray(parsed.usulanObatList) ? parsed.usulanObatList : [])
        .filter((u: UsulanObatItem) => !DUMMY_SAMPLE_IDS.has(u.id));

      const cleanVault: LocalVaultFile[] = (Array.isArray(parsed.vaultFiles) ? parsed.vaultFiles : [])
        .filter((v: LocalVaultFile) => !DUMMY_SAMPLE_IDS.has(v.id))
        .map((v: LocalVaultFile) => {
          if (v.jsonData && typeof v.jsonData === 'object' && 'vaultFiles' in v.jsonData) {
            const { vaultFiles: _omit, ...restJson } = v.jsonData;
            return { ...v, jsonData: restJson };
          }
          return v;
        });

      const cleanOutlets = (Array.isArray(parsed.outletsList) ? parsed.outletsList : [])
        .filter((o: string) => !SAMPLE_OUTLETS.has(o));

      const cleanProfiles = profiles.length > 0 ? profiles : DEFAULT_PHARMACY_PROFILES;

      const loadedState: AppStateData = {
        ...DEFAULT_INITIAL_STATE,
        ...parsed,
        pharmacyProfiles: cleanProfiles,
        activePharmacyId: activeId,
        history: cleanHistory,
        masterList: cleanMaster,
        priceList: cleanPriceList,
        suppliers: cleanSuppliers,
        unitsList: parsed.unitsList && Array.isArray(parsed.unitsList) && parsed.unitsList.length > 0 ? parsed.unitsList : DEFAULT_UNITS_LIST,
        defektaList: cleanDefekta,
        usulanObatList: cleanUsulan,
        vaultFiles: cleanVault,
        outletsList: cleanOutlets,
        rows: cleanRows,
        diskonCOD: {
          ...DEFAULT_INITIAL_STATE.diskonCOD,
          ...(parsed.diskonCOD || {}),
          retur: parsed.diskonCOD?.retur ?? 0,
        },
        targetPbfOrder: {
          ...DEFAULT_INITIAL_STATE.targetPbfOrder,
          ...(parsed.targetPbfOrder || {}),
          retur: parsed.targetPbfOrder?.retur || '',
        },
        settings: {
          ...DEFAULT_INITIAL_STATE.settings,
          ...(parsed.settings || {}),
          namaApotek: activeProfile?.namaApotek || parsed.settings?.namaApotek || DEFAULT_INITIAL_STATE.settings.namaApotek,
          alamatApotek: activeProfile?.alamatApotek || parsed.settings?.alamatApotek || DEFAULT_INITIAL_STATE.settings.alamatApotek,
          sipaNo: activeProfile?.sipaNo || parsed.settings?.sipaNo || DEFAULT_INITIAL_STATE.settings.sipaNo,
          namaApoteker: activeProfile?.namaApoteker || parsed.settings?.namaApoteker || DEFAULT_INITIAL_STATE.settings.namaApoteker,
        },
      };

      // Only rewrite localStorage if dummy/sample data was actually purged on this boot
      const rawProfilesLen = Array.isArray(parsed.pharmacyProfiles) ? parsed.pharmacyProfiles.length : 0;
      const rawDefektaLen = Array.isArray(parsed.defektaList) ? parsed.defektaList.length : 0;
      const rawUsulanLen = Array.isArray(parsed.usulanObatList) ? parsed.usulanObatList.length : 0;
      const rawVaultLen = Array.isArray(parsed.vaultFiles) ? parsed.vaultFiles.length : 0;
      const rawOutletsLen = Array.isArray(parsed.outletsList) ? parsed.outletsList.length : 0;
      const needsPurgeWrite =
        (rawProfilesLen > 0 && profiles.length !== rawProfilesLen) ||
        cleanSuppliers.length !== rawSuppliers.length ||
        cleanMaster.length !== rawMaster.length ||
        cleanPriceList.length !== rawPriceList.length ||
        cleanHistory.length !== rawHistory.length ||
        cleanDefekta.length !== rawDefektaLen ||
        cleanUsulan.length !== rawUsulanLen ||
        cleanVault.length !== rawVaultLen ||
        cleanOutlets.length !== rawOutletsLen;

      if (needsPurgeWrite) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(loadedState));
        } catch {
          // ignore storage errors
        }
      }

      return loadedState;
    }
  } catch (err) {
    console.error('Error loading app state from localStorage:', err);
  }
  return DEFAULT_INITIAL_STATE;
}

export function saveAppState(state: AppStateData): void {
  try {
    const sanitizedVault = (state.vaultFiles || []).map((v) => {
      if (v.jsonData && typeof v.jsonData === 'object' && 'vaultFiles' in v.jsonData) {
        const { vaultFiles: _omit, ...restJson } = v.jsonData;
        return { ...v, jsonData: restJson };
      }
      return v;
    });
    const stateToPersist: AppStateData = {
      ...state,
      vaultFiles: sanitizedVault,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToPersist));
  } catch (err) {
    console.error('Error saving app state to localStorage:', err);
  }
}

export function normalizeUnit(rawUnit: string): string {
  if (!rawUnit) return '';
  const trimmed = rawUnit.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function getAllDistinctUnits(appState: AppStateData): string[] {
  const set = new Set<string>();

  // 1. Saved unitsList
  if (appState.unitsList && Array.isArray(appState.unitsList)) {
    appState.unitsList.forEach((u) => {
      const norm = normalizeUnit(u);
      if (norm) set.add(norm);
    });
  }

  // 2. Default units
  DEFAULT_UNITS_LIST.forEach((u) => {
    const norm = normalizeUnit(u);
    if (norm) set.add(norm);
  });

  // 3. From Master list
  if (appState.masterList) {
    appState.masterList.forEach((m) => {
      if (m.satuan) set.add(normalizeUnit(m.satuan));
      if (m.kemasan) {
        const words = m.kemasan.split(/[\s/@,.-]+/);
        words.forEach((w) => {
          const nw = normalizeUnit(w);
          if (DEFAULT_UNITS_LIST.some((def) => def.toLowerCase() === nw.toLowerCase())) {
            set.add(nw);
          }
        });
      }
    });
  }

  // 4. From Usulan Obat list
  if (appState.usulanObatList) {
    appState.usulanObatList.forEach((u) => {
      if (u.satuan) set.add(normalizeUnit(u.satuan));
    });
  }

  // 5. From Defekta list
  if (appState.defektaList) {
    appState.defektaList.forEach((d) => {
      if (d.satuan) set.add(normalizeUnit(d.satuan));
    });
  }

  // 6. From calculation rows
  if (appState.rows) {
    Object.values(appState.rows).forEach((rowArr) => {
      if (Array.isArray(rowArr)) {
        rowArr.forEach((r) => {
          if (r.satuan) set.add(normalizeUnit(r.satuan));
          if (r.kemasan && !r.kemasan.includes(' ')) {
            set.add(normalizeUnit(r.kemasan));
          }
        });
      }
    });
  }

  return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b, 'id'));
}

export function generateSupplierCode(nama: string, existingSuppliers: SupplierItem[]): string {
  const clean = nama.replace(/^(pt\.|pt|cv\.|cv|ud\.|ud|pbf\.|pbf)\s*/i, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  let baseCode = '';
  if (words.length >= 2) {
    baseCode = (words[0].substring(0, 3) + words[1].substring(0, 3)).toUpperCase();
  } else if (words.length === 1) {
    baseCode = words[0].substring(0, 6).toUpperCase();
  } else {
    baseCode = 'PBF';
  }
  baseCode = baseCode.replace(/[^A-Z0-9]/g, '');
  if (!baseCode) baseCode = 'PBF';

  let candidate = `PBF-${baseCode}`;
  let counter = 1;
  const codes = new Set((existingSuppliers || []).map((s) => s.kode.toUpperCase()));
  while (codes.has(candidate.toUpperCase())) {
    candidate = `PBF-${baseCode}-${counter}`;
    counter++;
  }
  return candidate;
}

export function autoRegisterSupplierHelper(
  pbfName: string,
  currentSuppliers: SupplierItem[],
  meta?: Partial<SupplierItem>
): { updatedSuppliers: SupplierItem[]; newSupplier: SupplierItem | null } {
  if (!pbfName) return { updatedSuppliers: currentSuppliers, newSupplier: null };
  const trimmed = pbfName.trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed === '--' ||
    lower === 'n/a' ||
    lower === 'distributor' ||
    lower === 'distributor utama' ||
    lower === 'distributor terpilih' ||
    lower === 'distributor pbf' ||
    lower === 'pbf rekomendasi' ||
    lower === 'pbf terpilih' ||
    lower === 'pbf' ||
    lower === 'tanpa pbf'
  ) {
    return { updatedSuppliers: currentSuppliers, newSupplier: null };
  }

  const existing = (currentSuppliers || []).find(
    (s) =>
      s.nama.toLowerCase() === trimmed.toLowerCase() ||
      s.kode.toLowerCase() === trimmed.toLowerCase()
  );

  if (existing) {
    return { updatedSuppliers: currentSuppliers, newSupplier: null };
  }

  const newSupplier: SupplierItem = {
    id: 'sup_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
    kode: generateSupplierCode(trimmed, currentSuppliers || []),
    nama: trimmed,
    alamat: meta?.alamat || 'Terdaftar Otomatis via Input Transaksi/Obat',
    salesNama: meta?.salesNama || '-',
    salesKontak: meta?.salesKontak || '-',
    tempoHari: meta?.tempoHari ?? 30,
    minOrder: meta?.minOrder ?? 0,
    diskonCODDefault: meta?.diskonCODDefault ?? 0,
    catatan: meta?.catatan || 'Otomatis tersinkronisasi saat pengetikan manual.',
    isAutoRegistered: true,
  };

  return {
    updatedSuppliers: [newSupplier, ...(currentSuppliers || [])],
    newSupplier,
  };
}

export function syncAllDetectedPbfs(appState: AppStateData): {
  updatedSuppliers: SupplierItem[];
  newlyAddedCount: number;
  newPbfNames: string[];
} {
  const pbfSet = new Set<string>();

  const isInvalid = (name: string | undefined | null) => {
    if (!name) return true;
    const l = name.trim().toLowerCase();
    return (
      !l ||
      l === '-' ||
      l === '--' ||
      l === 'n/a' ||
      l === 'distributor' ||
      l === 'distributor utama' ||
      l === 'distributor terpilih' ||
      l === 'distributor pbf' ||
      l === 'pbf rekomendasi' ||
      l === 'pbf terpilih' ||
      l === 'pbf' ||
      l === 'tanpa pbf'
    );
  };

  // 1. From Master list
  appState.masterList?.forEach((m) => {
    if (m.pbf && !isInvalid(m.pbf)) pbfSet.add(m.pbf.trim());
  });

  // 2. From Price list
  appState.priceList?.forEach((p) => {
    if (p.pbf && !isInvalid(p.pbf)) pbfSet.add(p.pbf.trim());
  });

  // 3. From History
  appState.history?.forEach((h) => {
    if (h.pbf && !isInvalid(h.pbf)) pbfSet.add(h.pbf.trim());
  });

  // 4. From Rows
  if (appState.rows) {
    Object.values(appState.rows).forEach((rowArr) => {
      rowArr?.forEach((r) => {
        if (r.pbf && !isInvalid(r.pbf)) pbfSet.add(r.pbf.trim());
      });
    });
  }

  // 5. From Usulan Obat
  appState.usulanObatList?.forEach((u) => {
    if (u.pbf && !isInvalid(u.pbf)) pbfSet.add(u.pbf.trim());
  });

  let workingSuppliers = [...(appState.suppliers || [])].filter((s) => !isInvalid(s.nama));
  const newNames: string[] = [];

  pbfSet.forEach((name) => {
    const res = autoRegisterSupplierHelper(name, workingSuppliers);
    if (res.newSupplier) {
      workingSuppliers = res.updatedSuppliers;
      newNames.push(name);
    }
  });

  return {
    updatedSuppliers: workingSuppliers,
    newlyAddedCount: newNames.length,
    newPbfNames: newNames,
  };
}

export function generateSKU(kategori: DrugCategory = 'reguler', _nama?: string): string {
  const prefix =
    kategori === 'prekursor'
      ? 'PRE'
      : kategori === 'oot'
      ? 'OOT'
      : kategori === 'retur'
      ? 'RET'
      : 'REG';
  const randomCode = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `SKU-${prefix}-${randomCode}`;
}

export function createEmptyCalculationRow(kategori: DrugCategory = 'reguler', preset: Partial<DrugCalculationRow> = {}): DrugCalculationRow {
  const isPpn = preset.includePpn !== false;
  const hna = preset.hna || (preset.hnaPlusPpn ? (isPpn ? Math.round(preset.hnaPlusPpn / 1.11) : preset.hnaPlusPpn) : 0);
  const diskonPct = preset.diskonPct || 0;
  const discFactor = (100 - diskonPct) / 100;
  const nettoHna = hna * discFactor;
  const hargaJadi = preset.hargaJadi || Math.round(isPpn ? nettoHna * 1.11 : nettoHna);

  return {
    id: 'row_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
    sku: preset.sku || generateSKU(kategori),
    nama: preset.nama || '',
    includePpn: isPpn,
    hnaPlusPpn: preset.hnaPlusPpn || (preset.hna ? (isPpn ? Math.round(preset.hna * 1.11) : preset.hna) : 0),
    hna,
    diskonPct,
    hargaJadi,
    minta: preset.minta || 1,
    beli: preset.beli || preset.minta || 1,
    pabrik: preset.pabrik || '',
    kemasan: preset.kemasan || '',
    pbf: preset.pbf || '',
    historyHarga: preset.historyHarga || preset.hna || 0,
    tanggal: preset.tanggal || '',
    stok: preset.stok || 0,
    catatan: preset.catatan || '',
  };
}

export function createEmptyDefektaItem(preset: Partial<DefektaItem> = {}): DefektaItem {
  const kat: DrugCategory = preset.kategori || 'reguler';
  return {
    id: 'def_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
    sku: preset.sku || generateSKU(kat),
    nama: preset.nama || '',
    kategori: kat,
    stok: preset.stok ?? 0,
    minStok: preset.minStok ?? 5,
    satuan: preset.satuan || 'Box',
    pabrik: preset.pabrik || '',
    pbf: preset.pbf || '',
    hna: preset.hna || 0,
    diskon: preset.diskon || 0,
    hpp: preset.hpp || (preset.hna ? Math.round(preset.hna * 1.11) : 0),
    jumlahUsul: preset.jumlahUsul || 5,
    prioritas: preset.prioritas || (preset.stok === 0 ? 'cito' : 'urgent'),
    status: preset.status || (preset.stok === 0 ? 'habis' : 'menipis'),
    catatan: preset.catatan || '',
    tglDicatat: preset.tglDicatat || (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(),
  };
}

export function createEmptyPharmacyProfile(): PharmacyProfile {
  return {
    id: 'apt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
    namaApotek: '',
    alamatApotek: '',
    sipaNo: '',
    namaApoteker: '',
    telepon: '',
    siaNo: '',
    kota: '',
    isDefault: false,
  };
}

export function createEmptySupplier(): SupplierItem {
  return {
    id: 'sup_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
    kode: '',
    nama: '',
    alamat: '',
    salesNama: '',
    salesKontak: '',
    tempoHari: 30,
    minOrder: 0,
    diskonCODDefault: 0,
    catatan: '',
  };
}

