
import React, { useState, useEffect, useMemo } from 'react';
import { RegistrationStatus, Registration, UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { sendWANotification, formatStatusUpdateMessage } from '../services/notificationService';

interface DashboardProps {
  currentUser: UserProfile;
}

const STATUS_ORDER: RegistrationStatus[] = [
  'PENDING',
  'SURVEY',
  'INSTALLATION',
  'INSTALLATION_COMPLETED',
  'ACTIVE'
];

const STATUS_CONFIG: Record<RegistrationStatus, { label: string; icon: string; color: string; desc: string }> = {
  PENDING: { label: 'Antrean', icon: '⏳', color: 'amber', desc: 'Menunggu validasi data' },
  SURVEY: { label: 'Survey', icon: '📍', color: 'blue', desc: 'Pengecekan lokasi lapangan' },
  INSTALLATION: { label: 'Instalasi', icon: '🛠️', color: 'purple', desc: 'Penarikan kabel & setting' },
  INSTALLATION_COMPLETED: { label: 'Selesai', icon: '📋', color: 'cyan', desc: 'Pemasangan fisik selesai' },
  ACTIVE: { label: 'Aktif', icon: '✅', color: 'emerald', desc: 'User siap digunakan' },
  CANCELLED: { label: 'Dibatalkan', icon: '❌', color: 'rose', desc: 'Pendaftaran dibatalkan' }
};

const StatusBadge: React.FC<{ status: RegistrationStatus; large?: boolean }> = ({ status, large }) => {
  const config = STATUS_CONFIG[status];
  const colorMap: Record<string, string> = {
    amber: 'bg-amber-100 text-amber-700 border-amber-200',
    blue: 'bg-blue-100 text-blue-700 border-blue-200',
    purple: 'bg-purple-100 text-purple-700 border-purple-200',
    cyan: 'bg-cyan-100 text-cyan-700 border-cyan-200',
    emerald: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    rose: 'bg-rose-100 text-rose-700 border-rose-200',
  };

  return (
    <span className={`${large ? 'px-4 py-1.5 text-[11px]' : 'px-2 py-0.5 text-[7px]'} rounded-full font-black border uppercase tracking-widest shadow-sm inline-flex items-center gap-1.5 whitespace-nowrap ${colorMap[config.color]}`}>
      <span>{config.icon}</span>
      {config.label}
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
          marketing:profiles!marketing_id(id, full_name, phone),
          technician:profiles!technician_id(id, full_name, phone),
          technician_2:profiles!technician_2_id(id, full_name, phone)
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
    const statsMap: Record<string, { marketingName: string; total: number }> = {};
    registrations.forEach(reg => {
      const mId = reg.marketing_id;
      const mName = reg.marketing?.full_name || 'Marketing Tidak Diketahui';
      if (mId) {
        if (!statsMap[mId]) statsMap[mId] = { marketingName: mName, total: 0 };
        statsMap[mId].total++;
      }
    });
    return Object.values(statsMap).sort((a, b) => b.total - a.total);
  }, [registrations]);

  const technicianStats = useMemo(() => {
    const statsMap: Record<string, { technicianName: string; total: number }> = {};
    registrations.forEach(reg => {
      if (reg.technician_id) {
        const tId = reg.technician_id;
        const tName = reg.technician?.full_name || 'Teknisi Tidak Diketahui';
        if (!statsMap[tId]) statsMap[tId] = { technicianName: tName, total: 0 };
        statsMap[tId].total++;
      }
      if (reg.technician_2_id) {
        const tId = reg.technician_2_id;
        const tName = reg.technician_2?.full_name || 'Teknisi Tidak Diketahui';
        if (!statsMap[tId]) statsMap[tId] = { technicianName: tName, total: 0 };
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

  const handleUpdateReg = async (newStatus?: RegistrationStatus) => {
    if (!selectedReg) return;
    
    const statusToUpdate = newStatus || selectedReg.status;

    setIsSaving(true);
    try {
      // 1. Ambil Pengaturan Admin (Nomor HP Kantor)
      const { data: settings } = await supabase
        .from('settings')
        .select('company_phone')
        .eq('id', 'global_config')
        .single();

      // 2. Update Database
      const { error: dbError } = await supabase
        .from('registrations')
        .update({ 
          status: statusToUpdate,
          notes: selectedReg.notes,
          customer_name: selectedReg.customer_name,
          customer_phone: selectedReg.customer_phone
        })
        .eq('id', selectedReg.id);

      if (dbError) throw dbError;

      const updatedReg = { ...selectedReg, status: statusToUpdate };
      setRegistrations(prev => prev.map(r => r.id === selectedReg.id ? updatedReg : r));
      setSelectedReg(updatedReg);
      
      const message = formatStatusUpdateMessage({
        customerName: selectedReg.customer_name,
        newStatus: statusToUpdate,
        packageName: selectedReg.package?.name || '-',
        updatedBy: currentUser.full_name,
        notes: selectedReg.notes
      });
      
      // 3. LOGIKA NOTIFIKASI MULTI-TARGET: Admin, Marketing, & Teknisi
      const targetPhones = [
        settings?.company_phone, // Admin
        selectedReg.marketing?.phone, // Marketing
        selectedReg.technician?.phone, // Lead Technician
        selectedReg.technician_2?.phone // Supporting Technician
      ].filter(phone => !!phone && phone.trim() !== '');

      const uniqueTargets = [...new Set(targetPhones)];

      await Promise.all(
        uniqueTargets.map(phone => 
          sendWANotification(message, phone).catch(err => {
            console.warn(`Gagal kirim notifikasi ke tim (${phone}):`, err);
            return null;
          })
        )
      );

      setIsEditing(false);
      alert(`Berhasil! Status diperbarui ke ${STATUS_CONFIG[statusToUpdate].label} & tim terkait telah dinotifikasi.`);
    } catch (err: any) {
      alert(`GAGAL: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const getNextStatus = (current: RegistrationStatus): RegistrationStatus | null => {
    if (current === 'CANCELLED') return null;
    const currentIndex = STATUS_ORDER.indexOf(current);
    if (currentIndex >= 0 && currentIndex < STATUS_ORDER.length - 1) {
      return STATUS_ORDER[currentIndex + 1];
    }
    return null;
  };

  const canUpdateStatus = (status: RegistrationStatus): boolean => {
    if (currentUser.role === 'ADMIN') return true;
    if (currentUser.role === 'MARKETING') return ['PENDING', 'SURVEY', 'CANCELLED'].includes(status);
    if (currentUser.role === 'TECHNICIAN') return ['INSTALLATION', 'INSTALLATION_COMPLETED', 'ACTIVE'].includes(status);
    return false;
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

  const nextStatusAvailable = getNextStatus(selectedReg?.status);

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
          <div key={i} className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-100 shadow-sm transition-all hover:shadow-md active:scale-95 group">
             <div className="flex items-center justify-between mb-2">
                <span className="text-lg group-hover:scale-110 transition-transform">{stat.icon}</span>
                <span className="text-[7px] sm:text-[8px] font-black text-slate-400 uppercase tracking-widest leading-tight text-right">{stat.label}</span>
             </div>
             <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{stat.count}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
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
          </div>
        </div>
      ) : (
        /* STATISTIK */
        <div className="space-y-12 animate-in slide-in-from-right-4 duration-500">
          <section className="space-y-6">
            <div className="flex items-center justify-between border-b-2 border-slate-100 pb-3">
               <h3 className="font-black text-slate-900 uppercase tracking-widest text-xs flex items-center gap-2">
                 <span className="w-2 h-2 bg-teal-500 rounded-full"></span>
                 Performa Marketing
               </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {marketingStats.map((stat, idx) => (
                <div key={idx} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-slate-900 text-white rounded-xl flex items-center justify-center font-black">{stat.marketingName.charAt(0)}</div>
                    <p className="font-bold text-slate-800 text-sm truncate max-w-[120px]">{stat.marketingName}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-black text-teal-600">{stat.total}</p>
                    <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Registrasi</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-6">
            <div className="flex items-center justify-between border-b-2 border-slate-100 pb-3">
               <h3 className="font-black text-slate-900 uppercase tracking-widest text-xs flex items-center gap-2">
                 <span className="w-2 h-2 bg-indigo-500 rounded-full"></span>
                 Performa Teknisi
               </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {technicianStats.map((stat, idx) => (
                <div key={idx} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-indigo-900 text-white rounded-xl flex items-center justify-center font-black">{stat.technicianName.charAt(0)}</div>
                    <p className="font-bold text-slate-800 text-sm truncate max-w-[120px]">{stat.technicianName}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-black text-indigo-600">{stat.total}</p>
                    <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Pemasangan</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* DETAIL MODAL */}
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
              
              {/* STATUS FLOW STEPPER */}
              <div className="mb-10 px-4">
                <div className="relative flex items-center justify-between">
                  <div className="absolute top-1/2 left-0 w-full h-1 bg-slate-200 -translate-y-1/2 rounded-full z-0"></div>
                  <div 
                    className="absolute top-1/2 left-0 h-1 bg-teal-500 -translate-y-1/2 rounded-full transition-all duration-700 z-0"
                    style={{ 
                      width: selectedReg.status === 'CANCELLED' ? '0%' : `${(STATUS_ORDER.indexOf(selectedReg.status) / (STATUS_ORDER.length - 1)) * 100}%` 
                    }}
                  ></div>

                  {STATUS_ORDER.map((s, idx) => {
                    const currentIndex = STATUS_ORDER.indexOf(selectedReg.status);
                    const isCompleted = idx < currentIndex;
                    const isActive = idx === currentIndex;
                    const config = STATUS_CONFIG[s];

                    return (
                      <div key={s} className="relative z-10 flex flex-col items-center">
                        <div 
                          onClick={() => { 
                            // ROLE LOGIC: Hanya Admin yang bisa 'lompat' status via klik ikon
                            if (currentUser.role === 'ADMIN') {
                              setSelectedReg({...selectedReg, status: s}); 
                            }
                          }}
                          className={`
                            w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center transition-all duration-500 shadow-lg
                            ${currentUser.role === 'ADMIN' ? 'cursor-pointer hover:scale-110 active:scale-95' : 'cursor-default'}
                            ${isCompleted ? 'bg-teal-500 text-white scale-90' : ''}
                            ${isActive ? 'bg-white border-4 border-teal-500 text-teal-600 scale-110 ring-8 ring-teal-50' : ''}
                            ${!isCompleted && !isActive ? 'bg-white border-2 border-slate-200 text-slate-300' : ''}
                            ${selectedReg.status === 'CANCELLED' ? 'grayscale opacity-50' : ''}
                          `}
                        >
                          <span className="text-base sm:text-lg">{isCompleted ? '✓' : config.icon}</span>
                        </div>
                        <p className={`text-[8px] font-black uppercase mt-3 tracking-widest hidden xs:block ${isActive ? 'text-teal-600' : 'text-slate-400'}`}>
                          {config.label}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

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
                           <img src={selectedReg.ktp_photo} className="w-full rounded-2xl border-2 border-white shadow-lg max-h-40 object-cover" alt="KTP" />
                        </div>
                     )}
                  </div>

                  <div className="space-y-6">
                    <div className="bg-slate-900 p-6 rounded-3xl text-white shadow-xl">
                       <p className="text-[9px] font-black text-teal-400 uppercase tracking-widest mb-2">Layanan Dipilih</p>
                       <h4 className="text-xl font-black">{selectedReg.package?.name || '-'}</h4>
                       <p className="text-xs font-bold opacity-60 mt-1">{selectedReg.package?.speed} • Rp {Number(selectedReg.package?.price || 0).toLocaleString('id-ID')}</p>
                    </div>

                    <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                       <DetailItem label="Lead Teknisi" value={selectedReg.technician?.full_name} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>} />
                       {selectedReg.technician_2 && (
                         <DetailItem label="Teknisi Pendamping" value={selectedReg.technician_2?.full_name} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2m16-10a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>} />
                       )}
                       <DetailItem label="Alamat Pasang" value={`${selectedReg.kampung}, RT${selectedReg.rt}/RW${selectedReg.rw}`} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path></svg>} />
                       <DetailItem label="Wilayah" value={`Desa ${selectedReg.desa}, Kec. ${selectedReg.kecamatan}, ${selectedReg.kabupaten}`} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>} />
                       
                       <button onClick={() => openMaps(selectedReg.latitude, selectedReg.longitude)} className="w-full bg-slate-100 text-slate-900 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-teal-500 hover:text-white transition-all flex items-center justify-center space-x-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                          <span>BUKA GOOGLE MAPS</span>
                       </button>
                    </div>
                  </div>

                  <div className="md:col-span-2 bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm">
                     <p className="text-[10px] font-black text-teal-600 uppercase tracking-[0.2em] mb-4 flex items-center">
                        <span className="w-6 h-[2px] bg-teal-100 mr-2"></span>
                        Laporan Teknis Lapangan
                     </p>
                     <div className="p-5 bg-slate-50/50 rounded-2xl border border-slate-100 text-xs font-bold text-slate-800 italic leading-relaxed min-h-[80px]">
                        {selectedReg.notes || 'Belum ada catatan teknis untuk pelanggan ini.'}
                     </div>
                  </div>
                </div>
              ) : (
                <div className="max-w-xl mx-auto space-y-8 py-4">
                   <div className="space-y-4">
                     <label className="text-[10px] font-black text-slate-900 uppercase tracking-[0.2em] block ml-2">Catatan/Keterangan Baru</label>
                     <textarea 
                       rows={5}
                       className="w-full px-5 py-4 bg-white border-2 border-slate-200 rounded-2xl text-xs font-normal text-black focus:border-teal-500 outline-none resize-none shadow-sm transition-all"
                       placeholder="Masukkan laporan perkembangan atau kendala..."
                       value={selectedReg.notes || ''}
                       onChange={(e) => setSelectedReg({...selectedReg, notes: e.target.value})}
                     />
                   </div>
                </div>
              )}
            </div>

            <div className="p-6 sm:p-8 border-t border-slate-100 bg-white shrink-0 flex flex-col gap-4">
              {!isEditing ? (
                <div className="flex flex-col sm:flex-row gap-3">
                  {nextStatusAvailable && canUpdateStatus(nextStatusAvailable) && (
                    <button 
                      onClick={() => handleUpdateReg(nextStatusAvailable)} 
                      disabled={isSaving}
                      className="flex-1 px-6 py-4 bg-teal-600 text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.15em] shadow-xl shadow-teal-100 transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <span>LANJUT KE TAHAP: {STATUS_CONFIG[nextStatusAvailable].label}</span>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M13 5l7 7-7 7M5 5l7 7-7 7"></path></svg>
                    </button>
                  )}
                  <div className="flex gap-3">
                    <button onClick={() => setIsEditing(true)} className="flex-1 px-6 py-4 bg-slate-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-xl transition-all">EDIT LAPORAN</button>
                    {selectedReg.status !== 'CANCELLED' && canUpdateStatus('CANCELLED') && (
                      <button onClick={() => handleUpdateReg('CANCELLED')} className="px-6 py-4 bg-rose-50 text-rose-600 rounded-2xl font-black text-[11px] uppercase tracking-widest border-2 border-rose-100 hover:bg-rose-600 hover:text-white transition-all">BATAL</button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex gap-4">
                  <button onClick={() => handleUpdateReg()} disabled={isSaving} className="flex-1 px-6 py-4 bg-teal-600 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-xl shadow-teal-200 flex items-center justify-center space-x-2 active:scale-95 transition-all">
                    {isSaving ? <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" /> : <span>SIMPAN LAPORAN</span>}
                  </button>
                  <button onClick={() => setIsEditing(false)} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-slate-200 transition-all">KEMBALI</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
