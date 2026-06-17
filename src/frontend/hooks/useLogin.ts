
import React, { useState, useEffect } from 'react';
import { User, Role, EducationLevel } from '@/backend/types';
import { registerUser, getSystemSettings, authenticateUser, validateAdminEmail, verifyAdminEmailCode, sendAdminEmailOTP } from '@/backend/services/dataService';
import emailjs from '@emailjs/browser';

export const useLogin = (onLogin: (user: User) => void) => {
  const [viewState, setViewState] = useState<'LOGIN' | 'REGISTER' | 'ADMIN_LOGIN'>('LOGIN');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Registration Locks
  const [registrationAllowed, setRegistrationAllowed] = useState(true);
  const [directorRegistrationAllowed, setDirectorRegistrationAllowed] = useState(false);

  // Login Credentials State
  const [loginDni, setLoginDni] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Admin Login Credentials
  const [adminEmail, setAdminEmail] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [adminStep, setAdminStep] = useState<1 | 2>(1); // 1 = Email, 2 = Code
  const [serverCode, setServerCode] = useState<string | null>(null);
  
  // Register Form State
  const [registerRole, setRegisterRole] = useState<Role>(Role.TEACHER); // Default to Teacher
  const [formData, setFormData] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    secondSurname: '',
    dni: '',
    phone: '',
    providedCode: '',
    password: '',
    confirmPassword: '',
    assignedLevel: '' as EducationLevel | '' // For Teachers and Auxiliaries
  });

  useEffect(() => {
    getSystemSettings().then(s => {
        setRegistrationAllowed(s.allowRegistration);
        setDirectorRegistrationAllowed(s.allowDirectorRegistration);
    }).catch(() => {
        // Silent catch for settings load, defaults apply
    });
  }, [viewState]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginDni || !loginPassword) {
      setErrorMsg("DNI y contraseña son obligatorios.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const result = await authenticateUser(loginDni, loginPassword);
      if (result.success && result.user) {
        onLogin(result.user);
      } else {
        setErrorMsg(result.message || "Error al iniciar sesión.");
      }
    } catch (error) {
      setErrorMsg("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  const handleAdminEmailSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoading(true);
      setErrorMsg(null);
      
      try {
          const result = await validateAdminEmail(adminEmail);
          if (result.isValid) {
              const code = Math.floor(100000 + Math.random() * 900000).toString();
              setServerCode(code);
              
              // EmailJS integration
              try {
                  const sent = await sendAdminEmailOTP(adminEmail, code);
                  
                  if (sent) {
                      setSuccessMsg("Código enviado a su correo.");
                  } else {
                      console.warn("EmailJS no está configurado o falló. El código de acceso es:", code);
                      setSuccessMsg("EmailJS no configurado. El código se ha enviado a la consola del navegador.");
                  }
              } catch (emailError) {
                  console.error("EmailJS Error:", emailError);
                  console.warn("Fallo al enviar email. El código de acceso es:", code);
                  setSuccessMsg("Error al enviar el correo. El código se ha enviado a la consola del navegador.");
              }
              
              setAdminStep(2);
          } else {
              setErrorMsg(result.message || "Correo no autorizado.");
          }
      } catch (error) {
          console.error("Admin Login Error:", error);
          setErrorMsg(`Error al validar correo o enviar código: ${error instanceof Error ? error.message : 'Error desconocido'}`);
      } finally {
          setLoading(false);
      }
  };

  const handleAdminCodeSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoading(true);
      setErrorMsg(null);
      setSuccessMsg(null);
      
      try {
          const result = await verifyAdminEmailCode(adminEmail, adminCode, serverCode || '');
          if (result.success && result.user) {
              onLogin(result.user);
          } else {
              setErrorMsg(result.message || "Código inválido.");
          }
      } catch (error) {
          setErrorMsg("Error al verificar código.");
      } finally {
          setLoading(false);
      }
  };

  const updateFormData = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const result = await registerUser(formData, registerRole);
      if (result.success) {
        setSuccessMsg(result.message);
        setTimeout(() => setViewState('LOGIN'), 3000);
      } else {
        setErrorMsg(result.message);
      }
    } catch (error) {
      setErrorMsg("Error al procesar el registro.");
    } finally {
      setLoading(false);
    }
  };

  return {
    viewState,
    setViewState,
    errorMsg,
    successMsg,
    loading, // Export loading state
    registrationAllowed,
    directorRegistrationAllowed,
    loginDni, setLoginDni,
    loginPassword, setLoginPassword,
    formData,
    updateFormData,
    handleLoginSubmit,
    handleRegisterSubmit,
    registerRole, setRegisterRole,
    // Admin Props
    adminEmail, setAdminEmail,
    adminCode, setAdminCode,
    adminStep, setAdminStep,
    handleAdminEmailSubmit,
    handleAdminCodeSubmit
  };
};
