import React from 'react';

export const Logo: React.FC<{ className?: string, responsiveText?: boolean }> = ({ className, responsiveText = false }) => (
  <div className={`flex items-center gap-2 ${className}`}>
    <div className="flex-shrink-0">
       <img 
          src="https://sruytehrfgrxxlzuyomh.supabase.co/storage/v1/object/public/Imagenes/logo.png" 
          alt="Fe y Alegría 52 Logo"
          className="w-10 h-10 object-contain drop-shadow-sm" 
        />
    </div>
    <div className={`flex flex-col leading-none ${responsiveText ? 'hidden sm:flex' : ''}`}>
      <span className="font-bold text-xl tracking-tight text-primary-700 uppercase">
        Fe y Alegría 52
      </span>
      <span className="text-xs font-medium text-gray-500 tracking-wider">
        Gestión de Asistencia
      </span>
    </div>
  </div>
);