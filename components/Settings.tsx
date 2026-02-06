
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

const Settings: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'profile' | 'whatsapp' | 'system'>('profile');
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const [settings, setSettings] = useState({
    id: 'global_config', // Primary key statis untuk konfigurasi tunggal
    company_name: '',
    company_phone: '',
    company_address: '',
    fonnte_token: '',
    auto_notify: true,
    maintenance_mode: false
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .eq('id', 'global_config')
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 means record not found
        console.error('Error fetching settings:', error);
      } else if (data) {
        setSettings(data);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('settings')
        .upsert(settings);

      if (error) throw error;
      alert('✅ Pengaturan sistem berhasil diperbarui!');
    } catch (err: any) {
      alert('❌ Gagal menyimpan pengaturan: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return (
    <div className="py-20 text-center">
      <div className="animate-spin h-8 w-8 border-4 border-teal-500 border-t-transparent rounded-full mx-auto mb-4"></div>
      <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Memuat konfigurasi...</p>
    </div>
  );

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">
      {/* Tab Navigation */}
      <div className="flex bg-slate-200/50 backdrop-blur-md p-1.5 rounded-[2rem] shadow-inner border border-slate-200 overflow-x-auto no-scrollbar">
        <button 
          onClick={() => setActiveTab('profile')}
          className={`flex-1 min-w-[130px] py-3.5 rounded-[1.5rem] font-black text-[10px] uppercase tracking-[0.2em] transition-all duration-300 ${activeTab === 'profile' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Profil Bisnis
        </button>
        <button 
          onClick={() => setActiveTab('whatsapp')}
          className={`flex-1 min-w-[130px] py-3.5 rounded-[1.5rem] font-black text-[10px] uppercase tracking-[0.2em] transition-all duration-300 ${activeTab === 'whatsapp' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          WA Gateway
        </button>
        <button 
          onClick={() => setActiveTab('system')}
          className={`flex-1 min-w-[130px] py-3.5 rounded-[1.5rem] font-black text-[10px] uppercase tracking-[0.2em] transition-all duration-300 ${activeTab === 'system' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Sistem
        </button>
      </div>

      {/* Content Card */}
      <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-2xl shadow-slate-200/40 overflow-hidden animate-in fade-in zoom-in-95 duration-500">
        <div className="p-8 md:p-12 bg-slate-50/30">
          {activeTab === 'profile' && (
            <div className="space-y-8 animate-in slide-in-from-right-4 duration-500">
              <div>
                <h4 className="text-2xl font-black text-slate-900 mb-2">Informasi Perusahaan</h4>
                <p className="text-slate-500 text-sm font-medium">Data ini digunakan untuk identitas sistem dan laporan.</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Nama Brand / Perusahaan</label>
                  <input 
                    type="text" 
                    placeholder="Contoh: ISP Network Solusindo"
                    className="w-full px-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-medium text-black transition-all shadow-sm"
                    value={settings.company_name}
                    onChange={(e) => setSettings({...settings, company_name: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Kontak Resmi</label>
                  <input 
                    type="text" 
                    placeholder="021-xxxxxxxx"
                    className="w-full px-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-medium text-black transition-all shadow-sm"
                    value={settings.company_phone}
                    onChange={(e) => setSettings({...settings, company_phone: e.target.value})}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Alamat Kantor Pusat</label>
                <textarea 
                  rows={4}
                  placeholder="Jl. Raya..."
                  className="w-full px-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-medium text-black resize-none transition-all shadow-sm"
                  value={settings.company_address}
                  onChange={(e) => setSettings({...settings, company_address: e.target.value})}
                />
              </div>
            </div>
          )}

          {activeTab === 'whatsapp' && (
            <div className="space-y-8 animate-in slide-in-from-right-4 duration-500">
              <div className="flex items-center space-x-6 p-8 bg-white rounded-[2rem] border-2 border-slate-100 shadow-lg shadow-slate-100/50">
                <div className="w-16 h-16 bg-teal-600 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xl shadow-teal-200">
                  <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72 1.035 3.844 1.582 5.71 1.582h.004c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                </div>
                <div>
                  <h5 className="font-black text-slate-900 text-lg">Fonnte Integration</h5>
                  <p className="text-sm text-slate-500 font-medium mt-1 uppercase tracking-wider">Gateway Status: <span className="text-emerald-600 font-black">Online</span></p>
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Fonnte API Token</label>
                <div className="relative group">
                  <span className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-teal-600 transition-colors">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"></path></svg>
                  </span>
                  <input 
                    type="password" 
                    className="w-full pl-16 pr-6 py-5 bg-white border-2 border-slate-200 rounded-[1.5rem] focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-medium text-black transition-all tracking-[0.3em] shadow-sm"
                    placeholder="ENTER_TOKEN_HERE"
                    value={settings.fonnte_token}
                    onChange={(e) => setSettings({...settings, fonnte_token: e.target.value})}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-6 bg-white rounded-3xl border-2 border-slate-200 hover:border-teal-100 transition-all shadow-sm">
                <div>
                  <p className="font-black text-slate-900 text-sm">Notifikasi Otomatis</p>
                  <p className="text-xs text-slate-400 font-bold mt-1 uppercase tracking-wider italic">Kirim pesan WhatsApp setiap ada perubahan status</p>
                </div>
                <button 
                  onClick={() => setSettings({...settings, auto_notify: !settings.auto_notify})}
                  className={`w-14 h-8 rounded-full transition-all relative p-1 ${settings.auto_notify ? 'bg-teal-600 shadow-lg shadow-teal-200' : 'bg-slate-300'}`}
                >
                  <div className={`w-6 h-6 bg-white rounded-full transition-all transform ${settings.auto_notify ? 'translate-x-6' : 'translate-x-0'} shadow-md`} />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'system' && (
            <div className="space-y-10 animate-in slide-in-from-right-4 duration-500">
              <div className="flex items-center justify-between p-8 bg-white rounded-[2rem] border-2 border-rose-100 hover:border-rose-200 transition-all group shadow-sm">
                <div>
                  <div className="flex items-center space-x-3 mb-1">
                    <div className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-pulse" />
                    <p className="font-black text-slate-900 text-sm">Mode Pemeliharaan</p>
                  </div>
                  <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Hentikan akses tulis ke pendaftaran sementara</p>
                </div>
                <button 
                  onClick={() => setSettings({...settings, maintenance_mode: !settings.maintenance_mode})}
                  className={`w-14 h-8 rounded-full transition-all relative p-1 ${settings.maintenance_mode ? 'bg-rose-600 shadow-lg shadow-rose-200' : 'bg-slate-300'}`}
                >
                  <div className={`w-6 h-6 bg-white rounded-full transition-all transform ${settings.maintenance_mode ? 'translate-x-6' : 'translate-x-0'} shadow-md`} />
                </button>
              </div>

              <div>
                <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-6 ml-1">Pencadangan & Pemulihan</h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <button onClick={() => alert('Fitur ekspor akan tersedia di versi berikutnya.')} className="flex items-center space-x-6 p-8 bg-white border-2 border-slate-200 rounded-[2rem] hover:border-teal-500 hover:bg-teal-50/10 transition-all group shadow-sm">
                    <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-teal-600 group-hover:text-white transition-all shadow-inner">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    </div>
                    <div className="text-left">
                      <span className="block font-black text-slate-900 text-sm">Ekspor Database</span>
                      <span className="block text-[10px] text-slate-500 font-black uppercase tracking-widest mt-0.5">Format .XLSX</span>
                    </div>
                  </button>
                  <button onClick={() => window.location.reload()} className="flex items-center space-x-6 p-8 bg-white border-2 border-slate-200 rounded-[2rem] hover:border-amber-500 hover:bg-amber-50/10 transition-all group shadow-sm">
                    <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-amber-500 group-hover:text-white transition-all shadow-inner">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                    </div>
                    <div className="text-left">
                      <span className="block font-black text-slate-900 text-sm">Segarkan Sesi</span>
                      <span className="block text-[10px] text-slate-500 font-black uppercase tracking-widest mt-0.5">Reload Aplikasi</span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="p-8 md:p-12 bg-slate-100/50 border-t border-slate-200 flex justify-end">
          <button 
            disabled={isSaving}
            onClick={handleSave}
            className="w-full md:w-auto min-w-[280px] bg-slate-900 text-white py-5 px-10 rounded-[1.5rem] font-black text-lg hover:bg-teal-600 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center space-x-4 shadow-2xl shadow-slate-400/20"
          >
            {isSaving ? (
              <>
                <svg className="animate-spin h-6 w-6 text-white" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                <span className="uppercase tracking-[0.2em] text-sm font-bold">Menyimpan...</span>
              </>
            ) : (
              <>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7"></path></svg>
                <span className="uppercase tracking-[0.1em] text-sm font-bold">Simpan Konfigurasi</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
