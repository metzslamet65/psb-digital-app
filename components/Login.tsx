
import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { UserProfile } from '../types';

interface LoginProps {
  onLogin: (user: UserProfile) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data: profiles, error: pError } = await supabase
        .from('profiles')
        .select('*')
        .eq('email', email)
        .single();

      if (pError || !profiles) {
        // Fallback untuk akun demo jika database belum memiliki user
        if (email === 'kamu@isp.com' && password === 'password123') {
           const demoUser: UserProfile = {
             id: 'demo-1',
             full_name: 'Super Admin Demo',
             email: 'kamu@isp.com',
             role: 'ADMIN',
             phone: '08123456789'
           };
           onLogin(demoUser);
           return;
        }
        throw new Error("Email atau password salah.");
      }

      if (profiles.password && profiles.password !== password) {
        throw new Error("Password yang Anda masukkan salah.");
      }

      onLogin(profiles as UserProfile);
    } catch (err: any) {
      setError(err.message || 'Login gagal. Cek kembali email dan password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl shadow-slate-200 p-10 md:p-12 border border-white animate-in zoom-in duration-300">
        <div className="text-center mb-10">
          <div className="w-20 h-20 bg-teal-600 rounded-3xl flex items-center justify-center text-white mx-auto mb-6 shadow-xl shadow-teal-100 rotate-3">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">PSB Digital</h1>
          <p className="text-slate-400 font-bold text-sm uppercase tracking-widest mt-2">Sign In to Dashboard</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-600 text-xs font-bold animate-in shake duration-300">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
            <input 
              type="email" 
              required
              className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-teal-500 focus:bg-white outline-none transition-all font-normal text-black"
              placeholder="kamu@isp.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Password</label>
            <input 
              type="password" 
              required
              className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-teal-500 focus:bg-white outline-none transition-all font-normal text-black"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full py-5 bg-slate-900 text-white rounded-2xl font-black text-lg hover:bg-teal-600 shadow-2xl shadow-slate-200 transition-all active:scale-[0.98] flex items-center justify-center space-x-3"
          >
            {loading ? (
              <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full" />
            ) : (
              <>
                <span>Masuk Sistem</span>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>
              </>
            )}
          </button>
        </form>

        <div className="mt-10 text-center">
          <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">ISP Management System v1.5</p>
        </div>
      </div>
    </div>
  );
};

export default Login;
