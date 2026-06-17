
import React from 'react';
import * as XLSX from 'xlsx-js-style';
import { User, ClassroomStat, EducationLevel, ClassroomRequest, Role, AttendanceStatus, RequestType } from '@/backend/types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell 
} from 'recharts';
import { TrendingUp, Users, Trophy, Medal, Inbox, BookOpen, User as UserIcon, Check, X, Search, ChevronDown, ChevronUp, Lock, Unlock, Edit2, ShieldAlert, GraduationCap, Baby, Book, Clock, Calendar, UserPlus, Save, Key, Eye, Phone, CreditCard, Briefcase } from 'lucide-react';
import { useDirectorDashboard } from '@/frontend/hooks/useDirectorDashboard';
import { useLanguage } from '@/frontend/contexts/LanguageContext';
import { HelpTooltip } from '../components/HelpTooltip';

const COLORS = ['#3b82f6', '#ef4444', '#f59e0b'];

export const DirectorDashboard: React.FC<{ user: User }> = ({ user }) => {
  const { t } = useLanguage();
  const {
    activeTab, setActiveTab,
    statsPeriod, setStatsPeriod,
    stats, classroomStats, pendingRequests, pendingUsers, settings, activeTeachers, activeAuxiliaries,
    isEditingCode, setIsEditingCode, newCode, setNewCode,
    isEditingDirectorCode, setIsEditingDirectorCode, newDirectorCode, setNewDirectorCode,
    handleToggleDirectorLock, handleUpdateDirectorCode,
    loading, expandedRequestId, toggleExpandedRequest,
    handleApproveRequest, handleRejectRequest,
    handleToggleLock, handleUpdateCode, handleApproveUser, handleRejectUser,
    getTop3, totalPresent, totalAbsent, totalLate,
    approvedClassrooms, selectedClassroom, setSelectedClassroom, selectedTeacher,
    globalSearchTerm, setGlobalSearchTerm, studentSearchResults, classroomStudentsWithStats,
    selectedMonth, setSelectedMonth, selectedYear, setSelectedYear, handleExportAnnualReport,
    studentHistoryOpen, setStudentHistoryOpen, selectedStudentForHistory, studentHistoryRecords, handleViewStudentHistory,
    teacherSearchTerm, setTeacherSearchTerm, teacherCourseFilter, setTeacherCourseFilter,
    isCreateTeacherModalOpen, setIsCreateTeacherModalOpen, newTeacherForm, setNewTeacherForm, handleCreateTeacher,
    isPasswordModalOpen, setIsPasswordModalOpen, selectedTeacherForPassword, newPasswordInput, setNewPasswordInput, handleOpenPasswordModal, handleSaveNewPassword,
    studentDetailsOpen, setStudentDetailsOpen, selectedStudentForDetails, handleViewStudentDetails,
    isCreateClassroomModalOpen, setIsCreateClassroomModalOpen, newClassroomForm, setNewClassroomForm, handleCreateClassroom
  } = useDirectorDashboard(user);

  const pieData = [
    { name: t('director.presentes'), value: totalPresent },
    { name: t('director.ausentes'), value: totalAbsent },
    { name: t('director.tardanzas'), value: totalLate },
  ];

  const totalPendingNotifications = pendingRequests.length + pendingUsers.length;

  // Helper to categorize classrooms
  const classroomsByLevel = {
      [EducationLevel.PRIMARY]: approvedClassrooms.filter(c => c.level === EducationLevel.PRIMARY),
  };

  const getLevelIcon = (level: EducationLevel) => {
      switch(level) {
          case EducationLevel.PRIMARY: return <Book size={24}/>;
          default: return <Book size={24}/>;
      }
  };

  const getLevelColor = (level: EducationLevel) => {
      switch(level) {
          case EducationLevel.PRIMARY: return 'text-blue-600 bg-blue-50 border-blue-200';
          default: return 'text-gray-600 bg-gray-50 border-gray-200';
      }
  };

  const getLevelBadge = (level: EducationLevel) => {
      switch(level) {
          case EducationLevel.PRIMARY: return <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border border-blue-200">{t('director.primaria')}</span>;
          default: return null;
      }
  }

  const getLevelTitle = (level: EducationLevel) => {
      switch(level) {
          case EducationLevel.PRIMARY: return t('director.nivel_primaria');
          default: return '';
      }
  };

  const getLevelName = (lvl: string) => {
      switch(lvl?.toUpperCase()) {
          case 'PRIMARY': return t('director.primaria');
          default: return lvl;
      }
  };

  const renderRankingCard = (title: string, data: ClassroomStat[], iconColor: string, barColorClass: string) => (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 flex-1">
      <div className="flex items-center gap-3 mb-6">
        <div className={`p-2 rounded-lg ${iconColor} bg-opacity-10`}>
          <Trophy className={iconColor} size={24} />
        </div>
        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
      </div>
      <div className="space-y-4">
        {data.length > 0 ? data.map((item, index) => (
          <div key={item.id} className="relative flex items-center gap-4 p-3 rounded-lg hover:bg-gray-50 transition-colors border border-gray-100">
            <div className={`flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-full font-bold shadow-sm 
                ${index === 0 ? 'bg-yellow-100 text-yellow-800 border border-yellow-200' : 
                  index === 1 ? 'bg-gray-100 text-gray-700 border border-gray-200' : 
                  'bg-orange-100 text-orange-800 border border-orange-200'}`}>
              {index + 1}
            </div>
            <div className="flex-1">
              <div className="flex justify-between items-end mb-1">
                <span className="font-bold text-gray-800 text-sm">{item.grade} "{item.section}"</span>
                <span className={`font-bold text-sm ${item.efficiency >= 90 ? 'text-green-700' : 'text-blue-700'}`}>
                  {item.efficiency.toFixed(1)}%
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className={`h-2 rounded-full ${index === 0 ? 'bg-yellow-500' : index === 1 ? 'bg-gray-500' : 'bg-orange-500'}`} style={{ width: `${item.efficiency}%` }}></div>
              </div>
            </div>
          </div>
        )) : (
          <div className="text-center py-6 text-gray-400 text-sm">{t('director.no_datos')}</div>
        )}
      </div>
    </div>
  );

  if (loading) return (
    <div className="min-h-full flex flex-col items-center justify-center p-10 text-gray-500 animate-pulse">
        <div className="w-12 h-12 border-4 border-gray-200 border-t-primary-600 rounded-full animate-spin mb-4"></div>
        {t('director.cargando')}
    </div>
  );

  const getTabHeader = () => {
    switch (activeTab) {
      case 'requests':
        return {
          title: t('director.solicitudes'),
          desc: "Gestión de solicitudes de registro de cuentas e incorporación de aulas en la institución."
        };
      case 'academic':
        return {
          title: t('director.gestion_academica'),
          desc: "Supervisión de aulas activas, estudiantes matriculados y exportación de reportes asistenciales."
        };
      case 'teachers':
        return {
          title: t('director.personal'),
          desc: "Registro, control de acceso, códigos de registro y gestión de credenciales de docentes/auxiliares."
        };
      default:
        return {
          title: `${user.gender === 'FEMALE' ? t('director.bienvenida') : t('director.bienvenido')} ${user.name}`,
          desc: t('director.resumen')
        };
    }
  };

  const headerInfo = getTabHeader();

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            {headerInfo.title}
            <HelpTooltip text="Panel de resumen estadístico para la toma de decisiones gerenciales e institucionales."/>
          </h1>
          <p className="text-gray-600">{headerInfo.desc}</p>
        </div>
      </div>

      {/* --- DASHBOARD TAB --- */}
      {activeTab === 'dashboard' && (
        <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-gray-600">Aulas Activas</h3>
                    <span className="p-2 bg-indigo-100 text-indigo-700 rounded-lg"><BookOpen size={20}/></span>
                </div>
                <p className="text-3xl font-bold text-gray-900 mt-2">{approvedClassrooms.length}</p>
                </div>
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-gray-600">{t('director.asistencia_total')}</h3>
                    <span className="p-2 bg-green-100 text-green-700 rounded-lg"><TrendingUp size={20}/></span>
                </div>
                <p className="text-3xl font-bold text-gray-900 mt-2">
                    {((totalPresent / (totalPresent + totalAbsent + totalLate || 1)) * 100).toFixed(1)}%
                </p>
                </div>
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-gray-600">{t('director.ausentismo')}</h3>
                    <span className="p-2 bg-red-100 text-red-700 rounded-lg"><Users size={20}/></span>
                </div>
                <p className="text-3xl font-bold text-gray-900 mt-2">
                    {((totalAbsent / (totalPresent + totalAbsent + totalLate || 1)) * 100).toFixed(1)}%
                </p>
                </div>
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-gray-600">{t('director.tardanzas')}</h3>
                    <span className="p-2 bg-yellow-100 text-yellow-700 rounded-lg"><TrendingUp size={20}/></span>
                </div>
                <p className="text-3xl font-bold text-gray-900 mt-2">
                    {((totalLate / (totalPresent + totalAbsent + totalLate || 1)) * 100).toFixed(1)}%
                </p>
                </div>
            </div>

            <div>
                <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Medal className="text-primary-600"/> {t('director.ranking')}
                </h2>
                <div className="grid grid-cols-1 gap-6">
                {renderRankingCard("Primaria", getTop3(EducationLevel.PRIMARY), "text-blue-600", "bg-blue-600")}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-semibold text-gray-900">
                            {statsPeriod === 'daily' ? 'Tendencia Diaria' : 
                             statsPeriod === 'weekly' ? 'Tendencia Semanal' : 
                             statsPeriod === 'monthly' ? 'Tendencia Mensual' : 
                             'Tendencia Anual'}
                        </h3>
                        <div className="flex items-center gap-2">
                            <select 
                                className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 text-sm font-medium outline-none text-gray-700"
                                value={statsPeriod}
                                onChange={(e) => setStatsPeriod(e.target.value as any)}
                            >
                                <option value="daily">Diaria</option>
                                <option value="weekly">Semanal</option>
                                <option value="monthly">Mensual</option>
                                <option value="yearly">Anual</option>
                            </select>
                        </div>
                    </div>
                    <div className="h-72 w-full"> 
                        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                            <BarChart data={stats}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="name" stroke="#4b5563"/>
                                <YAxis stroke="#4b5563"/>
                                <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                <Legend />
                                <Bar dataKey="present" name={t('director.presentes')} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="late" name={t('director.tardanzas')} fill="#f59e0b" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="absent" name={t('director.ausentes')} fill="#ef4444" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4 w-full text-left">{t('director.distribucion')}</h3>
                    <div className="h-64 w-full">
                        {totalPresent + totalAbsent + totalLate > 0 ? (
                            <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                                <PieChart>
                                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                                    {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip />
                                    <Legend verticalAlign="bottom" height={36}/>
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                                {t('director.no_datos')}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
      )}

      {/* --- REQUESTS TAB (UPDATED COMPACT) --- */}
      {activeTab === 'requests' && (
          <div className="space-y-6 animate-fade-in">
              {/* PENDING CLASSROOM REQUESTS */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="bg-primary-50 px-4 py-3 border-b border-primary-100 flex justify-between items-center">
                      <h3 className="font-bold text-primary-900 flex items-center gap-2 text-sm">
                          <Inbox size={18}/> {t('director.solicitudes_aulas')} ({pendingRequests.length})
                      </h3>
                  </div>
                  <div className="p-3">
                      {pendingRequests.length === 0 ? (
                          <div className="text-center text-gray-400 py-4 text-xs">{t('director.no_solicitudes')}</div>
                      ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                              {pendingRequests.map(req => (
                                  <div key={req.id} className="p-3 border border-gray-200 rounded-lg bg-white shadow-sm hover:shadow-md transition-all flex flex-col">
                                      {/* Compact Header */}
                                      <div className="flex justify-between items-center mb-2">
                                          <div className="flex items-center gap-2">
                                              <span className="font-bold text-gray-900 text-sm">{req.grade} "{req.section}"</span>
                                              {getLevelBadge(req.level)}
                                              {req.type === RequestType.ADD_STUDENTS && (
                                                  <span className="bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded text-[10px] font-black uppercase border border-orange-200">
                                                      + {t('director.alumnos')}
                                                  </span>
                                              )}
                                          </div>
                                          <div className="text-[10px] text-gray-400 font-medium flex items-center gap-1">
                                              <Calendar size={10}/> {new Date(req.createdAt).toLocaleDateString()}
                                          </div>
                                      </div>

                                      {/* Compact Info Row */}
                                      <div className="flex items-center justify-between text-xs text-gray-600 mb-2 bg-gray-50 p-1.5 rounded border border-gray-100">
                                          <span className="font-medium truncate max-w-[45%]" title={req.course || t('teacher.aula_general')}>{req.course || t('teacher.aula_general')}</span>
                                          <div className="flex items-center gap-1">
                                              <UserIcon size={12} className="text-gray-400"/>
                                              <span className="truncate max-w-[90px] font-semibold" title={req.teacherName}>{req.teacherName}</span>
                                          </div>
                                      </div>

                                      {/* Students Toggle */}
                                      <div className="flex-1 mb-2">
                                          <button 
                                              className="text-[11px] font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1 focus:outline-none"
                                              onClick={() => toggleExpandedRequest(req.id)}
                                          >
                                              {expandedRequestId === req.id ? <ChevronUp size={12}/> : <ChevronDown size={12}/>}
                                              {expandedRequestId === req.id ? t('director.ocultar_alumnos') : `${t('director.ver')} ${req.students.length} ${t('director.alumnos')}`}
                                          </button>
                                          
                                          {expandedRequestId === req.id && (
                                              <div className="mt-1 bg-gray-50 border border-gray-200 rounded p-1.5 text-[10px] max-h-24 overflow-y-auto">
                                                  <ol className="list-decimal list-inside space-y-0.5 text-gray-600">
                                                      {req.students.map((s, idx) => (
                                                          <li key={idx} className="truncate">
                                                              {s.name} {s.dni && <span className="text-[9px] text-gray-400 font-normal">(DNI: {s.dni})</span>}
                                                          </li>
                                                      ))}
                                                  </ol>
                                              </div>
                                          )}
                                      </div>

                                      {/* Compact Actions Footer */}
                                      <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 mt-auto">
                                          <button 
                                              onClick={() => handleRejectRequest(req.id)}
                                              className="px-3 py-1 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded border border-red-200 transition-colors"
                                          >
                                              {t('director.rechazar')}
                                          </button>
                                          <button 
                                              onClick={() => handleApproveRequest(req.id)}
                                              className="px-3 py-1 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 rounded shadow-sm transition-colors flex items-center gap-1"
                                          >
                                              <Check size={12}/> {t('director.aprobar')}
                                          </button>
                                      </div>
                                  </div>
                              ))}
                          </div>
                      )}
                  </div>
              </div>

              {/* PENDING USER APPROVALS (UPDATED COMPACT) */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="bg-orange-50 px-4 py-3 border-b border-orange-100 flex justify-between items-center">
                      <h3 className="font-bold text-orange-900 flex items-center gap-2 text-sm">
                          <UserIcon size={18}/> {t('director.solicitudes_acceso')} ({pendingUsers.length})
                      </h3>
                  </div>
                  <div className="p-3">
                      {pendingUsers.length === 0 ? (
                          <div className="text-center text-gray-400 py-4 text-xs">{t('director.no_usuarios')}</div>
                      ) : (
                          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-2">
                              {pendingUsers.map(u => (
                                  <div key={u.id} className="p-2 border border-gray-200 rounded-lg bg-white hover:shadow-md transition-all flex items-center gap-2">
                                      <img src={u.avatar} alt="avatar" className="w-8 h-8 rounded-full bg-gray-100 object-cover border border-gray-200 flex-shrink-0"/>
                                      <div className="flex-1 min-w-0">
                                          <p className="font-bold text-gray-900 text-xs truncate" title={u.name}>{u.name}</p>
                                          <div className="flex items-center gap-1 text-[10px] text-gray-500">
                                              <span className="font-mono">{u.dni}</span>
                                              <span>•</span>
                                              <span className="font-bold uppercase text-orange-600 truncate max-w-[70px]">
                                                  {u.role === Role.AUXILIARY ? `Aux (${u.assignedLevel})` : u.role}
                                              </span>
                                          </div>
                                      </div>
                                      <div className="flex gap-1 flex-shrink-0">
                                          <button onClick={() => handleRejectUser(u.id)} className="p-1 text-red-600 hover:bg-red-50 rounded border border-transparent hover:border-red-100 transition-colors" title={t('director.rechazar')}><X size={12}/></button>
                                          <button onClick={() => handleApproveUser(u.id)} className="p-1 text-green-600 hover:bg-green-50 rounded border border-transparent hover:border-green-100 transition-colors" title={t('director.aprobar')}><Check size={12}/></button>
                                      </div>
                                  </div>
                              ))}
                          </div>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* --- ACADEMIC MANAGEMENT TAB --- */}
      {activeTab === 'academic' && (
           <div className="space-y-8 animate-fade-in">
              {/* HEADER ACTIONS & GLOBAL SEARCH */}
              <div className="flex flex-col xl:flex-row gap-4">
                  <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-1 gap-4 items-center relative">
                      <Search className="text-gray-400" size={20}/>
                      <input 
                          type="text"
                          placeholder={t('director.buscar_estudiante')}
                          className="flex-1 outline-none text-gray-700 font-medium"
                          value={globalSearchTerm}
                          onChange={(e) => setGlobalSearchTerm(e.target.value)}
                      />
                  </div>
                  
                  <div className="bg-white p-2 rounded-xl shadow-sm border border-gray-200 flex items-center gap-2 overflow-x-auto min-w-max">
                      <select
                          className="bg-gray-50 border border-gray-200 rounded px-3 py-2 text-sm font-medium outline-none text-gray-700"
                          value={selectedMonth}
                          onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
                      >
                          {["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"].map((m, i) => (
                              <option key={i} value={i}>{m}</option>
                          ))}
                      </select>
                      <input
                          type="number"
                          className="w-20 bg-gray-50 border border-gray-200 rounded px-3 py-2 text-sm font-medium outline-none text-gray-700"
                          value={selectedYear}
                          onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                      />
                      <button
                          onClick={handleExportAnnualReport}
                          className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-colors flex items-center gap-2"
                      >
                          <Calendar size={16}/> Reporte Anual
                      </button>
                  </div>
                  
                  <button 
                      onClick={() => setIsCreateClassroomModalOpen(true)}
                      className="bg-primary-600 text-white px-6 py-4 rounded-xl shadow-sm font-bold flex items-center justify-center gap-2 hover:bg-primary-700 transition-colors"
                  >
                      <BookOpen size={20}/> <span>{t('director.crear_aula')}</span>
                  </button>
              </div>

              {/* SEARCH RESULTS */}
              {studentSearchResults.length > 0 && (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mb-6">
                      <div className="bg-gray-50 px-4 py-2 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase">
                          {t('director.resultados')}
                      </div>
                      {studentSearchResults.map((res, idx) => (
                          <div key={idx} className="p-4 border-b border-gray-100 last:border-0 hover:bg-gray-50 flex justify-between items-center">
                              <div>
                                  <p className="font-bold text-gray-900">{res.name} {res.dni && <span className="text-xs font-normal text-gray-400 ml-2">DNI: {res.dni}</span>}</p>
                                  <p className="text-xs text-gray-500">
                                      {res.classroom.grade} "{res.classroom.section}" ({getLevelName(res.classroom.level)}) • {res.classroom.course}
                                  </p>
                              </div>
                              <div className="text-right">
                                  <div className="text-lg font-bold text-primary-600">{res.attendance.pct}%</div>
                                  <p className="text-xs text-gray-400">{t('director.asistencia')}</p>
                                  <button 
                                      onClick={() => handleViewStudentHistory(res)}
                                      className="text-xs text-blue-600 hover:underline mt-1"
                                  >
                                      {t('director.ver_historial')}
                                  </button>
                              </div>
                          </div>
                      ))}
                  </div>
              )}

              {/* SECTIONS BY LEVEL */}
              {([EducationLevel.PRIMARY] as EducationLevel[]).map(level => {
                  const levelClassrooms = classroomsByLevel[level];
                  if (levelClassrooms.length === 0) return null;

                  return (
                      <div key={level} className="space-y-4">
                          <div className={`flex items-center gap-3 pb-2 border-b-2 border-blue-200 text-blue-700`}>
                              {getLevelIcon(level)}
                              <h3 className="text-xl font-bold">{getLevelTitle(level)}</h3>
                              <span className="bg-white px-2 py-0.5 rounded-full text-xs border border-current font-bold opacity-80">{levelClassrooms.length} {t('director.aulas')}</span>
                          </div>
                          
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                              {levelClassrooms.map(classroom => {
                                  // Find the stats for this classroom
                                  const stat = classroomStats.find(c => c.level === classroom.level && c.grade === classroom.grade && c.section === classroom.section);
                                  const efficiency = stat ? stat.efficiency : 0;
                                  
                                  return (
                                    <div key={classroom.id} className={`bg-white rounded-xl shadow-sm border p-5 hover:shadow-md transition-shadow relative overflow-hidden group ${getLevelColor(level)}`}>
                                        <div className="flex justify-between items-start mb-3">
                                            <div>
                                                <h4 className="text-lg font-bold text-gray-900">{classroom.grade} "{classroom.section}"</h4>
                                                <p className="text-sm font-medium text-gray-600">{classroom.course || t('teacher.aula_general')}</p>
                                            </div>
                                            <div className="flex flex-col items-end">
                                                <span className={`text-lg font-black ${efficiency >= 90 ? 'text-green-600' : efficiency >= 75 ? 'text-yellow-600' : 'text-red-600'}`}>
                                                    {efficiency.toFixed(0)}%
                                                </span>
                                                <span className="text-[10px] text-gray-400 uppercase font-bold">{t('director.asistencia_uppercase')}</span>
                                            </div>
                                        </div>

                                        {/* Efficiency Bar */}
                                        <div className="w-full bg-gray-100 rounded-full h-1.5 mb-4 overflow-hidden">
                                            <div 
                                                className={`h-1.5 rounded-full ${efficiency >= 90 ? 'bg-green-500' : efficiency >= 75 ? 'bg-yellow-500' : 'bg-red-500'}`} 
                                                style={{ width: `${efficiency}%` }}
                                            ></div>
                                        </div>
                                        
                                        <div className="space-y-2 mb-4">
                                            <div className="flex items-center gap-2 text-sm text-gray-600">
                                                <UserIcon size={14}/> <span>{classroom.teacherName}</span>
                                            </div>
                                            <div className="flex items-center gap-2 text-sm text-gray-600">
                                                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                                <span>{classroom.students.length} {t('auxiliary.estudiante')}s</span>
                                            </div>
                                        </div>

                                        <button 
                                            onClick={() => setSelectedClassroom(classroom)}
                                            className="w-full py-2 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-700 hover:bg-gray-50 hover:text-primary-600 transition-colors shadow-sm"
                                        >
                                            {t('layout.tomar_asistencia')}
                                        </button>
                                    </div>
                                  );
                              })}
                          </div>
                      </div>
                  );
              })}

              {approvedClassrooms.length === 0 && (
                  <div className="text-center py-12 text-gray-400 bg-white rounded-xl border border-dashed border-gray-200">
                      <BookOpen size={48} className="mx-auto mb-4 opacity-20"/>
                      <p>{t('director.no_aulas')}</p>
                  </div>
              )}
           </div>
      )}

      {/* --- TEACHERS & SETTINGS TAB --- */}
      {activeTab === 'teachers' && (
          <div className="space-y-6 animate-fade-in">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* TEACHER ACCESS CONTROL */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                      <div className="flex justify-between items-start mb-4">
                          <h3 className="font-bold text-gray-900 flex items-center gap-2">
                              <Lock size={20} className="text-gray-500"/> {t('director.control_acceso_docente')}
                          </h3>
                          <div className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${settings.allowRegistration ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                              {settings.allowRegistration ? <Unlock size={12}/> : <Lock size={12}/>}
                              {settings.allowRegistration ? t('director.registro_abierto') : t('director.registro_cerrado')}
                          </div>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 mb-6 flex justify-between items-center">
                          <span className="text-xs font-bold text-gray-500 uppercase">{t('director.codigo_registro')}</span>
                          {isEditingCode ? (
                              <div className="flex gap-2">
                                  <input className="w-24 border rounded px-2 py-1 text-sm" value={newCode} onChange={(e) => setNewCode(e.target.value)}/>
                                  <button onClick={handleUpdateCode} className="bg-green-600 text-white px-2 py-1 rounded text-xs font-bold">{t('director.guardar')}</button>
                              </div>
                          ) : (
                              <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-lg text-gray-800">{settings.registrationCode}</span>
                                  <button onClick={() => setIsEditingCode(true)} className="text-blue-600"><Edit2 size={14}/></button>
                              </div>
                          )}
                      </div>
                      <button onClick={handleToggleLock} className={`w-full py-2 rounded-lg font-bold text-sm ${settings.allowRegistration ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
                          {settings.allowRegistration ? t('director.cerrar_registro_docente') : t('director.abrir_registro_docente')}
                      </button>
                  </div>

                  {/* DIRECTOR ACCESS CONTROL */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                      <div className="flex justify-between items-start mb-4">
                          <h3 className="font-bold text-gray-900 flex items-center gap-2">
                              <ShieldAlert size={20} className="text-purple-600"/> {t('director.acceso_directivo')}
                          </h3>
                          <div className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${settings.allowDirectorRegistration ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                              {settings.allowDirectorRegistration ? <Unlock size={12}/> : <Lock size={12}/>}
                              {settings.allowDirectorRegistration ? t('director.abierto') : t('director.cerrado')}
                          </div>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 mb-6 flex justify-between items-center">
                          <span className="text-xs font-bold text-gray-500 uppercase">{t('director.codigo_maestro')}</span>
                          {isEditingDirectorCode ? (
                              <div className="flex gap-2">
                                  <input className="w-24 border rounded px-2 py-1 text-sm" value={newDirectorCode} onChange={(e) => setNewDirectorCode(e.target.value)}/>
                                  <button onClick={handleUpdateDirectorCode} className="bg-green-600 text-white px-2 py-1 rounded text-xs font-bold">{t('director.guardar')}</button>
                              </div>
                          ) : (
                              <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-lg text-gray-800">{settings.directorRegistrationCode}</span>
                                  <button onClick={() => setIsEditingDirectorCode(true)} className="text-blue-600"><Edit2 size={14}/></button>
                              </div>
                          )}
                      </div>
                      <button onClick={handleToggleDirectorLock} className={`w-full py-2 rounded-lg font-bold text-sm ${settings.allowDirectorRegistration ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
                          {settings.allowDirectorRegistration ? t('director.cerrar_registro_directivo') : t('director.abrir_registro_directivo')}
                      </button>
                  </div>
              </div>
              
              {/* LIST OF ACTIVE TEACHERS - CARD GRID */}
              <div>
                  <div className="flex justify-between items-center mb-4 border-b pb-2">
                        <h3 className="font-bold text-gray-700 flex items-center gap-2 text-lg">
                            <Users size={20}/> {t('director.personal_docente')} ({activeTeachers.length})
                        </h3>
                        <button 
                            onClick={() => setIsCreateTeacherModalOpen(true)}
                            className="bg-primary-600 text-white px-3 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1 hover:bg-primary-700 transition-colors shadow-sm"
                        >
                            <UserPlus size={16}/> {t('director.registrar_docente')}
                        </button>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
                      {activeTeachers.map(teacher => (
                          <div key={teacher.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 hover:shadow-md transition-all flex items-center gap-4 relative group">
                              <div className="relative">
                                  <img src={teacher.avatar} className="w-16 h-16 rounded-full bg-gray-100 object-cover border-2 border-white shadow-sm"/>
                                  <div className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 border-2 border-white rounded-full"></div>
                              </div>
                              <div className="flex-1 min-w-0">
                                  <h4 className="font-bold text-gray-900 truncate" title={teacher.name}>{teacher.name}</h4>
                                  <p className="text-xs text-gray-500 font-mono mb-1">{teacher.dni}</p>
                                  <div className="flex items-center gap-1 text-xs text-gray-600 truncate">
                                      <Inbox size={12}/> {teacher.email || t('director.sin_correo')}
                                  </div>
                              </div>
                              
                              <button 
                                onClick={() => handleOpenPasswordModal(teacher)}
                                className="absolute top-2 right-2 p-1.5 bg-gray-50 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-full border border-transparent hover:border-yellow-200 transition-colors shadow-sm opacity-0 group-hover:opacity-100"
                                title={t('director.cambiar_contrasena')}
                              >
                                <Key size={14}/>
                              </button>
                          </div>
                      ))}
                      
                      {activeTeachers.length === 0 && (
                          <div className="col-span-full text-center py-12 text-gray-400 bg-white rounded-xl border border-dashed border-gray-200">
                              <p>{t('director.no_docentes')}</p>
                          </div>
                      )}
                  </div>

                  {/* LIST OF ACTIVE AUXILIARIES */}
                  <div className="flex justify-between items-center mb-4 border-b pb-2">
                        <h3 className="font-bold text-gray-700 flex items-center gap-2 text-lg">
                            <Briefcase size={20}/> {t('director.personal_auxiliar')} ({activeAuxiliaries.length})
                        </h3>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {activeAuxiliaries.map(aux => (
                          <div key={aux.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 hover:shadow-md transition-all flex items-center gap-4 relative group">
                              <div className="relative">
                                  <img src={aux.avatar} className="w-16 h-16 rounded-full bg-gray-100 object-cover border-2 border-orange-200 shadow-sm"/>
                                  <div className="absolute bottom-0 right-0 w-4 h-4 bg-orange-500 border-2 border-white rounded-full"></div>
                              </div>
                              <div className="flex-1 min-w-0">
                                  <h4 className="font-bold text-gray-900 truncate" title={aux.name}>{aux.name}</h4>
                                  <p className="text-xs text-gray-500 font-mono mb-1">{aux.dni}</p>
                                  <div className="flex items-center gap-1 text-xs text-orange-600 truncate font-bold">
                                      {t('director.nivel')} {aux.assignedLevel || t('director.no_asignado')}
                                  </div>
                              </div>
                              
                              <button 
                                onClick={() => handleOpenPasswordModal(aux)}
                                className="absolute top-2 right-2 p-1.5 bg-gray-50 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-full border border-transparent hover:border-yellow-200 transition-colors shadow-sm opacity-0 group-hover:opacity-100"
                                title={t('director.cambiar_contrasena')}
                              >
                                <Key size={14}/>
                              </button>
                          </div>
                      ))}
                      
                      {activeAuxiliaries.length === 0 && (
                          <div className="col-span-full text-center py-12 text-gray-400 bg-white rounded-xl border border-dashed border-gray-200">
                              <p>{t('director.no_auxiliares')}</p>
                          </div>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* MODAL: CLASSROOM DETAIL (When a classroom is clicked in Academic Tab) */}
      {selectedClassroom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
            <div className="bg-white w-full max-w-4xl h-[90vh] rounded-2xl shadow-2xl flex flex-col animate-in zoom-in duration-200 overflow-hidden">
                <div className="bg-primary-900 text-white p-6 flex flex-col gap-4">
                    <div className="flex justify-between items-start">
                        <div>
                            <h2 className="text-2xl font-bold">{selectedClassroom.grade} "{selectedClassroom.section}"</h2>
                            <div className="flex gap-4 mt-2 text-primary-200 text-sm">
                                <span className="flex items-center gap-1"><BookOpen size={16}/> {selectedClassroom.course || t('director.aula_general')}</span>
                                <span className="flex items-center gap-1"><GraduationCap size={16}/> {getLevelName(selectedClassroom.level)}</span>
                                <span className="flex items-center gap-1"><UserIcon size={16}/> {selectedClassroom.teacherName}</span>
                            </div>
                        </div>
                        <button onClick={() => setSelectedClassroom(null)} className="p-2 hover:bg-white/10 rounded-full transition-colors"><X size={24}/></button>
                    </div>
                </div>

                <div className="flex-1 overflow-auto p-6 bg-gray-50">
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-xs">
                                <tr>
                                    <th className="px-6 py-4 text-left">{t('director.estudiante')}</th>
                                    <th className="px-6 py-4 text-center">{t('director.asistencias')}</th>
                                    <th className="px-6 py-4 text-center">{t('director.tardanzas')}</th>
                                    <th className="px-6 py-4 text-center">{t('director.faltas')}</th>
                                    <th className="px-6 py-4 text-center">{t('director.eficiencia')}</th>
                                    <th className="px-6 py-4 text-center">{t('director.acciones')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {classroomStudentsWithStats.map((student) => (
                                    <tr key={student.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4 font-medium text-gray-900">
                                            {/* CHANGED: Name + Eye Icon */}
                                            <div className="flex items-center justify-between gap-2">
                                                <span>{student.name}</span>
                                                <button 
                                                    onClick={() => handleViewStudentDetails(student)}
                                                    className="text-gray-400 hover:text-blue-600 p-1 rounded-full hover:bg-blue-50 transition-colors"
                                                    title="Ver Información y Apoderados"
                                                >
                                                    <Eye size={16}/>
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center text-gray-600">{student.attendance.present}</td>
                                        <td className="px-6 py-4 text-center text-yellow-600">{student.attendance.late}</td>
                                        <td className="px-6 py-4 text-center text-red-600">{student.attendance.absent}</td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={`px-2 py-1 rounded font-bold text-xs ${student.attendance.pct >= 90 ? 'bg-green-100 text-green-700' : student.attendance.pct >= 75 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>
                                                {student.attendance.pct}%
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <button 
                                                onClick={() => handleViewStudentHistory(student)}
                                                className="text-primary-600 hover:text-primary-800 font-medium text-xs hover:underline"
                                            >
                                                {t('director.ver_historial')}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
      )}

      {/* MODAL: STUDENT DETAILS & PARENTS (NEW) */}
      {studentDetailsOpen && selectedStudentForDetails && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black bg-opacity-60 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
                  <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                      <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                          <UserIcon size={20} className="text-blue-600"/> {t('director.detalles_alumno')}
                      </h3>
                      <button onClick={() => setStudentDetailsOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                  </div>
                  
                  <div className="p-6">
                      <div className="mb-6">
                          <h4 className="text-xs font-bold text-gray-500 uppercase mb-3">{t('director.datos_academicos')}</h4>
                          <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                              <div className="text-xl font-bold text-blue-900 mb-1">{selectedStudentForDetails.name}</div>
                              <div className="grid grid-cols-2 gap-4 mt-2 text-sm text-blue-800">
                                  <div>
                                      <span className="block text-xs text-blue-500 font-semibold uppercase">DNI</span>
                                      {selectedStudentForDetails.dni || t('director.no_registrado')}
                                  </div>
                                  <div>
                                      <span className="block text-xs text-blue-500 font-semibold uppercase">{t('director.ubicacion')}</span>
                                      {selectedStudentForDetails.grade} "{selectedStudentForDetails.section}" - {getLevelName(selectedStudentForDetails.level)}
                                  </div>
                              </div>
                          </div>
                      </div>

                      <div>
                          <h4 className="text-xs font-bold text-gray-500 uppercase mb-3">{t('director.datos_apoderado')}</h4>
                          {selectedStudentForDetails.parents && selectedStudentForDetails.parents.length > 0 ? (
                              <div className="space-y-3">
                                  {selectedStudentForDetails.parents.map((p, pIdx) => (
                                      <div key={pIdx} className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-3">
                                          <div className="flex items-center gap-3">
                                              <div className="bg-white p-2 rounded-full border border-gray-200">
                                                  <UserIcon size={18} className="text-gray-600"/>
                                              </div>
                                              <div>
                                                  <p className="text-xs text-gray-500 font-bold uppercase">{t('director.nombre_completo')}</p>
                                                  <p className="font-medium text-gray-900">{p.name}</p>
                                              </div>
                                          </div>
                                          
                                          <div className="grid grid-cols-2 gap-4">
                                              <div className="flex items-center gap-3">
                                                  <div className="bg-white p-2 rounded-full border border-gray-200">
                                                      <CreditCard size={18} className="text-gray-600"/>
                                                  </div>
                                                  <div>
                                                      <p className="text-xs text-gray-500 font-bold uppercase">DNI</p>
                                                      <p className="font-medium text-gray-900 font-mono">{p.dni || 'N/A'}</p>
                                                  </div>
                                              </div>
                                              <div className="flex items-center gap-3">
                                                  <div className="bg-white p-2 rounded-full border border-gray-200">
                                                      <Phone size={18} className="text-green-600"/>
                                                  </div>
                                                  <div>
                                                      <p className="text-xs text-gray-500 font-bold uppercase">{t('layout.telefono')}</p>
                                                      <p className="font-medium text-gray-900">{p.phone || 'N/A'}</p>
                                                  </div>
                                              </div>
                                          </div>
                                      </div>
                                  ))}
                              </div>
                          ) : selectedStudentForDetails.parent ? (
                              <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-3">
                                  <div className="flex items-center gap-3">
                                      <div className="bg-white p-2 rounded-full border border-gray-200">
                                          <UserIcon size={18} className="text-gray-600"/>
                                      </div>
                                      <div>
                                          <p className="text-xs text-gray-500 font-bold uppercase">{t('director.nombre_completo')}</p>
                                          <p className="font-medium text-gray-900">{selectedStudentForDetails.parent.name}</p>
                                      </div>
                                  </div>
                                  
                                  <div className="grid grid-cols-2 gap-4">
                                      <div className="flex items-center gap-3">
                                          <div className="bg-white p-2 rounded-full border border-gray-200">
                                              <CreditCard size={18} className="text-gray-600"/>
                                          </div>
                                          <div>
                                              <p className="text-xs text-gray-500 font-bold uppercase">DNI</p>
                                              <p className="font-medium text-gray-900 font-mono">{selectedStudentForDetails.parent.dni || 'N/A'}</p>
                                          </div>
                                      </div>
                                      <div className="flex items-center gap-3">
                                          <div className="bg-white p-2 rounded-full border border-gray-200">
                                              <Phone size={18} className="text-green-600"/>
                                          </div>
                                          <div>
                                              <p className="text-xs text-gray-500 font-bold uppercase">{t('layout.telefono')}</p>
                                              <p className="font-medium text-gray-900">{selectedStudentForDetails.parent.phone || 'N/A'}</p>
                                          </div>
                                      </div>
                                  </div>
                              </div>
                          ) : (
                              <div className="text-center py-6 bg-gray-50 rounded-lg border border-dashed border-gray-300 text-gray-400 text-sm italic">
                                  {t('director.no_info_apoderado')}
                              </div>
                          )}
                      </div>
                  </div>
                  
                  <div className="bg-gray-50 px-6 py-4 border-t border-gray-200 flex justify-end">
                      <button onClick={() => setStudentDetailsOpen(false)} className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-bold text-gray-700 hover:bg-gray-100">
                          {t('director.cerrar_ficha')}
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* MODAL: STUDENT HISTORY */}
      {studentHistoryOpen && selectedStudentForHistory && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4">
              <div className="bg-white w-full max-w-lg rounded-xl shadow-xl overflow-hidden animate-in zoom-in duration-200">
                  <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                      <h3 className="font-bold text-lg text-gray-900">{selectedStudentForHistory.name}</h3>
                      <button onClick={() => setStudentHistoryOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                  </div>
                  <div className="p-6 max-h-[60vh] overflow-y-auto">
                      <h4 className="text-xs font-bold text-gray-500 uppercase mb-4">{t('director.historial_registros')}</h4>
                      <div className="space-y-3">
                          {studentHistoryRecords.length === 0 ? (
                              <p className="text-gray-400 text-center py-4">{t('director.no_registros')}</p>
                          ) : (
                              studentHistoryRecords.map(record => (
                                  <div key={record.id} className="flex items-start gap-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
                                      <div className={`p-2 rounded-lg font-bold text-xs w-16 text-center shrink-0 ${
                                          record.status === AttendanceStatus.PRESENT ? 'bg-blue-100 text-blue-700' :
                                          record.status === AttendanceStatus.LATE ? 'bg-yellow-100 text-yellow-700' :
                                          'bg-red-100 text-red-700'
                                      }`}>
                                          {record.status === AttendanceStatus.PRESENT ? t('director.asistio') : 
                                           record.status === AttendanceStatus.LATE ? t('director.tardanza') : t('director.falta')}
                                      </div>
                                      <div>
                                          <p className="text-sm font-bold text-gray-800">{new Date(record.date).toLocaleDateString()}</p>
                                          <p className="text-xs text-gray-500 flex items-center gap-1">
                                              <Clock size={10}/> {record.timestamp} • {t('director.por')} {record.markedByDetails?.name}
                                          </p>
                                          {record.observation && (
                                              <p className="text-xs text-gray-600 mt-1 italic">"{record.observation}"</p>
                                          )}
                                      </div>
                                  </div>
                              ))
                          )}
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* MODAL: CREATE TEACHER (DIRECT) */}
      {isCreateTeacherModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 animate-in zoom-in duration-200">
                  <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                      <h3 className="text-lg font-bold text-gray-900">{t('director.crear_docente')}</h3>
                      <button onClick={() => setIsCreateTeacherModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                  </div>
                  
                  <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.nombre')}</label>
                              <input 
                                  className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
                                  value={newTeacherForm.firstName} 
                                  onChange={e => setNewTeacherForm({...newTeacherForm, firstName: e.target.value})}
                              />
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.apellido')}</label>
                              <input 
                                  className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
                                  value={newTeacherForm.lastName} 
                                  onChange={e => setNewTeacherForm({...newTeacherForm, lastName: e.target.value})}
                              />
                          </div>
                      </div>

                      <div>
                          <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.dni_usuario')}</label>
                          <input 
                              className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none font-mono" 
                              value={newTeacherForm.dni} 
                              onChange={e => setNewTeacherForm({...newTeacherForm, dni: e.target.value})}
                              placeholder={t('director.dni_usuario_placeholder')}
                          />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('layout.telefono')}</label>
                              <input 
                                  className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
                                  value={newTeacherForm.phone} 
                                  onChange={e => setNewTeacherForm({...newTeacherForm, phone: e.target.value})}
                              />
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Email</label>
                              <input 
                                  type="email"
                                  className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
                                  value={newTeacherForm.email} 
                                  onChange={e => setNewTeacherForm({...newTeacherForm, email: e.target.value})}
                              />
                          </div>
                      </div>

                      <div className="bg-orange-50 p-3 rounded border border-orange-100">
                          <label className="block text-xs font-bold text-orange-800 uppercase mb-1">Nivel Asignado (Primaria)</label>
                          <select 
                              value={newTeacherForm.assignedLevel || ''}
                              onChange={e => setNewTeacherForm({...newTeacherForm, assignedLevel: e.target.value})}
                              className="w-full border border-orange-200 p-2 rounded text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none"
                          >
                              <option value="" disabled>Seleccione...</option>
                              <option value="PRIMARY">PRIMARIA</option>
                          </select>
                      </div>

                      <div className="bg-blue-50 p-3 rounded text-xs text-blue-700 border border-blue-100">
                          {t('director.cuenta_info')} <strong>123456</strong>
                      </div>

                      <div className="pt-4 flex justify-end gap-3">
                          <button onClick={() => setIsCreateTeacherModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium">{t('director.cancelar')}</button>
                          <button onClick={handleCreateTeacher} className="px-4 py-2 bg-primary-600 text-white hover:bg-primary-700 rounded-lg text-sm font-bold flex items-center gap-2">
                              <Save size={16}/> {t('director.registrar')}
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* MODAL: RESET PASSWORD (DIRECTOR -> TEACHER/AUXILIARY) */}
      {isPasswordModalOpen && selectedTeacherForPassword && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 animate-in zoom-in duration-200">
                  <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                      <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                          <Key size={20} className="text-yellow-600"/> {t('director.cambiar_contrasena')}
                      </h3>
                      <button onClick={() => setIsPasswordModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                  </div>
                  
                  <div className="space-y-4">
                      <p className="text-sm text-gray-600">
                          {t('director.establezca_contrasena')} <strong>{selectedTeacherForPassword.name}</strong>.
                      </p>

                      <div>
                          <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.nueva_contrasena')}</label>
                          <input 
                              type="text"
                              className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-yellow-500 outline-none font-mono" 
                              value={newPasswordInput} 
                              onChange={e => setNewPasswordInput(e.target.value)}
                              placeholder={t('director.nueva_contrasena_placeholder')}
                          />
                      </div>

                      <div className="pt-4 flex justify-end gap-3">
                          <button onClick={() => setIsPasswordModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium">{t('director.cancelar')}</button>
                          <button onClick={handleSaveNewPassword} className="px-4 py-2 bg-yellow-600 text-white hover:bg-yellow-700 rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm">
                              <Save size={16}/> {t('director.guardar')}
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* MODAL: CREATE CLASSROOM (DIRECT BY DIRECTOR) */}
      {isCreateClassroomModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl p-6 animate-in zoom-in duration-200">
                  <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                      <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                          <BookOpen size={24} className="text-primary-600"/> {t('director.crear_aula_titulo')}
                      </h3>
                      <button onClick={() => setIsCreateClassroomModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.docente_asignado')}</label>
                              <div className="flex gap-2">
                                  <select 
                                      className="flex-1 border border-gray-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none bg-white"
                                      value={newClassroomForm.teacherId}
                                      onChange={e => setNewClassroomForm({...newClassroomForm, teacherId: e.target.value})}
                                  >
                                      <option value="">{t('director.seleccionar_docente')}</option>
                                      {activeTeachers.map(teacher => (
                                          <option key={teacher.id} value={teacher.id}>{teacher.name} (DNI: {teacher.dni})</option>
                                      ))}
                                  </select>
                                  <button 
                                      onClick={() => {
                                          setIsCreateClassroomModalOpen(false);
                                          setActiveTab('teachers');
                                          setIsCreateTeacherModalOpen(true);
                                      }}
                                      className="px-3 bg-gray-100 text-gray-600 rounded-lg border border-gray-300 hover:bg-gray-200 flex items-center justify-center"
                                      title={t('director.crear_nuevo_docente')}
                                  >
                                      <UserPlus size={16}/>
                                  </button>
                              </div>
                          </div>
                      
                          <div className="grid grid-cols-2 gap-4">
                              <div>
                                  <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.nivel')}</label>
                                  <select 
                                      className="w-full border border-gray-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none bg-white"
                                      value={newClassroomForm.level}
                                      onChange={e => setNewClassroomForm({...newClassroomForm, level: e.target.value as EducationLevel})}
                                  >
                                      <option value={EducationLevel.PRIMARY}>{t('director.primaria')}</option>
                                  </select>
                              </div>
                              <div>
                                  <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.grado')}</label>
                                  <input 
                                      className="w-full border border-gray-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
                                      value={newClassroomForm.grade} 
                                      onChange={e => setNewClassroomForm({...newClassroomForm, grade: e.target.value})}
                                      placeholder={t('director.grado_placeholder')}
                                  />
                              </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                              <div>
                                  <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.seccion')}</label>
                                  <input 
                                      className="w-full border border-gray-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
                                      value={newClassroomForm.section} 
                                      onChange={e => setNewClassroomForm({...newClassroomForm, section: e.target.value})}
                                      placeholder={t('director.seccion_placeholder')}
                                  />
                              </div>
                              <div>
                                  <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.curso_opcional')}</label>
                                  <input 
                                      className="w-full border border-gray-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
                                      value={newClassroomForm.course} 
                                      onChange={e => setNewClassroomForm({...newClassroomForm, course: e.target.value})}
                                      placeholder={t('director.curso_placeholder')}
                                  />
                              </div>
                          </div>
                      </div>
                      
                      <div className="flex flex-col h-full">
                          <label className="block text-xs font-bold text-gray-600 uppercase mb-1">{t('director.lista_estudiantes')}</label>
                          <textarea 
                              className="w-full flex-1 min-h-[150px] border border-gray-300 p-3 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none resize-none" 
                              value={newClassroomForm.studentsText} 
                              onChange={e => setNewClassroomForm({...newClassroomForm, studentsText: e.target.value})}
                              placeholder={t('director.lista_estudiantes_placeholder')}
                          />
                      </div>
                  </div>

                  <div className="pt-6 mt-2 flex justify-end gap-3 border-t border-gray-100">
                      <button onClick={() => setIsCreateClassroomModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium">{t('director.cancelar')}</button>
                      <button onClick={handleCreateClassroom} className="px-6 py-2 bg-primary-600 text-white hover:bg-primary-700 rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm">
                          <Save size={16}/> {t('director.crear_ingresar')}
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};
