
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

const ReviewItem: React.FC<{ label: string; value: string | number | undefined; icon?: React.ReactNode }> = ({ label, value, icon }) => (
  <div className="flex flex-col space-y-1">
    <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest leading-none">{label}</p>
    <div className="flex items-center space-x-2">
      {icon && <span className="text-slate-400">{icon}</span>}
      <p className="text-xs font-bold text-slate-800 break-words">{value || '-'}</p>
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
  const [gpsMode, setGpsMode] = useState<'auto' | 'manual'>('auto');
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
    provinsi: '', 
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

  const fetchPackages = async () => {
    const { data, error } = await supabase.from('internet_packages').select('*').order('price', { ascending: true });
    if (!error && data) setPackages(data);
  };

  /**
   * Fungsi Kompresi Gambar: Mengubah file besar menjadi Base64 yang ringan
   */
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1280; // Resolusi cukup untuk KTP
          const MAX_HEIGHT = 1280;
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

          // Kompresi kualitas ke 0.7 (mengurangi size secara drastis tanpa pecah)
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          resolve(dataUrl);
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const getLocation = () => {
    setLocating(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setFormData({
            ...formData,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });
          setCoordInput(`${position.coords.latitude}, ${position.coords.longitude}`);
          setLocating(false);
        },
        (error) => {
          console.error("Error getting location", error);
          alert("Gagal mengambil lokasi. Pastikan GPS aktif.");
          setLocating(false);
        },
        { enableHighAccuracy: true }
      );
    } else {
      alert("Browser Anda tidak mendukung Geolocation.");
      setLocating(false);
    }
  };

  const handleManualCoordChange = (value: string) => {
    setCoordInput(value);
    const parts = value.split(/[,\s;]+/).filter(p => p.trim() !== '');
    if (parts.length >= 2) {
      const lat = parseFloat(parts[0]);
      const lng = parseFloat(parts[1]);
      if (!isNaN(lat) && !isNaN(lng)) {
        setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }));
      }
    }
  };

  const nextStep = () => {
    const mainArea = document.querySelector('main');
    if (mainArea) mainArea.scrollTo({ top: 0, behavior: 'smooth' });
    setStep(prev => Math.min(prev + 1, 5));
  };
  const prevStep = () => {
    const mainArea = document.querySelector('main');
    if (mainArea) mainArea.scrollTo({ top: 0, behavior: 'smooth' });
    setStep(prev => Math.max(prev - 1, 1));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCompressing(true);
      try {
        // Melakukan kompresi otomatis berapapun ukuran aslinya
        const compressedBase64 = await compressImage(file);
        setKtpPreview(compressedBase64);
        setFormData({ ...formData, ktp_photo: compressedBase64 });
      } catch (err) {
        console.error("Compression error:", err);
        alert("Gagal memproses gambar. Coba lagi.");
      } finally {
        setCompressing(false);
      }
    }
  };

  const handleSubmit = async () => {
    if (!formData.package_id) {
      alert('Pilih paket internet.');
      return;
    }

    setLoading(true);
    try {
      const insertData = {
        customer_name: formData.customer_name,
        customer_phone: formData.customer_phone,
        nik: formData.nik,
        ktp_photo: formData.ktp_photo,
        kampung: formData.kampung,
        rt: formData.rt,
        rw: formData.rw,
        desa: formData.desa,
        kecamatan: formData.kecamatan,
        kabupaten: formData.kabupaten,
        provinsi: formData.provinsi,
        latitude: formData.latitude,
        longitude: formData.longitude,
        package_id: formData.package_id,
        marketing_id: currentUserId,
        technician_id: formData.technician_id || null,
        technician_2_id: formData.technician_2_id || null,
        status: 'PENDING'
      };

      const { error } = await supabase.from('registrations').insert([insertData]);
      if (error) throw error;

      const selectedPkg = packages.find(p => p.id === formData.package_id);
      const tech1 = technicians.find(t => t.id === formData.technician_id)?.full_name || 'Menunggu';
      const tech2 = technicians.find(t => t.id === formData.technician_2_id)?.full_name || '';
      
      const fullAddress = `${formData.kampung}, Desa ${formData.desa}, Kec. ${formData.kecamatan}`;
      
      const waMessage = formatNewRegistrationMessage({
        customerName: formData.customer_name || 'Pelanggan Baru',
        address: fullAddress,
        packageName: selectedPkg ? `${selectedPkg.name}` : '-',
        marketingName: currentUserName,
        technician1: tech1,
        technician2: tech2,
        coordinates: `${formData.latitude},${formData.longitude}`
      });

      await sendWANotification(waMessage);
      onSuccess();
    } catch (error: any) {
      alert('❌ GAGAL: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const isStep1Valid = formData.customer_name && formData.customer_phone && formData.nik?.length === 16;
  const isStep2Valid = formData.ktp_photo && formData.latitude !== 0 && formData.longitude !== 0;
  const isStep3Valid = formData.desa && formData.kecamatan && formData.kampung;
  const isStep4Valid = !!formData.package_id && !!formData.technician_id;

  const steps = [
    { n: 1, label: 'Klien', icon: '👤' },
    { n: 2, label: 'Berkas', icon: '📸' },
    { n: 3, label: 'Alamat', icon: '🏠' },
    { n: 4, label: 'Layanan', icon: '⚡' },
    { n: 5, label: 'Tinjau', icon: '📝' },
  ];

  const selectedPkg = packages.find(p => p.id === formData.package_id);
  const leadTech = technicians.find(t => t.id === formData.technician_id);
  const partnerTech = technicians.find(t => t.id === formData.technician_2_id);

  return (
    <div className="max-w-4xl mx-auto pb-10">
      <div className="mb-6 px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-xl font-black text-slate-800 tracking-tight">Form Registrasi</h3>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Oleh: {currentUserName}</p>
        </div>
        <div className="hidden sm:flex bg-teal-50 px-4 py-1.5 rounded-full border border-teal-100 items-center space-x-2">
           <div className="w-1.5 h-1.5 bg-teal-500 rounded-full animate-pulse" />
           <span className="text-[9px] font-black text-teal-700 uppercase tracking-widest">Sesi Aktif</span>
        </div>
      </div>

      {/* Step Indicator */}
      <div className="flex justify-between items-center mb-8 px-2 relative">
        <div className="absolute top-5 left-10 right-10 h-0.5 bg-slate-200 -translate-y-1/2 z-0 hidden xs:block" />
        {steps.map((s) => (
          <div key={s.n} className="relative z-10 flex flex-col items-center group">
            <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center transition-all duration-300 shadow-md ${
              step === s.n ? 'bg-teal-600 text-white scale-110 shadow-teal-100 ring-4 ring-teal-50' : 
              step > s.n ? 'bg-emerald-500 text-white' : 'bg-white text-slate-300'
            }`}>
              <span className="text-sm sm:text-lg">{step > s.n ? '✓' : s.icon}</span>
            </div>
            <span className={`text-[8px] sm:text-[9px] font-black uppercase tracking-widest mt-2 hidden xs:block ${step === s.n ? 'text-teal-600' : 'text-slate-400'}`}>
              {s.label}
            </span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden">
        <div className="p-6 sm:p-12">
          
          {step === 1 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="space-y-1">
                <h4 className="text-xl font-black text-slate-900 tracking-tight">Data Personal</h4>
                <p className="text-xs text-slate-500 font-medium italic">Sesuai KTP asli untuk verifikasi billing.</p>
              </div>
              <div className="grid grid-cols-1 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nama Pelanggan</label>
                  <input type="text" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-teal-500 outline-none font-medium text-black transition-all" placeholder="Contoh: Budi Santoso" value={formData.customer_name} onChange={e => setFormData({...formData, customer_name: e.target.value})} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">NIK (16 Digit)</label>
                    <input type="text" inputMode="numeric" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-medium text-black" placeholder="3201xxxxxxxxxxxx" value={formData.nik} onChange={e => setFormData({...formData, nik: e.target.value.replace(/\D/g, '').slice(0, 16)})} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">WhatsApp</label>
                    <div className="relative">
                      <span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">+62</span>
                      <input type="text" inputMode="numeric" className="w-full pl-14 pr-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-teal-500 outline-none font-medium text-black" placeholder="8123xxxx" value={formData.customer_phone} onChange={e => setFormData({...formData, customer_phone: e.target.value.replace(/\D/g, '')})} />
                    </div>
                  </div>
                </div>
              </div>
              <button disabled={!isStep1Valid} onClick={nextStep} className="w-full bg-slate-900 text-white py-4 sm:py-5 rounded-xl font-black uppercase tracking-widest text-[10px] sm:text-xs hover:bg-teal-600 disabled:opacity-20 transition-all shadow-lg active:scale-95">Lanjutkan</button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="space-y-1 text-center">
                <h4 className="text-xl font-black text-slate-900 tracking-tight">Verifikasi & GPS</h4>
                <p className="text-xs text-slate-500 font-medium italic">Ambil foto KTP dan tentukan koordinat lokasi pemasangan.</p>
              </div>
              <div className="grid grid-cols-1 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Foto KTP Pelanggan</label>
                  <div onClick={() => !compressing && fileInputRef.current?.click()} className={`aspect-[16/9] sm:aspect-[16/6] rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden ${ktpPreview ? 'border-teal-500 bg-teal-50' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'}`}>
                    {compressing ? (
                      <div className="text-center">
                         <div className="animate-spin h-8 w-8 border-4 border-teal-500 border-t-transparent rounded-full mx-auto mb-3"></div>
                         <p className="font-black text-teal-600 text-[10px] uppercase tracking-widest">Memproses Foto...</p>
                      </div>
                    ) : ktpPreview ? (
                      <img src={ktpPreview} className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      <div className="text-center">
                        <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-teal-600 mx-auto mb-3">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"></path></svg>
                        </div>
                        <p className="font-black text-slate-800 text-[10px] uppercase tracking-widest">Klik Ambil Foto KTP</p>
                      </div>
                    )}
                    <input type="file" ref={fileInputRef} capture="environment" accept="image/*" className="hidden" onChange={handleFileChange} />
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Koordinat Pemasangan</label>
                  
                  {/* Mode Selector */}
                  <div className="flex bg-slate-100 p-1 rounded-xl mb-4">
                    <button 
                      onClick={() => setGpsMode('auto')}
                      className={`flex-1 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all ${gpsMode === 'auto' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-400'}`}
                    >
                      Otomatis (GPS)
                    </button>
                    <button 
                      onClick={() => setGpsMode('manual')}
                      className={`flex-1 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all ${gpsMode === 'manual' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-400'}`}
                    >
                      Input Manual
                    </button>
                  </div>

                  {gpsMode === 'auto' ? (
                    <div className="grid grid-cols-1 gap-4">
                      <button 
                        onClick={getLocation} 
                        disabled={locating}
                        className="w-full bg-teal-50 border-2 border-teal-100 text-teal-700 py-4 rounded-xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center space-x-3 hover:bg-teal-100 transition-all shadow-sm"
                      >
                        {locating ? (
                          <div className="animate-spin h-4 w-4 border-2 border-teal-700 border-t-transparent rounded-full" />
                        ) : (
                          <>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                            <span>{formData.latitude ? 'Perbarui Lokasi GPS' : 'Klik Ambil Titik Lokasi'}</span>
                          </>
                        )}
                      </button>
                      {formData.latitude !== 0 && (
                        <div className="bg-slate-900 text-white p-4 rounded-xl flex justify-between items-center animate-in fade-in slide-in-from-top-2">
                          <div className="flex space-x-4">
                            <div>
                              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">LATITUDE</p>
                              <p className="text-xs font-bold text-teal-400">{formData.latitude?.toFixed(6)}</p>
                            </div>
                            <div>
                              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">LONGITUDE</p>
                              <p className="text-xs font-bold text-teal-400">{formData.longitude?.toFixed(6)}</p>
                            </div>
                          </div>
                          <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center">
                            <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 animate-in fade-in duration-300">
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Paste Koordinat (Lat, Lng)</label>
                        <div className="relative">
                          <input 
                            type="text" 
                            placeholder="-6.123456, 106.123456"
                            className="w-full pl-12 pr-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none font-bold text-black focus:border-teal-500 transition-all shadow-sm" 
                            value={coordInput} 
                            onChange={e => handleManualCoordChange(e.target.value)}
                          />
                          <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 20l-5.447-2.724A2 2 0 013 15.487V6.513a2 2 0 011.106-1.789L9 2m0 18l6-3m-6 3V7m6 10l4.447 2.224A2 2 0 0021 17.487V8.513a2 2 0 00-1.106-1.789L15 4m0 13V4m0 0L9 7"></path></svg>
                          </div>
                        </div>
                        <p className="text-[9px] text-slate-400 font-medium italic ml-1">*Salin koordinat dari Google Maps dan paste di sini.</p>
                      </div>
                      
                      {formData.latitude !== 0 && (
                        <div className="bg-slate-900 text-white p-4 rounded-xl flex justify-between items-center animate-in fade-in slide-in-from-top-2">
                          <div className="flex space-x-4">
                            <div>
                              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">LATITUDE</p>
                              <p className="text-xs font-bold text-teal-400">{formData.latitude?.toFixed(6)}</p>
                            </div>
                            <div>
                              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">LONGITUDE</p>
                              <p className="text-xs font-bold text-teal-400">{formData.longitude?.toFixed(6)}</p>
                            </div>
                          </div>
                          <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center">
                            <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={prevStep} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[10px]">Kembali</button>
                <button disabled={!isStep2Valid || compressing} onClick={nextStep} className="flex-1 bg-slate-900 text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-lg hover:bg-teal-600 disabled:opacity-20 transition-all">Lanjutkan</button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="space-y-1">
                <h4 className="text-xl font-black text-slate-900 tracking-tight">Detail Alamat</h4>
                <p className="text-xs text-slate-500 font-medium italic">Informasi area pemasangan perangkat.</p>
              </div>
              <div className="grid grid-cols-1 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Jalan / Kampung / No. Rumah</label>
                  <input type="text" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-teal-500 outline-none font-medium text-black" placeholder="Contoh: Jl. Merpati No. 12" value={formData.kampung} onChange={e => setFormData({...formData, kampung: e.target.value})} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">RT</label>
                    <input type="text" inputMode="numeric" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-medium text-black text-center" placeholder="001" value={formData.rt} onChange={e => setFormData({...formData, rt: e.target.value.replace(/\D/g, '')})} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">RW</label>
                    <input type="text" inputMode="numeric" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-medium text-black text-center" placeholder="001" value={formData.rw} onChange={e => setFormData({...formData, rw: e.target.value.replace(/\D/g, '')})} />
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Desa / Kelurahan</label>
                    <input type="text" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none font-medium text-black" placeholder="Nama Desa" value={formData.desa} onChange={e => setFormData({...formData, desa: e.target.value})} />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Kecamatan</label>
                    <input type="text" placeholder="Kecamatan" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl font-medium text-black" value={formData.kecamatan} onChange={e => setFormData({...formData, kecamatan: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Kabupaten</label>
                    <input type="text" placeholder="Kabupaten" className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-xl font-medium text-black" value={formData.kabupaten} onChange={e => setFormData({...formData, kabupaten: e.target.value})} />
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <button onClick={prevStep} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[10px]">Kembali</button>
                <button disabled={!isStep3Valid} onClick={nextStep} className="flex-1 bg-slate-900 text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-lg">Lanjutkan</button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="space-y-1">
                <h4 className="text-xl font-black text-slate-900 tracking-tight">Layanan & Tim Lapangan</h4>
                <p className="text-xs text-slate-500 font-medium italic">Pilih paket internet dan tugaskan tim instalasi.</p>
              </div>

              {/* Package Selection */}
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Pilih Paket Internet</label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 sm:gap-3">
                  {packages.map(pkg => (
                    <div 
                      key={pkg.id} 
                      onClick={() => setFormData({...formData, package_id: pkg.id})} 
                      className={`relative p-3 rounded-xl border-2 cursor-pointer transition-all duration-300 flex flex-col items-center text-center group ${
                        formData.package_id === pkg.id 
                          ? 'border-teal-500 bg-teal-50 shadow-md shadow-teal-100' 
                          : 'border-slate-100 bg-white hover:border-teal-200'
                      }`}
                    >
                      {formData.package_id === pkg.id && (
                        <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-teal-500 rounded-full flex items-center justify-center text-white shadow-md animate-in zoom-in">
                          <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7"></path></svg>
                        </div>
                      )}
                      <div className={`w-8 h-8 rounded-lg mb-2 flex items-center justify-center transition-colors ${formData.package_id === pkg.id ? 'bg-teal-500 text-white' : 'bg-slate-50 text-slate-400 group-hover:text-teal-500'}`}>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                      </div>
                      <h5 className="font-black text-slate-900 text-[11px] mb-0.5 tracking-tight leading-tight">{pkg.name}</h5>
                      <p className="text-teal-600 font-black text-[8px] uppercase tracking-widest mb-2">{pkg.speed}</p>
                      <div className="mt-auto pt-1.5 border-t border-slate-100 w-full">
                        <p className="text-[10px] font-black text-slate-900">Rp {Number(pkg.price).toLocaleString('id-ID')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Technician Assignment */}
              <div className="pt-4 border-t border-slate-100 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 flex items-center">
                      <svg className="w-3 h-3 mr-1.5 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                      Teknisi Utama (Lead)
                    </label>
                    <select 
                      className="w-full px-5 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none text-sm font-bold text-black focus:border-teal-500 transition-all appearance-none cursor-pointer shadow-sm"
                      value={formData.technician_id}
                      onChange={e => setFormData({...formData, technician_id: e.target.value})}
                    >
                      <option value="" className="text-slate-400">-- Pilih Lead --</option>
                      {technicians.map(t => (
                        <option key={t.id} value={t.id} className="text-black font-bold">{t.full_name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 flex items-center">
                      <svg className="w-3 h-3 mr-1.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
                      Teknisi Pendamping
                    </label>
                    <select 
                      className="w-full px-5 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl outline-none text-sm font-bold text-black focus:border-teal-500 transition-all appearance-none cursor-pointer shadow-sm"
                      value={formData.technician_2_id}
                      onChange={e => setFormData({...formData, technician_2_id: e.target.value})}
                    >
                      <option value="" className="text-slate-400">-- Tanpa Pendamping --</option>
                      {technicians.filter(t => t.id !== formData.technician_id).map(t => (
                        <option key={t.id} value={t.id} className="text-black font-bold">{t.full_name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button onClick={prevStep} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[10px]">Kembali</button>
                <button disabled={!isStep4Valid} onClick={nextStep} className="flex-1 bg-slate-900 text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-lg active:scale-95 transition-all">Lanjutkan</button>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="space-y-1 text-center">
                <h4 className="text-xl font-black text-slate-900 tracking-tight">Tinjau & Simpan</h4>
                <p className="text-xs text-slate-500 font-medium italic">Konfirmasi data berikut sebelum disimpan ke database.</p>
              </div>
              
              <div className="space-y-4">
                <div className="bg-slate-50 rounded-xl p-5 border border-slate-200">
                  <div className="flex items-center space-x-2 mb-4">
                    <span className="text-teal-600 text-xs">👤</span>
                    <h5 className="text-[9px] font-black text-slate-900 uppercase tracking-[0.2em]">Identitas Pelanggan</h5>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <ReviewItem label="Nama Lengkap" value={formData.customer_name?.toUpperCase()} />
                      <ReviewItem label="Nomor WhatsApp" value={"+62 " + formData.customer_phone} />
                      <ReviewItem label="NIK (KTP)" value={formData.nik} />
                      <ReviewItem label="Marketing" value={currentUserName} />
                    </div>
                    <div className="md:col-span-5">
                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-2">Foto KTP Terlampir (Utuh)</p>
                      {formData.ktp_photo ? (
                        <div className="bg-white border rounded-lg p-1 shadow-sm overflow-hidden">
                          <img src={formData.ktp_photo} className="w-full max-h-48 object-contain rounded-md" alt="Preview KTP" />
                        </div>
                      ) : (
                        <div className="w-full h-24 bg-slate-100 rounded-lg flex items-center justify-center text-[8px] font-bold text-slate-400 italic">TIDAK ADA FOTO</div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-xl p-5 border border-slate-200">
                  <div className="flex items-center space-x-2 mb-4">
                    <span className="text-teal-600 text-xs">📍</span>
                    <h5 className="text-[9px] font-black text-slate-900 uppercase tracking-[0.2em]">Lokasi Pemasangan</h5>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                    <div className="sm:col-span-2 md:col-span-1">
                      <ReviewItem label="Jalan / Kampung" value={formData.kampung} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <ReviewItem label="RT" value={formData.rt} />
                      <ReviewItem label="RW" value={formData.rw} />
                    </div>
                    <ReviewItem label="Desa / Kelurahan" value={formData.desa} />
                    <ReviewItem label="Kecamatan" value={formData.kecamatan} />
                    <ReviewItem label="Kabupaten" value={formData.kabupaten} />
                    <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
                      <div>
                        <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Koordinat GPS</p>
                        <p className="text-[9px] font-bold text-teal-600">{formData.latitude?.toFixed(5)}, {formData.longitude?.toFixed(5)}</p>
                      </div>
                      <span className="text-xs">📍</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900 rounded-xl p-5 text-white shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                    <svg className="w-20 h-20" fill="currentColor" viewBox="0 0 24 24"><path d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                  </div>
                  <div className="flex items-center space-x-2 mb-4">
                    <span className="text-teal-400 text-xs">⚡</span>
                    <h5 className="text-[9px] font-black text-white/50 uppercase tracking-[0.2em]">Layanan & Petugas</h5>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                    <div className="space-y-3">
                      <div>
                        <p className="text-[8px] font-black text-teal-400 uppercase tracking-widest mb-1">Paket Internet</p>
                        <p className="text-lg font-black">{selectedPkg?.name || '-'}</p>
                        <p className="text-[10px] font-bold text-white/70">{selectedPkg?.speed} • Rp {Number(selectedPkg?.price || 0).toLocaleString('id-ID')}</p>
                      </div>
                    </div>
                    <div className="space-y-3 border-l border-white/10 pl-4">
                      <div>
                        <p className="text-[8px] font-black text-teal-400 uppercase tracking-widest mb-1">Lead Teknisi</p>
                        <p className="text-xs font-bold">{leadTech?.full_name || '-'}</p>
                      </div>
                      {partnerTech && (
                        <div>
                          <p className="text-[8px] font-black text-white/30 uppercase tracking-widest mb-1">Teknisi Pendamping</p>
                          <p className="text-[10px] font-medium text-white/70">{partnerTech.full_name}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button onClick={prevStep} className="px-6 py-4 bg-slate-100 text-slate-600 rounded-xl font-black uppercase text-[10px]">Kembali</button>
                <button 
                  disabled={loading} 
                  onClick={handleSubmit} 
                  className="flex-1 bg-teal-600 text-white py-4 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-xl flex items-center justify-center space-x-2 active:scale-95 transition-all"
                >
                  {loading ? (
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                  ) : (
                    <span>Konfirmasi & Simpan</span>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex justify-center space-x-1.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`h-1 rounded-full transition-all duration-300 ${step === i ? 'bg-teal-400 w-6' : 'bg-slate-200 w-3'}`} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default RegistrationWizard;
