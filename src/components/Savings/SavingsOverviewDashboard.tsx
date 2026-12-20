import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  Percent,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Filter,
  DollarSign,
  Building2,
  Package,
  Layers,
  Search,
  ArrowUpDown,
  Download,
  AlertCircle,
  Zap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Cell,
  CartesianGrid,
  PieChart,
  Pie,
} from 'recharts';
import { motion } from 'framer-motion';
import { AppStateData, DrugCalculationRow, DrugCategory, PriceOfferItem, MasterDrugItem } from '../../types';
import { findBestPriceForDrug } from '../../utils/bestPriceHelper';

interface SavingsOverviewDashboardProps {
  appState: AppStateData;
  onApplyBestPricesToTransactions: (category?: DrugCategory) => void;
  onNavigateToTransaksi: (subTab?: 'perhitungan' | 'usulan') => void;
  showToast: (title: string, type: 'success' | 'error' | 'warning' | 'info', message?: string) => void;
}

interface ItemSavingsRecord {
  id: string;
  nama: string;
  category: DrugCategory;
  currentPbf: string;
  bestPbf: string;
  currentHpp: number;
  bestHpp: number;
  qty: number;
  unitHppSavings: number;
  totalSavingsRp: number;
  savingsPct: number;
  isApplied: boolean;
  status: 'optimized' | 'opportunity' | 'already-cheapest';
}

interface PbfSavingsAggregation {
  pbf: string;
  totalSavingsRp: number;
  itemsCount: number;
  avgSavingsPct: number;
  color: string;
}

const PBF_PALETTE = [
  '#10b981', // emerald-500
  '#6366f1', // indigo-500
  '#f59e0b', // amber-500
  '#06b6d4', // cyan-500
  '#ec4899', // pink-500
  '#8b5cf6', // violet-500
  '#3b82f6', // blue-500
  '#14b8a6', // teal-500
  '#f97316', // orange-500
  '#84cc16', // lime-500
];

export const SavingsOverviewDashboard: React.FC<SavingsOverviewDashboardProps> = ({
  appState,
  onApplyBestPricesToTransactions,
  onNavigateToTransaksi,
  showToast,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | DrugCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'opportunity' | 'optimized'>('all');
  const [sortField, setSortField] = useState<'savings' | 'nama' | 'pbf' | 'pct'>('savings');
  const [sortAsc, setSortAsc] = useState(false);

  // Compute Savings Records across all calculation rows
  const savingsAnalysis = useMemo(() => {
    const records: ItemSavingsRecord[] = [];
    const categories: DrugCategory[] = ['reguler', 'prekursor', 'oot', 'retur'];

    categories.forEach((cat) => {
      const rows = appState.rows[cat] || [];
      rows.forEach((row) => {
        if (!row.nama || !row.nama.trim()) return;

        const bestMatch = findBestPriceForDrug(
          row.nama,
          appState.priceList,
          row.hna,
          row.diskonPct,
          row.pbf,
          {
            sku: row.sku,
            satuan: row.satuan,
            kemasan: row.kemasan,
            bentukSediaan: row.bentukSediaan,
          }
        );

        // Previous/Current HPP
        const currentDiskonRp = row.hna * ((row.diskonPct || 0) / 100);
        const currentHpp = row.historyHarga && row.historyHarga > 0
          ? row.historyHarga
          : Math.round((row.hna - currentDiskonRp) * 1.11);

        const bestHpp = bestMatch.hasMatch && bestMatch.bestHpp > 0 ? bestMatch.bestHpp : currentHpp;
        const bestPbf = bestMatch.hasMatch && bestMatch.bestPbfName ? bestMatch.bestPbfName : row.pbf || '-';
        const qty = row.beli || row.minta || 1;

        const unitHppSavings = Math.max(0, currentHpp - bestHpp);
        const totalSavings = unitHppSavings * qty;
        const savingsPct = currentHpp > 0 ? (unitHppSavings / currentHpp) * 100 : 0;

        const isApplied =
          bestMatch.hasMatch &&
          bestMatch.bestPbfName &&
          row.pbf &&
          row.pbf.trim().toLowerCase() === bestMatch.bestPbfName.trim().toLowerCase();

        let status: 'optimized' | 'opportunity' | 'already-cheapest' = 'already-cheapest';
        if (totalSavings > 0 && !isApplied) {
          status = 'opportunity';
        } else if (isApplied || (bestMatch.isCurrentBest && bestMatch.hasMatch)) {
          status = 'optimized';
        }

        records.push({
          id: row.id,
          nama: row.nama,
          category: cat,
          currentPbf: row.pbf || 'Manual / Belum Dipilih',
          bestPbf,
          currentHpp,
          bestHpp,
          qty,
          unitHppSavings,
          totalSavingsRp: totalSavings,
          savingsPct,
          isApplied,
          status,
        });
      });
    });

    return records;
  }, [appState.rows, appState.priceList]);

  // Filter records by category, tab, and search
  const filteredRecords = useMemo(() => {
    return savingsAnalysis.filter((r) => {
      if (selectedCategory !== 'all' && r.category !== selectedCategory) return false;
      if (activeTab === 'opportunity' && r.status !== 'opportunity') return false;
      if (activeTab === 'optimized' && r.status !== 'optimized') return false;
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        return (
          r.nama.toLowerCase().includes(query) ||
          r.currentPbf.toLowerCase().includes(query) ||
          r.bestPbf.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [savingsAnalysis, selectedCategory, activeTab, searchTerm]);

  // Sorted records
  const sortedRecords = useMemo(() => {
    return [...filteredRecords].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'savings') {
        comparison = a.totalSavingsRp - b.totalSavingsRp;
      } else if (sortField === 'pct') {
        comparison = a.savingsPct - b.savingsPct;
      } else if (sortField === 'nama') {
        comparison = a.nama.localeCompare(b.nama, 'id');
      } else if (sortField === 'pbf') {
        comparison = a.bestPbf.localeCompare(b.bestPbf, 'id');
      }
      return sortAsc ? comparison : -comparison;
    });
  }, [filteredRecords, sortField, sortAsc]);

  // Aggregate by PBF for Recharts
  const pbfAggregations = useMemo(() => {
    const map = new Map<string, { totalSavings: number; count: number; sumPct: number }>();

    savingsAnalysis.forEach((r) => {
      const pbfKey = r.bestPbf && r.bestPbf !== '-' ? r.bestPbf : 'Lainnya';
      const existing = map.get(pbfKey) || { totalSavings: 0, count: 0, sumPct: 0 };
      existing.totalSavings += r.totalSavingsRp;
      if (r.totalSavingsRp > 0) {
        existing.count += 1;
        existing.sumPct += r.savingsPct;
      }
      map.set(pbfKey, existing);
    });

    const list: PbfSavingsAggregation[] = [];
    let idx = 0;
    map.forEach((val, pbf) => {
      list.push({
        pbf,
        totalSavingsRp: val.totalSavings,
        itemsCount: val.count,
        avgSavingsPct: val.count > 0 ? val.sumPct / val.count : 0,
        color: PBF_PALETTE[idx % PBF_PALETTE.length],
      });
      idx++;
    });

    // Sort by highest savings descending
    return list.sort((a, b) => b.totalSavingsRp - a.totalSavingsRp);
  }, [savingsAnalysis]);

  // Summary Metrics
  const metrics = useMemo(() => {
    let totalPotentialSavings = 0;
    let totalCurrentSpending = 0;
    let totalOptimizedSpending = 0;
    let opportunityCount = 0;
    let optimizedCount = 0;

    savingsAnalysis.forEach((r) => {
      totalPotentialSavings += r.totalSavingsRp;
      totalCurrentSpending += r.currentHpp * r.qty;
      totalOptimizedSpending += r.bestHpp * r.qty;
      if (r.status === 'opportunity') opportunityCount++;
      if (r.status === 'optimized') optimizedCount++;
    });

    const overallPct =
      totalCurrentSpending > 0 ? (totalPotentialSavings / totalCurrentSpending) * 100 : 0;

    const topPbf = pbfAggregations.length > 0 && pbfAggregations[0].totalSavingsRp > 0
      ? pbfAggregations[0]
      : null;

    return {
      totalPotentialSavings,
      totalCurrentSpending,
      totalOptimizedSpending,
      overallPct,
      opportunityCount,
      optimizedCount,
      totalItems: savingsAnalysis.length,
      topPbf,
    };
  }, [savingsAnalysis, pbfAggregations]);

  // Data for Recharts Bar Chart (Top PBFs)
  const barChartData = useMemo(() => {
    return pbfAggregations
      .filter((p) => p.totalSavingsRp > 0)
      .slice(0, 7)
      .map((p) => ({
        name: p.pbf.length > 14 ? p.pbf.substring(0, 12) + '...' : p.pbf,
        fullName: p.pbf,
        Penghematan: p.totalSavingsRp,
        itemsCount: p.itemsCount,
        color: p.color,
      }));
  }, [pbfAggregations]);

  // Data for Recharts Pie / Donut Chart
  const pieChartData = useMemo(() => {
    const top = pbfAggregations.filter((p) => p.totalSavingsRp > 0).slice(0, 5);
    const otherSavings = pbfAggregations
      .filter((p) => p.totalSavingsRp > 0)
      .slice(5)
      .reduce((sum, p) => sum + p.totalSavingsRp, 0);

    const data = top.map((p) => ({
      name: p.pbf,
      value: p.totalSavingsRp,
      color: p.color,
    }));

    if (otherSavings > 0) {
      data.push({
        name: 'PBF Lainnya',
        value: otherSavings,
        color: '#94a3b8',
      });
    }

    return data;
  }, [pbfAggregations]);

  const handleApplyAll = () => {
    if (selectedCategory === 'all') {
      onApplyBestPricesToTransactions();
    } else {
      onApplyBestPricesToTransactions(selectedCategory);
    }
    showToast(
      'Auto Best-Price Diterapkan!',
      'success',
      'Harga termurah dari katalog penawaran distributor telah diterapkan ke lembar pesanan.'
    );
  };

  const handleToggleSort = (field: 'savings' | 'nama' | 'pbf' | 'pct') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. HERO EXECUTIVE SUMMARY BAR */}
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900/90 to-emerald-950/40 border border-emerald-500/20 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 font-semibold tracking-wider uppercase">
              <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span>Executive Cost Intelligence &bull; Auto Best-Price</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Ringkasan Efisiensi &amp; Penghematan PBF
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Visualisasi komparasi nilai penghematan yang diperoleh dari penerapan otomatis harga distributor (PBF) termurah dibandingkan entri harga manual sebelumnya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleApplyAll}
              className="px-5 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-extrabold rounded-2xl text-xs sm:text-sm flex items-center gap-2.5 shadow-lg shadow-emerald-500/25 transition-all transform active:scale-95 cursor-pointer"
            >
              <Zap className="w-4 h-4 text-slate-950 fill-current" />
              <span>Terapkan Auto Best-Price Sekarang</span>
            </button>
            <button
              onClick={() => onNavigateToTransaksi('perhitungan')}
              className="px-4 py-3 bg-white/10 hover:bg-white/15 text-white font-semibold rounded-2xl text-xs sm:text-sm flex items-center gap-2 border border-white/10 transition"
            >
              <span>Buka Surat Pesanan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. KEY PERFORMANCE STATS CARDS */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mt-6 pt-6 border-t border-white/10">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-1">
            <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
              Total Potensi Hemat
            </span>
            <div className="text-xl sm:text-2xl font-black font-mono text-emerald-300">
              Rp {Math.round(metrics.totalPotentialSavings).toLocaleString('id-ID')}
            </div>
            <span className="text-[10px] text-emerald-400 font-medium">
              Efisiensi {metrics.overallPct.toFixed(1)}% dari total anggaran
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-1">
            <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
              Peluang Optimasi
            </span>
            <div className="text-xl sm:text-2xl font-black font-mono text-amber-300">
              {metrics.opportunityCount} <span className="text-xs font-normal text-slate-400">Obat</span>
            </div>
            <span className="text-[10px] text-amber-400 font-medium">
              Tersedia harga distributor lebih murah
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-1">
            <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
              PBF Paling Kompetitif
            </span>
            <div className="text-base sm:text-lg font-black text-indigo-300 truncate">
              {metrics.topPbf ? metrics.topPbf.pbf : 'Belum Ada Data'}
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              {metrics.topPbf
                ? `Kontribusi Hemat: Rp ${Math.round(metrics.topPbf.totalSavingsRp).toLocaleString('id-ID')}`
                : 'Input penawaran di Price List'}
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-1">
            <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
              Status Best-Price
            </span>
            <div className="text-xl sm:text-2xl font-black font-mono text-cyan-300">
              {metrics.optimizedCount} / {metrics.totalItems}
            </div>
            <span className="text-[10px] text-cyan-400 font-medium">
              Item telah menggunakan penawaran terbaik
            </span>
          </div>
        </div>
      </div>

      {/* 3. RECHARTS VISUALIZATION SUITE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Bar Chart Categorized by PBF */}
        <div className="lg:col-span-2 bg-slate-900/80 border border-white/10 rounded-3xl p-6 backdrop-blur-xl shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-400" />
                <span>Penghematan Berdasarkan Distributor (PBF)</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Total nominal pengeluaran yang dihemat dengan memilih masing-masing PBF
              </p>
            </div>
          </div>

          {barChartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-400 text-xs">
              <AlertCircle className="w-8 h-8 text-slate-500 mb-2" />
              <span>Belum ada perbandingan harga penawaran PBF yang menghasilkan selisih penghematan.</span>
              <span className="text-[11px] text-slate-500 mt-1">Tambahkan penawaran di menu Price List atau unggah PDF distributor.</span>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    interval={0}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={10}
                    tickFormatter={(val) => `Rp ${(val / 1000).toLocaleString('id-ID')}k`}
                    width={75}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-slate-950 border border-white/20 p-3 rounded-xl shadow-2xl text-xs space-y-1">
                            <p className="font-bold text-white">{data.fullName}</p>
                            <p className="text-emerald-400 font-mono font-bold">
                              Hemat: Rp {Math.round(data.Penghematan).toLocaleString('id-ID')}
                            </p>
                            <p className="text-slate-400 text-[10px]">
                              Menang pada {data.itemsCount} item obat
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="Penghematan" radius={[8, 8, 0, 0]}>
                    {barChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right: Donut Chart Distribution of Savings */}
        <div className="bg-slate-900/80 border border-white/10 rounded-3xl p-6 backdrop-blur-xl shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Percent className="w-4 h-4 text-indigo-400" />
                <span>Pangsa Penghematan</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Distribusi kontribusi PBF terhadap efisiensi total
              </p>
            </div>
          </div>

          {pieChartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-400 text-xs">
              <span>Tidak ada data persentase</span>
            </div>
          ) : (
            <div className="h-72 w-full flex flex-col items-center justify-center">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        const pct = metrics.totalPotentialSavings > 0
                          ? ((data.value / metrics.totalPotentialSavings) * 100).toFixed(1)
                          : '0';
                        return (
                          <div className="bg-slate-950 border border-white/20 p-2.5 rounded-xl shadow-2xl text-xs space-y-0.5">
                            <p className="font-bold text-white">{data.name}</p>
                            <p className="text-emerald-400 font-mono font-bold">
                              Rp {Math.round(data.value).toLocaleString('id-ID')} ({pct}%)
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              {/* Custom Legend */}
              <div className="w-full grid grid-cols-2 gap-x-2 gap-y-1 mt-2 text-[10px]">
                {pieChartData.slice(0, 4).map((entry, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                    <span className="text-slate-300 truncate">{entry.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. DETAILED COMPARISON TABLE WITH SORTING & FILTER */}
      <div className="bg-slate-900/80 border border-white/10 rounded-3xl p-5 sm:p-6 backdrop-blur-xl shadow-2xl space-y-4">
        {/* Table Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-2xl border border-white/10 text-xs">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-xl font-semibold transition ${
                activeTab === 'all' ? 'bg-white/15 text-white font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Semua Obat ({savingsAnalysis.length})
            </button>
            <button
              onClick={() => setActiveTab('opportunity')}
              className={`px-3 py-1.5 rounded-xl font-semibold transition flex items-center gap-1.5 ${
                activeTab === 'opportunity'
                  ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Bisa Dioptimalkan ({metrics.opportunityCount})</span>
            </button>
            <button
              onClick={() => setActiveTab('optimized')}
              className={`px-3 py-1.5 rounded-xl font-semibold transition flex items-center gap-1.5 ${
                activeTab === 'optimized'
                  ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Sudah Termurah ({metrics.optimizedCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari obat atau PBF..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as any)}
              className="bg-slate-900 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              <option value="reguler">Reguler</option>
              <option value="prekursor">Prekursor</option>
              <option value="oot">OOT</option>
              <option value="retur">Retur</option>
            </select>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto max-h-[50vh] scrollbar-thin rounded-2xl border border-white/5">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-950/80 sticky top-0 z-10 text-slate-300 font-semibold border-b border-white/10">
              <tr>
                <th className="p-3 text-center w-10">NO</th>
                <th
                  onClick={() => handleToggleSort('nama')}
                  className="p-3 min-w-[200px] cursor-pointer select-none hover:text-white"
                >
                  <div className="flex items-center gap-1.5">
                    <span>NAMA OBAT</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  </div>
                </th>
                <th className="p-3 min-w-[140px]">PBF SEBELUMNYA</th>
                <th
                  onClick={() => handleToggleSort('pbf')}
                  className="p-3 min-w-[140px] cursor-pointer select-none hover:text-white"
                >
                  <div className="flex items-center gap-1.5">
                    <span>PBF BEST-PRICE</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  </div>
                </th>
                <th className="p-3 text-right min-w-[110px]">HARGA SEBELUM</th>
                <th className="p-3 text-right min-w-[110px]">HARGA TERBAIK</th>
                <th className="p-3 text-center min-w-[70px]">QTY</th>
                <th
                  onClick={() => handleToggleSort('savings')}
                  className="p-3 text-right min-w-[130px] cursor-pointer select-none hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-emerald-400 font-bold">TOTAL HEMAT</span>
                    <ArrowUpDown className="w-3 h-3 text-emerald-400" />
                  </div>
                </th>
                <th className="p-3 text-center min-w-[110px]">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {sortedRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400 text-xs">
                    Tidak ada item obat yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                sortedRecords.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-white/[0.04] transition">
                    <td className="p-3 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="p-3 font-bold text-white">
                      <p>{item.nama}</p>
                      <span className="text-[10px] text-slate-400 uppercase font-mono">
                        {item.category}
                      </span>
                    </td>
                    <td className="p-3 text-slate-400">
                      <p className="truncate max-w-[130px]">{item.currentPbf}</p>
                    </td>
                    <td className="p-3 font-semibold text-emerald-300">
                      <p className="truncate max-w-[130px]">{item.bestPbf}</p>
                    </td>
                    <td className="p-3 text-right font-mono text-slate-400">
                      Rp {item.currentHpp.toLocaleString('id-ID')}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-emerald-300">
                      Rp {item.bestHpp.toLocaleString('id-ID')}
                    </td>
                    <td className="p-3 text-center font-mono text-slate-300">{item.qty}</td>
                    <td className="p-3 text-right font-mono font-extrabold text-emerald-400">
                      {item.totalSavingsRp > 0 ? (
                        <>
                          <div>Rp {Math.round(item.totalSavingsRp).toLocaleString('id-ID')}</div>
                          <span className="text-[10px] text-emerald-400/80 font-normal">
                            (-{item.savingsPct.toFixed(1)}%)
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-500 font-normal">-</span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      {item.status === 'opportunity' ? (
                        <span className="bg-amber-500/20 text-amber-300 border border-amber-400/30 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                          Bisa Hemat
                        </span>
                      ) : item.status === 'optimized' ? (
                        <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                          Optimal
                        </span>
                      ) : (
                        <span className="bg-white/5 text-slate-400 border border-white/10 px-2 py-0.5 rounded-lg text-[10px]">
                          Standar
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
