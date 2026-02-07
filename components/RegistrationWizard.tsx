
import React, { useState, useEffect, useRef } from 'react';
import { InternetPackage, Registration, UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { sendWANotification, formatNewRegistrationMessage } from '../services/notificationService';

interface RegistrationWizardProps {
  onSuccess: () => void;
  currentUserId: string;
  currentUserName: string;
  technicians: UserProfile[];
}

const ReviewItem: React.FC<{ label: string; value: string | number | undefined; icon?: React.ReactNode; dark?: boolean }> = ({ label, value, icon, dark }) => (
  <div className={`flex flex-col space-y-0.5 py-2 ${dark ? 'border-b border-slate-800/50' : 'border-b border-slate-100'} last:border-0`}>
    <p className={`text-[9px] font-black uppercase tracking-widest leading-none ${dark ? 'text-slate-500' : 'text-slate-400'}`}>{label}</p>
    <div className="flex items-start space-x-2 pt-0.5">
      {icon && <span className="text-teal-500 shrink-0 mt-0.5">{icon}</span>}
      <p className={`text-sm font-bold break-words leading-tight ${dark ? 'text-white' : 'text-black'}`}>{value || '-'}</p>
    </div>
  </div>
);

const RegistrationWizard: React.FC<RegistrationWizardProps> = ({ onSuccess, currentUserId, currentUserName, technicians }) => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [packages, setPackages] = useState<InternetPackage[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ktpPreview, setKtpPreview] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [coordInput, setCoordInput] = useState('');

  const [formData, setFormData] = useState<Partial<Registration>>({
    customer_name: '',
    customer_phone: '',
    nik: '',
    ktp_photo: '',
    kampung: '',
    rt: '',
    rw: '',
    desa: '',
    kecamatan: '',
    kabupaten: '',
    provinsi: 'JAWA BARAT',
    package_id: '',
    marketing_id: currentUserId,
    technician_id: '',
    technician_2_id: '',
    latitude: 0,
    longitude: 0,
  });

  useEffect(() => {
    fetchPackages();
  }, []);

  useEffect(() => {
    if (formData.latitude && formData.longitude) {
      setCoordInput(`${formData.latitude}, ${formData.longitude}`);
    }
  }, [formData.latitude, formData.longitude]);

  const fetchPackages = async () => {
    const { data, error } = await supabase.from('internet_packages').select('*').order('price', { ascending: true });
    if (!error && data) setPackages(data);
  };

  const handleCoordChange = (val: string) => {
    setCoordInput(val);
    if (val.includes(',')) {
      const parts = val.split(',');
      const lat = parseFloat(parts[0].trim());
      const lng = parseFloat(parts[1]?.trim());
      if (!isNaN(lat) && !isNaN(lng)) {
        setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }));
      }
    }
  };

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          // Meningkatkan limit ke 1600px untuk kejelasan teks KTP (NIK)
          const MAX_WIDTH = 1600;
          const MAX_HEIGHT = 1600;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          // Menggunakan kualitas 0.6 (High compression) 
          // Hasil Base64 biasanya berkisar 300KB - 700KB (Sangat aman di bawah 2MB)
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.6);
          resolve(compressedDataUrl);
        };
      };
      reader.onerror = reject;
    });
  };

  const getLocation = () => {
    setLocating(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          setFormData({ ...formData, latitude: lat, longitude: lng });
          setCoordInput(`${lat}, ${lng}`);
          setLocating(false);
        },
        () => { alert("Gagal ambil lokasi otomatis. Gunakan input manual."); setLocating(false); },
        { enableHighAccuracy: true }
      );
    }
  };

  const nextStep = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setStep(prev => Math.min(prev + 1, 5)); };
  const prevStep = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setStep(prev => Math.max(prev - 1, 1)); };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCompressing(true);
      try {
        const compressed = await compressImage(file);
        setKtpPreview(compressed);
        setFormData({ ...formData, ktp_photo: compressed });
      } catch (err) {
        console.error("Gagal mengompres gambar:", err);
        alert("Gagal memproses gambar. Silakan coba lagi.");
      } finally { 
        setCompressing(false); 
      }
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.from('registrations').insert([formData]);
      if (error) throw error;
      const pkg = packages.find(p => p.id === formData.package_id);
      const msg = formatNewRegistrationMessage({
        customerName: formData.customer_name || 'Klien Baru',
        address: `${formData.kampung}, RT${formData.rt}/RW${formData.rw}, Desa ${formData.desa}, Kec. ${formData.kecamatan}, Kab. ${formData.kabupaten}`,
        packageName: pkg?.name || '-',
        marketingName: currentUserName,
        technician1: technicians.find(t => t.id === formData.technician_id)?.full_name || '-',
        technician2: technicians.find(t => t.id === formData.technician_2_id)?.full_name,
        coordinates: `${formData.latitude},${formData.longitude}`
      });
      await sendWANotification(msg);
      onSuccess();
    } catch (err: any) { alert(err.message); }
    finally { setLoading(false); }
  };

  const steps = [
    { n: 1, icon: '👤', label: 'Data Klien' },
    { n: 2, icon: '📸', label: 'GPS & KTP' },
    { n: 3, icon: '🏠', label: 'Alamat' },
    { n: 4, icon: '⚡', label: 'Layanan' },
    { n: 5, icon: '📝', label: 'Tinjau' },
  ];

  const selectedPkg = packages.find(p => p.id === formData.package_id);

  return (
    <div className="max-w-4xl mx-auto pb-10">
      <div className="mb-8 flex justify-between px-2 relative">
        <div className="absolute top-6 left-10 right-10 h-0.5 bg-slate-200 -translate-y-1/2 z-0 hidden xs:block" />
        {steps.map((s) => (
          <div key={s.n} className="relative z-10 flex flex-col items-center">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all shadow-md ${step === s.n ? 'bg-teal-600 text-white scale-110 shadow-teal-100 ring-4 ring-teal-50' : step > s.n ? 'bg-emerald-500 text-white' : 'bg-white text-slate-300'}`}>
              <span className="text-lg">{step > s.n ? '✓' : s.icon}</span>
            </div>
            <p className={`text-[9px] font-black uppercase mt-2 hidden xs:block ${step === s.n ? 'text-teal-600' : 'text-slate-400'}`}>{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-500">
        <div className="p-8 sm:p-12">
          {step === 1 && (
            <div className="space-y-6 animate-in slide-in-from-right-4">
              <h4 className="text-2xl font-black text-slate-900 tracking-tight">Informasi Pelanggan</h4>
              <div className="grid grid-cols-1 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nama Lengkap Sesuai KTP</label>
                  <input type="text" placeholder="Masukkan nama" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-teal-500 outline-none font-normal transition-all text-black" value={formData.customer_name} onChange={e => setFormData({...formData, customer_name: e.target.value})} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nomor NIK (16 Digit)</label>
                    <input type="text" placeholder="3201..." className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-teal-500 outline-none font-normal transition-all text-black" value={formData.nik} onChange={e => setFormData({...formData, nik: e.target.value.replace(/\D/g, '').slice(0,16)})} />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">WhatsApp Aktif</label>
                    <div className="relative">
                      <span className="absolute left-6 top-1/2 -translate-y-1/2 font-bold text-slate-400">+62</span>
                      <input type="text" placeholder="812..." className="w-full pl-16 pr-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-teal-500 outline-none font-normal transition-all text-black" value={formData.customer_phone} onChange={e => setFormData({...formData, customer_phone: e.target.value.replace(/\D/g, '')})} />
                    </div>
                  </div>
                </div>
              </div>
              <button onClick={nextStep} disabled={!formData.customer_name || formData.nik?.length !== 16 || !formData.customer_phone} className="w-full bg-slate-900 text-white py-4 rounded-xl font-black uppercase tracking-widest text-xs shadow-xl disabled:opacity-20 hover:bg-teal-600 transition-all active:scale-95 mt-4">Lanjutkan</button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8 animate-in slide-in-from-right-4">
              <h4 className="text-2xl font-black text-slate-900 tracking-tight">Verifikasi GPS & Berkas</h4>
              
              <div className="bg-slate-50 p-6 rounded-2xl border-2 border-slate-100 space-y-6">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black text-slate-900 uppercase tracking-widest">Titik Koordinat Lokasi</label>
                  <button onClick={getLocation} className="bg-teal-600 text-white px-4 py-2 rounded-lg font-black uppercase text-[10px] shadow-lg hover:bg-teal-700 transition-all flex items-center space-x-2">
                    {locating ? <div className="animate-spin h-3 w-3 border-2 border-white border-t-transparent rounded-full" /> : <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path></svg>}
                    <span>AMBIL GPS</span>
                  </button>
                </div>
                
                <div className="space-y-2">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Coordinates (Lat, Long)</p>
                  <input 
                    type="text" 
                    placeholder="-6.123456, 106.123456" 
                    className="w-full px-6 py-4 bg-white border-2 border-slate-100 rounded-xl outline-none font-normal text-sm focus:border-teal-500 text-black shadow-sm"
                    value={coordInput} 
                    onChange={e => handleCoordChange(e.target.value)} 
                  />
                  <p className="text-[8px] text-slate-400 italic ml-1">Contoh: -6.321, 106.321 (Pisahkan dengan koma)</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                   <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Foto KTP Pelanggan</label>
                   {compressing && (
                     <div className="flex items-center space-x-2">
                        <div className="animate-spin h-3 w-3 border-2 border-teal-500 border-t-transparent rounded-full" />
                        <span className="text-[9px] font-black text-teal-600 uppercase tracking-widest">Mengompres...</span>
                     </div>
                   )}
                </div>
                <div onClick={() => !compressing && fileInputRef.current?.click()} className={`aspect-[16/8] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all hover:bg-slate-50 ${ktpPreview ? 'border-teal-500 bg-teal-50' : 'border-slate-200 bg-slate-50'} ${compressing ? 'opacity-50 cursor-wait' : ''}`}>
                  {ktpPreview ? (
                    <img src={ktpPreview} className="h-full w-full object-cover rounded-xl" />
                  ) : (
                    <>
                      <svg className="w-12 h-12 text-slate-300 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                      <p className="font-black text-slate-400 text-[10px] uppercase tracking-widest">Klik / Tap Untuk Upload Foto KTP</p>
                    </>
                  )}
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
                </div>
                <p className="text-[8px] text-slate-400 italic text-center uppercase tracking-wider">Sistem akan otomatis mengompres foto di bawah 2MB agar hemat kuota.</p>
              </div>

              <div className="flex gap-4 pt-4">
                <button onClick={prevStep} className="px-8 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[11px] hover:bg-slate-200 transition-all">Kembali</button>
                <button onClick={nextStep} disabled={!formData.ktp_photo || !formData.latitude || compressing} className="flex-1 bg-slate-900 text-white py-4 rounded-xl font-black uppercase text-[11px] shadow-xl disabled:opacity-20 hover:bg-teal-600 transition-all">Lanjutkan</button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6 animate-in slide-in-from-right-4">
               <h4 className="text-2xl font-black text-slate-900 tracking-tight">Detail Alamat Pemasangan</h4>
               <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Jalan / Kampung / Nama Blok</label>
                    <input type="text" placeholder="Contoh: Jl. Mawar Indah No. 12" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-normal text-black" value={formData.kampung} onChange={e => setFormData({...formData, kampung: e.target.value})} />
                  </div>
                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">RT</label>
                      <input type="number" placeholder="001" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-normal text-black" value={formData.rt} onChange={e => setFormData({...formData, rt: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">RW</label>
                      <input type="number" placeholder="005" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-normal text-black" value={formData.rw} onChange={e => setFormData({...formData, rw: e.target.value})} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Desa / Kelurahan</label>
                      <input type="text" placeholder="Desa Sejahtera" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-normal text-black" value={formData.desa} onChange={e => setFormData({...formData, desa: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Kecamatan</label>
                      <input type="text" placeholder="Kecamatan Indah" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-normal text-black" value={formData.kecamatan} onChange={e => setFormData({...formData, kecamatan: e.target.value})} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Kabupaten / Kota</label>
                    <input type="text" placeholder="Kabupaten Bogor" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-normal text-black" value={formData.kabupaten} onChange={e => setFormData({...formData, kabupaten: e.target.value})} />
                  </div>
               </div>
               <div className="flex gap-4 pt-4">
                <button onClick={prevStep} className="px-8 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[11px] hover:bg-slate-200 transition-all">Kembali</button>
                <button onClick={nextStep} disabled={!formData.desa || !formData.kampung || !formData.kabupaten} className="flex-1 bg-slate-900 text-white py-4 rounded-xl font-black uppercase text-[11px] shadow-xl disabled:opacity-20 hover:bg-teal-600 transition-all">Lanjutkan</button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-8 animate-in slide-in-from-right-4">
              <h4 className="text-2xl font-black text-slate-900 tracking-tight">Layanan & Penugasan Tim</h4>
              
              <div className="space-y-4">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Pilih Paket Internet</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                  {packages.map(pkg => (
                    <div 
                      key={pkg.id} 
                      onClick={() => setFormData({...formData, package_id: pkg.id})}
                      className={`p-3 sm:p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between group relative overflow-hidden ${formData.package_id === pkg.id ? 'border-teal-600 bg-teal-50 shadow-lg shadow-teal-100/50 scale-[1.02]' : 'border-slate-100 bg-slate-50 hover:bg-white hover:border-slate-200 hover:shadow-md'}`}
                    >
                      {formData.package_id === pkg.id && (
                        <div className="absolute top-0 right-0 w-8 h-8 bg-teal-600 rounded-bl-2xl flex items-center justify-center text-white">
                           <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7"></path></svg>
                        </div>
                      )}
                      <div>
                        <p className={`text-[8px] font-black uppercase tracking-widest ${formData.package_id === pkg.id ? 'text-teal-600' : 'text-slate-400'}`}>Internet</p>
                        <h5 className="text-sm sm:text-base font-black text-slate-900 mt-0.5 leading-tight">{pkg.name}</h5>
                        <p className="text-[10px] font-bold text-slate-500 mt-0.5">{pkg.speed}</p>
                      </div>
                      <div className="mt-4">
                         <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight">Rp {Number(pkg.price).toLocaleString('id-ID')}</span>
                         <span className="text-[8px] font-bold text-slate-400 ml-0.5">/bln</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                 <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Teknisi Utama (Lead)</label>
                    <div className="relative">
                      <select className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl font-normal outline-none cursor-pointer hover:bg-white transition-all appearance-none text-black" value={formData.technician_id} onChange={e => setFormData({...formData, technician_id: e.target.value})}>
                          <option value="">-- Pilih Teknisi Utama --</option>
                          {technicians.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                      </select>
                      <div className="absolute right-6 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                      </div>
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Teknisi Pendamping (Opsional)</label>
                    <div className="relative">
                      <select className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl font-normal outline-none cursor-pointer hover:bg-white transition-all appearance-none text-black" value={formData.technician_2_id} onChange={e => setFormData({...formData, technician_2_id: e.target.value})}>
                          <option value="">-- Pilih Teknisi Pendamping --</option>
                          {technicians.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                      </select>
                      <div className="absolute right-6 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                      </div>
                    </div>
                 </div>
              </div>
              <div className="flex gap-4 pt-4">
                <button onClick={prevStep} className="px-8 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[11px] hover:bg-slate-200 transition-all">Kembali</button>
                <button onClick={nextStep} disabled={!formData.package_id || !formData.technician_id} className="flex-1 bg-slate-900 text-white py-4 rounded-xl font-black uppercase text-[11px] shadow-xl disabled:opacity-20 hover:bg-teal-600 transition-all">Tinjau Data</button>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-8 animate-in slide-in-from-right-4">
              <h4 className="text-2xl font-black text-slate-900 tracking-tight text-center">Tinjau & Konfirmasi Akhir</h4>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                 <div className="bg-white p-8 rounded-3xl border-2 border-slate-100 shadow-sm space-y-1 h-fit">
                    <h5 className="text-[11px] font-black text-teal-600 uppercase tracking-[0.2em] mb-4">Profil Pelanggan</h5>
                    <ReviewItem label="Nama Lengkap" value={formData.customer_name?.toUpperCase()} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>} />
                    <ReviewItem label="Nomor WhatsApp" value={"+62 " + formData.customer_phone} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1.06.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path></svg>} />
                    <ReviewItem label="NIK KTP" value={formData.nik} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2"></path></svg>} />
                    {ktpPreview && (
                      <div className="mt-6">
                         <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Dokumen KTP</p>
                         <img src={ktpPreview} className="w-full rounded-2xl border-4 border-white shadow-xl max-h-40 object-cover" alt="Review KTP" />
                      </div>
                    )}
                 </div>

                 <div className="space-y-6">
                    <div className="bg-white p-8 rounded-3xl border-2 border-slate-100 shadow-sm space-y-1 h-fit">
                        <h5 className="text-[11px] font-black text-teal-600 uppercase tracking-[0.2em] mb-4">Lokasi & Alamat</h5>
                        <ReviewItem label="Kampung / Jalan" value={formData.kampung} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>} />
                        <ReviewItem label="RT / RW" value={`${formData.rt} / ${formData.rw}`} />
                        <ReviewItem label="Wilayah Admin" value={`${formData.desa}, Kec. ${formData.kecamatan}`} />
                        <ReviewItem label="Kabupaten / Kota" value={formData.kabupaten} />
                        <ReviewItem label="Titik Koordinat (Lat, Long)" value={`${formData.latitude}, ${formData.longitude}`} icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path></svg>} />
                    </div>

                    <div className="bg-slate-900 p-6 rounded-3xl text-white space-y-1 h-fit shadow-2xl shadow-slate-300/50">
                        <h5 className="text-[10px] font-black text-teal-400 uppercase tracking-[0.2em] mb-4 opacity-70">Layanan & Tim Teknis</h5>
                        <div className="pb-2 mb-2 border-b border-slate-800">
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="text-[9px] font-black text-teal-500 uppercase tracking-widest leading-none">Paket Dipilih</p>
                              <p className="text-lg font-black mt-1 leading-tight">{selectedPkg?.name}</p>
                              <p className="text-xs font-bold opacity-60">{selectedPkg?.speed}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-[9px] font-black text-teal-500 uppercase tracking-widest leading-none">Biaya</p>
                              <p className="text-lg font-black mt-1 leading-tight text-white">Rp {Number(selectedPkg?.price || 0).toLocaleString('id-ID')}</p>
                            </div>
                          </div>
                        </div>
                        <ReviewItem label="Teknisi Lead" value={technicians.find(t => t.id === formData.technician_id)?.full_name} dark />
                        {formData.technician_2_id && (
                           <ReviewItem label="Teknisi Pendamping" value={technicians.find(t => t.id === formData.technician_2_id)?.full_name} dark />
                        )}
                    </div>
                 </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button onClick={prevStep} className="px-8 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[11px] hover:bg-slate-200 transition-all">Kembali</button>
                <button onClick={handleSubmit} disabled={loading} className="flex-1 bg-teal-600 text-white py-4 rounded-xl font-black uppercase text-[11px] shadow-2xl active:scale-[0.98] transition-all hover:bg-teal-700 flex items-center justify-center space-x-3">
                  {loading ? (
                    <>
                      <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                      <span>MENYIMPAN...</span>
                    </>
                  ) : (
                    <span>SIMPAN & DAFTARKAN PELANGGAN</span>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RegistrationWizard;
