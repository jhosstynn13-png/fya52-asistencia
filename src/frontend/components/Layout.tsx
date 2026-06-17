
import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { User, Role, EducationLevel } from '@/backend/types';
import { Logo } from '@/frontend/components/Logo';
import { getPendingRequests, updateUserProfile, changeUserPassword } from '@/backend/services/dataService';
import { useLanguage } from '@/frontend/contexts/LanguageContext';
import { SyncIndicator } from './SyncIndicator';
import { 
  LayoutDashboard, 
  Users, 
  CalendarCheck, 
  LogOut, 
  Menu, 
  X,
  GraduationCap,
  Bell,
  BookOpen,
  Settings,
  Camera,
  Save,
  Lock,
  Key,
  ShieldCheck,
  Upload,
  Check,
  Briefcase,
  Code,
  Clock,
  Globe,
  BarChart3,
  Book
} from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
  user: User | null;
  onLogout: () => void;
  onUserUpdate: (user: User) => void;
}

export const Layout: React.FC<LayoutProps> = ({ children, user, onLogout, onUserUpdate }) => {
  const { t, language, setLanguage } = useLanguage();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  
  // Profile Modal State
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileForm, setProfileForm] = useState<Partial<User>>({});
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Password Change Modal State
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
      dni: '',
      securityCode: '',
      newPassword: '',
      confirmPassword: ''
  });
  const [passwordMessage, setPasswordMessage] = useState<{type: 'error' | 'success', text: string} | null>(null);

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (user?.role === Role.DIRECTOR || user?.role === Role.ADMIN) {
        getPendingRequests().then(reqs => setPendingCount(reqs.length));
        // Poll every 5 seconds for demo purposes
        const interval = setInterval(() => {
            getPendingRequests().then(reqs => setPendingCount(reqs.length));
        }, 5000);
        return () => clearInterval(interval);
    }
  }, [user]);

  // Init form when modal opens
  useEffect(() => {
      if (isProfileModalOpen && user) {
          setProfileForm({
              firstName: user.firstName,
              middleName: user.middleName,
              lastName: user.lastName,
              secondSurname: user.secondSurname,
              dni: user.dni,
              phone: user.phone,
              avatar: user.avatar,
              assignedLevel: user.assignedLevel, // Load current level if exists
              cv: user.cv || { degree: '', specialty: '', summary: '' }
          });
      }
  }, [isProfileModalOpen, user]);

  if (!user) return <>{children}</>;

  const getMenuItems = () => {
    switch (user.role) {
      case Role.ADMIN:
        const adminItems = [
           { icon: Code, label: t('role.super_admin'), path: '/?tab=users' },
           { icon: Book, label: 'Aulas Activas', path: '/?tab=aulas' },
           { icon: Bell, label: 'Solicitudes', path: '/?tab=solicitudes', badge: pendingCount > 0 ? pendingCount : undefined },
           { icon: BookOpen, label: 'Registros', path: '/?tab=registros' },
           { icon: Settings, label: 'Configuración', path: '/?tab=system' },
        ];
        const isDev = user.email?.toLowerCase() === 'jhosstynn13@gmail.com';
        if (isDev) {
          adminItems.push({ icon: BarChart3, label: 'Métricas', path: '/?tab=stats' });
        }
        return adminItems;
      case Role.DIRECTOR:
        return [
          { icon: BarChart3, label: t('director.estadisticas'), path: '/?tab=dashboard' },
          { icon: Bell, label: t('director.solicitudes'), path: '/?tab=requests', badge: pendingCount > 0 ? pendingCount : undefined },
          { icon: BookOpen, label: t('director.gestion_academica'), path: '/?tab=academic' },
          { icon: Users, label: t('director.personal'), path: '/?tab=teachers' },
        ];
      case Role.AUXILIARY:
        return [
          { icon: CalendarCheck, label: t('layout.tomar_asistencia'), path: '/' },
          { icon: Clock, label: t('layout.entrada'), path: '/entrada' },
        ];
      case Role.TEACHER:
        return [
          { icon: BookOpen, label: t('layout.mis_aulas'), path: '/' },
        ];
      case Role.PARENT:
        return [
          { icon: GraduationCap, label: t('layout.mi_hijo'), path: '/' },
        ];
      default:
        return [];
    }
  };

  const menuItems = getMenuItems();

  // --- IMAGE UPLOAD HANDLER ---
  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
              // Set the base64 string as avatar
              setProfileForm(prev => ({ ...prev, avatar: reader.result as string }));
          };
          reader.readAsDataURL(file);
      }
  };

  const triggerFileInput = () => {
      fileInputRef.current?.click();
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setIsSavingProfile(true);
      
      const res = await updateUserProfile(user.id, profileForm);
      
      if (res.success && res.user) {
          onUserUpdate(res.user);
          setIsProfileModalOpen(false);
      } else {
          alert(res.message || "Error al actualizar perfil");
      }
      setIsSavingProfile(false);
  };

  // --- PASSWORD CHANGE HANDLER ---
  const handlePasswordSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setPasswordMessage(null);

      if (!passwordForm.dni || !passwordForm.securityCode || !passwordForm.newPassword || !passwordForm.confirmPassword) {
          setPasswordMessage({ type: 'error', text: 'Todos los campos son obligatorios.' });
          return;
      }
      
      if (passwordForm.newPassword.length < 6) {
          setPasswordMessage({ type: 'error', text: 'La contraseña debe tener al menos 6 caracteres.' });
          return;
      }

      if (passwordForm.newPassword !== passwordForm.confirmPassword) {
          setPasswordMessage({ type: 'error', text: 'Las contraseñas nuevas no coinciden.' });
          return;
      }

      const res = await changeUserPassword(user.id, passwordForm.dni, passwordForm.securityCode, passwordForm.newPassword);
      
      if (res.success) {
          setPasswordMessage({ type: 'success', text: res.message });
          setTimeout(() => {
              setIsPasswordModalOpen(false);
              setPasswordMessage(null);
              setPasswordForm({ dni: '', securityCode: '', newPassword: '', confirmPassword: '' });
          }, 2000);
      } else {
          setPasswordMessage({ type: 'error', text: res.message });
      }
  };

  return (
    <div className="h-screen bg-gray-50 flex overflow-hidden">
      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-20 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside 
        className={`
          fixed lg:static inset-y-0 left-0 z-30 w-64 bg-white border-r border-gray-200 transform transition-transform duration-200 ease-in-out
          ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className="h-16 flex items-center px-6 border-b border-gray-100">
          <Logo />
        </div>

        <div className="p-4">
          {/* User Profile Card in Sidebar */}
          <div className="relative group">
            <div className={`flex items-center gap-3 p-3 rounded-lg mb-6 border ${user.role === Role.ADMIN ? 'bg-gray-800 border-gray-700' : 'bg-primary-50 border-primary-100'}`}>
                <img src={user.avatar} alt="Avatar" className={`w-10 h-10 rounded-full border-2 object-cover ${user.role === Role.ADMIN ? 'border-green-400' : 'border-primary-200'}`} />
                <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold truncate ${user.role === Role.ADMIN ? 'text-white' : 'text-gray-900'}`} title={user.name}>{user.name}</p>
                    <p className={`text-xs font-medium truncate ${user.role === Role.ADMIN ? 'text-green-400' : 'text-primary-600'}`}>
                        {user.role === Role.DIRECTOR 
                        ? (user.gender === 'FEMALE' ? t('role.director_f') : t('role.director_m')) 
                        : user.role === Role.TEACHER ? t('role.teacher')
                        : user.role === Role.AUXILIARY ? t('role.auxiliary')
                        : user.role === Role.ADMIN ? t('role.admin')
                        : t('role.parent')}
                    </p>
                    {user.assignedLevel && (user.role === Role.TEACHER || user.role === Role.AUXILIARY) && (
                        <p className="text-[10px] uppercase font-bold text-gray-400 mt-0.5">
                            {'Nivel Primaria'}
                        </p>
                    )}
                </div>
            </div>
            {/* Settings Button */}
            <button 
                onClick={() => setIsProfileModalOpen(true)}
                className="absolute top-1/2 -translate-y-1/2 right-2 p-1.5 bg-white rounded-full shadow-sm text-gray-400 hover:text-primary-600 hover:bg-primary-50 border border-gray-200 transition-colors"
                title="Editar Perfil"
            >
                <Settings size={14}/>
            </button>
          </div>

          <nav className="space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.path.includes('?') 
                ? (location.pathname === '/' && (
                    location.search === item.path.substring(item.path.indexOf('?')) || 
                    (item.path.endsWith('tab=users') && (location.search === '' || location.search === '?tab=users')) ||
                    (item.path.endsWith('tab=dashboard') && (location.search === '' || location.search === '?tab=dashboard'))
                  ))
                : (location.pathname === item.path && (item.path !== '/' || location.search === ''));
              return (
                <button
                  key={item.label}
                  onClick={() => {
                    navigate(item.path);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`
                    w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                    ${isActive 
                      ? 'bg-primary-50 text-primary-700' 
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}
                  `}
                >
                  <div className="flex items-center gap-3">
                    <Icon size={18} />
                    {item.label}
                  </div>
                  {item.badge !== undefined && (
                    <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                        {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="absolute bottom-0 w-full p-4 border-t border-gray-100 flex flex-col gap-2">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut size={18} />
            {t('layout.cerrar_sesion')}
          </button>
          <div className="text-center text-[10px] font-semibold text-gray-400 tracking-widest uppercase mt-2">
            &copy; 2026 J.M.R.L
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <header className="lg:hidden h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4">
          <Logo />
          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </header>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-auto p-4 md:p-8">
          {children}
        </div>
      </main>

      {/* MODAL 1: MAIN PROFILE EDIT */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in duration-200">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                    <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <Settings size={20} className="text-gray-500"/> Editar Mi Perfil
                    </h3>
                    <button onClick={() => setIsProfileModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                </div>

                <form onSubmit={handleProfileSubmit} className="p-6 overflow-y-auto max-h-[80vh]">
                    {/* Avatar Section */}
                    <div className="flex flex-col items-center mb-6">
                        <div className="relative group cursor-pointer" onClick={triggerFileInput}>
                            <img 
                                src={profileForm.avatar} 
                                alt="Profile" 
                                className="w-24 h-24 rounded-full border-4 border-white shadow-lg object-cover bg-gray-200"
                            />
                            <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-40 rounded-full flex items-center justify-center transition-all">
                                <Upload className="text-white opacity-0 group-hover:opacity-100" size={24}/>
                            </div>
                        </div>
                        <input 
                            type="file" 
                            ref={fileInputRef} 
                            className="hidden" 
                            accept="image/*"
                            onChange={handleImageUpload}
                        />
                        <button type="button" onClick={triggerFileInput} className="text-xs text-primary-600 mt-2 font-medium hover:underline">
                            Cambiar Foto de Perfil
                        </button>
                    </div>

                    {/* TEACHER/AUXILIARY SPECIFIC: STATIC LEVEL DISPLAY */}
                    {(user.role === Role.TEACHER || user.role === Role.AUXILIARY) && (
                        <div className={`mb-6 p-4 rounded-lg border ${user.role === Role.TEACHER ? 'bg-blue-50 border-blue-200' : 'bg-orange-50 border-orange-200'}`}>
                            <label className={`block text-xs font-bold uppercase mb-2 flex items-center gap-2 ${user.role === Role.TEACHER ? 'text-blue-800' : 'text-orange-800'}`}>
                                <Briefcase size={14}/> Nivel Educativo Asignado
                            </label>
                            <div className="bg-white border border-gray-200 rounded-lg p-2.5 text-sm text-gray-800 font-medium">
                                {profileForm.assignedLevel === EducationLevel.PRIMARY ? 'Nivel Primaria' : 
                                 'No asignado'}
                            </div>
                            <p className="text-[10px] text-gray-400 mt-1 italic">Este campo es informativo y no puede ser modificado.</p>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 mb-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Primer Nombre</label>
                            <input 
                                required
                                value={profileForm.firstName || ''}
                                onChange={e => setProfileForm(p => ({...p, firstName: e.target.value}))}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Segundo Nombre</label>
                            <input 
                                value={profileForm.middleName || ''}
                                onChange={e => setProfileForm(p => ({...p, middleName: e.target.value}))}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Apellido Paterno</label>
                            <input 
                                required
                                value={profileForm.lastName || ''}
                                onChange={e => setProfileForm(p => ({...p, lastName: e.target.value}))}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Apellido Materno</label>
                            <input 
                                value={profileForm.secondSurname || ''}
                                onChange={e => setProfileForm(p => ({...p, secondSurname: e.target.value}))}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-6">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">DNI</label>
                            <input 
                                required
                                value={profileForm.dni || ''}
                                onChange={e => setProfileForm(p => ({...p, dni: e.target.value}))}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Teléfono</label>
                            <input 
                                value={profileForm.phone || ''}
                                onChange={e => setProfileForm(p => ({...p, phone: e.target.value}))}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                        </div>
                    </div>

                    {(user.role === Role.TEACHER || user.role === Role.AUXILIARY) && (
                        <>
                            <h4 className="text-sm font-bold text-gray-800 border-b border-gray-200 pb-2 mb-4 mt-2">Información Profesional (CV)</h4>
                            <div className="grid grid-cols-2 gap-4 mb-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Grado de Instrucción</label>
                                    <input 
                                        value={profileForm.cv?.degree || ''}
                                        onChange={e => setProfileForm(p => ({...p, cv: { ...p.cv, degree: e.target.value }}))}
                                        className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none"
                                        placeholder="Ej. Licenciado en Educación"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Especialidad</label>
                                    <input 
                                        value={profileForm.cv?.specialty || ''}
                                        onChange={e => setProfileForm(p => ({...p, cv: { ...p.cv, specialty: e.target.value }}))}
                                        className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none"
                                        placeholder="Ej. Educación Primaria"
                                    />
                                </div>
                            </div>
                            <div className="mb-6">
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Resumen Profesional</label>
                                <textarea 
                                    value={profileForm.cv?.summary || ''}
                                    onChange={e => setProfileForm(p => ({...p, cv: { ...p.cv, summary: e.target.value }}))}
                                    className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 outline-none h-20 resize-none"
                                    placeholder="Breve descripción de su experiencia y enfoque..."
                                />
                            </div>
                        </>
                    )}

                    <div className="flex gap-3 pt-2 border-t border-gray-100">
                        <button 
                            type="button"
                            onClick={() => setIsProfileModalOpen(false)}
                            className="px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-50"
                        >
                            Cancelar
                        </button>
                        <button 
                            type="submit"
                            disabled={isSavingProfile}
                            className="flex-1 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-bold hover:bg-primary-700 flex items-center justify-center gap-2"
                        >
                            <Save size={16}/> {isSavingProfile ? 'Guardando...' : 'Guardar Cambios'}
                        </button>
                    </div>

                    <div className="mt-6 pt-6 border-t border-gray-100 text-center">
                        <button 
                            type="button"
                            onClick={() => { setIsProfileModalOpen(false); setIsPasswordModalOpen(true); }}
                            className="text-red-600 hover:text-red-800 text-sm font-bold flex items-center justify-center gap-2 mx-auto px-4 py-2 hover:bg-red-50 rounded-lg transition-colors"
                        >
                            <Lock size={16}/> Cambiar Contraseña
                        </button>
                    </div>
                </form>
            </div>
        </div>
      )}

      {/* MODAL 2: PASSWORD CHANGE */}
      {isPasswordModalOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 z-[60] flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200">
                  <div className="bg-red-50 px-6 py-4 border-b border-red-100 flex justify-between items-center">
                      <h3 className="text-lg font-bold text-red-800 flex items-center gap-2">
                          <ShieldCheck size={20}/> Seguridad de Cuenta
                      </h3>
                      <button onClick={() => setIsPasswordModalOpen(false)} className="text-red-400 hover:text-red-600"><X size={20}/></button>
                  </div>
                  
                  <form onSubmit={handlePasswordSubmit} className="p-6">
                      <p className="text-sm text-gray-600 mb-4">
                          Para establecer una nueva contraseña, verifique su identidad ingresando su DNI y el código de registro institucional.
                      </p>

                      {passwordMessage && (
                          <div className={`p-3 rounded-lg text-sm font-medium mb-4 flex items-center gap-2 ${passwordMessage.type === 'error' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>
                             {passwordMessage.type === 'error' ? <X size={16}/> : <Check size={16}/>}
                             {passwordMessage.text}
                          </div>
                      )}

                      <div className="space-y-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Su DNI</label>
                              <div className="relative">
                                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                      <Users size={16} className="text-gray-400"/>
                                  </div>
                                  <input 
                                      required
                                      value={passwordForm.dni}
                                      onChange={e => setPasswordForm(p => ({...p, dni: e.target.value}))}
                                      className="w-full pl-10 border border-gray-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-red-500 font-mono"
                                      placeholder="Confirme su DNI"
                                  />
                              </div>
                          </div>

                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Código de Registro (Institucional)</label>
                              <div className="relative">
                                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                      <ShieldCheck size={16} className="text-gray-400"/>
                                  </div>
                                  <input 
                                      required
                                      value={passwordForm.securityCode}
                                      onChange={e => setPasswordForm(p => ({...p, securityCode: e.target.value}))}
                                      className="w-full pl-10 border border-gray-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-red-500"
                                      placeholder="Código proporcionado por Dirección"
                                  />
                              </div>
                          </div>

                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Nueva Contraseña</label>
                              <div className="relative">
                                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                      <Key size={16} className="text-gray-400"/>
                                  </div>
                                  <input 
                                      type="password"
                                      required
                                      minLength={6}
                                      value={passwordForm.newPassword}
                                      onChange={e => setPasswordForm(p => ({...p, newPassword: e.target.value}))}
                                      className="w-full pl-10 border border-gray-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-red-500"
                                      placeholder="Mínimo 6 caracteres"
                                  />
                              </div>
                          </div>

                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Confirmar Nueva Contraseña</label>
                              <div className="relative">
                                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                      <Key size={16} className="text-gray-400"/>
                                  </div>
                                  <input 
                                      type="password"
                                      required
                                      minLength={6}
                                      value={passwordForm.confirmPassword}
                                      onChange={e => setPasswordForm(p => ({...p, confirmPassword: e.target.value}))}
                                      className="w-full pl-10 border border-gray-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-red-500"
                                      placeholder="Repita la nueva contraseña"
                                  />
                              </div>
                          </div>
                      </div>

                      <div className="mt-6">
                          <button 
                              type="submit"
                              className="w-full bg-red-600 text-white py-2.5 rounded-lg font-bold hover:bg-red-700 shadow-md flex items-center justify-center gap-2"
                          >
                              Actualizar Contraseña
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}
    </div>
  );
};
