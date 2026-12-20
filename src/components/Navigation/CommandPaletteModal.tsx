import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Home,
  ClipboardList,
  Truck,
  Tag,
  Database,
  History,
  HardDrive,
  Settings,
  Download,
  Upload,
  FolderSync,
  Cloud,
  RotateCcw,
  Package,
  Activity,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Plus,
  ArrowRight,
  X,
  Sparkles,
} from 'lucide-react';
import { MainNavTab, SubNavTab, DrugCategory } from '../../types';

export interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMainTab: (tab: MainNavTab) => void;
  onSelectSubTab: (sub: SubNavTab) => void;
  onSelectCategory: (cat: DrugCategory) => void;
  onOpenSettings: () => void;
  onOpenFirebaseSync?: () => void;
  onOpenBackupUploadSync?: () => void;
  onExportBackupJSON: () => void;
  onConnectFolder: () => void;
  onAddRow?: () => void;
  onRecoverSession?: () => void;
  hasSessionDraft?: boolean;
}

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  category: 'Navigasi Utama' | 'Transaksi & Kategori' | 'Penyimpanan & Cadangan' | 'Aksi Cepat';
  icon: React.ElementType;
  iconColor: string;
  action: () => void;
  keywords: string[];
  badge?: string;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onSelectMainTab,
  onSelectSubTab,
  onSelectCategory,
  onOpenSettings,
  onOpenFirebaseSync,
  onOpenBackupUploadSync,
  onExportBackupJSON,
  onConnectFolder,
  onAddRow,
  onRecoverSession,
  hasSessionDraft,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const commandItems: CommandItem[] = [
    // 1. Navigasi Utama
    {
      id: 'nav-beranda',
      title: 'Beranda (Perhitungan & Usulan SP)',
      subtitle: 'Alur kerja pengadaan obat dan pembuatan Surat Pesanan',
      category: 'Navigasi Utama',
      icon: Home,
      iconColor: 'text-indigo-400',
      action: () => {
        onSelectMainTab('transaksi');
        onClose();
      },
      keywords: ['beranda', 'home', 'transaksi', 'sp', 'pengadaan', 'pesanan'],
    },
    {
      id: 'nav-usulan-obat',
      title: 'Usulan Obat Masuk & Defekta',
      subtitle: 'Daftar pengajuan obat dari kasir/apoteker/staf',
      category: 'Navigasi Utama',
      icon: ClipboardList,
      iconColor: 'text-teal-400',
      action: () => {
        onSelectMainTab('usulan_obat');
        onClose();
      },
      keywords: ['usulan', 'defekta', 'pengajuan', 'obat baru'],
    },
    {
      id: 'nav-komparasi',
      title: 'Komparasi Harga PBF (Pricelist)',
      subtitle: 'Analisis dan perbandingan diskon serta harga antar distributor',
      category: 'Navigasi Utama',
      icon: Tag,
      iconColor: 'text-purple-400',
      action: () => {
        onSelectMainTab('pricelist');
        onClose();
      },
      keywords: ['komparasi', 'harga', 'pricelist', 'diskon', 'banding'],
    },
    {
      id: 'nav-pbf',
      title: 'Direktori PBF / Distributor',
      subtitle: 'Data rekanan supplier, kontak salesman, tempo bayar, dan riwayat',
      category: 'Navigasi Utama',
      icon: Truck,
      iconColor: 'text-amber-400',
      action: () => {
        onSelectMainTab('pbf');
        onClose();
      },
      keywords: ['pbf', 'distributor', 'supplier', 'salesman', 'rekanan'],
    },
    {
      id: 'nav-master',
      title: 'Master SKU & Katalog Obat',
      subtitle: 'Database lengkap SKU obat, HNA standar, pabrik, dan kemasan',
      category: 'Navigasi Utama',
      icon: Database,
      iconColor: 'text-indigo-400',
      action: () => {
        onSelectMainTab('master');
        onClose();
      },
      keywords: ['master', 'sku', 'katalog', 'obat', 'database'],
    },
    {
      id: 'nav-history',
      title: 'Riwayat Transaksi & Audit Pengadaan',
      subtitle: 'Histori pemesanan obat, arsip Surat Pesanan, dan pelacakan biaya',
      category: 'Navigasi Utama',
      icon: History,
      iconColor: 'text-sky-400',
      action: () => {
        onSelectMainTab('history');
        onClose();
      },
      keywords: ['riwayat', 'history', 'audit', 'laporan', 'arsip'],
    },
    {
      id: 'nav-storage',
      title: 'Penyimpanan Berkas Internal & Vault',
      subtitle: 'Manajemen berkas disk lokal, folder perangkat, dan pusat ekspor',
      category: 'Navigasi Utama',
      icon: HardDrive,
      iconColor: 'text-emerald-400',
      action: () => {
        onSelectMainTab('storage');
        onClose();
      },
      keywords: ['penyimpanan', 'storage', 'file', 'vault', 'berkas', 'folder', 'appscript', 'apps script', 'google sheets', 'code.gs'],
    },

    // 2. Transaksi & Kategori
    {
      id: 'cat-reguler',
      title: 'Pengadaan Obat Reguler',
      subtitle: 'Buka lembar kerja obat reguler non-prekursor / non-OOT',
      category: 'Transaksi & Kategori',
      icon: Package,
      iconColor: 'text-indigo-400',
      action: () => {
        onSelectMainTab('transaksi');
        onSelectCategory('reguler');
        onClose();
      },
      keywords: ['reguler', 'obat bebas', 'biasa', 'ethical'],
    },
    {
      id: 'cat-prekursor',
      title: 'Pengadaan Obat Prekursor',
      subtitle: 'Lembar kerja obat mengandung prekursor farmasi (SP Khusus)',
      category: 'Transaksi & Kategori',
      icon: Activity,
      iconColor: 'text-amber-400',
      action: () => {
        onSelectMainTab('transaksi');
        onSelectCategory('prekursor');
        onClose();
      },
      keywords: ['prekursor', 'pseudoefedrin', 'efedrin', 'khusus'],
    },
    {
      id: 'cat-oot',
      title: 'Pengadaan Obat-Obat Tertentu (OOT)',
      subtitle: 'Lembar kerja obat tertentu yang diawasi (SP Khusus OOT)',
      category: 'Transaksi & Kategori',
      icon: AlertTriangle,
      iconColor: 'text-rose-400',
      action: () => {
        onSelectMainTab('transaksi');
        onSelectCategory('oot');
        onClose();
      },
      keywords: ['oot', 'obat tertentu', 'tramadol', 'triheksifenidil'],
    },
    {
      id: 'sub-perhitungan',
      title: 'Buka Lembar: 1. Perhitungan Obat',
      subtitle: 'Input HNA, diskon, stok, permintaan, dan estimasi biaya pengadaan',
      category: 'Transaksi & Kategori',
      icon: FileSpreadsheet,
      iconColor: 'text-indigo-400',
      action: () => {
        onSelectMainTab('transaksi');
        onSelectSubTab('perhitungan');
        onClose();
      },
      keywords: ['perhitungan', 'lembar 1', 'kalkulasi', 'hna', 'hpp'],
    },
    {
      id: 'sub-usulan-sp',
      title: 'Buka Lembar: 2. Usulan Surat Pesanan (SP)',
      subtitle: 'Review hasil seleksi distributor dan cetak/ekspor Surat Pesanan',
      category: 'Transaksi & Kategori',
      icon: FileText,
      iconColor: 'text-emerald-400',
      action: () => {
        onSelectMainTab('transaksi');
        onSelectSubTab('usulan');
        onClose();
      },
      keywords: ['usulan sp', 'surat pesanan', 'lembar 2', 'cetak sp'],
    },

    // 3. Penyimpanan & Cadangan
    {
      id: 'act-upload-sync',
      title: 'Upload & Auto-Sync Cadangan JSON',
      subtitle: 'Unggah berkas database JSON dan otomatis sinkronkan ke Cloud Firestore & Cloud SQL',
      category: 'Penyimpanan & Cadangan',
      icon: Upload,
      iconColor: 'text-amber-400',
      badge: 'Auto-Sync',
      action: () => {
        if (onOpenBackupUploadSync) {
          onOpenBackupUploadSync();
        }
        onClose();
      },
      keywords: ['upload', 'restore', 'sync', 'auto-sync', 'cloud', 'pulihkan', 'backup'],
    },
    {
      id: 'act-export-backup',
      title: 'Ekspor Cadangan Database JSON Lengkap',
      subtitle: 'Unduh snapshot lengkap database apotek (Master, Transaksi, PBF, Riwayat)',
      category: 'Penyimpanan & Cadangan',
      icon: Download,
      iconColor: 'text-indigo-400',
      action: () => {
        onExportBackupJSON();
        onClose();
      },
      keywords: ['backup', 'ekspor', 'cadangan', 'json', 'unduh database'],
    },
    {
      id: 'act-connect-folder',
      title: 'Hubungkan Folder Perangkat Lokal',
      subtitle: 'Akses folder di komputer untuk penyimpanan file otomatis (100% Offline-First)',
      category: 'Penyimpanan & Cadangan',
      icon: FolderSync,
      iconColor: 'text-emerald-400',
      action: () => {
        onConnectFolder();
        onClose();
      },
      keywords: ['folder', 'perangkat', 'lokal', 'disk', 'hubungkan folder'],
    },
    {
      id: 'act-cloud-sync',
      title: 'Sinkronisasi Cloud Terpadu (Firestore & Cloud SQL)',
      subtitle: 'Buka panel sinkronisasi multi-cloud real-time',
      category: 'Penyimpanan & Cadangan',
      icon: Cloud,
      iconColor: 'text-amber-400',
      action: () => {
        if (onOpenFirebaseSync) {
          onOpenFirebaseSync();
        }
        onClose();
      },
      keywords: ['cloud', 'firebase', 'firestore', 'cloud sql', 'sinkronisasi', 'login google'],
    },

    // 4. Aksi Cepat & Sistem
    {
      id: 'act-add-row',
      title: 'Tambah Baris Obat Baru di Lembar Kerja',
      subtitle: 'Sisipkan baris perhitungan kosong untuk diisi secara manual',
      category: 'Aksi Cepat',
      icon: Plus,
      iconColor: 'text-indigo-400',
      action: () => {
        onSelectMainTab('transaksi');
        onSelectSubTab('perhitungan');
        onAddRow?.();
        onClose();
      },
      keywords: ['tambah', 'baris', 'input obat', 'baru'],
    },
    ...(hasSessionDraft && onRecoverSession
      ? [
          {
            id: 'act-recover-session',
            title: 'Pulihkan Sesi Terakhir (Recover Last Session)',
            subtitle: 'Muat kembali draf lembar kerja yang tersimpan di sesi browser',
            category: 'Aksi Cepat' as const,
            icon: RotateCcw,
            iconColor: 'text-amber-400',
            badge: 'Tersedia',
            action: () => {
              onRecoverSession();
              onClose();
            },
            keywords: ['recover', 'pulihkan', 'sesi', 'draft', 'kembalikan'],
          },
        ]
      : []),
    {
      id: 'act-settings',
      title: 'Pengaturan Apotek, SIPA & Sistem',
      subtitle: 'Ubah nama sarana apotek, nomor SIPA, apoteker pengelola, dan tarif PPN',
      category: 'Aksi Cepat',
      icon: Settings,
      iconColor: 'text-amber-400',
      action: () => {
        onOpenSettings();
        onClose();
      },
      keywords: ['pengaturan', 'settings', 'sipa', 'apoteker', 'ppn', 'profil'],
    },
  ];

  const filteredItems = commandItems.filter((item) => {
    if (!searchTerm.trim()) return true;
    const query = searchTerm.toLowerCase();
    return (
      item.title.toLowerCase().includes(query) ||
      item.subtitle.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query) ||
      item.keywords.some((k) => k.toLowerCase().includes(query))
    );
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (filteredItems.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % (filteredItems.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        filteredItems[selectedIndex].action();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="command-palette-backdrop"
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150 no-print"
      onClick={onClose}
    >
      <div
        id="command-palette-container"
        className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl shadow-indigo-950/50 text-slate-100 overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <div className="p-4 border-b border-slate-800 flex items-center gap-3 bg-slate-900/90">
          <Search className="w-5 h-5 text-indigo-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Ketik untuk mencari fitur, modul, kategori obat, atau aksi cepat..."
            className="w-full bg-transparent text-sm sm:text-base text-white placeholder-slate-400 focus:outline-none"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="p-1 rounded text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-400 hover:text-white"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="p-2 overflow-y-auto space-y-1">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              <Search className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">Tidak ada fitur yang cocok</p>
              <p className="text-xs text-slate-500 mt-1">
                Coba kata kunci lain seperti "SP", "PBF", "Prekursor", "Backup", atau "Master".
              </p>
            </div>
          ) : (
            filteredItems.map((item, index) => {
              const Icon = item.icon;
              const isSelected = index === selectedIndex;

              return (
                <div
                  key={item.id}
                  id={`cmd-item-${item.id}`}
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`p-3 rounded-xl transition cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-indigo-600/25 border border-indigo-500/40 text-white'
                      : 'hover:bg-slate-800/60 text-slate-300 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'bg-indigo-600/30 border-indigo-400/40 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isSelected ? 'text-indigo-300' : item.iconColor}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {item.title}
                        </span>
                        {item.badge && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 border border-slate-700/60 font-medium">
                      {item.category}
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 ${isSelected ? 'text-indigo-400' : 'text-slate-600'}`} />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2.5 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              Gunakan <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono">↑</kbd> <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono">↓</kbd> untuk memilih
            </span>
            <span>
              Tekan <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono">Enter</kbd> untuk membuka
            </span>
          </div>
          <span className="flex items-center gap-1 text-slate-500">
            <Sparkles className="w-3 h-3 text-amber-400" />
            Beliboss Navigasi Pintar
          </span>
        </div>
      </div>
    </div>
  );
};
