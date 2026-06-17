
import React, { useState } from 'react';
import { User, AttendanceStatus, EducationLevel } from '@/backend/types';
import { ChevronLeft, ChevronRight, User as UserIcon, Calendar as CalendarIcon, Clock, AlignLeft, GraduationCap, TrendingUp } from 'lucide-react';
import { useParentDashboard } from '@/frontend/hooks/useParentDashboard';
import { HelpTooltip } from '../components/HelpTooltip';

export const ParentDashboard: React.FC<{ user: User }> = ({ user }) => {
  const [expandedProfiles, setExpandedProfiles] = useState<Record<string, boolean>>({});

  const toggleProfile = (id: string) => {
    setExpandedProfiles(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const {
    children,
    childrenStats,
    selectedChildId, setSelectedChildId,
    year, month,
    prevMonth, nextMonth,
    getRecordForDate,
    selectedDate, setSelectedDate,
    selectedRecord,
    assignedStaff
  } = useParentDashboard(user);
  
  const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const getDaysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const getFirstDayOfMonth = (y: number, m: number) => new Date(y, m, 1).getDay(); // 0 = Sun

  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const getStatusColor = (status?: AttendanceStatus) => {
    switch (status) {
      case AttendanceStatus.PRESENT: return 'bg-blue-100 text-blue-700 border-blue-200';
      case AttendanceStatus.LATE: return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case AttendanceStatus.JUSTIFIED_LATE: return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case AttendanceStatus.ABSENT: return 'bg-red-100 text-red-700 border-red-200';
      case AttendanceStatus.JUSTIFIED_ABSENCE: return 'bg-orange-100 text-orange-700 border-orange-200';
      default: return 'bg-gray-50 text-gray-300';
    }
  };

  const getStatusDot = (status?: AttendanceStatus) => {
    switch (status) {
      case AttendanceStatus.PRESENT: return 'bg-blue-500';
      case AttendanceStatus.LATE: 
      case AttendanceStatus.JUSTIFIED_LATE: return 'bg-yellow-500';
      case AttendanceStatus.ABSENT: return 'bg-red-500';
      case AttendanceStatus.JUSTIFIED_ABSENCE: return 'bg-orange-500';
      default: return 'hidden';
    }
  };

  const getStatusText = (status: AttendanceStatus) => {
    switch(status) {
      case AttendanceStatus.PRESENT: return 'ASISTIÓ (100%)';
      case AttendanceStatus.LATE: return 'TARDANZA (60%)';
      case AttendanceStatus.JUSTIFIED_LATE: return 'TARDANZA JUSTIFICADA (TJ)';
      case AttendanceStatus.ABSENT: return 'FALTA';
      case AttendanceStatus.JUSTIFIED_ABSENCE: return 'FALTA JUSTIFICADA (FJ)';
      default: return status;
    }
  };

  const getLevelLabel = (level: EducationLevel) => {
    switch(level) {
      case EducationLevel.PRIMARY: return { text: 'Primaria', color: 'bg-blue-100 text-blue-700 border-blue-200' };
      default: return { text: 'General', color: 'bg-gray-100 text-gray-700 border-gray-200' };
    }
  };

  if (children.length === 0) return <div className="p-8 text-center text-red-500">No hay estudiantes asociados a esta cuenta.</div>;

  // Helper to parse date string safely
  const parseSelectedDate = () => {
      if (!selectedDate) return { d: 0, m: 0, y: 0 };
      const [y, m, d] = selectedDate.split('-').map(Number);
      return { d, m: m - 1, y }; // m is 0-indexed for display logic if needed
  };

  const displayDate = parseSelectedDate();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      
      {/* Header & Child Selector */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <h1 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
            Monitor de Asistencia Familiar
            <HelpTooltip text="Seleccione a su hijo/a en la lista para ver su récord de asistencia detallado."/>
        </h1>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {children.map(child => {
            const levelInfo = getLevelLabel(child.level);
            const stats = childrenStats[child.id] || { present: 0, late: 0, absent: 0, pct: 0 };
            const isSelected = selectedChildId === child.id;

            return (
              <button
                key={child.id}
                onClick={() => setSelectedChildId(child.id)}
                className={`
                  flex flex-col gap-3 p-4 rounded-xl border transition-all text-left relative overflow-hidden group
                  ${isSelected
                    ? 'bg-white border-primary-500 ring-2 ring-primary-500/20 shadow-md' 
                    : 'bg-white border-gray-200 hover:border-primary-300 hover:shadow-sm'}
                `}
              >
                {/* Child Info Header */}
                <div className="flex items-start gap-3 w-full">
                    <div className={`p-2.5 rounded-full shrink-0 ${isSelected ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-500'}`}>
                      {<UserIcon size={20} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`font-bold truncate ${isSelected ? 'text-gray-900' : 'text-gray-700'}`}>
                        {child.name}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded border ${levelInfo.color}`}>
                          {levelInfo.text}
                        </span>
                        <span className="text-xs text-gray-500 truncate">
                          {child.grade} "{child.section}"
                        </span>
                      </div>
                    </div>
                </div>

                {/* Separator */}
                <div className="w-full h-px bg-gray-100"></div>

                {/* Stats Summary Row */}
                <div className="flex items-center justify-between w-full">
                    <div className="flex gap-3 text-xs">
                        <div className="flex flex-col items-center">
                            <span className="font-bold text-blue-600">{stats.present}</span>
                            <span className="text-[10px] text-gray-400">Asist.</span>
                        </div>
                        <div className="flex flex-col items-center">
                            <span className="font-bold text-yellow-600">{stats.late}</span>
                            <span className="text-[10px] text-gray-400">Tard.</span>
                        </div>
                        <div className="flex flex-col items-center">
                            <span className="font-bold text-red-600">{stats.absent}</span>
                            <span className="text-[10px] text-gray-400">Faltas</span>
                        </div>
                    </div>
                    
                    {/* Efficiency Badge */}
                    <div className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold ${
                        stats.pct >= 90 ? 'bg-green-100 text-green-700' :
                        stats.pct >= 75 ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                    }`}>
                        <TrendingUp size={12}/>
                        {stats.pct}%
                    </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Calendar View */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <CalendarIcon size={20} className="text-gray-500"/> 
              {monthNames[month]} {year}
            </h2>
            <div className="flex gap-1">
              <button onClick={prevMonth} className="p-1 hover:bg-gray-100 rounded"><ChevronLeft size={20}/></button>
              <button onClick={nextMonth} className="p-1 hover:bg-gray-100 rounded"><ChevronRight size={20}/></button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-2">
            {['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'].map(d => (
              <div key={d} className="text-center text-xs font-semibold text-gray-400 uppercase py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstDay }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const record = getRecordForDate(day);
              const isSelected = selectedDate === dateStr;

              return (
                <button
                  key={day}
                  onClick={() => setSelectedDate(dateStr)}
                  className={`
                    aspect-square rounded-lg flex flex-col items-center justify-center relative border transition-all
                    ${isSelected ? 'ring-2 ring-primary-500 z-10' : 'hover:bg-gray-50'}
                    ${getStatusColor(record?.status)}
                  `}
                >
                  <span className="text-sm font-medium mb-1">{day}</span>
                  {record && (
                    <div className={`w-1.5 h-1.5 rounded-full ${getStatusDot(record.status)}`} />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap gap-4 text-xs text-gray-500 justify-center">
            <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-blue-500"/> Presente</div>
            <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-yellow-500"/> Tardanza</div>
            <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-red-500"/> Falta</div>
            <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-orange-500"/> Justificada</div>
          </div>
        </div>

        {/* Right Column containing Details and Staff Profiles */}
        <div className="flex flex-col gap-6">
          {/* Details Panel */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 h-fit">
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">Detalle del Día</h3>
          
          {selectedDate ? (
            <div>
              {/* FIX: Use manual parsed date to avoid timezone shift in display */}
              <div className="text-3xl font-bold text-gray-900 mb-1">
                 {displayDate.d} de {monthNames[displayDate.m]}
              </div>
              <div className="text-gray-500 mb-6 text-sm">
                {displayDate.y}
              </div>

              {selectedRecord ? (
                <div className="space-y-6">
                  {/* Status Box */}
                  <div className={`p-4 rounded-lg border-l-4 ${
                    selectedRecord.status === AttendanceStatus.PRESENT ? 'bg-blue-50 border-blue-500' :
                    (selectedRecord.status === AttendanceStatus.LATE || selectedRecord.status === AttendanceStatus.JUSTIFIED_LATE) ? 'bg-yellow-50 border-yellow-500' :
                    (selectedRecord.status === AttendanceStatus.JUSTIFIED_ABSENCE) ? 'bg-orange-50 border-orange-500' :
                    'bg-red-50 border-red-500'
                  }`}>
                    <div className="text-xs font-semibold uppercase opacity-75 mb-1">Estado</div>
                    <div className={`text-lg font-bold leading-tight ${
                       selectedRecord.status === AttendanceStatus.PRESENT ? 'text-blue-700' :
                       (selectedRecord.status === AttendanceStatus.LATE || selectedRecord.status === AttendanceStatus.JUSTIFIED_LATE) ? 'text-yellow-700' :
                       (selectedRecord.status === AttendanceStatus.JUSTIFIED_ABSENCE) ? 'text-orange-700' :
                       'text-red-700'
                    }`}>
                      {getStatusText(selectedRecord.status)}
                    </div>
                    {/* Timestamp */}
                    <div className="mt-2 flex items-center gap-1 text-sm font-medium opacity-80">
                      <Clock size={14} />
                      {selectedRecord.timestamp}
                    </div>
                  </div>

                  {/* Justification / Observation */}
                  {selectedRecord.observation && (
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                      <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase mb-2">
                        <AlignLeft size={14} /> Observación / Motivo
                      </div>
                      <p className="text-gray-800 text-sm italic">
                        "{selectedRecord.observation}"
                      </p>
                    </div>
                  )}

                  <div className="border-t border-gray-100 pt-4">
                    <h4 className="text-sm font-semibold text-gray-900 mb-3">Registrado por:</h4>
                    <div className="flex items-start gap-3">
                      <div className="bg-gray-100 p-2 rounded-full">
                        <UserIcon size={20} className="text-gray-600"/>
                      </div>
                      <div>
                        <div className="font-medium text-gray-900">{selectedRecord.markedByDetails?.name}</div>
                        {/* CHANGED: Show Role instead of DNI */}
                        <div className="text-sm text-gray-600 bg-gray-100 inline-block px-2 py-1 rounded-md mt-1 font-medium">
                           {selectedRecord.markedByDetails?.roleLabel || 'Personal Autorizado'}
                        </div>
                        {/* Removed DNI visualization for privacy */}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                 <div className="text-center py-8 text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                   No hay registro de asistencia para este día.
                 </div>
              )}
            </div>
          ) : (
            <div className="text-gray-400 text-center">Selecciona un día en el calendario.</div>
          )}
        </div>

        {/* Staff Profiles Panel */}
        {selectedChildId && (assignedStaff.teachers.length > 0 || assignedStaff.auxiliaries.length > 0) && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 h-fit mt-0">
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">Personal Asignado</h3>
            <div className="space-y-4">
              
              {/* Teachers */}
              {assignedStaff.teachers.map((teacher, idx) => (
                <div key={`teacher-${idx}`} className="bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                  <div className="flex items-center gap-3 mb-3">
                    <img 
                      src={teacher.avatar} 
                      alt="Docente" 
                      className="w-12 h-12 rounded-full border-2 border-white shadow-sm object-cover bg-gray-200"
                    />
                    <div>
                      <div className="font-bold text-gray-900 text-sm leading-tight">{teacher.name}</div>
                      <div className="text-xs font-semibold text-blue-600">Docente de Aula</div>
                      {teacher.phone && <div className="text-xs text-gray-500 mt-0.5">Contacto: {teacher.phone}</div>}
                    </div>
                  </div>
                  {teacher.cv && (teacher.cv.degree || teacher.cv.specialty || teacher.cv.summary) ? (
                    <div className="border-t border-blue-100/50 pt-2 mt-2">
                       <button 
                         onClick={() => toggleProfile(teacher.id)}
                         className="text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors"
                       >
                         {expandedProfiles[teacher.id] ? 'Ocultar Detalles' : 'Ver Detalles'}
                       </button>
                       {expandedProfiles[teacher.id] && (
                         <div className="text-xs text-gray-600 space-y-1.5 mt-2 break-words animate-fade-in">
                           {teacher.cv.degree && <div><span className="font-semibold">Grado:</span> {teacher.cv.degree}</div>}
                           {teacher.cv.specialty && <div><span className="font-semibold">Especialidad:</span> {teacher.cv.specialty}</div>}
                           {teacher.cv.summary && <div className="italic text-gray-500 mt-1 whitespace-pre-wrap">"{teacher.cv.summary}"</div>}
                         </div>
                       )}
                    </div>
                  ) : (
                    <div className="text-xs text-gray-400 italic border-t border-blue-100/50 pt-2 mt-2">Perfil en actualización</div>
                  )}
                </div>
              ))}

              {/* Auxiliaries */}
              {assignedStaff.auxiliaries.map((auxiliary, idx) => (
                <div key={`auxiliary-${idx}`} className="bg-orange-50/50 p-4 rounded-xl border border-orange-100">
                  <div className="flex items-center gap-3 mb-3">
                    <img 
                      src={auxiliary.avatar} 
                      alt="Auxiliar" 
                      className="w-12 h-12 rounded-full border-2 border-white shadow-sm object-cover bg-gray-200"
                    />
                    <div>
                      <div className="font-bold text-gray-900 text-sm leading-tight">{auxiliary.name}</div>
                      <div className="text-xs font-semibold text-orange-600">Auxiliar de Nivel</div>
                      {auxiliary.phone && <div className="text-xs text-gray-500 mt-0.5">Contacto: {auxiliary.phone}</div>}
                    </div>
                  </div>
                  {auxiliary.cv && (auxiliary.cv.degree || auxiliary.cv.specialty || auxiliary.cv.summary) ? (
                     <div className="border-t border-orange-100/50 pt-2 mt-2">
                       <button 
                         onClick={() => toggleProfile(auxiliary.id)}
                         className="text-xs font-medium text-orange-600 hover:text-orange-800 transition-colors"
                       >
                         {expandedProfiles[auxiliary.id] ? 'Ocultar Detalles' : 'Ver Detalles'}
                       </button>
                       {expandedProfiles[auxiliary.id] && (
                         <div className="text-xs text-gray-600 space-y-1.5 mt-2 break-words animate-fade-in">
                           {auxiliary.cv.degree && <div><span className="font-semibold">Grado:</span> {auxiliary.cv.degree}</div>}
                           {auxiliary.cv.specialty && <div><span className="font-semibold">Especialidad:</span> {auxiliary.cv.specialty}</div>}
                           {auxiliary.cv.summary && <div className="italic text-gray-500 mt-1 whitespace-pre-wrap">"{auxiliary.cv.summary}"</div>}
                         </div>
                       )}
                    </div>
                  ) : (
                    <div className="text-xs text-gray-400 italic border-t border-orange-100/50 pt-2 mt-2">Perfil en actualización</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
