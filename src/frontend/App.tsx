
import React, { useState, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoginView } from './views/LoginView';
import { DirectorDashboard } from './views/DirectorDashboard';
import { AuxiliaryDashboard } from './views/AuxiliaryDashboard';
import { AuxiliaryEntradaView } from './views/AuxiliaryEntradaView';
import { ParentDashboard } from './views/ParentDashboard';
import { TeacherDashboard } from './views/TeacherDashboard';
import { AdminDashboard } from './views/AdminDashboard';
import { User, Role } from '../backend/types';
import { factoryReset } from '../backend/services/dataService';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = sessionStorage.getItem('fya_logged_in_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    // Test data loading is now handled manually by the Admin in the AdminDashboard
    // to ensure proper authentication and permissions.
  }, []);

  const handleLogin = (selectedUser: User) => {
    setUser(selectedUser);
    sessionStorage.setItem('fya_logged_in_user', JSON.stringify(selectedUser));
  };

  const handleLogout = () => {
    setUser(null);
    sessionStorage.removeItem('fya_logged_in_user');
  };

  const handleUserUpdate = (updatedUser: User) => {
    setUser(updatedUser);
    sessionStorage.setItem('fya_logged_in_user', JSON.stringify(updatedUser));
  };

  // Allows Admin to switch user context directly
  const handleImpersonate = (targetUser: User) => {
      // Direct state update, confirmation is handled in the UI component calling this
      setUser(targetUser);
      sessionStorage.setItem('fya_logged_in_user', JSON.stringify(targetUser));
  };

  return (
    <HashRouter>
      {user ? (
        <Layout user={user} onLogout={handleLogout} onUserUpdate={handleUserUpdate}>
          <Routes>
            <Route path="/" element={
              user.role === Role.ADMIN ? <AdminDashboard user={user} onImpersonate={handleImpersonate} /> :
              user.role === Role.DIRECTOR ? <DirectorDashboard user={user} /> :
              user.role === Role.AUXILIARY ? <AuxiliaryDashboard user={user} /> :
              user.role === Role.TEACHER ? <TeacherDashboard user={user} /> :
              <ParentDashboard user={user} />
            } />
            <Route path="/entrada" element={
              user.role === Role.AUXILIARY ? <AuxiliaryEntradaView user={user} /> : <Navigate to="/" replace />
            } />
            
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      ) : (
        <Routes>
          <Route path="*" element={<LoginView onLogin={handleLogin} />} />
        </Routes>
      )}
    </HashRouter>
  );
};

export default App;
