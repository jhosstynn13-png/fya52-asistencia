
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as XLSX from 'xlsx-js-style';
import { User, DailyStats, ClassroomStat, ClassroomRequest, RequestStatus, SystemSettings, EducationLevel, Student, AttendanceRecord, Role, AttendanceStatus } from '@/backend/types';
import { getAttendanceStats, getClassroomRanking, getPendingRequests, updateRequestStatus, getPendingUsers, approveUser, rejectUser, toggleRegistrationLock, getSystemSettings, updateRegistrationCode, getApprovedClassrooms, getUserById, getStudentAttendanceSummary, getStudentRecords, getUsers, toggleDirectorRegistrationLock, updateDirectorRegistrationCode, createDirectUser, adminUpdateUser, createClassroomRequest } from '@/backend/services/dataService';

export const useDirectorDashboard = (user: User) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: 'dashboard' | 'users' | 'academic' | 'teachers' | 'requests' = 
    (rawTab === 'dashboard' || rawTab === 'users' || rawTab === 'academic' || rawTab === 'teachers' || rawTab === 'requests') 
      ? rawTab 
      : 'dashboard';

  const setActiveTab = (tab: 'dashboard' | 'users' | 'academic' | 'teachers' | 'requests') => {
    setSearchParams({ tab });
  };
  const [statsPeriod, setStatsPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly');
  const [stats, setStats] = useState<DailyStats[]>([]);
  const [classroomStats, setClassroomStats] = useState<ClassroomStat[]>([]);
  const [pendingRequests, setPendingRequests] = useState<ClassroomRequest[]>([]);
  
  // User Management State
  const [pendingUsers, setPendingUsers] = useState<User[]>([]);
  const [activeTeachers, setActiveTeachers] = useState<User[]>([]); // New state for active teachers
  const [activeAuxiliaries, setActiveAuxiliaries] = useState<User[]>([]); // NEW: State for active auxiliaries
  const [settings, setSettings] = useState<SystemSettings>({ allowRegistration: true, registrationCode: '', allowDirectorRegistration: false, directorRegistrationCode: '' });
  
  // Teacher Code Edit State
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [newCode, setNewCode] = useState('');

  // Director Code Edit State
  const [isEditingDirectorCode, setIsEditingDirectorCode] = useState(false);
  const [newDirectorCode, setNewDirectorCode] = useState('');

  // Academic Management State
  const [approvedClassrooms, setApprovedClassrooms] = useState<ClassroomRequest[]>([]);
  const [selectedClassroom, setSelectedClassroom] = useState<ClassroomRequest | null>(null);
  const [selectedTeacher, setSelectedTeacher] = useState<User | undefined>(undefined);
  const [globalSearchTerm, setGlobalSearchTerm] = useState('');
  const [studentSearchResults, setStudentSearchResults] = useState<(Student & { classroom: ClassroomRequest, attendance: any })[]>([]);
  const [classroomStudentsWithStats, setClassroomStudentsWithStats] = useState<(Student & { attendance: any })[]>([]);

  // Month Selection State
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  // Teacher Search State
  const [teacherSearchTerm, setTeacherSearchTerm] = useState('');
  const [teacherCourseFilter, setTeacherCourseFilter] = useState('');

  // Student History Modal
  const [studentHistoryOpen, setStudentHistoryOpen] = useState(false);
  const [selectedStudentForHistory, setSelectedStudentForHistory] = useState<Student | null>(null);
  const [studentHistoryRecords, setStudentHistoryRecords] = useState<AttendanceRecord[]>([]);

  // NEW: Student Details Modal (Full Info + Parents)
  const [studentDetailsOpen, setStudentDetailsOpen] = useState(false);
  const [selectedStudentForDetails, setSelectedStudentForDetails] = useState<Student | null>(null);

  // NEW: Create Classroom Modal
  const [isCreateClassroomModalOpen, setIsCreateClassroomModalOpen] = useState(false);
  const [newClassroomForm, setNewClassroomForm] = useState({
      level: EducationLevel.PRIMARY,
      grade: '',
      section: '',
      course: '',
      teacherId: '',
      studentsText: ''
  });

  // Create Teacher Modal
  const [isCreateTeacherModalOpen, setIsCreateTeacherModalOpen] = useState(false);
  const [newTeacherForm, setNewTeacherForm] = useState({ firstName: '', lastName: '', dni: '', phone: '', email: '', assignedLevel: '' });

  // Change Password Modal (For Director to reset Teacher password)
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [selectedTeacherForPassword, setSelectedTeacherForPassword] = useState<User | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const [loading, setLoading] = useState(true);
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);

  const refreshData = () => {
    setLoading(true);
    Promise.all([
      getAttendanceStats(statsPeriod),
      getClassroomRanking(selectedMonth, selectedYear),
      getPendingRequests(),
      getPendingUsers(),
      getSystemSettings(),
      getApprovedClassrooms(),
      getUsers() // Fetch all users to filter teachers
    ]).then(([dailyData, classroomData, requests, pUsers, sysSettings, approvedClasses, allUsers]) => {
      setStats(dailyData);
      setClassroomStats(classroomData);
      setPendingRequests(requests);
      setPendingUsers(pUsers);
      setSettings(sysSettings);
      setNewCode(sysSettings.registrationCode);
      setNewDirectorCode(sysSettings.directorRegistrationCode);
      setApprovedClassrooms(approvedClasses);
      
      // Filter only active teachers
      const teachers = allUsers.filter(u => u.role === Role.TEACHER && u.isActive);
      setActiveTeachers(teachers);

      // Filter only active auxiliaries
      const auxiliaries = allUsers.filter(u => u.role === Role.AUXILIARY && u.isActive);
      setActiveAuxiliaries(auxiliaries);
      
      setLoading(false);
    });
  };

  useEffect(() => {
    refreshData();

    const handleDataChange = () => {
        console.log("🔔 Real-time change detected, refreshing Director Dashboard...");
        refreshData();
    };

    window.addEventListener('fya_data_changed', handleDataChange);
    return () => window.removeEventListener('fya_data_changed', handleDataChange);
  }, [selectedMonth, selectedYear, statsPeriod]);

  // Handle Global Search
  useEffect(() => {
    if (globalSearchTerm.length > 2) {
      const results: (Student & { classroom: ClassroomRequest, attendance: any })[] = [];
      const term = globalSearchTerm.toLowerCase();
      
      // Async search simulation inside effect
      const performSearch = async () => {
        for (const classroom of approvedClassrooms) {
           for (const student of classroom.students) {
             if (student.name.toLowerCase().includes(term) || (student.dni && student.dni.includes(term))) {
                const attStats = await getStudentAttendanceSummary(student.id);
                results.push({ ...student, classroom, attendance: attStats });
             }
           }
        }
        setStudentSearchResults(results);
      };
      performSearch();
    } else {
      setStudentSearchResults([]);
    }
  }, [globalSearchTerm, approvedClassrooms]);

  // Handle Selected Classroom Details Load
  useEffect(() => {
    if (selectedClassroom) {
      // Fix: getUserById is async
      getUserById(selectedClassroom.teacherId).then(teacher => {
          setSelectedTeacher(teacher);
      });

      const loadStudentsStats = async () => {
          const detailedStudents = await Promise.all(selectedClassroom.students.map(async (s) => {
              const att = await getStudentAttendanceSummary(s.id, undefined, selectedMonth, selectedYear);
              return { ...s, attendance: att };
          }));
          // Sort alphabetically
          detailedStudents.sort((a,b) => a.name.localeCompare(b.name));
          setClassroomStudentsWithStats(detailedStudents);
      };
      loadStudentsStats();
    } else {
        setSelectedTeacher(undefined);
        setClassroomStudentsWithStats([]);
    }
  }, [selectedClassroom, selectedMonth, selectedYear]);

  const handleViewStudentHistory = async (student: Student) => {
      setSelectedStudentForHistory(student);
      const records = await getStudentRecords(student.id);
      setStudentHistoryRecords(records);
      setStudentHistoryOpen(true);
  };

  // NEW HANDLER
  const handleViewStudentDetails = (student: Student) => {
      setSelectedStudentForDetails(student);
      setStudentDetailsOpen(true);
  };

  const handleCreateClassroom = async () => {
      if (!newClassroomForm.grade || !newClassroomForm.section || !newClassroomForm.teacherId) {
          alert("Los campos Grado, Sección y Docente son obligatorios para crear el aula.");
          return;
      }

      const studentsList = newClassroomForm.studentsText
          .split('\n')
          .map(s => s.trim())
          .filter(s => s)
          .map(s => ({ name: s }));

      const success = await createClassroomRequest(
          newClassroomForm.teacherId,
          newClassroomForm.level,
          newClassroomForm.grade,
          newClassroomForm.section,
          studentsList,
          newClassroomForm.course,
          RequestStatus.APPROVED // Director creating it directly approves it!
      );

      if (success) {
          alert("Aula creada e integrada exitosamente.");
          setIsCreateClassroomModalOpen(false);
          setNewClassroomForm({
              level: EducationLevel.PRIMARY,
              grade: '',
              section: '',
              course: '',
              teacherId: '',
              studentsText: ''
          });
          refreshData();
      } else {
          alert("Hubo un error al crear el aula.");
      }
  };

  const handleApproveRequest = async (id: string) => {
    await updateRequestStatus(id, RequestStatus.APPROVED);
    refreshData();
  };

  const handleRejectRequest = async (id: string) => {
      // Direct rejection without confirm for better UX responsiveness and reliability
      await updateRequestStatus(id, RequestStatus.REJECTED);
      refreshData();
  };

  // --- USER MANAGEMENT HANDLERS ---
  const handleToggleLock = async () => {
    const newState = !settings.allowRegistration;
    await toggleRegistrationLock(newState);
    setSettings(prev => ({ ...prev, allowRegistration: newState }));
  };

  const handleUpdateCode = async () => {
      if (!newCode.trim()) return alert("El código no puede estar vacío");
      await updateRegistrationCode(newCode);
      setSettings(prev => ({...prev, registrationCode: newCode}));
      setIsEditingCode(false);
  };

  // NEW: DIRECTOR HANDLERS
  const handleToggleDirectorLock = async () => {
      const newState = !settings.allowDirectorRegistration;
      await toggleDirectorRegistrationLock(newState);
      setSettings(prev => ({ ...prev, allowDirectorRegistration: newState }));
  };

  const handleUpdateDirectorCode = async () => {
      if (!newDirectorCode.trim()) return alert("El código no puede estar vacío");
      await updateDirectorRegistrationCode(newDirectorCode);
      setSettings(prev => ({...prev, directorRegistrationCode: newDirectorCode}));
      setIsEditingDirectorCode(false);
  };

  const handleApproveUser = async (uid: string) => {
    await approveUser(uid);
    refreshData();
  };

  const handleRejectUser = async (uid: string) => {
    // Direct rejection without confirm
    await rejectUser(uid);
    refreshData();
  };

  const handleCreateTeacher = async () => {
      if (!newTeacherForm.firstName || !newTeacherForm.lastName || !newTeacherForm.dni) {
          alert("Nombre, Apellido y DNI son obligatorios.");
          return;
      }
      const success = await createDirectUser({
          ...newTeacherForm,
          role: Role.TEACHER,
          gender: 'MALE' // Default for now
      });

      if (success) {
          setIsCreateTeacherModalOpen(false);
          setNewTeacherForm({ firstName: '', lastName: '', dni: '', phone: '', email: '', assignedLevel: '' });
          refreshData(); // Updates the activeTeachers list
      } else {
          alert("Error al crear docente. El DNI ya está registrado en el sistema.");
      }
  };

  // Password Management Handlers
  const handleOpenPasswordModal = (teacher: User) => {
      setSelectedTeacherForPassword(teacher);
      setNewPasswordInput('');
      setIsPasswordModalOpen(true);
  };

  const handleSaveNewPassword = async () => {
      if (!selectedTeacherForPassword || !newPasswordInput) return;
      if (newPasswordInput.length < 6) {
          alert("La contraseña debe tener al menos 6 caracteres.");
          return;
      }

      await adminUpdateUser(selectedTeacherForPassword.id, { password: newPasswordInput });
      
      alert(`Contraseña actualizada correctamente para ${selectedTeacherForPassword.name}`);
      setIsPasswordModalOpen(false);
      setSelectedTeacherForPassword(null);
      setNewPasswordInput('');
  };

  const getTop3 = (level: EducationLevel) => {
    return classroomStats
      .filter(c => c.level === level)
      .sort((a, b) => b.efficiency - a.efficiency)
      .slice(0, 3);
  };

  const totalPresent = stats.reduce((acc, curr) => acc + curr.present, 0);
  const totalAbsent = stats.reduce((acc, curr) => acc + curr.absent, 0);
  const totalLate = stats.reduce((acc, curr) => acc + curr.late, 0);

  const toggleExpandedRequest = (id: string) => {
    setExpandedRequestId(expandedRequestId === id ? null : id);
  }

  const handleExportAnnualReport = async () => {
      const workbook = XLSX.utils.book_new();

      for (const classroom of approvedClassrooms) {
          const allStudentRecords = await Promise.all(
              classroom.students.map(async (student) => {
                  const records = await getStudentRecords(student.id);
                  let asis = 0, tard = 0, falt = 0, just = 0;
                  records.forEach(r => {
                      if (r.date && r.date.startsWith(selectedYear.toString())) {
                          if (r.status === AttendanceStatus.PRESENT) asis++;
                          else if (r.status === AttendanceStatus.LATE || r.status === AttendanceStatus.JUSTIFIED_LATE) tard++;
                          else if (r.status === AttendanceStatus.ABSENT) falt++;
                          else if (r.status === AttendanceStatus.JUSTIFIED_ABSENCE) just++;
                      }
                  });
                  return { student, asis, tard, falt, just };
              })
          );

          const summaryHeaders = ["N°", "ESTUDIANTE", "TOTAL ASISTENCIAS (P)", "TOTAL TARDANZAS (T)", "TOTAL FALTAS (F)", "TOTAL JUSTIFICADOS (J)", "PROMEDIO ANUAL %"];
          const summaryRows = allStudentRecords.map((item, idx) => {
              const s = item;
              const total = s.asis + s.tard + s.falt + s.just;
              const pct = total > 0 ? Math.round(((s.asis + s.just) / total) * 100) : 0;
              return [idx + 1, item.student.name.toUpperCase(), s.asis, s.tard, s.falt, s.just, `${pct}%`];
          });
          
          const summaryWs = XLSX.utils.aoa_to_sheet([
              ["❤️❤️", `REPORTE ANUAL DE ASISTENCIA - ${selectedYear}`, "", "", "", "", "☀️"], 
              ["", `AULA: ${classroom.grade} "${classroom.section}" - ${classroom.course || 'GENERAL'}`],
              [], 
              summaryHeaders, 
              ...summaryRows
          ]);

          summaryWs['!cols'] = [{ wch: 6 }, { wch: 45 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }];
          let sheetName = `${classroom.grade}${classroom.section} ${classroom.course || 'GEN'}`.substring(0, 31).trim();
          sheetName = sheetName.replace(/[\\/?*[\]:]/g, '');
          if (!sheetName) sheetName = "Aula";
          
          let finalName = sheetName;
          let counter = 1;
          while (workbook.SheetNames.includes(finalName)) {
            finalName = `${sheetName.substring(0, 27)} (${counter})`;
            counter++;
          }
          
          XLSX.utils.book_append_sheet(workbook, summaryWs, finalName);
      }

      XLSX.writeFile(workbook, `REPORTE_ANUAL_GLOBAL_${selectedYear}.xlsx`);
  };

  return {
    activeTab, setActiveTab,
    statsPeriod, setStatsPeriod,
    stats, classroomStats, pendingRequests, pendingUsers, settings, activeTeachers, activeAuxiliaries, // Return activeAuxiliaries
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
    // Teacher creation exports
    isCreateTeacherModalOpen, setIsCreateTeacherModalOpen, newTeacherForm, setNewTeacherForm, handleCreateTeacher,
    // Password Management
    isPasswordModalOpen, setIsPasswordModalOpen, selectedTeacherForPassword, newPasswordInput, setNewPasswordInput, handleOpenPasswordModal, handleSaveNewPassword,
    // Student Details
    studentDetailsOpen, setStudentDetailsOpen, selectedStudentForDetails, setSelectedStudentForDetails, handleViewStudentDetails,
    // Classroom Creation
    isCreateClassroomModalOpen, setIsCreateClassroomModalOpen, newClassroomForm, setNewClassroomForm, handleCreateClassroom
  };
};
