
import React, { useState, useEffect, useMemo } from 'react';
import { RegistrationStatus, Registration, UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { sendWANotification, formatStatusUpdateMessage } from '../services/notificationService';

interface DashboardProps {
  currentUser: UserProfile;
}

const StatusBadge: React.FC<{ status: RegistrationStatus; large?: boolean }> = ({ status, large }) => {
  const styles = {
    PENDING: 'bg-amber-100 text-amber-700 border-amber-200',
    SURVEY: 'bg-blue-100 text-blue-700 border-blue-200',
    INSTALLATION: 'bg-purple-100 text-purple-700 border-purple-200',
    INSTALLATION_COMPLETED: 'bg-cyan-100 text-cyan-700 border-cyan-200',
    ACTIVE: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    CANCELLED: 'bg-rose-100 text-rose-700 border-rose-200',
  };

  const getLabel = (s: string) => {
    if (s === 'INSTALLATION') return 'PROCESS INSTALLATION';
    if (s === 'INSTALLATION_COMPLETED') return 'INSTALLATION COMPLETED';
    return s;
  };

  return (
    <span className={`${large ? 'px-4 py-1.5 text-[11px]' : 'px-3 py-1 text-[9px]'} rounded-full font-black border uppercase tracking-widest shadow-sm inline-block whitespace-nowrap ${styles[status] || 'bg-slate-100 text-slate-600'}`}>
      {getLabel(status)}
    </span>
  );
};

const DetailItem: React.FC<{ label: string; value: string | undefined; icon: React.ReactNode }> = ({ label, value, icon }) => (
  <div className="flex items-start space-x-3 group">
    <div className="mt-1 text-slate-400 group-hover:text-teal-500 transition-colors shrink-0">
      {icon}
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">{label}</p>
      <p className="text-sm font-bold text-slate-800 break-words leading-tight">{value || '-'}</p>
    </div>
  </div>
);

const Dashboard: React.FC<DashboardProps> = ({ currentUser }) => {
  const [activeTab, setActiveTab] = useState<'registrations' | 'performance'>('registrations');
  const [selectedReg, setSelectedReg] = useState<any | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState<any[]>([]);

  useEffect(() => {
    fetchRegistrations();
  }, [currentUser]);

  const fetchRegistrations = async () => {
    try {
      setLoading(true);
      let query = supabase
        .from('registrations')
        .select(`
          *,
          package:internet_packages(name, speed, price),
          marketing:profiles!marketing_id(id, full_name),
          technician:profiles!technician_id(id, full_name),
          technician_2:profiles!technician_2_id(id, full_name)
        `)
        .order('created_at', { ascending: false });

      if (currentUser.role === 'MARKETING') {
        query = query.eq('marketing_id', currentUser.id);
      } else if (currentUser.role === 'TECHNICIAN') {
        query = query.or(`technician_id.eq.${currentUser.id},technician_2_id.eq.${currentUser.id}`);
      }

      const { data, error } = await query;
      if (error) throw error;
      setRegistrations(data || []);
    } catch (err) {
      console.error('Error fetching registrations:', err);
    } finally {
      setLoading(false);
    }
  };

  const performanceStats = useMemo(() => {
    const statsMap: Record<string, {
      marketingName: string;
      total: number;
      leads: Record<string, { name: string, count: number }>;
      partners: Record<string, { name: string, count: number }>;
    }> = {};

    registrations.forEach(reg => {
      const mId = reg.marketing_id;
      const mName = reg.marketing?.full_name || 'Marketing Tidak Diketahui';
      
      if (mId) {
        if (!statsMap[mId]) {
          statsMap[mId] = { marketingName: mName, total: 0, leads: {}, partners: {} };
        }

        const isLead = reg.technician_id === currentUser.id;
        const isPartner = reg.technician_2_id === currentUser.id;

        if (currentUser.role === 'TECHNICIAN') {
          // Hanya hitung jika teknisi yang sedang login terlibat
          if (isLead || isPartner) {
            statsMap[mId].total++;
          }
        } else {
          // Untuk Admin tampilkan semua breakdown
          statsMap[mId].total++;
          if (reg.technician_id && reg.technician) {
            const tId = reg.technician_id;
            const tName = reg.technician.full_name;
            if (!statsMap[mId].leads[tId]) statsMap[mId].leads[tId] = { name: tName, count: 0 };
            statsMap[mId].leads[tId].count++;
          }
          if (reg.technician_2_id && reg.technician_2) {
            const t2Id = reg.technician_2_id;
            const t2Name = reg.technician_2.full_name;
            if (!statsMap[mId].partners[t2Id]) statsMap[mId].partners[t2Id] = { name: t2Name, count: 0 };
            statsMap[mId].partners[t2Id].count++;
          }
        }
      }
    });

    let result = Object.values(statsMap);
    if (currentUser.role === 'TECHNICIAN') {
      // Pastikan hanya menampilkan marketing yang memberikan penugasan ke teknisi ini
      result = result.filter(stat => stat.total > 0);
    }
    return result.sort((a, b) => b.total - a.total);
  }, [registrations, currentUser.role, currentUser.id]);

  const filteredRegs = useMemo(() => {
    return registrations.filter(r => 
      (r.customer_name?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
      (r.customer_phone || '').includes(searchQuery)
    );
  }, [registrations, searchQuery]);

  const stats = useMemo(() => ({
    pending: registrations.filter(r => r.status === 'PENDING').length,
    survey: registrations.filter(r => r.status === 'SURVEY').length,
    installation: registrations.filter(r => r.status === 'INSTALLATION').length,
    installation_completed: registrations.filter(r => r.status === 'INSTALLATION_COMPLETED').length,
    active: registrations.filter(r => r.status === 'ACTIVE').length,
    cancelled: registrations.filter(r => r.status === 'CANCELLED').length,
  }), [registrations]);

  const handleUpdateReg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReg) return;
    
    setIsSaving(true);
    try {
      const { error: dbError } = await supabase
        .from('registrations')
        .update({ 
          status: selectedReg.status,
          notes: selectedReg.notes,
          customer_name: selectedReg.customer_name,
          customer_phone: selectedReg.customer_phone
        })
        .eq('id', selectedReg.id);

      if (dbError) throw dbError;

      setRegistrations(prev => prev.map(r => r.id === selectedReg.id ? { ...r, ...selectedReg } : r));
      
      const message = formatStatusUpdateMessage({
        customerName: selectedReg.customer_name,
        newStatus: selectedReg.status,
        packageName: selectedReg.package?.name || '-',
        updatedBy: currentUser.full_name,
        notes: selectedReg.notes
      });
      
      await sendWANotification(message).catch(() => null);

      setIsEditing(false);
      alert('Berhasil memperbarui progres pendaftaran!');
    } catch (err: any) {
      alert(`GAGAL: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const getStatusButtonStyle = (statusId: string, currentStatus: string) => {
    const isActive = statusId === currentStatus;
    const base = "px-3 py-4 rounded-xl border-2 font-black text-[10px] uppercase tracking-widest transition-all text-center flex-1 min-w-[120px]";
    
    const colors: Record<string, string> = {
      PENDING: isActive ? 'border-amber-500 bg-amber-50 text-amber-700 shadow-lg' : 'border-slate-100 text-slate-400',
      SURVEY: isActive ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-lg' : 'border-slate-100 text-slate-400',
      INSTALLATION: isActive ? 'border-purple-500 bg-purple-50 text-purple-700 shadow-lg' : 'border-slate-100 text-slate-400',
      INSTALLATION_COMPLETED: isActive ? 'border-cyan-500 bg-cyan-50 text-cyan-700 shadow-lg' : 'border-slate-100 text-slate-400',
      ACTIVE: isActive ? 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-lg' : 'border-slate-100 text-slate-400',
      CANCELLED: isActive ? 'border-rose-500 bg-rose-50 text-rose-700 shadow-lg' : 'border-slate-100 text-slate-400',
    };

    return `${base} ${colors[statusId] || 'border-slate-100 text-slate-400'}`;
  };

  const openMaps = (lat?: number, lng?: number) => {
    if (lat && lng) window.open(`https://www.google.com/maps?q=${lat},${lng}`, '_blank');
    else alert('Koordinat GPS tidak tersedia.');
  };

  if (loading) return (
    <div className="p-10 flex flex-col items-center justify-center space-y-4">
      <div className="animate-spin h-8 w-8 border-4 border-teal-500 border-t-transparent rounded-full"></div>
      <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Sinkronisasi data...</p>
    </div>
  );

  return (
    <div className="space-y-6 sm:space-y-10 animate-in fade-in duration-500">
      {/* Stats Cards - RWD Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-5">
        {[
          { label: 'Pending', count: stats.pending, icon: '⏳', border: 'border-amber-100' },
          { label: 'Survey', count: stats.survey, icon: '📍', border: 'border-blue-100' },
          { label: 'PROSES INSTALASI', count: stats.installation, icon: '🛠️', border: 'border-purple-100' },
          { label: 'INSTALASI SELESAI', count: stats.installation_completed, icon: '📋', border: 'border-cyan-100' },
          { label: 'AKTIF', count: stats.active, icon: '✅', border: 'border-emerald-100' },
          { label: 'BATAL', count: stats.cancelled, icon: '❌', border: 'border-rose-100' },
        ].map((stat, i) => (
          <div key={i} className={`bg-white p-4 sm:p-6 rounded-2xl sm:rounded-[2.5rem] border-2 ${stat.border} shadow-sm relative overflow-hidden transition-all hover:shadow-md active:scale-95`}>
             <div className="flex items-center justify-between mb-2">
                <span className="text-xl sm:text-2xl">{stat.icon}</span>
                <span className="text-[7px] sm:text-[9px] font-black text-slate-400 uppercase tracking-widest leading-tight text-right">{stat.label}</span>
             </div>
             <p className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">{stat.count}</p>
          </div>
        ))}
      </div>

      {/* Tabs Toggle - Center & Fully Symmetrical */}
      <div className="w-full max-w-2xl mx-auto px-2 sm:px-0">
        <div className="flex bg-slate-200/50 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
          <button 
            onClick={() => setActiveTab('registrations')}
            className={`flex-1 px-4 py-3.5 rounded-[14px] text-[10px] sm:text-[11px] font-black uppercase tracking-widest transition-all duration-300 text-center ${activeTab === 'registrations' ? 'bg-white text-teal-600 shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Daftar Registrasi
          </button>
          <button 
            onClick={() => setActiveTab('performance')}
            className={`flex-1 px-4 py-3.5 rounded-[14px] text-[10px] sm:text-[11px] font-black uppercase tracking-widest transition-all duration-300 text-center ${activeTab === 'performance' ? 'bg-white text-teal-600 shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Statistik Penugasan
          </button>
        </div>
      </div>

      {activeTab === 'registrations' ? (
        <div className="bg-white rounded-[2rem] sm:rounded-[3rem] border border-slate-200 overflow-hidden shadow-2xl shadow-slate-200/50">
          <div className="p-6 sm:p-10 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-slate-50/50">
            <div className="shrink-0">
               <h3 className="font-black text-slate-900 text-xl sm:text-2xl tracking-tight">Database Registrasi</h3>
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Sistem Manajemen ISP Digital</p>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <span className="absolute inset-y-0 left-4 flex items-center text-slate-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
              </span>
              <input 
                type="text" 
                placeholder="Cari nama pelanggan..." 
                className="w-full pl-11 pr-6 py-3.5 sm:py-4 bg-white border-2 border-slate-200 rounded-2xl text-sm font-medium text-black outline-none focus:border-teal-500 transition-all shadow-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {filteredRegs.length === 0 ? (
            <div className="py-24 text-center px-6">
               <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                 <svg className="w-10 h-10 text-slate-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"></path></svg>
               </div>
               <p className="text-slate-400 font-bold text-[11px] uppercase tracking-widest">Data pendaftaran tidak ditemukan</p>
            </div>
          ) : (
            <>
              {/* Mobile View Table */}
              <div className="lg:hidden divide-y divide-slate-100 overflow-hidden">
                {filteredRegs.map((reg) => (
                  <div key={reg.id} className="p-6 hover:bg-slate-50 active:bg-slate-100 transition-colors" onClick={() => setSelectedReg(reg)}>
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center space-x-4">
                        <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center font-black text-sm shadow-lg">
                          {reg.customer_name?.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 text-base leading-tight truncate pr-2">{reg.customer_name}</p>
                          <p className="text-[10px] text-teal-600 font-black mt-1 tracking-wider uppercase">+62 {reg.customer_phone}</p>
                        </div>
                      </div>
                      <StatusBadge status={reg.status} />
                    </div>
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex justify-between items-center">
                      <div className="min-w-0 flex-1">
                        <p className="text-[8px] text-slate-500 font-black uppercase tracking-widest leading-none mb-1.5">Layanan</p>
                        <p className="text-xs font-bold text-slate-800 truncate pr-3">{reg.package?.name || '-'}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[8px] text-slate-500 font-black uppercase tracking-widest leading-none mb-1.5">Kecepatan</p>
                        <p className="text-xs font-bold text-teal-600">{reg.package?.speed || '-'}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop View Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Pelanggan</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Layanan ISP</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Status Progres</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Navigasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {filteredRegs.map((reg) => (
                      <tr key={reg.id} className="hover:bg-teal-50/20 transition-colors group">
                        <td className="px-10 py-7">
                          <div className="flex items-center space-x-5">
                             <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center font-black text-slate-400 text-sm shrink-0 group-hover:bg-teal-600 group-hover:text-white group-hover:rotate-3 transition-all shadow-sm">
                                {reg.customer_name?.charAt(0)}
                             </div>
                             <div className="min-w-0">
                                <p className="font-bold text-slate-900 text-base truncate">{reg.customer_name}</p>
                                <p className="text-[10px] text-slate-400 font-black tracking-widest uppercase truncate mt-0.5">+62 {reg.customer_phone}</p>
                             </div>
                          </div>
                        </td>
                        <td className="px-10 py-7">
                          <div className="inline-flex flex-col bg-slate-100 px-4 py-2 rounded-xl border border-slate-200 group-hover:bg-white group-hover:border-teal-200 transition-all">
                             <p className="text-xs text-slate-800 font-black leading-none">{reg.package?.name || '-'}</p>
                             <p className="text-[9px] text-teal-600 font-black uppercase tracking-[0.15em] mt-1.5">{reg.package?.speed || '-'}</p>
                          </div>
                        </td>
                        <td className="px-10 py-7 text-center">
                          <StatusBadge status={reg.status} />
                        </td>
                        <td className="px-10 py-7 text-right">
                          <button 
                            onClick={() => setSelectedReg(reg)}
                            className="px-6 py-3 bg-white border-2 border-slate-200 text-slate-600 rounded-xl font-black text-[10px] uppercase tracking-widest hover:border-teal-500 hover:text-teal-600 transition-all active:scale-95 shadow-sm"
                          >
                            Buka Detail
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        /* Statistik Penugasan - RWD & ROLE SPECIFIC */
        <div className="space-y-6 sm:space-y-10 animate-in slide-in-from-right-6 duration-500 pb-16 px-1 sm:px-0">
           <div className="bg-white rounded-[2.5rem] sm:rounded-[4rem] border border-slate-200 overflow-hidden shadow-2xl shadow-slate-200/40">
             
             {/* Header Statistik */}
             <div className="p-8 sm:p-14 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <h3 className="font-black text-slate-900 text-2xl sm:text-3xl tracking-tight leading-none">
                    {currentUser.role === 'TECHNICIAN' ? 'Statistik Penugasan Saya' : 'Laporan Performa Tim'}
                  </h3>
                  <p className="text-[10px] sm:text-xs font-black text-slate-400 uppercase tracking-[0.15em] flex items-center">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full mr-3 animate-pulse" />
                    {currentUser.role === 'TECHNICIAN' ? 'Data penugasan yang masuk dari tim marketing' : 'Analisis distribusi penugasan teknisi lapangan'}
                  </p>
                </div>
             </div>
             
             <div className="p-6 sm:p-14">
                {performanceStats.length === 0 ? (
                  <div className="py-28 text-center bg-slate-50/50 rounded-[3rem] border-2 border-dashed border-slate-200">
                     <div className="w-24 h-24 bg-white rounded-[2rem] flex items-center justify-center mx-auto mb-8 shadow-inner">
                        <svg className="w-12 h-12 text-slate-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>
                     </div>
                     <p className="text-slate-400 font-bold text-[11px] uppercase tracking-widest">Belum ada data penugasan yang tercatat</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 sm:gap-10">
                    {performanceStats.map((stat, idx) => (
                      <div key={idx} className="bg-slate-50/50 rounded-[2.5rem] sm:rounded-[3.5rem] border border-slate-200 p-8 sm:p-10 space-y-8 transition-all hover:bg-white hover:shadow-2xl hover:border-teal-100 group flex flex-col">
                        
                        {/* Header Marketing Card */}
                        <div className={`flex items-center justify-between ${currentUser.role === 'TECHNICIAN' ? '' : 'border-b border-slate-100 pb-7'}`}>
                           <div className="flex items-center space-x-5 min-w-0">
                              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[1.5rem] sm:rounded-[2rem] bg-slate-900 text-white flex items-center justify-center font-black text-2xl sm:text-3xl shadow-xl group-hover:bg-teal-600 group-hover:-rotate-3 transition-all shrink-0">
                                {stat.marketingName.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                 <h4 className="font-black text-slate-900 text-lg sm:text-xl leading-tight truncate">{stat.marketingName}</h4>
                                 <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1.5">Marketing Rep.</p>
                              </div>
                           </div>
                           <div className="bg-white p-4 sm:p-5 rounded-[1.5rem] sm:rounded-[2rem] border border-slate-200 text-center shadow-sm min-w-[85px] sm:min-w-[110px] shrink-0">
                              <p className="text-3xl sm:text-4xl font-black text-teal-600 leading-none">{stat.total}</p>
                              <p className="text-[8px] sm:text-[9px] font-black text-slate-400 uppercase tracking-widest mt-2">
                                PENUGASAN
                              </p>
                           </div>
                        </div>

                        {/* Statistik Detail (Sembunyikan Label Utama/Pendamping jika role TECHNICIAN) */}
                        {currentUser.role !== 'TECHNICIAN' && (
                          <div className="flex-1 space-y-8">
                             <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-5">
                                <div className="flex items-center justify-between px-1">
                                   <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest">Lead Teknisi (Utama)</p>
                                </div>
                                <div className="space-y-4">
                                   {Object.values(stat.leads).length > 0 ? Object.values(stat.leads).sort((a,b) => b.count - a.count).map((l, i) => (
                                     <div key={i} className="space-y-2 group/row">
                                        <div className="flex justify-between items-center px-1">
                                           <span className="text-xs font-bold text-slate-600 group-hover/row:text-slate-900 transition-colors truncate pr-3">{l.name}</span>
                                           <span className="text-[11px] font-black text-teal-600 bg-teal-50 px-2 py-0.5 rounded-md">{l.count}x</span>
                                        </div>
                                        <div className="h-1.5 bg-slate-50 rounded-full w-full overflow-hidden border border-slate-100">
                                           <div className="h-full bg-teal-500 rounded-full transition-all duration-700 ease-out shadow-[0_0_8px_rgba(20,184,166,0.3)]" style={{ width: `${(l.count / stat.total) * 100}%` }} />
                                        </div>
                                     </div>
                                   )) : <p className="text-[10px] italic text-slate-400 text-center py-2">Tidak ada data penugasan utama.</p>}
                                </div>
                             </div>

                             <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-5">
                                <div className="flex items-center justify-between px-1">
                                   <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest">Teknisi Pendamping</p>
                                </div>
                                <div className="space-y-4">
                                   {Object.values(stat.partners).length > 0 ? Object.values(stat.partners).sort((a,b) => b.count - a.count).map((p, i) => (
                                     <div key={i} className="space-y-2 group/row">
                                        <div className="flex justify-between items-center px-1">
                                           <span className="text-xs font-bold text-slate-600 group-hover/row:text-slate-900 transition-colors truncate pr-3">{p.name}</span>
                                           <span className="text-[11px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">{p.count}x</span>
                                        </div>
                                        <div className="h-1.5 bg-slate-50 rounded-full w-full overflow-hidden border border-slate-100">
                                           <div className="h-full bg-indigo-500 rounded-full transition-all duration-700 ease-out shadow-[0_0_8px_rgba(99,102,241,0.3)]" style={{ width: `${(p.count / stat.total) * 100}%` }} />
                                        </div>
                                     </div>
                                   )) : <p className="text-[10px] italic text-slate-400 text-center py-2">Tidak ada data penugasan partner.</p>}
                                </div>
                             </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
             </div>
           </div>
        </div>
      )}

      {selectedReg && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-4xl rounded-t-[3rem] sm:rounded-[4rem] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-500 flex flex-col h-[94vh] sm:h-auto sm:max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-6 sm:p-12 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 relative">
              <div className="flex items-center space-x-5 sm:space-x-8 min-w-0">
                <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-[1.5rem] sm:rounded-[2.5rem] bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center text-white font-black text-2xl sm:text-3xl shadow-xl shrink-0">
                  {selectedReg.customer_name?.charAt(0)}
                </div>
                <div className="min-w-0">
                   <h3 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight truncate leading-tight pr-2">{selectedReg.customer_name}</h3>
                   <div className="flex items-center space-x-3 mt-1.5 sm:mt-2">
                      <StatusBadge status={selectedReg.status} large />
                      <p className="text-[9px] sm:text-[10px] text-slate-400 font-black uppercase tracking-widest hidden xs:block truncate">
                         REG ID: {selectedReg.id.slice(0,8).toUpperCase()}
                      </p>
                   </div>
                </div>
              </div>
              <button 
                onClick={() => { setSelectedReg(null); setIsEditing(false); }} 
                className="w-12 h-12 sm:w-16 sm:h-16 bg-slate-50 rounded-[1.25rem] sm:rounded-[2rem] hover:bg-rose-50 hover:text-rose-500 transition-all flex items-center justify-center text-slate-400 active:scale-90 group"
              >
                <svg className="w-6 h-6 sm:w-8 sm:h-8 group-hover:rotate-90 transition-transform duration-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-12 bg-slate-50/50 custom-scrollbar">
              {!isEditing ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12">
                  <div className="lg:col-span-5 space-y-8">
                    <div className="bg-white p-8 sm:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-8">
                       <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em]">Data Kontak & ID</p>
                       <DetailItem label="WhatsApp Aktif" value={"+62 " + selectedReg.customer_phone} icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path></svg>} />
                       <DetailItem label="NIK Klien" value={selectedReg.nik} icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2"></path></svg>} />
                       {selectedReg.ktp_photo && (
                         <div className="pt-4 border-t border-slate-100">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-4">Lampiran Foto KTP</p>
                            <img src={selectedReg.ktp_photo} className="w-full rounded-[1.5rem] border-4 border-white shadow-xl max-h-56 object-cover transition-transform hover:scale-[1.03]" alt="KTP" />
                         </div>
                       )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-8">
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-7">
                           <div className="flex justify-between items-center">
                              <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em]">Titik Pasang</p>
                              <button onClick={() => openMaps(selectedReg.latitude, selectedReg.longitude)} className="text-[9px] font-black text-white bg-slate-900 px-3 py-1.5 rounded-xl hover:bg-teal-600 transition-all flex items-center space-x-2">
                                 <span>GPS MAPS</span>
                                 <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                              </button>
                           </div>
                           <DetailItem label="Alamat Detail" value={`${selectedReg.kampung}, RT${selectedReg.rt}/RW${selectedReg.rw}, Desa ${selectedReg.desa}`} icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path></svg>} />
                           <DetailItem label="Wilayah" value={`${selectedReg.kecamatan}, ${selectedReg.kabupaten}`} icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>} />
                        </div>

                        <div className="bg-slate-900 p-8 rounded-[2.5rem] sm:rounded-[3.5rem] text-white shadow-2xl flex flex-col justify-center relative overflow-hidden group">
                           <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-125 group-hover:rotate-12 transition-transform duration-500">
                              <svg className="w-24 h-24" fill="currentColor" viewBox="0 0 24 24"><path d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                           </div>
                           <p className="text-[9px] font-black opacity-50 uppercase tracking-[0.25em] mb-2">Pilihan Paket</p>
                           <h4 className="text-2xl sm:text-3xl font-black leading-tight tracking-tight truncate">{selectedReg.package?.name || '-'}</h4>
                           <p className="text-xs font-bold text-teal-400 mt-2 uppercase tracking-widest">{selectedReg.package?.speed || '-'}</p>
                           <div className="mt-6 pt-6 border-t border-white/10">
                              <p className="text-[9px] font-black opacity-50 uppercase tracking-widest mb-1">Total Biaya</p>
                              <p className="text-xl font-black text-white">Rp {Number(selectedReg.package?.price || 0).toLocaleString('id-ID')}</p>
                           </div>
                        </div>
                     </div>

                     <div className="bg-white p-8 sm:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-8">
                        <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em]">Log Catatan & Personel</p>
                        <div className="p-6 bg-slate-50 rounded-[1.5rem] border border-slate-100 text-sm font-medium text-slate-600 italic leading-relaxed min-h-[120px] shadow-inner">
                           {selectedReg.notes || 'Belum ada laporan teknis untuk pendaftaran ini.'}
                        </div>
                        <div className="grid grid-cols-2 gap-6 pt-2">
                           <DetailItem label="Lead Teknisi" value={selectedReg.technician?.full_name} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>} />
                           <DetailItem label="Penanggungjawab" value={selectedReg.marketing?.full_name} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"></path></svg>} />
                        </div>
                     </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleUpdateReg} className="max-w-3xl mx-auto space-y-10 py-6 animate-in slide-in-from-bottom-4 duration-500">
                   <div className="space-y-6">
                      <label className="text-xs font-black text-slate-900 uppercase tracking-[0.25em] block text-center">Tentukan Status Progres Baru:</label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                        {['PENDING', 'SURVEY', 'INSTALLATION', 'INSTALLATION_COMPLETED', 'ACTIVE', 'CANCELLED']
                          .filter(s => {
                            if (currentUser.role === 'MARKETING') return ['PENDING', 'SURVEY', 'CANCELLED'].includes(s);
                            if (currentUser.role === 'TECHNICIAN') return ['INSTALLATION', 'INSTALLATION_COMPLETED'].includes(s);
                            return true;
                          })
                          .map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setSelectedReg({...selectedReg, status: s})}
                            className={getStatusButtonStyle(s, selectedReg.status)}
                          >
                            {s === 'INSTALLATION' ? 'PROSES INSTALASI' : (s === 'INSTALLATION_COMPLETED' ? 'INSTALASI SELESAI' : s)}
                          </button>
                        ))}
                      </div>
                   </div>

                   <div className="space-y-3">
                     <label className="text-[10px] font-black text-slate-900 uppercase tracking-widest block ml-2">Laporan Kejadian Lapangan:</label>
                     <textarea 
                       rows={6}
                       className="w-full px-7 py-5 bg-white border-2 border-slate-200 rounded-[2rem] text-sm font-medium text-black focus:border-teal-500 outline-none resize-none shadow-sm transition-all placeholder:text-slate-300"
                       placeholder="Deskripsikan secara detail hasil pengecekan atau proses instalasi..."
                       value={selectedReg.notes || ''}
                       onChange={(e) => setSelectedReg({...selectedReg, notes: e.target.value})}
                     />
                   </div>
                </form>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-6 sm:p-12 border-t border-slate-100 bg-white shrink-0 flex gap-4">
              {!isEditing ? (
                <>
                  <button 
                    onClick={() => setIsEditing(true)} 
                    className="flex-1 px-6 py-5 sm:py-6 bg-slate-900 text-white rounded-[1.5rem] sm:rounded-[2rem] font-black text-xs sm:text-sm uppercase tracking-widest shadow-2xl hover:bg-teal-600 transition-all active:scale-95"
                  >
                    UBAH PROGRES SISTEM
                  </button>
                  <button 
                    onClick={() => setSelectedReg(null)} 
                    className="px-8 py-5 sm:py-6 bg-slate-100 text-slate-600 rounded-[1.5rem] sm:rounded-[2rem] font-black text-xs sm:text-sm uppercase tracking-widest hover:bg-slate-200 transition-all"
                  >
                    TUTUP
                  </button>
                </>
              ) : (
                <>
                  <button 
                    onClick={handleUpdateReg} 
                    disabled={isSaving}
                    className="flex-1 px-6 py-5 bg-teal-600 text-white rounded-[1.5rem] font-black text-xs uppercase tracking-widest shadow-xl flex items-center justify-center space-x-3 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <div className="animate-spin h-5 w-5 border-3 border-white border-t-transparent rounded-full" />
                    ) : (
                      <>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                        <span>SIMPAN PEMBARUAN</span>
                      </>
                    )}
                  </button>
                  <button 
                    onClick={() => setIsEditing(false)} 
                    className="px-8 py-5 bg-slate-100 text-slate-600 rounded-[1.5rem] font-black text-xs uppercase tracking-widest hover:bg-slate-200 transition-all"
                  >
                    BATAL
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
