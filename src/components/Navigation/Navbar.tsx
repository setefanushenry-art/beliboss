import React, { useState, useEffect } from 'react';
import {
  Pill,
  Package,
  Activity,
  AlertTriangle,
  Tag,
  Database,
  History,
  HardDrive,
  FolderSync,
  Download,
  Upload,
  RotateCcw,
  CheckCircle,
  Plus,
  FileSpreadsheet,
  FileText,
  Printer,
  Settings,
  Truck,
  Building2,
  ChevronDown,
  Menu,
  X,
  Wifi,
  WifiOff,
  ClipboardList,
  Home,
  Cloud,
  Search,
  Sparkles,
  Command,
  ArrowRight,
  ShieldCheck,
  Layers,
  TrendingUp,
} from 'lucide-react';
import { DrugCategory, MainNavTab, SubNavTab, PharmacyProfile, VALID_EXPENSE_CATEGORIES } from '../../types';

const CommandPaletteModal = React.lazy(() =>
  import('./CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);

interface NavbarProps {
  currentCategory: DrugCategory;
  onSelectCategory: (cat: DrugCategory) => void;
  currentMainTab: MainNavTab;
  onSelectMainTab: (tab: MainNavTab) => void;
  currentSubTab: SubNavTab;
  onSelectSubTab: (sub: SubNavTab) => void;
  connectedFolder: { isConnected: boolean; folderName: string };
  onConnectFolder: () => void;
  onExportBackupJSON: () => void;
  onImportBackupJSON: () => void;
  onOpenSettings: () => void;
  activePharmacy?: PharmacyProfile;
  supplierCount?: number;
  defektaCount?: number;
  defektaAlertCount?: number;
  usulanCount?: number;
  priceListCount?: number;
  masterCount?: number;
  historyCount?: number;
  isOnline?: boolean;
  // Transaksi actions
  onAddRow?: () => void;
  onResetSheet?: () => void;
  onCommitHistory?: () => void;
  onExportExcel?: () => void;
  onExportPDF?: () => void;
  onExportPNG?: () => void;
  onPrint?: () => void;
  onImportExcelPerhitungan?: () => void;
  // Autosave & Session recovery
  lastSavedTime?: string;
  isAutosaving?: boolean;
  onRecoverSession?: () => void;
  hasSessionDraft?: boolean;
  // Stats
  activeRowCount: number;
  totalEstimasiValue: number;
  // Firebase Cloud Sync
  onOpenFirebaseSync?: () => void;
  onOpenBackupUploadSync?: () => void;
  currentUser?: any;
  onOpenBerandaMenu?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentCategory,
  onSelectCategory,
  currentMainTab,
  onSelectMainTab,
  currentSubTab,
  onSelectSubTab,
  connectedFolder,
  onConnectFolder,
  onExportBackupJSON,
  onImportBackupJSON,
  onOpenSettings,
  activePharmacy,
  supplierCount = 0,
  defektaCount = 0,
  defektaAlertCount = 0,
  usulanCount = 0,
  priceListCount = 0,
  masterCount = 0,
  historyCount = 0,
  isOnline = true,
  onAddRow,
  onResetSheet,
  onCommitHistory,
  onExportExcel,
  onExportPDF,
  onExportPNG,
  onPrint,
  onImportExcelPerhitungan,
  lastSavedTime,
  isAutosaving,
  onRecoverSession,
  hasSessionDraft,
  activeRowCount,
  totalEstimasiValue,
  onOpenFirebaseSync,
  onOpenBackupUploadSync,
  currentUser,
  onOpenBerandaMenu,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Global keyboard shortcut: Ctrl+K or Cmd+K to open Command Palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const navTabs = [
    {
      id: 'transaksi' as MainNavTab,
      label: 'BERANDA',
      sublabel: 'Perhitungan & SP',
      icon: Home,
      badge: activeRowCount > 0 ? `${activeRowCount}` : null,
      badgeColor: 'bg-indigo-500/30 text-indigo-200 border-indigo-400/40',
      activeStyle: 'bg-indigo-600/30 text-indigo-200 border-indigo-400 shadow-indigo-600/20',
      accentColor: 'text-indigo-400',
    },
    {
      id: 'usulan_obat' as MainNavTab,
      label: 'USULAN OBAT',
      sublabel: 'Defekta & Masuk',
      icon: ClipboardList,
      badge: usulanCount > 0 ? `${usulanCount}` : null,
      badgeColor: 'bg-teal-500/30 text-teal-200 border-teal-400/40',
      activeStyle: 'bg-teal-500/25 text-teal-200 border-teal-400 shadow-teal-500/20',
      accentColor: 'text-teal-400',
    },
    {
      id: 'pricelist' as MainNavTab,
      label: 'KOMPARASI PBF',
      sublabel: 'Analisis Diskon',
      icon: Tag,
      badge: priceListCount > 0 ? `${priceListCount}` : null,
      badgeColor: 'bg-purple-500/30 text-purple-200 border-purple-400/40',
      activeStyle: 'bg-purple-500/25 text-purple-200 border-purple-400 shadow-purple-500/20',
      accentColor: 'text-purple-400',
    },
    {
      id: 'savings' as MainNavTab,
      label: 'PENGHEMATAN',
      sublabel: 'Auto Best-Price',
      icon: TrendingUp,
      badge: 'PRO',
      badgeColor: 'bg-emerald-500/30 text-emerald-200 border-emerald-400/40',
      activeStyle: 'bg-emerald-500/25 text-emerald-200 border-emerald-400 shadow-emerald-500/20',
      accentColor: 'text-emerald-400',
    },
    {
      id: 'pbf' as MainNavTab,
      label: 'DATA PBF',
      sublabel: 'Supplier Rekanan',
      icon: Truck,
      badge: supplierCount > 0 ? `${supplierCount}` : null,
      badgeColor: 'bg-amber-500/30 text-amber-200 border-amber-400/40',
      activeStyle: 'bg-amber-500/25 text-amber-200 border-amber-400 shadow-amber-500/20',
      accentColor: 'text-amber-400',
    },
    {
      id: 'master' as MainNavTab,
      label: 'MASTER SKU',
      sublabel: 'Katalog & HNA',
      icon: Database,
      badge: masterCount > 0 ? `${masterCount}` : null,
      badgeColor: 'bg-blue-500/30 text-blue-200 border-blue-400/40',
      activeStyle: 'bg-blue-500/25 text-blue-200 border-blue-400 shadow-blue-500/20',
      accentColor: 'text-blue-400',
    },
    {
      id: 'history' as MainNavTab,
      label: 'RIWAYAT',
      sublabel: 'Audit & Arsip',
      icon: History,
      badge: historyCount > 0 ? `${historyCount}` : null,
      badgeColor: 'bg-sky-500/30 text-sky-200 border-sky-400/40',
      activeStyle: 'bg-sky-500/25 text-sky-200 border-sky-400 shadow-sky-500/20',
      accentColor: 'text-sky-400',
    },
    {
      id: 'storage' as MainNavTab,
      label: 'FILE TERSIMPAN',
      sublabel: 'Penyimpanan Vault',
      icon: HardDrive,
      badge: 'DISK',
      badgeColor: 'bg-emerald-500/30 text-emerald-200 border-emerald-400/40',
      activeStyle: 'bg-emerald-500/25 text-emerald-200 border-emerald-400 shadow-emerald-500/20',
      accentColor: 'text-emerald-400',
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 bg-slate-900/95 sm:bg-slate-900/90 sm:backdrop-blur-xl border-b border-white/10 text-slate-100 shadow-lg no-print">
        {/* ========================================================================= */}
        {/* 1. TOP BRAND, SEARCH & SYSTEM STATUS BAR */}
        {/* ========================================================================= */}
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2 border-b border-white/5">
          {/* Left: App Brand & Quick Search Bar */}
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            {/* Brand Logo & Name */}
            <div
              onClick={() => onSelectMainTab('transaksi')}
              className="flex items-center gap-2.5 cursor-pointer group shrink-0"
              title="Beliboss: Klik untuk kembali ke Beranda"
            >
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-indigo-500/50 via-purple-600/40 to-indigo-700/50 flex items-center justify-center border border-indigo-400/40 shadow-md shadow-indigo-500/20 text-white shrink-0 group-hover:scale-105 transition-transform">
                <Pill className="w-5 h-5 text-indigo-200" />
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-sm sm:text-base font-black tracking-tight text-white leading-tight">
                    Beliboss
                  </h1>
                  {/* Online / Offline status badge */}
                  <div
                    title={
                      isOnline
                        ? 'Koneksi Online: Tersinkronisasi aman dengan cloud'
                        : 'Mode Offline: 100% Berjalan Mandiri Tanpa Internet & Data Tersimpan Aman di Perangkat'
                    }
                    className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors ${
                      isOnline
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    }`}
                  >
                    {isOnline ? (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span className="hidden xs:inline">Online</span>
                      </>
                    ) : (
                      <>
                        <WifiOff className="w-2.5 h-2.5 text-amber-300" />
                        <span>Offline</span>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 font-normal truncate max-w-[170px] sm:max-w-none">
                  Pengadaan &amp; HNA Apotek
                </p>
              </div>
            </div>

            {/* Quick Feature Jump / Command Palette Search Button */}
            <button
              id="navbar-search-btn"
              onClick={() => setIsCommandPaletteOpen(true)}
              title="Cari fitur, modul, obat, atau aksi cepat (Shortcut: Ctrl + K)"
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 hover:border-white/20 transition backdrop-blur-xl cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="hidden md:inline text-[11px] text-slate-300">
                Cari fitur / modul...
              </span>
              <span className="md:hidden text-[11px] text-slate-300">Cari...</span>
              <kbd className="hidden lg:inline text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300 font-mono border border-white/10">
                Ctrl K
              </kbd>
            </button>
          </div>

          {/* Right: Active Pharmacy Chip, Status Indicators & Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 justify-end shrink-0">
            {/* Active Pharmacy Profile Chip */}
            <button
              id="navbar-pharmacy-chip-btn"
              onClick={onOpenSettings}
              title={`Apotek Aktif: ${activePharmacy?.namaApotek || 'Apotek Aktif'} (SIPA: ${
                activePharmacy?.sipaNo || 'Belum diatur'
              }) - Klik untuk ubah`}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border border-indigo-400/30 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="max-w-[100px] sm:max-w-[150px] md:max-w-[180px] truncate font-bold text-[11px]">
                {activePharmacy?.namaApotek || 'Apotek Aktif'}
              </span>
              <ChevronDown className="w-3 h-3 text-indigo-300/80 shrink-0" />
            </button>

            {/* Internal Device Directory Connection Chip (Desktop) */}
            <button
              id="navbar-connect-folder-btn"
              onClick={onConnectFolder}
              title={
                connectedFolder.isConnected
                  ? `Folder Lokal Terhubung: ${connectedFolder.folderName} (Penyimpanan otomatis aktif)`
                  : 'Klik untuk memilih folder lokal di perangkat sebagai direktori penyimpanan otomatis'
              }
              className={`hidden md:flex px-2.5 py-1.5 rounded-xl text-xs font-semibold items-center gap-1.5 transition border cursor-pointer ${
                connectedFolder.isConnected
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/25 shadow-sm shadow-emerald-500/10'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <FolderSync
                className={`w-3.5 h-3.5 ${
                  connectedFolder.isConnected ? 'text-emerald-400' : 'text-slate-400'
                }`}
              />
              <span className="max-w-[120px] truncate text-[11px]">
                {connectedFolder.isConnected ? connectedFolder.folderName : 'Folder Lokal'}
              </span>
            </button>

            {/* Cloud Sync Button (Firebase Firestore & Cloud SQL) */}
            {onOpenFirebaseSync && (
              <button
                id="navbar-cloud-sync-btn"
                onClick={onOpenFirebaseSync}
                title={
                  currentUser
                    ? `Cloud Sync: Terhubung sebagai ${currentUser.displayName || currentUser.email} - Klik untuk sinkronisasi`
                    : 'Cloud Sync: Masuk Google untuk sinkronisasi cloud real-time'
                }
                className={`hidden sm:flex px-2.5 py-1.5 rounded-xl text-xs font-semibold items-center gap-1.5 transition border cursor-pointer ${
                  currentUser
                    ? 'bg-amber-500/15 border-amber-400/30 text-amber-300 hover:bg-amber-500/25 shadow-sm shadow-amber-500/10'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Cloud
                  className={`w-3.5 h-3.5 ${currentUser ? 'text-amber-400' : 'text-slate-400'}`}
                />
                <span className="text-[11px] font-bold">
                  {currentUser ? 'Cloud Sync' : 'Cloud'}
                </span>
                {currentUser && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
              </button>
            )}

            {/* Backup & Auto-Sync Action Button (Desktop) */}
            <div className="hidden lg:flex items-center bg-white/5 rounded-xl p-0.5 border border-white/10">
              <button
                id="navbar-export-backup-btn"
                onClick={onExportBackupJSON}
                title="Ekspor Cadangan Database JSON Lengkap"
                className="px-2 py-1 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg text-xs flex items-center gap-1 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-indigo-400" />
                <span className="text-[11px] font-medium">Backup</span>
              </button>
              <div className="w-px h-3.5 bg-white/10" />
              <button
                id="navbar-import-backup-btn"
                onClick={onOpenBackupUploadSync || onImportBackupJSON}
                title="Unggah & Auto-Sync Cadangan Database ke Cloud (Firestore & Cloud SQL)"
                className="px-2 py-1 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg text-xs flex items-center gap-1 transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[11px] font-medium">Upload &amp; Sync</span>
              </button>
            </div>

            {/* Autosave Status Badge */}
            <div
              title="Autosave Aktif: Setiap ketikan langsung tersimpan otomatis ke penyimpanan lokal tanpa perlu klik tombol simpan"
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold select-none"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isAutosaving ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'
                }`}
              />
              <span className="text-[11px]">{isAutosaving ? 'Menyimpan...' : 'Autosave Aktif'}</span>
              {lastSavedTime && (
                <span className="font-mono text-[10px] text-emerald-400/80 font-normal">
                  ({lastSavedTime})
                </span>
              )}
            </div>

            {/* Recover Last Session Button */}
            {onRecoverSession && hasSessionDraft && (
              <button
                id="navbar-recover-session-btn"
                onClick={onRecoverSession}
                title="Pulihkan draf dokumen harian terakhir dari sesi browser (Recover Last Session)"
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-bold text-[11px]">Pulihkan Sesi</span>
              </button>
            )}

            {/* Settings button */}
            <button
              id="navbar-settings-btn"
              onClick={onOpenSettings}
              title="Pengaturan Apotek, SIPA & Parameter Sistem"
              className="p-2 bg-white/5 hover:bg-white/15 border border-white/10 hover:border-white/20 text-slate-300 hover:text-white rounded-xl transition cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Mobile Search Button (Visible only on < sm) */}
            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="sm:hidden p-2 bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white rounded-xl transition cursor-pointer"
              title="Cari Fitur"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Mobile Menu Drawer Toggle Button */}
            <button
              id="navbar-mobile-menu-btn"
              onClick={() => setIsMobileMenuOpen(true)}
              className="sm:hidden p-2 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/40 text-white rounded-xl transition cursor-pointer"
              title="Buka Menu Navigasi Lengkap"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. PRIMARY NAVIGATION TABS (ALL CORE APP MODULES) */}
        {/* ========================================================================= */}
        <div className="max-w-7xl mx-auto px-3 sm:px-4 hidden sm:flex items-center justify-between overflow-x-auto scrollbar-none pt-1">
          <nav className="flex items-center space-x-1 sm:space-x-1.5 text-xs font-semibold py-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = currentMainTab === tab.id;

              return (
                <button
                  key={tab.id}
                  id={`nav-tab-${tab.id}`}
                  onClick={() => onSelectMainTab(tab.id)}
                  title={`${tab.label}: ${tab.sublabel}`}
                  className={`relative px-3 sm:px-3.5 py-2 rounded-t-xl transition-colors duration-75 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? `${tab.activeStyle} font-bold shadow-inner border-b-2 border-indigo-400`
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? tab.accentColor : 'text-slate-400'}`} />
                  <span className="tracking-tight">{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold border ${tab.badgeColor}`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="w-px h-5 bg-white/10 self-center mx-1" />

            {/* Quick Shortcut to Settings in Primary Nav */}
            <button
              id="nav-tab-quick-settings"
              onClick={onOpenSettings}
              className="px-3 py-2 rounded-t-xl text-slate-400 hover:text-amber-300 hover:bg-white/5 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap backdrop-blur-md"
              title="Pengaturan Apotek, SIPA & Sistem"
            >
              <Settings className="w-4 h-4 text-amber-400/80" />
              <span>PENGATURAN</span>
            </button>
          </nav>

          {/* Quick info / shortcut hint on desktop */}
          <div className="hidden xl:flex items-center gap-2 text-xs text-slate-400 py-1 font-medium">
            <span className="flex items-center gap-1 text-[11px] text-slate-400 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span>Apotek Terintegrasi HNA &amp; SP</span>
            </span>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. CONTEXTUAL SUB-NAV BAR: TRANSAKSI (PERHITUNGAN & USULAN SP) */}
        {/* ========================================================================= */}
        {currentMainTab === 'transaksi' && (
          <div className="bg-slate-900/80 border-t border-white/5 px-3 sm:px-4 py-2">
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-2.5">
              {/* Left: Drug Category Selector (Reguler / Prekursor / OOT) */}
              <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto scrollbar-none pb-1 md:pb-0">
                <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider shrink-0 mr-1">
                  Kategori:
                </span>
                <div className="flex items-center gap-1 bg-white/5 p-1 rounded-2xl border border-white/10">
                  <button
                    id="nav-tab-reguler"
                    onClick={() => onSelectCategory('reguler')}
                    title="Pengadaan Obat Reguler (Non-Prekursor & Non-OOT)"
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors duration-75 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      currentCategory === 'reguler'
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Reguler</span>
                  </button>
                  <button
                    id="nav-tab-prekursor"
                    onClick={() => onSelectCategory('prekursor')}
                    title="Pengadaan Obat Prekursor Farmasi (Surat Pesanan Khusus Prekursor)"
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors duration-75 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      currentCategory === 'prekursor'
                        ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Prekursor</span>
                  </button>
                  <button
                    id="nav-tab-oot"
                    onClick={() => onSelectCategory('oot')}
                    title="Pengadaan Obat-Obat Tertentu (Surat Pesanan Khusus OOT)"
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors duration-75 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      currentCategory === 'oot'
                        ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>OOT</span>
                  </button>
                </div>

                {/* Tombol Menu Bertingkat Beranda (Bottom Sheet) */}
                {onOpenBerandaMenu && (
                  <button
                    id="nav-tab-menu-bertingkat"
                    type="button"
                    onClick={onOpenBerandaMenu}
                    title="Buka Menu Bertingkat Beranda (Reguler, Prekursor, OOT)"
                    className="px-2.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white border border-white/10 whitespace-nowrap shadow-sm active:scale-95 group"
                  >
                    <Layers className="w-3.5 h-3.5 text-indigo-400 group-hover:rotate-12 transition-transform" />
                    <span className="hidden sm:inline">Menu Bertingkat</span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </button>
                )}
              </div>

              {/* Middle: Step 1 vs Step 2 Switcher */}
              <div className="flex bg-white/5 p-1 rounded-2xl w-full md:w-auto border border-white/10">
                <button
                  id="subtab-btn-perhitungan"
                  onClick={() => onSelectSubTab('perhitungan')}
                  className={`flex-1 md:flex-none px-3.5 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    currentSubTab === 'perhitungan'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20 border border-indigo-400/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>1. Perhitungan Obat</span>
                  <span className="text-[10px] bg-black/30 px-2 py-0.5 rounded-full font-mono text-indigo-200">
                    {activeRowCount}
                  </span>
                </button>

                <button
                  id="subtab-btn-usulan"
                  onClick={() => onSelectSubTab('usulan')}
                  className={`flex-1 md:flex-none px-3.5 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    currentSubTab === 'usulan'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20 border border-indigo-400/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>2. Usulan SP</span>
                  <span className="text-[10px] bg-black/30 px-2 py-0.5 rounded-full font-mono text-indigo-200">
                    Rp {Math.round(totalEstimasiValue).toLocaleString('id-ID')}
                  </span>
                </button>
              </div>

              {/* Right: Sub-Actions Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto justify-end">
                {currentSubTab === 'perhitungan' && (
                  <>
                    <button
                      id="calc-export-excel-btn"
                      onClick={onExportExcel}
                      title="Ekspor Lembar Perhitungan ke File Excel"
                      className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/30 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Excel</span>
                    </button>
                    <button
                      id="calc-import-excel-btn"
                      onClick={onImportExcelPerhitungan}
                      title="Impor Data Perhitungan dari File Excel"
                      className="bg-white/5 hover:bg-white/15 text-slate-200 border border-white/10 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-slate-300" />
                      <span className="hidden sm:inline">Impor</span>
                    </button>
                  </>
                )}

                {currentSubTab === 'usulan' && (
                  <>
                    <button
                      id="usulan-export-excel-btn"
                      onClick={onExportExcel}
                      title="Simpan Dokumen Usulan ke Excel"
                      className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/30 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Excel</span>
                    </button>
                    <button
                      id="usulan-export-pdf-btn"
                      onClick={onExportPDF}
                      title="Cetak & Simpan Dokumen Usulan Resmi ke PDF"
                      className="bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-rose-400" />
                      <span>PDF</span>
                    </button>
                    <button
                      id="usulan-print-btn"
                      onClick={onPrint}
                      title="Cetak Langsung Dokumen Pengadaan"
                      className="bg-white/5 hover:bg-white/15 text-slate-200 border border-white/10 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-300" />
                      <span className="hidden sm:inline">Cetak</span>
                    </button>
                  </>
                )}

                <button
                  id="reset-sheet-btn"
                  onClick={onResetSheet}
                  title="Kosongkan Lembar Kerja Kategori Ini"
                  className="bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                  <span className="hidden sm:inline">Reset</span>
                </button>

                <button
                  id="commit-history-btn"
                  onClick={onCommitHistory}
                  title="Simpan Hasil Usulan Obat ke Riwayat Pembelian Resmi"
                  className="bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400/30 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-200" />
                  <span>Catat Riwayat</span>
                </button>

                {currentSubTab === 'perhitungan' && (
                  <button
                    id="add-row-btn"
                    onClick={() => onAddRow?.()}
                    title="Tambah Baris Obat Baru ke Lembar Kerja"
                    className="bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-400/30 px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-md shadow-indigo-500/25 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Baris</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4. CONTEXTUAL SUB-NAV BAR: FILE TERSIMPAN (STORAGE) */}
        {/* ========================================================================= */}
        {currentMainTab === 'storage' && (
          <div className="bg-slate-900/80 border-t border-white/5 px-3 sm:px-4 py-2">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <HardDrive className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-white">File Tersimpan</span>
                <span className="text-slate-500">•</span>
                <span className="text-slate-400">Penyimpanan Berkas Internal &amp; Cadangan Vault Sistem</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={onConnectFolder}
                  className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <FolderSync className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {connectedFolder.isConnected ? `Folder: ${connectedFolder.folderName}` : 'Pilih Folder'}
                  </span>
                </button>
                <button
                  onClick={onExportBackupJSON}
                  className="px-3 py-1.5 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Backup JSON</span>
                </button>
                {onOpenBackupUploadSync && (
                  <button
                    onClick={onOpenBackupUploadSync}
                    className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    <span>Upload &amp; Auto-Sync</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 5. CONTEXTUAL SUB-NAV BAR: RIWAYAT (HISTORY) */}
        {/* ========================================================================= */}
        {currentMainTab === 'history' && (
          <div className="bg-slate-900/80 border-t border-white/5 px-3 sm:px-4 py-2">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <History className="w-4 h-4 text-sky-400" />
                <span className="font-bold text-white">Riwayat Pengadaan</span>
                <span className="text-slate-500">•</span>
                <span className="text-slate-400">Audit &amp; Log Transaksi Pemesanan Obat Apotek</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onSelectMainTab('transaksi');
                    onSelectSubTab('perhitungan');
                  }}
                  className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/40 text-indigo-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-300" />
                  <span>Buat Pengadaan Baru</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* ========================================================================= */}
      {/* 6. MOBILE DRAWER SLIDE-OVER MODAL (RESPONSIVE & FULL-FEATURED) */}
      {/* ========================================================================= */}
      {isMobileMenuOpen && (
        <div
          id="mobile-drawer-backdrop"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex justify-end no-print animate-in fade-in duration-200"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div
            id="mobile-drawer-panel"
            className="w-5/6 max-w-sm bg-slate-900 border-l border-white/10 h-full p-4 sm:p-5 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              {/* Drawer Header with Pharmacy Info */}
              <div className="flex justify-between items-start border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600/40 border border-indigo-400/30 flex items-center justify-center text-white">
                    <Pill className="w-4 h-4 text-indigo-300" />
                  </div>
                  <div>
                    <span className="font-bold text-white text-sm block leading-tight">
                      {activePharmacy?.namaApotek || 'Beliboss'}
                    </span>
                    <span className="text-[10px] text-slate-400 block leading-tight">
                      SIPA: {activePharmacy?.sipaNo || 'Belum Diatur'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Search in Drawer */}
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsCommandPaletteOpen(true);
                }}
                className="w-full p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 flex items-center justify-between text-xs"
              >
                <span className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-indigo-400" />
                  <span>Cari Fitur atau Aksi...</span>
                </span>
                <kbd className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-slate-400 font-mono">
                  Ctrl K
                </kbd>
              </button>

              {/* Online/Offline & Cloud Status Card */}
              <div
                className={`p-3 rounded-2xl border text-xs ${
                  isOnline
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                }`}
              >
                <div className="flex items-center justify-between font-bold mb-1">
                  <div className="flex items-center gap-1.5">
                    {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                    <span>{isOnline ? 'Online & Terhubung' : 'Mode Offline Mandiri'}</span>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isOnline ? 'bg-emerald-400' : 'bg-amber-400 animate-ping'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-slate-300">
                  {isOnline
                    ? 'Data lokal tersinkronisasi. Semua transaksi aman dan siap dicetak/diekspor.'
                    : 'Aplikasi beroperasi 100% tanpa internet. Perhitungan, komparasi harga, dan ekspor tetap aktif.'}
                </p>
              </div>

              {/* Section 1: Transaksi & Alur Pengadaan */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  1. Transaksi &amp; Pengadaan
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      onSelectMainTab('transaksi');
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentMainTab === 'transaksi'
                        ? 'bg-indigo-600/30 border-indigo-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Home className="w-4 h-4 text-indigo-400" />
                      <span className="font-bold">Beranda (Perhitungan &amp; SP)</span>
                    </span>
                    {activeRowCount > 0 && (
                      <span className="text-[10px] bg-indigo-500/30 text-indigo-200 px-2 py-0.5 rounded-full font-mono font-bold">
                        {activeRowCount} obat
                      </span>
                    )}
                  </button>

                  {/* Quick Category Buttons in Drawer */}
                  <div className="grid grid-cols-3 gap-1 pt-1">
                    <button
                      onClick={() => {
                        onSelectCategory('reguler');
                        onSelectMainTab('transaksi');
                        setIsMobileMenuOpen(false);
                      }}
                      className={`p-2 rounded-lg text-center text-xs font-bold border ${
                        currentCategory === 'reguler' && currentMainTab === 'transaksi'
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300'
                      }`}
                    >
                      Reguler
                    </button>
                    <button
                      onClick={() => {
                        onSelectCategory('prekursor');
                        onSelectMainTab('transaksi');
                        setIsMobileMenuOpen(false);
                      }}
                      className={`p-2 rounded-lg text-center text-xs font-bold border ${
                        currentCategory === 'prekursor' && currentMainTab === 'transaksi'
                          ? 'bg-amber-600 border-amber-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300'
                      }`}
                    >
                      Prekursor
                    </button>
                    <button
                      onClick={() => {
                        onSelectCategory('oot');
                        onSelectMainTab('transaksi');
                        setIsMobileMenuOpen(false);
                      }}
                      className={`p-2 rounded-lg text-center text-xs font-bold border ${
                        currentCategory === 'oot' && currentMainTab === 'transaksi'
                          ? 'bg-rose-600 border-rose-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300'
                      }`}
                    >
                      OOT
                    </button>
                  </div>

                  {onOpenBerandaMenu && (
                    <button
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        onOpenBerandaMenu();
                      }}
                      className="w-full mt-2 p-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600/30 to-purple-600/30 border border-indigo-400/40 text-indigo-200 hover:text-white hover:from-indigo-600/50 hover:to-purple-600/50 transition cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-indigo-300" />
                      <span>Menu Bertingkat Beranda (Sheet)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Section 2: Katalog & Rekanan PBF */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  2. Katalog, Usulan &amp; PBF
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      onSelectMainTab('usulan_obat');
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentMainTab === 'usulan_obat'
                        ? 'bg-teal-600/30 border-teal-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <ClipboardList className="w-4 h-4 text-teal-400" />
                      <span>Usulan Obat &amp; Defekta</span>
                    </span>
                    {usulanCount > 0 && (
                      <span className="text-[10px] bg-teal-500/30 text-teal-200 px-2 py-0.5 rounded-full font-mono font-bold">
                        {usulanCount}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      onSelectMainTab('pricelist');
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentMainTab === 'pricelist'
                        ? 'bg-purple-600/30 border-purple-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Tag className="w-4 h-4 text-purple-400" />
                      <span>Komparasi Harga PBF</span>
                    </span>
                    {priceListCount > 0 && (
                      <span className="text-[10px] bg-purple-500/30 text-purple-200 px-2 py-0.5 rounded-full font-mono font-bold">
                        {priceListCount}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      onSelectMainTab('pbf');
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentMainTab === 'pbf'
                        ? 'bg-amber-600/30 border-amber-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-amber-400" />
                      <span>Direktori PBF / Supplier</span>
                    </span>
                    <span className="text-[10px] bg-black/40 px-2 py-0.5 rounded-full font-mono text-amber-300">
                      {supplierCount} PBF
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      onSelectMainTab('master');
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentMainTab === 'master'
                        ? 'bg-blue-600/30 border-blue-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-blue-400" />
                      <span>Master SKU &amp; Katalog Obat</span>
                    </span>
                    {masterCount > 0 && (
                      <span className="text-[10px] bg-blue-500/30 text-blue-200 px-2 py-0.5 rounded-full font-mono font-bold">
                        {masterCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Section 3: Arsip & Penyimpanan */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  3. Riwayat &amp; Penyimpanan
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => {
                      onSelectMainTab('history');
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentMainTab === 'history'
                        ? 'bg-sky-600/30 border-sky-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <History className="w-4 h-4 text-sky-400" />
                      <span>Riwayat Transaksi Pengadaan</span>
                    </span>
                    {historyCount > 0 && (
                      <span className="text-[10px] bg-sky-500/30 text-sky-200 px-2 py-0.5 rounded-full font-mono font-bold">
                        {historyCount}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      onSelectMainTab('storage');
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentMainTab === 'storage'
                        ? 'bg-emerald-600/30 border-emerald-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-emerald-400" />
                      <span>File Tersimpan (Vault Disk)</span>
                    </span>
                    <span className="text-[9px] bg-emerald-500/30 text-emerald-200 px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                      DISK
                    </span>
                  </button>
                </div>
              </div>

              {/* Section 4: Data Cadangan, Auto-Sync & Cloud */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  4. Cadangan &amp; Cloud Sync
                </span>

                {/* Mobile Autosave Status */}
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isAutosaving ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'
                      }`}
                    />
                    <span className="font-semibold">
                      {isAutosaving ? 'Menyimpan...' : 'Autosave Aktif'}
                    </span>
                  </div>
                  {lastSavedTime && (
                    <span className="font-mono text-[10px] text-emerald-400/80">
                      {lastSavedTime}
                    </span>
                  )}
                </div>

                {onRecoverSession && hasSessionDraft && (
                  <button
                    onClick={() => {
                      onRecoverSession();
                      setIsMobileMenuOpen(false);
                    }}
                    className="w-full p-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500/30 animate-pulse"
                  >
                    <RotateCcw className="w-4 h-4 text-amber-400" />
                    <span>Pulihkan Draf Sesi Terakhir</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    onConnectFolder();
                    setIsMobileMenuOpen(false);
                  }}
                  className="w-full p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10"
                >
                  <FolderSync className="w-4 h-4 text-emerald-400" />
                  <span className="truncate">
                    {connectedFolder.isConnected
                      ? `Folder: ${connectedFolder.folderName}`
                      : 'Pilih Folder Perangkat'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      onExportBackupJSON();
                      setIsMobileMenuOpen(false);
                    }}
                    className="p-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 hover:bg-indigo-500/30"
                  >
                    <Download className="w-4 h-4" />
                    <span>Backup JSON</span>
                  </button>

                  <button
                    onClick={() => {
                      if (onOpenBackupUploadSync) {
                        onOpenBackupUploadSync();
                      } else {
                        onImportBackupJSON();
                      }
                      setIsMobileMenuOpen(false);
                    }}
                    className="p-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-amber-500/20 border border-amber-400/30 text-amber-200 hover:bg-amber-500/30"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload &amp; Sync</span>
                  </button>
                </div>

                {onOpenFirebaseSync && (
                  <button
                    onClick={() => {
                      onOpenFirebaseSync();
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                      currentUser
                        ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                        : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-amber-400" />
                      <span>Cloud Sync (Firestore &amp; SQL)</span>
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        currentUser
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {currentUser ? 'Aktif' : 'Login'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Drawer Footer: Settings Button */}
            <div className="pt-4 border-t border-white/10">
              <button
                onClick={() => {
                  onOpenSettings();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/30 transition cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Pengaturan Apotek, SIPA &amp; PPN</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. QUICK FEATURE SEARCH & COMMAND PALETTE MODAL */}
      {/* ========================================================================= */}
      {isCommandPaletteOpen && (
        <React.Suspense fallback={null}>
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            onSelectMainTab={onSelectMainTab}
            onSelectSubTab={onSelectSubTab}
            onSelectCategory={onSelectCategory}
            onOpenSettings={onOpenSettings}
            onOpenFirebaseSync={onOpenFirebaseSync}
            onOpenBackupUploadSync={onOpenBackupUploadSync}
            onExportBackupJSON={onExportBackupJSON}
            onConnectFolder={onConnectFolder}
            onAddRow={onAddRow}
            onRecoverSession={onRecoverSession}
            hasSessionDraft={hasSessionDraft}
          />
        </React.Suspense>
      )}
    </>
  );
};
