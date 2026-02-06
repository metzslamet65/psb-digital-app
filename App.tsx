
import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import RegistrationWizard from './components/RegistrationWizard';
import Dashboard from './components/Dashboard';
import UserManagement from './components/UserManagement';
import Settings from './components/Settings';
import Login from './components/Login';
import { UserProfile } from './types';
import { supabase } from './lib/supabase';

const App: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'dashboard' | 'register' | 'admin' | 'settings'>('dashboard');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    initApp();
  }, []);

  const initApp = async () => {
    try {
      setLoading(true);
      
      if (!supabase) {
        throw new Error("Supabase client is not initialized correctly.");
      }

      // Ambil data profil untuk daftar teknisi & marketing
      const { data: profiles, error: pError } = await supabase
        .from('profiles')
        .select('*');
      
      if (pError) {
        console.warn('Could not fetch profiles from Supabase. Using local state if available.');
      } else if (profiles) {
        setUsers(profiles);
      }
    } catch (err) {
      console.error('Fatal initialization error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    setView('dashboard');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setView('dashboard');
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-10">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-teal-500 border-t-transparent mb-4"></div>
      <p className="text-slate-400 font-bold text-xs uppercase tracking-[0.2em] animate-pulse">Menghubungkan ke Sistem PSB...</p>
    </div>
  );

  if (!currentUser) {
    return <Login onLogin={handleLoginSuccess} />;
  }

  const renderContent = () => {
    switch(view) {
      case 'dashboard':
        return <Dashboard currentUser={currentUser} />;
      case 'register':
        return (
          <RegistrationWizard 
            onSuccess={() => setView('dashboard')} 
            currentUserId={currentUser.id}
            currentUserName={currentUser.full_name}
            technicians={users.filter(u => u.role === 'TECHNICIAN')}
          />
        );
      case 'admin':
        return currentUser.role === 'ADMIN' ? <UserManagement users={users} onUpdateUsers={setUsers} /> : <Dashboard currentUser={currentUser} />;
      case 'settings':
        return currentUser.role === 'ADMIN' ? <Settings /> : <Dashboard currentUser={currentUser} />;
      default:
        return <Dashboard currentUser={currentUser} />;
    }
  };

  return (
    <Layout 
      userRole={currentUser.role} 
      userName={currentUser.full_name}
      activeView={view}
      onViewChange={setView}
      onLogout={handleLogout}
    >
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            {view === 'dashboard' ? 'Real-time Dashboard' : view === 'register' ? 'Registrasi Database' : 'Area Manajemen'}
          </h2>
          <p className="text-slate-400 mt-1 font-bold text-xs uppercase tracking-widest">
            {new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>

      <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
        {renderContent()}
      </div>

      <footer className="mt-12 text-center text-slate-400 text-[10px] font-bold uppercase tracking-widest pb-8 opacity-50">
        &copy; {new Date().getFullYear()} PSB Digital Platform • ISP Management System
      </footer>
    </Layout>
  );
};

export default App;
