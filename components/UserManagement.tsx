
import React, { useState } from 'react';
import { UserProfile, UserRole } from '../types';
import { supabase } from '../lib/supabase';

interface UserManagementProps {
  users: UserProfile[];
  onUpdateUsers: (users: UserProfile[]) => void;
}

const RoleBadge: React.FC<{ role: UserRole }> = ({ role }) => {
  const styles = {
    ADMIN: 'bg-slate-100 text-slate-700 border-slate-200',
    MARKETING: 'bg-teal-100 text-teal-700 border-teal-200',
    TECHNICIAN: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  };

  return (
    <span className={`px-3 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wider ${styles[role]}`}>
      {role}
    </span>
  );
};

const UserManagement: React.FC<UserManagementProps> = ({ users, onUpdateUsers }) => {
  const [showModal, setShowModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role: 'MARKETING' as UserRole
  });

  const filteredUsers = users.filter(u => 
    u.full_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const openAddModal = () => {
    setEditingUser(null);
    setFormData({ full_name: '', email: '', phone: '', password: '', role: 'MARKETING' });
    setShowModal(true);
  };

  const openEditModal = (user: UserProfile) => {
    setEditingUser(user);
    setFormData({ 
      full_name: user.full_name, 
      email: user.email, 
      phone: user.phone || '',
      password: '',
      role: user.role 
    });
    setShowModal(true);
  };

  const executeDelete = async () => {
    if (!showDeleteConfirm) return;
    
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', showDeleteConfirm);

      if (error) throw error;

      onUpdateUsers(users.filter(u => u.id !== showDeleteConfirm));
      setShowDeleteConfirm(null);
      alert('✅ User berhasil dihapus dari sistem.');
    } catch (err: any) {
      alert('❌ Gagal menghapus user: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    
    try {
      const payload: any = {
        full_name: formData.full_name,
        email: formData.email,
        role: formData.role,
        phone: formData.phone,
      };

      // Hanya sertakan password jika sedang menambah user atau mengganti password
      if (formData.password) {
        payload.password = formData.password;
      }

      if (editingUser) {
        const { data, error } = await supabase
          .from('profiles')
          .update(payload)
          .eq('id', editingUser.id)
          .select();

        if (error) throw error;

        if (data && data[0]) {
          onUpdateUsers(users.map(u => 
            u.id === editingUser.id ? { ...u, ...data[0] } : u
          ));
        }
        alert('✅ Data user berhasil diperbarui.');
      } else {
        const { data, error } = await supabase
          .from('profiles')
          .insert([payload])
          .select();

        if (error) throw error;

        if (data && data[0]) {
          onUpdateUsers([...users, data[0] as UserProfile]);
        }
        alert('✅ User baru berhasil terdaftar.');
      }
      setShowModal(false);
    } catch (err: any) {
      alert('❌ Gagal menyimpan data: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
          </span>
          <input
            type="text"
            placeholder="Cari nama atau email..."
            className="block w-full pl-10 pr-3 py-2.5 border-2 border-slate-200 rounded-xl bg-white text-sm focus:outline-none focus:border-teal-500 transition font-normal text-black"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <button 
          onClick={openAddModal}
          className="bg-teal-600 text-white px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-teal-700 transition flex items-center justify-center space-x-2 shadow-lg shadow-teal-100"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
          <span>Tambah User</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-200 overflow-hidden">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 text-xs font-black text-slate-500 uppercase tracking-widest">Nama & Kontak</th>
                <th className="px-6 py-4 text-xs font-black text-slate-500 uppercase tracking-widest">Email</th>
                <th className="px-6 py-4 text-xs font-black text-slate-500 uppercase tracking-widest">Role</th>
                <th className="px-6 py-4 text-xs font-black text-slate-500 uppercase tracking-widest text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/50 transition">
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-800">{user.full_name}</p>
                    <p className="text-xs text-teal-600 font-bold">{user.phone || '-'}</p>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600 font-medium">{user.email}</td>
                  <td className="px-6 py-4"><RoleBadge role={user.role} /></td>
                  <td className="px-6 py-4 text-right">
                    <button onClick={() => openEditModal(user)} className="p-2 text-slate-400 hover:text-teal-600 transition">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                    </button>
                    <button onClick={() => setShowDeleteConfirm(user.id)} className="p-2 text-slate-400 hover:text-rose-600 transition">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="md:hidden divide-y divide-slate-100">
          {filteredUsers.map((user) => (
            <div key={user.id} className="p-4 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-800">{user.full_name}</p>
                <p className="text-xs text-slate-500">{user.email}</p>
                <p className="text-xs text-teal-600 font-bold mt-0.5">{user.phone || '-'}</p>
                <div className="mt-2"><RoleBadge role={user.role} /></div>
              </div>
              <div className="flex space-x-1">
                <button onClick={() => openEditModal(user)} className="p-3 text-teal-600 bg-teal-50 rounded-xl">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                </button>
                <button onClick={() => setShowDeleteConfirm(user.id)} className="p-3 text-rose-600 bg-rose-50 rounded-xl">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white w-full max-sm rounded-3xl p-8 text-center shadow-2xl animate-in zoom-in duration-200 border border-slate-200">
            <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
            </div>
            <h3 className="text-2xl font-black text-slate-900">Konfirmasi Hapus</h3>
            <p className="text-slate-500 mt-2 font-medium">Pengguna ini akan dihapus permanen dari database.</p>
            <div className="mt-8 flex space-x-3">
              <button disabled={isSaving} onClick={() => setShowDeleteConfirm(null)} className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-sm hover:bg-slate-200 transition">Batal</button>
              <button disabled={isSaving} onClick={executeDelete} className="flex-1 py-4 bg-rose-600 text-white rounded-2xl font-black text-sm shadow-xl shadow-rose-200 hover:bg-rose-700 transition">
                {isSaving ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md rounded-2xl p-10 shadow-2xl animate-in zoom-in duration-300 overflow-y-auto max-h-[90vh] border border-slate-200">
            <h3 className="text-3xl font-black text-slate-900 mb-8 tracking-tight">{editingUser ? 'Edit User' : 'Tambah User'}</h3>
            <form className="space-y-6" onSubmit={handleSave}>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Nama Lengkap</label>
                <input 
                  type="text" 
                  required 
                  className="w-full px-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-normal text-black shadow-sm transition-all" 
                  placeholder="Masukkan nama" 
                  value={formData.full_name} 
                  onChange={(e) => setFormData({...formData, full_name: e.target.value})} 
                />
              </div>
              
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Email Utama</label>
                <input 
                  type="email" 
                  required 
                  className="w-full px-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-normal text-black shadow-sm transition-all" 
                  placeholder="user@isp.com" 
                  value={formData.email} 
                  onChange={(e) => setFormData({...formData, email: e.target.value})} 
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Nomor WhatsApp</label>
                <div className="relative">
                  <span className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 font-black border-r-2 border-slate-100 pr-4">+62</span>
                  <input 
                    type="tel" 
                    required 
                    className="w-full pl-24 pr-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-normal text-black shadow-sm transition-all" 
                    placeholder="812345678" 
                    value={formData.phone} 
                    onChange={(e) => setFormData({...formData, phone: e.target.value})} 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Password {editingUser && '(Opsional)'}</label>
                <div className="relative">
                  <span className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                  </span>
                  <input 
                    type="password" 
                    required={!editingUser}
                    className="w-full pl-16 pr-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-normal text-black shadow-sm transition-all" 
                    placeholder="••••••••" 
                    value={formData.password} 
                    onChange={(e) => setFormData({...formData, password: e.target.value})} 
                  />
                </div>
                {editingUser && <p className="text-[9px] text-slate-400 ml-2 italic">*Kosongkan jika tidak ingin mengubah password</p>}
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Tingkat Akses</label>
                <div className="relative">
                  <select 
                    className="w-full px-6 py-4 bg-white border-2 border-slate-200 rounded-2xl focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none font-normal text-black shadow-sm appearance-none transition-all cursor-pointer" 
                    value={formData.role} 
                    onChange={(e) => setFormData({...formData, role: e.target.value as UserRole})}
                  >
                    <option value="MARKETING">Marketing</option>
                    <option value="TECHNICIAN">Teknisi Lapangan</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                  <div className="absolute right-6 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                  </div>
                </div>
              </div>

              <div className="pt-10 flex space-x-4">
                <button 
                  type="button" 
                  disabled={isSaving}
                  onClick={() => setShowModal(false)} 
                  className="flex-1 py-5 bg-slate-50 text-slate-500 rounded-xl font-black text-sm hover:bg-slate-100 transition tracking-widest uppercase"
                >
                  Batal
                </button>
                <button 
                  type="submit" 
                  disabled={isSaving}
                  className="flex-1 py-5 bg-teal-600 text-white rounded-xl font-black text-sm hover:bg-teal-700 shadow-2xl shadow-teal-200 transition tracking-widest uppercase"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
