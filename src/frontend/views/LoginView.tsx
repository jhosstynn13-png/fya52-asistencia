
import React, { useState } from 'react';
import { User, Role, EducationLevel } from '@/backend/types';
import { Logo } from '@/frontend/components/Logo';
import { ChevronLeft, UserPlus, LogIn, Info, HelpCircle, X, Phone, Mail, Shield, Code, Send, AlertTriangle, Briefcase, Lock, Key, Loader, Globe } from 'lucide-react';
import { useLogin } from '@/frontend/hooks/useLogin';
import { useLanguage } from '@/frontend/contexts/LanguageContext';

interface LoginViewProps {
  onLogin: (user: User) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin }) => {
  const { t, language, setLanguage } = useLanguage();
  const {
    viewState,
    setViewState,
    errorMsg,
    successMsg,
    loading,
    registrationAllowed,
    directorRegistrationAllowed,
    loginDni, setLoginDni,
    loginPassword, setLoginPassword,
    formData,
    updateFormData,
    handleLoginSubmit,
    handleRegisterSubmit,
    registerRole, setRegisterRole,
    adminEmail, setAdminEmail,
    adminCode, setAdminCode,
    adminStep, setAdminStep,
    handleAdminEmailSubmit,
    handleAdminCodeSubmit,
  } = useLogin(onLogin);

  const [showForgotPassword, setShowForgotPassword] = useState(false);

  if (viewState === 'ADMIN_LOGIN') {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gray-900 p-4 relative">
            <div className="bg-white p-8 rounded-2xl shadow-2xl w-full max-w-md animate-fade-in border-t-4 border-gray-800">
                <div className="flex justify-between items-center mb-6">
                    <button onClick={() => setViewState('LOGIN')} className="text-gray-500 hover:text-gray-900 flex items-center gap-1 transition-colors text-sm">
                        <ChevronLeft size={16} /> {t('login.regresar')}
                    </button>
                    <div className="flex items-center gap-2 text-gray-800 font-bold">
                        <Code size={20}/> {t('login.admin_title')}
                    </div>
                </div>

                {errorMsg && (
                    <div className="bg-red-50 text-red-700 p-4 rounded-lg text-sm font-medium animate-pulse border border-red-200 mb-4 flex items-start gap-3">
                        <AlertTriangle className="shrink-0 mt-0.5" size={18}/>
                        <span>{errorMsg}</span>
                    </div>
                )}
                {successMsg && <div className="bg-green-50 text-green-600 p-3 rounded text-sm font-medium border border-green-100 mb-4">{successMsg}</div>}

                {adminStep === 1 ? (
                    <form onSubmit={handleAdminEmailSubmit} className="space-y-4">
                        <div className="mb-6 text-center">
                            <div className="bg-blue-50 p-3 rounded-full w-fit mx-auto mb-3">
                                <Mail size={24} className="text-blue-600"/>
                            </div>
                            <p className="text-sm text-gray-500">
                                {t('login.admin_instruccion')}
                            </p>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('login.correo')}</label>
                            <input 
                                type="email"
                                required
                                value={adminEmail}
                                onChange={(e) => setAdminEmail(e.target.value)}
                                className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-gray-500 outline-none"
                                placeholder="usuario@feyalegria.edu.pe"
                                disabled={loading}
                            />
                        </div>
                        <button 
                            type="submit" 
                            disabled={loading}
                            className="w-full bg-gray-800 text-white py-3 rounded-lg font-bold hover:bg-gray-900 transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {loading ? <Loader className="animate-spin" size={16}/> : <Send size={16}/>} 
                            {loading ? t('login.enviando') : t('login.enviar_codigo')}
                        </button>
                    </form>
                ) : (
                    <form onSubmit={handleAdminCodeSubmit} className="space-y-6 animate-in fade-in slide-in-from-right duration-300">
                        <div className="bg-gray-100 p-3 rounded-lg text-sm text-gray-600 flex justify-between items-center">
                            <span>{adminEmail}</span>
                            <button type="button" onClick={() => setAdminStep(1)} className="text-xs text-blue-600 hover:underline">{t('login.cambiar')}</button>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('login.codigo_verificacion')}</label>
                            <input 
                                type="text"
                                required
                                maxLength={6}
                                value={adminCode}
                                onChange={(e) => setAdminCode(e.target.value)}
                                className="w-full border border-gray-300 rounded-lg p-3 text-sm font-mono tracking-widest text-center text-lg focus:ring-2 focus:ring-gray-500 outline-none"
                                placeholder="------"
                            />
                            <p className="text-[10px] text-gray-400 mt-2 text-center">
                                {t('login.codigo_revisar')}
                            </p>
                        </div>
                        <button type="submit" className="w-full bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 transition-colors flex items-center justify-center gap-2">
                            <Lock size={16}/> {t('login.verificar_acceso')}
                        </button>
                    </form>
                )}
            </div>
            <div className="mt-6 text-center text-xs font-semibold text-gray-500 tracking-widest uppercase">
                &copy; 2026 J.M.R.L
            </div>
        </div>
      );
  }

  if (viewState === 'REGISTER') {
    const isDirector = registerRole === Role.DIRECTOR;
    const isAuxiliary = registerRole === Role.AUXILIARY;
    const isTeacher = registerRole === Role.TEACHER;

    // Logic for locks: Auxiliaries use the same lock as Teachers
    const isAllowed = isDirector ? directorRegistrationAllowed : registrationAllowed;
    
    // Dynamic Colors
    let themeColor = 'blue';
    let borderColor = 'border-blue-300 focus:ring-blue-500';
    let btnColor = 'bg-primary-600 hover:bg-primary-700';
    let bgLight = 'bg-blue-50';
    let textDark = 'text-blue-800';

    if (isDirector) {
        themeColor = 'indigo';
        borderColor = 'border-indigo-300 focus:ring-indigo-500';
        btnColor = 'bg-indigo-600 hover:bg-indigo-700';
        bgLight = 'bg-indigo-50';
        textDark = 'text-indigo-800';
    } else if (isAuxiliary) {
        themeColor = 'orange';
        borderColor = 'border-orange-300 focus:ring-orange-500';
        btnColor = 'bg-orange-600 hover:bg-orange-700';
        bgLight = 'bg-orange-50';
        textDark = 'text-orange-800';
    }

    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-100 p-4 relative">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-lg animate-fade-in">
          <div className="flex justify-between items-center mb-6">
            <button onClick={() => setViewState('LOGIN')} className="text-gray-500 hover:text-gray-900 flex items-center gap-1 transition-colors">
              <ChevronLeft size={20} /> {t('login.volver')}
            </button>
            <h2 className="text-xl font-bold text-gray-900">{t('login.registro_cuenta')}</h2>
          </div>

          {/* Role Tabs - Now Grid of 3 */}
          <div className="grid grid-cols-3 gap-1 bg-gray-100 p-1 rounded-lg mb-6">
              <button 
                onClick={() => setRegisterRole(Role.TEACHER)}
                className={`py-2 rounded-md text-sm font-bold flex flex-col md:flex-row items-center justify-center gap-1 transition-all ${isTeacher ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                  <UserPlus size={16}/> <span>{t('login.docente')}</span>
              </button>
              <button 
                onClick={() => setRegisterRole(Role.AUXILIARY)}
                className={`py-2 rounded-md text-sm font-bold flex flex-col md:flex-row items-center justify-center gap-1 transition-all ${isAuxiliary ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                  <Briefcase size={16}/> <span>{t('login.auxiliar')}</span>
              </button>
              <button 
                onClick={() => setRegisterRole(Role.DIRECTOR)}
                className={`py-2 rounded-md text-sm font-bold flex flex-col md:flex-row items-center justify-center gap-1 transition-all ${isDirector ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                  <Shield size={16}/> <span>{t('login.director')}</span>
              </button>
          </div>

          {!isAllowed ? (
            <div className="text-center py-10">
              <div className={`bg-red-50 p-4 rounded-full inline-block mb-4`}><Lock className="text-red-500" size={32}/></div>
              <h3 className="text-lg font-bold text-gray-800">
                  {isDirector ? t('login.registro_directores_cerrado') : t('login.registro_personal_cerrado')}
              </h3>
              <p className="text-gray-500 mt-2">{t('login.registro_desactivado')}</p>
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              {errorMsg && (
                  <div className="bg-red-50 text-red-700 p-4 rounded-lg text-sm font-medium animate-pulse border border-red-200 flex items-start gap-3">
                      <AlertTriangle className="shrink-0 mt-0.5" size={18}/>
                      <span>{errorMsg}</span>
                  </div>
              )}
              {successMsg && <div className="bg-green-50 text-green-600 p-3 rounded text-sm font-medium border border-green-100">{successMsg}</div>}

              {/* SECURITY CODE FIELD */}
              <div className={`${bgLight} border ${isDirector ? 'border-indigo-100' : isAuxiliary ? 'border-orange-100' : 'border-blue-100'} p-4 rounded-lg mb-4`}>
                  <label className={`block text-xs font-bold ${textDark} uppercase mb-1 flex items-center gap-1`}>
                      <Key size={12}/> {isDirector ? t('login.codigo_registro_directivo') : t('login.codigo_registro_personal')}
                  </label>
                  <input 
                    required 
                    placeholder={t('login.solicite_codigo')}
                    className={`w-full border rounded p-2 text-sm outline-none ${borderColor}`} 
                    value={formData.providedCode} 
                    onChange={e => updateFormData('providedCode', e.target.value)} 
                  />
                  <p className={`text-[10px] ${isDirector ? 'text-indigo-600' : isAuxiliary ? 'text-orange-600' : 'text-blue-600'} mt-1`}>
                      {t('login.codigo_seguridad_unico')}
                  </p>
              </div>

              {/* TEACHER/AUXILIARY SPECIFIC: LEVEL SELECTOR */}
              {(isTeacher || isAuxiliary) && (
                  <div className={`bg-white border-l-4 ${isTeacher ? 'border-blue-400 bg-blue-50/50' : 'border-orange-400 bg-orange-50/50'} p-3 rounded shadow-sm mb-4`}>
                      <label className={`block text-xs font-bold ${isTeacher ? 'text-blue-800' : 'text-orange-800'} uppercase mb-1`}>
                          {t('login.nivel_educativo_asignado')}
                      </label>
                      <p className="text-xs text-gray-500 mb-2">{t('login.nivel_instruccion')}</p>
                      <select 
                          required
                          value={formData.assignedLevel}
                          onChange={e => updateFormData('assignedLevel', e.target.value)}
                          className={`w-full border ${isTeacher ? 'border-blue-300 focus:ring-blue-500' : 'border-orange-300 focus:ring-orange-500'} rounded p-2 text-sm outline-none focus:ring-2 bg-white`}
                      >
                          <option value={EducationLevel.PRIMARY}>{t('login.nivel_primaria')}</option>
                      </select>
                  </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('layout.primer_nombre')} *</label>
                  <input required className="w-full border rounded p-2 text-sm" value={formData.firstName} onChange={e => updateFormData('firstName', e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('layout.segundo_nombre')}</label>
                  <input className="w-full border rounded p-2 text-sm" value={formData.middleName} onChange={e => updateFormData('middleName', e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('layout.apellido_paterno')} *</label>
                  <input required className="w-full border rounded p-2 text-sm" value={formData.lastName} onChange={e => updateFormData('lastName', e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('layout.apellido_materno')}</label>
                  <input className="w-full border rounded p-2 text-sm" value={formData.secondSurname} onChange={e => updateFormData('secondSurname', e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('layout.dni')} *</label>
                  <input required pattern="\d{8}" minLength={8} maxLength={8} title="El DNI debe tener exactamente 8 dígitos" className="w-full border rounded p-2 text-sm" value={formData.dni} onChange={e => updateFormData('dni', e.target.value.replace(/\D/g, ''))} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('layout.telefono')} *</label>
                  <input required type="tel" maxLength={9} pattern="9\d{8}" title="El teléfono debe tener 9 dígitos y empezar con 9" className="w-full border rounded p-2 text-sm" value={formData.phone} onChange={e => updateFormData('phone', e.target.value.replace(/\D/g, ''))} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-gray-100 pt-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('login.password_label')} *</label>
                  <input 
                    type="password"
                    required 
                    minLength={6}
                    placeholder={t('layout.min_caracteres')}
                    className="w-full border rounded p-2 text-sm" 
                    value={formData.password} 
                    onChange={e => updateFormData('password', e.target.value)} 
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">{t('layout.confirmar_nueva')} *</label>
                  <input 
                    type="password"
                    required 
                    placeholder={t('layout.repita_contrasena')}
                    className="w-full border rounded p-2 text-sm" 
                    value={formData.confirmPassword} 
                    onChange={e => updateFormData('confirmPassword', e.target.value)} 
                  />
                </div>
              </div>

              <p className="text-xs text-gray-500 mt-2">{t('login.cuenta_activada')}</p>

              <button type="submit" className={`w-full ${btnColor} text-white py-3 rounded-xl font-bold shadow-lg mt-4 transition-transform active:scale-[0.98]`}>
                {t('login.enviar_solicitud')}
              </button>
            </form>
          )}
        </div>
        <div className="mt-6 text-center text-xs font-semibold text-gray-400 tracking-widest uppercase">
          &copy; 2026 J.M.R.L
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 p-4 relative">
      {/* DEVELOPER ACCESS BUTTON - FIXED TOP LEFT CAMOUFLAGED AND INVISIBLE ON HOVER */}
      <button 
        onClick={() => setViewState('ADMIN_LOGIN')}
        className="fixed top-0 left-0 m-4 text-xs font-medium opacity-0 z-50 flex items-center gap-1 cursor-default w-32 h-8"
        title=""
        aria-hidden="true"
        tabIndex={-1}
      >
        <Code size={14} /> {t('login.soy_admin')}
      </button>

      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md border border-gray-100 relative">
        <div className="flex justify-center mb-8">
          <Logo className="scale-110" />
        </div>
        
        <h2 className="text-2xl font-bold text-center text-gray-900 mb-1">{t('login.title')}</h2>
        <p className="text-center text-gray-400 text-sm mb-8">{t('login.subtitle')}</p>
        
        {errorMsg && (
            <div className="bg-red-50 text-red-700 p-4 rounded-lg text-sm font-medium animate-pulse border border-red-200 mb-6 flex items-start gap-3 shadow-sm">
                <AlertTriangle className="shrink-0 mt-0.5" size={18}/>
                <span className="leading-snug">{errorMsg}</span>
            </div>
        )}
        {successMsg && <div className="bg-green-50 border border-green-100 text-green-600 p-3 rounded mb-4 text-sm text-center font-medium">{successMsg}</div>}

        <form onSubmit={handleLoginSubmit} className="space-y-5">
            <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1 ml-1">{t('login.dni_label')}</label>
                <input 
                    type="text"
                    required
                    placeholder={t('login.dni_placeholder')}
                    value={loginDni}
                    onChange={(e) => setLoginDni(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
                />
            </div>
            <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1 ml-1">{t('login.password_label')}</label>
                <input 
                    type="password"
                    placeholder="••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
                />
                <div className="text-right mt-1">
                    <button 
                        type="button"
                        onClick={() => setShowForgotPassword(true)}
                        className="text-xs text-primary-600 hover:text-primary-700 font-medium hover:underline focus:outline-none"
                    >
                        {t('login.forgot_password')}
                    </button>
                </div>
            </div>

            <button 
                type="submit" 
                className="w-full bg-primary-600 text-white py-3 rounded-xl font-bold hover:bg-primary-700 shadow-lg flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
            >
                <LogIn size={18} /> {t('login.ingresar')}
            </button>
        </form>

        <div className="mt-8 pt-6 border-t border-gray-100">
          <button 
            onClick={() => setViewState('REGISTER')}
            className="w-full py-2 text-primary-600 font-bold bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <UserPlus size={18}/> {t('login.crear_cuenta')}
          </button>
        </div>


      </div>

      <div className="mt-6 text-center text-xs font-semibold text-gray-400 tracking-widest uppercase">
        &copy; 2026 J.M.R.L
      </div>

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in duration-200">
                <div className="bg-primary-600 p-4 flex justify-between items-center text-white">
                    <h3 className="font-bold flex items-center gap-2"><HelpCircle size={20}/> {t('login.recuperar_acceso')}</h3>
                    <button onClick={() => setShowForgotPassword(false)} className="hover:bg-primary-700 p-1 rounded"><X size={20}/></button>
                </div>
                <div className="p-6">
                    <p className="text-gray-600 text-sm mb-4">
                        {t('login.recuperar_instruccion')}
                    </p>
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-100 space-y-3">
                        <p className="text-xs font-bold text-gray-500 uppercase">{t('login.contacto_soporte')}</p>
                        <div className="flex items-center gap-3 text-sm text-gray-800">
                            <div className="bg-white p-2 rounded border border-gray-200"><Phone size={16} className="text-green-600"/></div>
                            <span>+51 987 654 321</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-gray-800">
                            <div className="bg-white p-2 rounded border border-gray-200"><Mail size={16} className="text-blue-600"/></div>
                            <span>soporte@feyalegria.edu.pe</span>
                        </div>
                    </div>
                    <button 
                        onClick={() => setShowForgotPassword(false)}
                        className="w-full mt-6 bg-gray-100 text-gray-700 font-bold py-2 rounded-lg hover:bg-gray-200"
                    >
                        {t('login.entendido')}
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};
