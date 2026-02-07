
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
    if (s === 'INSTALLATION') return 'PROSES INSTALASI';
    if (s === 'INSTALLATION_COMPLETED') return 'INSTALASI SELESAI';
    return s;
  };

  return (
    <span className={`${large ? 'px-4 py-1.5 text-[11px]' : 'px-2 py-0.5 text-[7px]'} rounded-full font-black border uppercase tracking-widest shadow-sm inline-block whitespace-nowrap ${styles[status] || 'bg-slate-100 text-slate-600'}`}>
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

  const marketingStats = useMemo(() => {
    const statsMap: Record<string, {
      marketingName: string;
      total: number;
    }> = {};

    registrations.forEach(reg => {
      const mId = reg.marketing_id;
      const mName = reg.marketing?.full_name || 'Marketing Tidak Diketahui';
      
      if (mId) {
        if (!statsMap[mId]) {
          statsMap[mId] = { marketingName: mName, total: 0 };
        }
        statsMap[mId].total++;
      }
    });

    return Object.values(statsMap).sort((a, b) => b.total - a.total);
  }, [registrations]);

  const technicianStats = useMemo(() => {
    const statsMap: Record<string, {
      technicianName: string;
      total: number;
    }> = {};

    registrations.forEach(reg => {
      // Hitung Teknisi Utama
      if (reg.technician_id) {
        const tId = reg.technician_id;
        const tName = reg.technician?.full_name || 'Teknisi Tidak Diketahui';
        if (!statsMap[tId]) {
          statsMap[tId] = { technicianName: tName, total: 0 };
        }
        statsMap[tId].total++;
      }
      // Hitung Teknisi Pendamping
      if (reg.technician_2_id) {
        const tId = reg.technician_2_id;
        const tName = reg.technician_2?.full_name || 'Teknisi Tidak Diketahui';
        if (!statsMap[tId]) {
          statsMap[tId] = { technicianName: tName, total: 0 };
        }
        statsMap[tId].total++;
      }
    });

    return Object.values(statsMap).sort((a, b) => b.total - a.total);
  }, [registrations]);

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
      {/* Mini Stats Summary */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {[
          { label: 'Pending', count: stats.pending, icon: '⏳' },
          { label: 'Survey', count: stats.survey, icon: '📍' },
          { label: 'Proses Inst.', count: stats.installation, icon: '🛠️' },
          { label: 'Inst. Selesai', count: stats.installation_completed, icon: '📋' },
          { label: 'Aktif', count: stats.active, icon: '✅' },
          { label: 'Batal', count: stats.cancelled, icon: '❌' },
        ].map((stat, i) => (
          <div key={i} className={`bg-white p-3 sm:p-4 rounded-2xl border border-slate-100 shadow-sm transition-all hover:shadow-md active:scale-95 group`}>
             <div className="flex items-center justify-between mb-2">
                <span className="text-lg group-hover:scale-110 transition-transform">{stat.icon}</span>
                <span className="text-[7px] sm:text-[8px] font-black text-slate-400 uppercase tracking-widest leading-tight text-right">{stat.label}</span>
             </div>
             <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{stat.count}</p>
          </div>
        ))}
      </div>

      {/* Modern Tabs Layout */}
      <div className="flex bg-slate-200/40 backdrop-blur-sm p-1 rounded-2xl border border-slate-200 shadow-inner w-full max-w-sm mx-auto">
        <button 
          onClick={() => setActiveTab('registrations')}
          className={`flex-1 px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${activeTab === 'registrations' ? 'bg-white text-teal-600 shadow-md ring-1 ring-slate-100' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Database
        </button>
        <button 
          onClick={() => setActiveTab('performance')}
          className={`flex-1 px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${activeTab === 'performance' ? 'bg-white text-teal-600 shadow-md ring-1 ring-slate-100' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Statistik
        </button>
      </div>

      {activeTab === 'registrations' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xl shadow-slate-200/40">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/30">
            <div>
               <h3 className="font-black text-slate-900 text-lg tracking-tight">Database Registrasi</h3>
               <p className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] mt-0.5">Manajemen Pelanggan PSB Baru</p>
            </div>
            <div className="relative w-full sm:max-w-[200px] group">
              <span className="absolute inset-y-0 left-4 flex items-center text-slate-300 group-focus-within:text-teal-500 transition-colors">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
              </span>
              <input 
                type="text" 
                placeholder="Cari..." 
                className="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-slate-100 rounded-xl text-xs font-normal text-black outline-none focus:border-teal-500 focus:shadow-lg focus:shadow-teal-100/30 transition-all shadow-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 bg-white">
            {filteredRegs.map((reg) => (
              <div key={reg.id} className="p-4 sm:p-5 hover:bg-slate-50 transition-all group cursor-pointer border-l-4 border-transparent hover:border-teal-500" onClick={() => setSelectedReg(reg)}>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center space-x-4 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center font-black text-slate-400 text-base group-hover:bg-teal-600 group-hover:text-white transition-all shadow-sm shrink-0 uppercase ring-2 ring-white">
                      {reg.customer_name?.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-black text-slate-900 text-sm leading-tight truncate">{reg.customer_name}</p>
                        <StatusBadge status={reg.status} />
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                        <div className="flex items-center space-x-1.5 text-[9px] font-black uppercase tracking-wider text-slate-400 group-hover:text-slate-600 transition-colors">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                          <span className="truncate max-w-[100px]">{reg.marketing?.full_name || '-'}</span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-[9px] font-black uppercase tracking-wider text-teal-600">
                           <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                           <span>{reg.package?.name || '-'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center shrink-0">
                     <div className="p-2 rounded-full bg-slate-50 text-slate-200 group-hover:bg-teal-50 group-hover:text-teal-500 transition-all">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M9 5l7 7-7 7"></path></svg>
                     </div>
                  </div>
                </div>
              </div>
            ))}
            {filteredRegs.length === 0 && (
              <div className="p-16 text-center">
                 <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border-2 border-dashed border-slate-200">
                    <svg className="w-6 h-6 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                 </div>
                 <p className="text-slate-400 font-black uppercase tracking-widest text-[8px]">Data tidak ditemukan</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* STATISTIK PENUGASAN (MARKETING & TEKNISI) */
        <div className="space-y-12 animate-in slide-in-from-right-4 duration-500">
          
          {/* Bagian Marketing */}
          <section className="space-y-6">
            <div className="flex items-center justify-between border-b-2 border-slate-100 pb-3">
               <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 bg-teal-600 text-white rounded-lg flex items-center justify-center shadow-lg">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"></path></svg>
                  </div>
                  <h3 className="font-black text-slate-900 uppercase tracking-widest text-xs">Performa Marketing</h3>
               </div>
               <span className="bg-teal-50 text-teal-600 px-3 py-1 rounded-full text-[10px] font-black border border-teal-100">{marketingStats.length} Personel</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {marketingStats.length === 0 ? (
                <div className="col-span-full py-10 text-center bg-white rounded-2xl border-2 border-dashed border-slate-200">
                  <p className="text-slate-400 font-black text-[9px] uppercase tracking-widest">Belum ada data marketing</p>
                </div>
              ) : (
                marketingStats.map((stat, idx) => (
                  <div key={idx} className="bg-white rounded-2xl p-6 border border-slate-100 shadow-lg shadow-slate-200/40 flex items-center justify-between transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-teal-100/50">
                    <div className="flex items-center space-x-4 min-w-0">
                      <div className="w-12 h-12 bg-slate-900 text-white rounded-xl flex items-center justify-center font-black text-xl shadow-lg ring-4 ring-slate-50 shrink-0">
                        {stat.marketingName.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-slate-900 text-base leading-tight truncate">{stat.marketingName}</h4>
                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mt-1 flex items-center">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full mr-1.5"></span>
                          Marketing
                        </p>
                      </div>
                    </div>
                    <div className="bg-teal-50 px-4 py-3 rounded-xl border-2 border-teal-100 text-center shrink-0">
                      <p className="text-2xl font-black text-teal-600 leading-none">{stat.total}</p>
                      <p className="text-[7px] font-black text-teal-400 uppercase tracking-widest mt-1">Registrasi</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Bagian Teknisi (BARU UNTUK ADMIN) */}
          <section className="space-y-6">
            <div className="flex items-center justify-between border-b-2 border-slate-100 pb-3">
               <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 bg-indigo-600 text-white rounded-lg flex items-center justify-center shadow-lg">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path></svg>
                  </div>
                  <h3 className="font-black text-slate-900 uppercase tracking-widest text-xs">Performa Teknisi (Instalasi)</h3>
               </div>
               <span className="bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full text-[10px] font-black border border-indigo-100">{technicianStats.length} Personel</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {technicianStats.length === 0 ? (
                <div className="col-span-full py-10 text-center bg-white rounded-2xl border-2 border-dashed border-slate-200">
                  <p className="text-slate-400 font-black text-[9px] uppercase tracking-widest">Belum ada data penugasan teknisi</p>
                </div>
              ) : (
                technicianStats.map((stat, idx) => (
                  <div key={idx} className="bg-white rounded-2xl p-6 border border-slate-100 shadow-lg shadow-slate-200/40 flex items-center justify-between transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-indigo-100/50">
                    <div className="flex items-center space-x-4 min-w-0">
                      <div className="w-12 h-12 bg-indigo-900 text-white rounded-xl flex items-center justify-center font-black text-xl shadow-lg ring-4 ring-indigo-50 shrink-0">
                        {stat.technicianName.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-slate-900 text-base leading-tight truncate">{stat.technicianName}</h4>
                        <p className="text-[8px] font-black text-indigo-400 uppercase tracking-widest mt-1 flex items-center">
                          <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full mr-1.5 animate-pulse"></span>
                          Field Technician
                        </p>
                      </div>
                    </div>
                    <div className="bg-indigo-50 px-4 py-3 rounded-xl border-2 border-indigo-100 text-center shrink-0">
                      <p className="text-2xl font-black text-indigo-600 leading-none">{stat.total}</p>
                      <p className="text-[7px] font-black text-indigo-400 uppercase tracking-widest mt-1">Pemasangan</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {selectedReg && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-slate-900/80 backdrop-blur-md">
          <div className="bg-white w-full max-w-4xl rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-500 flex flex-col h-[94vh] sm:h-auto sm:max-h-[92vh]">
            
            <div className="p-6 sm:p-8 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
              <div className="flex items-center space-x-5">
                <div className="w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center font-black text-xl shadow-xl ring-4 ring-teal-50">
                  {selectedReg.customer_name?.charAt(0)}
                </div>
                <div>
                   <h3 className="text-xl font-black text-slate-900 tracking-tight leading-tight">{selectedReg.customer_name}</h3>
                   <div className="flex items-center space-x-3 mt-1.5">
                      <StatusBadge status={selectedReg.status} large />
                   </div>
                </div>
              </div>
              <button 
                onClick={() => { setSelectedReg(null); setIsEditing(false); }} 
                className="w-10 h-10 bg-slate-50 rounded-xl hover:bg-rose-50 hover:text-rose-500 transition-all flex items-center justify-center text-slate-300 group shadow-inner"
              >
                <svg className="w-5 h-5 group-hover:rotate-90 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-slate-50/50 custom-scrollbar">
              {!isEditing ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
                  <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6">
                     <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em] flex items-center">
                        <span className="w-6 h-[2px] bg-teal-100 mr-2"></span>
                        Identitas & Kontak
                     </p>
                     <DetailItem label="Nomor WhatsApp" value={"+62 " + selectedReg.customer_phone} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1.06.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path></svg>} />
                     <DetailItem label="NIK KTP" value={selectedReg.nik} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2"></path></svg>} />
                     {selectedReg.ktp_photo && (
                        <div className="pt-4 border-t border-slate-50">
                           <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-3">Foto Dokumen</p>
                           <img src={selectedReg.ktp_photo} className="w-full rounded-2xl border-2 border-white shadow-lg max-h-40 object-cover hover:scale-105 transition-transform cursor-zoom-in" alt="KTP" />
                        </div>
                     )}
                  </div>

                  <div className="space-y-6">
                    <div className="bg-slate-900 p-6 sm:p-8 rounded-3xl text-white shadow-xl shadow-slate-300 relative overflow-hidden group">
                       <div className="absolute top-0 right-0 w-24 h-24 bg-teal-500/10 rounded-full -mr-12 -mt-12 group-hover:scale-110 transition-transform"></div>
                       <p className="text-[9px] font-black text-teal-400 uppercase tracking-widest mb-2 relative z-10">Layanan Aktif</p>
                       <h4 className="text-xl font-black relative z-10">{selectedReg.package?.name || '-'}</h4>
                       <p className="text-xs font-bold opacity-60 mt-1 relative z-10">{selectedReg.package?.speed} • Rp {Number(selectedReg.package?.price || 0).toLocaleString('id-ID')}</p>
                    </div>

                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6">
                       <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em] flex items-center">
                          <span className="w-6 h-[2px] bg-teal-100 mr-2"></span>
                          Tim Penugasan
                       </p>
                       <DetailItem label="Marketing" value={selectedReg.marketing?.full_name} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"></path></svg>} />
                       <DetailItem label="Teknisi Utama" value={selectedReg.technician?.full_name} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>} />
                       {selectedReg.technician_2_id && (
                         <DetailItem label="Teknisi Pendamping" value={selectedReg.technician_2?.full_name} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>} />
                       )}
                    </div>

                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6">
                       <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em] flex items-center">
                          <span className="w-6 h-[2px] bg-teal-100 mr-2"></span>
                          Alamat & GPS
                       </p>
                       <DetailItem label="Pemasangan" value={`${selectedReg.kampung}, RT${selectedReg.rt}/RW${selectedReg.rw}, Desa ${selectedReg.desa}, Kec. ${selectedReg.kecamatan}`} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path></svg>} />
                       <div className="pt-2">
                          <button onClick={() => openMaps(selectedReg.latitude, selectedReg.longitude)} className="w-full bg-slate-900 text-white py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-teal-600 transition-all flex items-center justify-center space-x-2 shadow-lg shadow-slate-200">
                             <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                             <span>BUKA MAPS</span>
                          </button>
                       </div>
                    </div>
                  </div>

                  <div className="md:col-span-2 bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm">
                     <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em] mb-4 flex items-center">
                        <span className="w-6 h-[2px] bg-teal-100 mr-2"></span>
                        Laporan Teknis Lapangan
                     </p>
                     <div className="p-5 bg-slate-50/50 rounded-2xl border border-slate-100 text-xs font-bold text-slate-800 italic leading-relaxed min-h-[80px] shadow-inner">
                        {selectedReg.notes || 'Belum ada catatan teknis untuk pelanggan ini.'}
                     </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleUpdateReg} className="max-w-xl mx-auto space-y-8 py-4 animate-in fade-in slide-in-from-bottom-4">
                   <div className="space-y-4">
                      <label className="text-[10px] font-black text-slate-900 uppercase tracking-[0.2em] block text-center">Update Progres</label>
                      <div className="grid grid-cols-2 gap-3">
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

                   <div className="space-y-2">
                     <label className="text-[10px] font-black text-slate-900 uppercase tracking-[0.2em] block ml-2">Laporan Pekerjaan</label>
                     <textarea 
                       rows={5}
                       className="w-full px-5 py-4 bg-white border-2 border-slate-200 rounded-2xl text-xs font-normal text-black focus:border-teal-500 outline-none resize-none shadow-sm transition-all focus:shadow-lg focus:shadow-teal-100/30"
                       placeholder="Masukkan laporan teknis atau kendala yang ditemukan..."
                       value={selectedReg.notes || ''}
                       onChange={(e) => setSelectedReg({...selectedReg, notes: e.target.value})}
                     />
                   </div>
                </form>
              )}
            </div>

            <div className="p-6 sm:p-8 border-t border-slate-100 bg-white shrink-0 flex gap-4">
              {!isEditing ? (
                <>
                  <button onClick={() => setIsEditing(true)} className="flex-1 px-6 py-4 bg-slate-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-xl shadow-slate-400/30 hover:bg-teal-600 transition-all active:scale-95">UPDATE PROGRES</button>
                  <button onClick={() => setSelectedReg(null)} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-slate-200 transition-all">TUTUP</button>
                </>
              ) : (
                <>
                  <button onClick={handleUpdateReg} disabled={isSaving} className="flex-1 px-6 py-4 bg-teal-600 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-xl shadow-teal-200 flex items-center justify-center space-x-2 active:scale-95 transition-all">
                    {isSaving ? <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" /> : <span>SIMPAN PERUBAHAN</span>}
                  </button>
                  <button onClick={() => setIsEditing(false)} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-slate-200 transition-all">BATAL</button>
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
