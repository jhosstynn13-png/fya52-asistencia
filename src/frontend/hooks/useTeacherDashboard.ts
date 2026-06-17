
import React, { useState, useEffect, useRef } from 'react';
import { User, Student, EducationLevel, ClassroomRequest, RequestStatus, AttendanceStatus, Role } from '@/backend/types';
import { createClassroomRequest, getTeacherRequests, createAddStudentRequest, getUniqueCourses, getLockedAttendanceMap, getStudentById, updateStudentDirectly, createParentAccount, deleteParentAccount, submitAttendance, deleteAttendance, removeStudentFromClassroomAndLog, getTeacherRejectedRemovals, dismissRejectedRemoval, getPendingRemovalStudentIds, dismissRejectedClassroomRequest, getUsers } from '@/backend/services/dataService';
import * as XLSXStyle from 'xlsx-js-style';

interface SheetStudent {
    id: string;
    name: string;
    dni?: string;
    parentPhone?: string;
    att: Record<string, string>;
    justifications: Record<string, string>;
    // lockedDates tracks dates that cannot be edited because an Auxiliary marked them
    lockedDates: Record<string, { locked: boolean, by: string, role?: string, roleLabel?: string }>; 
}

interface SheetState {
    students: SheetStudent[];
    dates: string[];
}

export const useTeacherDashboard = (user: User) => {
  const [activeTab, setActiveTab] = useState<'classrooms' | 'create' | 'sheet_editor' | 'sheet_viewer'>('classrooms');
  const [myRequests, setMyRequests] = useState<ClassroomRequest[]>([]);
  const [selectedClassroom, setSelectedClassroom] = useState<ClassroomRequest | null>(null);

  // --- SHEET STATE ---
  const [sheetState, setSheetState] = useState<SheetState>({ students: [], dates: [] });
  const [searchTerm, setSearchTerm] = useState("");
  const [monthSelect, setMonthSelect] = useState(new Date().getMonth());
  const [yearInput, setYearInput] = useState(new Date().getFullYear());
  const [isLocked, setIsLocked] = useState(false);
  
  // Undo Delete State
  const [lastDeleted, setLastDeleted] = useState<{ date: string, index: number } | null>(null);

  // Form State for Creating Classroom
  const [level, setLevel] = useState<EducationLevel>(user.assignedLevel || EducationLevel.PRIMARY);
  
  useEffect(() => {
    if (user.assignedLevel) {
      setLevel(user.assignedLevel);
    }
  }, [user.assignedLevel]);

  const [grade, setGrade] = useState('');
  const [section, setSection] = useState('');
  const [courseName, setCourseName] = useState('');
  const [availableCourses, setAvailableCourses] = useState<string[]>([]); 
  const [students, setStudents] = useState<Partial<Student>[]>([]);
  const [rejectedRemovals, setRejectedRemovals] = useState<any[]>([]);
  const [pendingRemovalIds, setPendingRemovalIds] = useState<string[]>([]);
  
  // Create States
  const [importText, setImportText] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentDni, setNewStudentDni] = useState('');
  
  // Multiple Parents State
  const [parentsList, setParentsList] = useState<{name: string, dni: string, phone: string, hasAccount?: boolean}[]>([{name: '', dni: '', phone: '', hasAccount: false}]);
  const [removedParentsDnis, setRemovedParentsDnis] = useState<string[]>([]);
  
  // Excel File Input Ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Add Student to Existing Class Modal State
  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);

  // Modals
  const [justificationModalOpen, setJustificationModalOpen] = useState(false);
  const [currentJustificationData, setCurrentJustificationData] = useState<{sid: string, date: string, pendingStatus?: string} | null>(null);
  const [justificationText, setJustificationText] = useState("");

  // --- EDIT STUDENT STATE ---
  const [isEditStudentModalOpen, setIsEditStudentModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  // Reusing existing state variables for the form to save lines (newStudentName, etc.)
  // We'll populate them when opening the modal.

  useEffect(() => {
    const refreshData = () => {
        if (activeTab === 'classrooms') {
            getTeacherRequests(user.id).then(setMyRequests);
            if (user.dni) {
                setRejectedRemovals(getTeacherRejectedRemovals(user.dni));
            }
        } else if (activeTab === 'create') {
            getUniqueCourses().then(setAvailableCourses);
        } else if ((activeTab === 'sheet_editor' || activeTab === 'sheet_viewer') && selectedClassroom) {
            setPendingRemovalIds(getPendingRemovalStudentIds(selectedClassroom.id));
        }
    };

    refreshData();

    const handleDataChange = () => {
        console.log("🔔 Real-time change detected, refreshing Teacher Dashboard...");
        refreshData();
    };

    window.addEventListener('fya_data_changed', handleDataChange);
    return () => window.removeEventListener('fya_data_changed', handleDataChange);
  }, [activeTab, user.id]);

  // Load Sheet Data
  useEffect(() => {
      const loadData = async () => {
          if ((activeTab === 'sheet_editor' || activeTab === 'sheet_viewer') && selectedClassroom) {
              const storageKey = `attendance_sheet_${selectedClassroom.id}`;
              const savedData = localStorage.getItem(storageKey);
              
              const classroomStudents = selectedClassroom.students;
              
              // NEW: Fetch locks from DataService (Global Truth)
              const studentIds = classroomStudents.map(s => s.id);
              const locksMap = await getLockedAttendanceMap(studentIds);

              let newState: SheetState;

              if (savedData) {
                  const parsed = JSON.parse(savedData);
                  parsed.dates.sort((a: string, b: string) => new Date(a).getTime() - new Date(b).getTime());
                  
                  // Merge Logic
                  const classroomStudentIds = new Set(classroomStudents.map(s => s.id));
                  const existingIds = new Set(parsed.students.map((s: SheetStudent) => s.id));
                  
                  // Keep only students that still exist in the classroom
                  parsed.students = parsed.students.filter((s: SheetStudent) => classroomStudentIds.has(s.id));

                  const newStudentsFromClass = classroomStudents.filter(s => !existingIds.has(s.id));

                  if (newStudentsFromClass.length > 0) {
                      const newSheetStudents = newStudentsFromClass.map(s => ({
                          id: s.id,
                          name: s.name,
                          dni: s.dni,
                          parentPhone: s.parents && s.parents.length > 0 
                              ? s.parents.map(p => p.phone).filter(Boolean).join(' / ')
                              : s.parent?.phone,
                          att: {},
                          justifications: {},
                          lockedDates: {}
                      }));
                      parsed.students = [...parsed.students, ...newSheetStudents];
                      parsed.students.sort((a: SheetStudent, b: SheetStudent) => a.name.localeCompare(b.name));
                  }
                  newState = parsed;
              } else {
                  const initialStudents: SheetStudent[] = classroomStudents.map(s => ({
                      id: s.id,
                      name: s.name,
                      dni: s.dni,
                      parentPhone: s.parents && s.parents.length > 0 
                          ? s.parents.map(p => p.phone).filter(Boolean).join(' / ')
                          : s.parent?.phone,
                      att: {},
                      justifications: {},
                      lockedDates: {}
                  }));
                  newState = { students: initialStudents, dates: [] };
              }

              // Apply Locks to Sheet State & Sync Data
              // If an auxiliary marked a record, we force update the sheet state to match that reality
              newState.students.forEach(student => {
                  const studentLocks = locksMap[student.id];
                  if (studentLocks) {
                      if (!student.lockedDates) student.lockedDates = {};
                      
                      Object.keys(studentLocks).forEach(date => {
                          // Mark as locked
                          student.lockedDates[date] = { 
                              locked: studentLocks[date].locked, 
                              by: studentLocks[date].by,
                              role: studentLocks[date].role,
                              roleLabel: studentLocks[date].roleLabel
                          };
                          
                          // Convert Status Enum to Sheet Code (P, F, T, TJ, J)
                          let sheetCode = '';
                          switch(studentLocks[date].status) {
                              case 'PRESENT': sheetCode = 'P'; break;
                              case 'LATE': sheetCode = 'T'; break;
                              case 'JUSTIFIED_LATE': sheetCode = 'TJ'; break; 
                              case 'ABSENT': sheetCode = 'F'; break;
                              case 'JUSTIFIED_ABSENCE': sheetCode = 'J'; break;
                          }
                          
                          // Sync value: The Auxiliary is the source of truth
                          if (sheetCode) {
                              student.att[date] = sheetCode;
                              // Ensure date exists in columns if not there
                              if (!newState.dates.includes(date)) {
                                  newState.dates.push(date);
                              }
                          }

                          // SYNC JUSTIFICATION TEXT FROM AUXILIARY
                          if (studentLocks[date].observation) {
                              if (!student.justifications) student.justifications = {};
                              student.justifications[date] = studentLocks[date].observation!;
                          }
                      });
                  }
              });
              
              // Sort dates again in case we added new ones from locks
              newState.dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

              // NEW: Auto-Add today if we are viewing the current month
              // This satisfies the requirement to automatically add the next day dynamically.
              const today = new Date();
              const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
              const dOfWeek = today.getDay();
              if (dOfWeek >= 1 && dOfWeek <= 5) {
                  const hasCurrentMonth = newState.dates.some(d => d.startsWith(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`));
                  if (hasCurrentMonth && !newState.dates.includes(todayIso)) {
                      newState.dates.push(todayIso);
                      newState.dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
                  }
              }

              saveSheet(newState);
              const lockData = localStorage.getItem(`lock_${selectedClassroom.id}`);
              if(lockData) setIsLocked(JSON.parse(lockData).isLocked);
          }
      };
      loadData();
  }, [activeTab, selectedClassroom]);

  const saveSheet = (newState: SheetState) => {
      if (!selectedClassroom) return;
      const storageKey = `attendance_sheet_${selectedClassroom.id}`;
      newState.dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
      
      localStorage.setItem(storageKey, JSON.stringify(newState));
      setSheetState(newState);
  };

  const generateMonthDates = () => {
      const month = monthSelect;
      const year = yearInput;
      
      const generatedDates: string[] = [];
      const today = new Date();
      today.setHours(0,0,0,0);
      
      // Get logical user creation date from ID timestamp if available
      let creationDate = new Date(2020, 0, 1);
      const parts = user.id.split('-');
      const tsPart = parts[parts.length - 1]; 
      const ts = parseInt(tsPart);
      if (!isNaN(ts) && ts > 1600000000000) {
          creationDate = new Date(ts);
      }
      creationDate.setHours(0,0,0,0);

      const daysInMonth = new Date(year, month + 1, 0).getDate();
      for (let day = 1; day <= daysInMonth; day++) {
          const date = new Date(year, month, day);
          
          if (date > today) continue; // Don't generate future dates
          if (date < creationDate) continue; // Don't generate dates before account creation
          
          const dayOfWeek = date.getDay();
          // Include Monday(1) to Friday(5)
          if (dayOfWeek >= 1 && dayOfWeek <= 5) {
              const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              generatedDates.push(iso);
          }
      }
      
      saveSheet({ ...sheetState, dates: generatedDates });
      setLastDeleted(null);
  };

  const handleDeleteDate = (date: string) => {
      const idx = sheetState.dates.indexOf(date);
      if (idx === -1) return;

      setLastDeleted({ date, index: idx });

      const newDates = sheetState.dates.filter(d => d !== date);
      saveSheet({ ...sheetState, dates: newDates });
  };

  const handleUndoDelete = () => {
      if (!lastDeleted) return;

      const newDates = [...sheetState.dates];
      newDates.push(lastDeleted.date);
      
      saveSheet({ ...sheetState, dates: newDates });
      setLastDeleted(null);
  };

  // Helper to map sheet codes to global status
  const mapCodeToStatus = (code: string): AttendanceStatus => {
      switch(code) {
          case 'P': return AttendanceStatus.PRESENT;
          case 'T': return AttendanceStatus.LATE;
          case 'F': return AttendanceStatus.ABSENT;
          case 'J': return AttendanceStatus.JUSTIFIED_ABSENCE;
          default: return AttendanceStatus.PRESENT;
      }
  };

  // UPDATED HANDLER FOR P, T, TJ, F, FJ
  const handleAttClick = async (studentId: string, date: string, val: string) => {
      if (isLocked && activeTab === 'sheet_viewer') return; 

      if (pendingRemovalIds.includes(studentId)) {
        alert("⛔ No puede modificar la asistencia.\nEl retiro de este estudiante se encuentra 'Pendiente' de revisión administrativa.");
        return;
      }

      const newState = { ...sheetState };
      const student = newState.students.find(s => s.id === studentId);
      if (!student) return;

      // LOCK CHECK: If marked by Auxiliary, prevent edit
      if (student.lockedDates && student.lockedDates[date]?.locked) {
          const lock = student.lockedDates[date];
          const roleName = lock.roleLabel || (lock.role === 'TEACHER' ? 'Docente' : lock.role === 'AUXILIARY' ? 'Auxiliar' : 'Personal');
          alert(`⛔ No puede modificar este registro.\nFue marcado por ${roleName}: ${lock.by}`);
          return;
      }

      // If adding a note (J), open modal
      if (val === 'J') {
          setCurrentJustificationData({ sid: studentId, date, pendingStatus: 'J' });
          setJustificationText(student.justifications[date] || "");
          setJustificationModalOpen(true);
      } else {
          // Toggle logic for simple states (P, T, F)
          if (student.att[date] === val) {
              delete student.att[date];
              await deleteAttendance(date, studentId);
          } else {
              student.att[date] = val;
              await submitAttendance(date, studentId, mapCodeToStatus(val), user.id);
          }
          saveSheet(newState);
      }
  };

  const saveJustification = async () => {
      if (!currentJustificationData) return;
      const newState = { ...sheetState };
      const student = newState.students.find(s => s.id === currentJustificationData.sid);
      if (student) {
          student.justifications[currentJustificationData.date] = justificationText;
          
          // Apply the status if it was a TJ/FJ click
          if (currentJustificationData.pendingStatus) {
              student.att[currentJustificationData.date] = currentJustificationData.pendingStatus;
              await submitAttendance(
                  currentJustificationData.date, 
                  currentJustificationData.sid, 
                  mapCodeToStatus(currentJustificationData.pendingStatus), 
                  user.id, 
                  justificationText
              );
          } else if (student.att[currentJustificationData.date]) {
              // Just adding a note to an existing status
              await submitAttendance(
                  currentJustificationData.date, 
                  currentJustificationData.sid, 
                  mapCodeToStatus(student.att[currentJustificationData.date]), 
                  user.id, 
                  justificationText
              );
          }
          saveSheet(newState);
      }
      setJustificationModalOpen(false);
      setCurrentJustificationData(null);
  };

  const handleAddTardanzaNote = (studentId: string, date: string) => {
      setCurrentJustificationData({ sid: studentId, date });
      const student = sheetState.students.find(s => s.id === studentId);
      setJustificationText((student && student.justifications && student.justifications[date]) || "");
      setJustificationModalOpen(true);
  };

  const calcStats = (student: SheetStudent) => {
      let score = 0, asis = 0, tard = 0, falt = 0, just = 0;
      
      // Determine how many dates actually have attendance records for ANY student
      // This makes the percentage "dynamic" based on progress, not just total month slots.
      const datesWithRecords = sheetState.dates.filter(d => 
          sheetState.students.some(s => s.att[d] !== undefined)
      );
      
      const totalActiveDates = datesWithRecords.length;
      if (totalActiveDates === 0) return { pct: 0, asis: 0, tard: 0, falt: 0, just: 0 };
      
      datesWithRecords.forEach(d => {
          const v = student.att[d];
          if (v === 'P') { score += 1; asis++; }
          else if (v === 'T') { tard++; } 
          else if (v === 'F') { falt++; }
          else if (v === 'J' || v === 'FJ') { score += 1; just++; } // Count both J and FJ for compatibility
      });
      
      // PCT is based on dates where attendance was taken
      const pct = Math.round((score / totalActiveDates) * 100);
      return { pct, asis, tard, falt, just };
  };

  const toggleLock = () => {
      if (!selectedClassroom) return;
      const newLock = !isLocked;
      setIsLocked(newLock);
      localStorage.setItem(`lock_${selectedClassroom.id}`, JSON.stringify({ isLocked: newLock }));
  };

  // --- SMART EXCEL IMPORT LOGIC (PADRON FORMAT) ---
  const downloadImportTemplate = () => {
      const wb = XLSXStyle.utils.book_new();
      
      const levelLabel = 'PRIMARIA';
      const year = new Date().getFullYear();

      const ws_data = [
          ["", "", "", "", "I.E. FE Y ALEGRIA 52- ILO", ""],
          ["", "", "", "", `NIVEL ${levelLabel} - ${year}`, ""],
          ["", "(Estudiantes)", "", "", "", ""],
          ["N°", "APELLIDOS Y NOMBRES(Estudiantes)", "DNI(Estudiantes)", "Apellidos y Nombres(apoderado)", "DNI(Apoderado)", "TELEFONO"],
          [1, "PEREZ GARCIA, JUAN CARLOS", "76543210", "Perez Lopez, Carlos\nGarcia Mendez, Maria", "40123456\n40654321", "987654321\n912345678"],
          [2, "ROJAS MAMANI, LUZ CLARITA", "78901234", "Rojas Quispe, Pedro\nMamani Condori, Juana\nQuispe Flores, Rosa", "41234567\n41987654\n08765432", "955111222\n955333444\n955555666"],
          [3, "RUIZ LAYME, JHOSSTYNN MARCO", "71112223", "Ruiz, Marco\nLayme, Sonia", "42223334\n42223335", "999888777\n999666555"],
          [4, "CHAVEZ VILA, MATIAS ANDRE", "74445556", "Chavez Soto, Jose Luis", "43334445", "933444555"],
          [5, "VALDIVIA RUIZ, ANA SOFIA", "79998887", "Valdivia, Antonio\nRuiz, Elena\nValdivia, Carlos", "45556667\n45556668\n45556669", "911222333\n911444555\n911666777"],
          ["", "", "", "", "", ""],
          ["", "Grado:", grade || "1", "", "", ""],
          ["", "Seccion:", section || "A", "", "", ""]
      ];

      const ws = XLSXStyle.utils.aoa_to_sheet(ws_data);

      // Merges for headers (centered titles)
      ws['!merges'] = [
          { s: { r: 0, c: 4 }, e: { r: 0, c: 5 } }, // Title 1
          { s: { r: 1, c: 4 }, e: { r: 1, c: 5 } }, // Title 2
      ];

      // Column widths
      ws['!cols'] = [
          { wch: 5 },  // N°
          { wch: 40 }, // APELLIDOS Y NOMBRES(Estudiantes)
          { wch: 15 }, // DNI(Estudiantes)
          { wch: 45 }, // Apellidos y Nombres(apoderado)
          { wch: 15 }, // DNI(Apoderado)
          { wch: 20 }, // TELEFONO
      ];

      // Styling: Title Rows
      if (ws['E1']) {
          ws['E1'].s = { font: { bold: true }, alignment: { horizontal: "right", vertical: "center" } };
      }
      if (ws['E2']) {
          ws['E2'].s = { font: { bold: true }, alignment: { horizontal: "right", vertical: "center" } };
      }
      if (ws['B3']) {
          ws['B3'].s = { font: { bold: true }, alignment: { horizontal: "center", vertical: "center" } };
      }

      // Styling: Main Header Row (Row 4, index 3)
      const headerStyle = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "1F4E78" } },
          alignment: { horizontal: "center", vertical: "center", wrapText: true },
          border: {
              top: { style: "thin", color: { auto: 1 } },
              bottom: { style: "thin", color: { auto: 1 } },
              left: { style: "thin", color: { auto: 1 } },
              right: { style: "thin", color: { auto: 1 } }
          }
      };

      const dataRowStyleCenter = { alignment: { horizontal: "center", vertical: "center", wrapText: true }, border: { top: { style: "thin", color: { auto: 1 } }, bottom: { style: "thin", color: { auto: 1 } }, left: { style: "thin", color: { auto: 1 } }, right: { style: "thin", color: { auto: 1 } } } };
      const dataRowStyleLeft = { alignment: { horizontal: "left", vertical: "center", wrapText: true }, border: { top: { style: "thin", color: { auto: 1 } }, bottom: { style: "thin", color: { auto: 1 } }, left: { style: "thin", color: { auto: 1 } }, right: { style: "thin", color: { auto: 1 } } } };

      const colLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
      
      // Apply Header styles
      colLetters.forEach(col => {
          if (ws[`${col}4`]) ws[`${col}4`].s = headerStyle;
      });

      // Apply Data styles (Rows 5-9)
      for (let r = 5; r <= 9; r++) {
          if (ws[`A${r}`]) ws[`A${r}`].s = dataRowStyleCenter;
          if (ws[`B${r}`]) ws[`B${r}`].s = dataRowStyleLeft;
          if (ws[`C${r}`]) ws[`C${r}`].s = dataRowStyleCenter;
          if (ws[`D${r}`]) ws[`D${r}`].s = dataRowStyleLeft;
          if (ws[`E${r}`]) ws[`E${r}`].s = dataRowStyleCenter;
          if (ws[`F${r}`]) ws[`F${r}`].s = dataRowStyleCenter;
      }

      // Styling: Footer values
      const footerKeyStyle = { font: { bold: true }, alignment: { horizontal: "right", vertical: "center" } };
      const footerValStyle = { 
          font: { bold: true }, 
          fill: { fgColor: { rgb: "D9E1F2" } },
          alignment: { horizontal: "center", vertical: "center" }
      };

      if (ws['B11']) ws['B11'].s = footerKeyStyle;
      if (ws['C11']) ws['C11'].s = footerValStyle;
      if (ws['B12']) ws['B12'].s = footerKeyStyle;
      if (ws['C12']) ws['C12'].s = footerValStyle;

      XLSXStyle.utils.book_append_sheet(wb, ws, "Padron");
      XLSXStyle.writeFile(wb, `Formato_Padron_${levelLabel}.xlsx`);
  };

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (!(window as any).XLSX) {
          alert("Error: Librería XLSX no encontrada. Recargue la página.");
          return;
      }

      const reader = new FileReader();
      reader.onload = (evt) => {
          try {
              const arrayBuffer = evt.target?.result;
              const wb = (window as any).XLSX.read(arrayBuffer, { type: 'array' });
              const wsname = wb.SheetNames[0];
              const ws = wb.Sheets[wsname];
              // Use defval to avoid undefined cells
              const data: any[][] = (window as any).XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

              if (!data || data.length === 0) {
                  alert("El archivo Excel parece estar vacío.");
                  return;
              }

              // ROBUST HEADER DETECTION
              let headerRowIndex = -1;
              let colMap = {
                  dniStd: -1,
                  nameStd: -1,
                  namePar: -1,
                  dniPar: -1,
                  phonePar: -1
              };

              // Scan first 20 rows for headers
              for (let i = 0; i < Math.min(data.length, 20); i++) {
                  const row = data[i].map(cell => String(cell || '').toUpperCase().trim());
                  
                  // Student Name: contains "APELLIDOS" and "NOMBRES" and "ESTUDIANTES"
                  const nameIdx = row.findIndex(c => (c.includes('APELLIDOS') || c.includes('NOMBRES')) && c.includes('ESTUDIANTE'));
                  // Student DNI: contains "DNI" and "ESTUDIANTES"
                  const dniIdx = row.findIndex(c => c.includes('DNI') && c.includes('ESTUDIANTE'));
                  
                  // Parent info: contains both keywords
                  const nameParIdx = row.findIndex(c => (c.includes('APELLIDOS') || c.includes('NOMBRES')) && c.includes('APODERADO'));
                  const dniParIdx = row.findIndex(c => c.includes('DNI') && c.includes('APODERADO'));
                  
                  // Phone: contains "TELEFONO", "CELULAR" or "CEL"
                  const celIdx = row.findIndex(c => c.includes('TELEFONO') || c.includes('CELULAR') || c.includes('CEL'));
                  
                  if (nameIdx !== -1) {
                      headerRowIndex = i;
                      colMap.nameStd = nameIdx;
                      colMap.dniStd = dniIdx;
                      colMap.namePar = nameParIdx;
                      colMap.dniPar = dniParIdx;
                      colMap.phonePar = celIdx;
                      break;
                  }
              }

              // FALLBACK: If auto-detection fails, use hardcoded structure from the provided image
              // Image Structure: Row 4 (Index 3) is header.
              // A(0)=N°, B(1)=Name, C(2)=DNI, D(3)=ParName, E(4)=ParDNI, F(5)=Phone
              if (headerRowIndex === -1) {
                  headerRowIndex = 3; 
                  colMap = { nameStd: 1, dniStd: 2, namePar: 3, dniPar: 4, phonePar: 5 };
              }

              // SCAN FOR GRADE AND SECTION (Anywhere in the sheet)
              for (let i = 0; i < data.length; i++) {
                  const row = data[i].map(cell => String(cell || '').toUpperCase().trim());
                  const gradoIdx = row.findIndex(c => c.includes('GRADO:'));
                  if (gradoIdx !== -1 && row[gradoIdx + 1]) {
                      setGrade(String(row[gradoIdx + 1]).trim());
                  }
                  const seccionIdx = row.findIndex(c => c.includes('SECCION:'));
                  if (seccionIdx !== -1 && row[seccionIdx + 1]) {
                      setSection(String(row[seccionIdx + 1]).trim().toUpperCase());
                  }
              }

              const newStudents: Partial<Student>[] = [];
              
              // Process rows after header
              let lastStudentObj: Partial<Student> | null = null;
              
              for (let i = headerRowIndex + 1; i < data.length; i++) {
                  const row = data[i];
                  if (!row || row.length === 0) continue;

                  // Get student name safely
                  const rawName = colMap.nameStd !== -1 ? row[colMap.nameStd] : null;
                  let stdName = rawName ? String(rawName).trim().toUpperCase() : '';
                  
                  // Stop if we hit "Grado:" or other footer markers
                  if (stdName.includes('GRADO:') || stdName.includes('SECCION:')) break;

                  // If standard name is empty, it might be a merged cell row for the previous student's additional parent
                  const rawParName = colMap.namePar !== -1 ? row[colMap.namePar] : null;
                  const parNameStr = rawParName ? String(rawParName).trim().toUpperCase() : '';
                  
                  if (!stdName || stdName.length < 3 || /^\d+$/.test(stdName) || stdName.includes('APELLIDOS') || stdName.includes('NOMBRES')) {
                      if (parNameStr && lastStudentObj) {
                          // This is an additional parent for the previous student (due to merged cells in Excel)
                          // We process this parent and add it to the lastStudentObj
                          const rawParDni = colMap.dniPar !== -1 ? row[colMap.dniPar] : null;
                          const parDniStr = rawParDni ? String(rawParDni).trim().replace(/\D/g, '') : '';
                          const rawPhone = colMap.phonePar !== -1 ? row[colMap.phonePar] : null;
                          const parPhoneStr = rawPhone ? String(rawPhone).trim().replace(/\D/g, '') : '';
                          
                          if (parNameStr.length > 0) {
                              lastStudentObj.parents = lastStudentObj.parents || [];
                              lastStudentObj.parents.push({
                                  name: parNameStr,
                                  dni: parDniStr.length >= 7 ? parDniStr : undefined,
                                  phone: parPhoneStr.length >= 7 ? parPhoneStr : ''
                              });
                          }
                      }
                      continue; 
                  }

                  // Normal student row Processing
                  const rawDni = colMap.dniStd !== -1 ? row[colMap.dniStd] : null;
                  const stdDni = rawDni ? String(rawDni).trim() : '';
                  
                  const rawParDni = colMap.dniPar !== -1 ? row[colMap.dniPar] : null;
                  const parDniStr = rawParDni ? String(rawParDni).trim() : '';
                  
                  const rawPhone = colMap.phonePar !== -1 ? row[colMap.phonePar] : null;
                  let parPhoneStr = rawPhone ? String(rawPhone).trim() : '';

                  // Handle Multiple Parents separated by slashes or commas
                  // IF they are in the same cell (Alt+Enter)
                  const names = parNameStr.split(/[\n\r|/]+/).map(n => n.trim()).filter(n => n.length > 0);
                  // Split DNIs/phones strictly by newline, pipe, or slash. Also extract by 8/9 digit blocks if they accidentally concatenated
                  const dnis = parDniStr.split(/[\n\r|/]+/).map(d => d.trim().replace(/\D/g, '')).filter(d => d.length >= 7);
                  const phones = parPhoneStr.split(/[\n\r|/]+/).map(p => p.trim().replace(/\D/g, '')).filter(p => p.length >= 7);

                  // Extract concatenated blocks (e.g. 16 digit DNI string -> two 8 digit DNIs)
                  const parsedDnis: string[] = [];
                  dnis.forEach(d => {
                      if (d.length === 16) { parsedDnis.push(d.substring(0,8), d.substring(8)); }
                      else { parsedDnis.push(d); }
                  });
                  const parsedPhones: string[] = [];
                  phones.forEach(p => {
                      if (p.length === 18) { parsedPhones.push(p.substring(0,9), p.substring(9)); }
                      else if (p.length === 14) { parsedPhones.push(p.substring(0,7), p.substring(7)); } // In case they are 7 digit landlines
                      else { parsedPhones.push(p); }
                  });

                  const parents: {name: string, dni?: string, phone: string}[] = [];
                  const maxParents = Math.max(names.length, parsedDnis.length, parsedPhones.length);

                  for (let j = 0; j < maxParents; j++) {
                      parents.push({
                          name: names[j] || (j === 0 ? 'Apoderado' : `Apoderado ${j+1}`),
                          dni: parsedDnis[j] || undefined,
                          phone: parsedPhones[j] || ''
                      });
                  }

                  const studentObj: Partial<Student> = {
                      name: stdName,
                      dni: stdDni || undefined,
                      parent: parents.length > 0 ? parents[0] : undefined,
                      parents: parents
                  };
                  
                  newStudents.push(studentObj);
                  lastStudentObj = studentObj;
              }

              if (newStudents.length > 0) {
                  // DUPLICATE DETECTION LOGIC
                  const currentList = students;
                  const toAdd: Partial<Student>[] = [];
                  let skippedCount = 0;

                  newStudents.forEach(newStd => {
                      // Check if already in current list
                      const isDuplicate = currentList.some(s => 
                          (newStd.dni && s.dni === newStd.dni) || 
                          (s.name.trim().toUpperCase() === newStd.name?.trim().toUpperCase())
                      ) || toAdd.some(s => 
                          (newStd.dni && s.dni === newStd.dni) || 
                          (s.name.trim().toUpperCase() === newStd.name?.trim().toUpperCase())
                      );

                      if (isDuplicate) {
                          skippedCount++;
                      } else {
                          toAdd.push(newStd);
                      }
                  });

                  if (toAdd.length > 0) {
                      setStudents(prev => [...prev, ...toAdd]);
                      alert(`✅ Importación completada:\n- Agregados: ${toAdd.length}\n- Duplicados omitidos: ${skippedCount}`);
                  } else {
                      alert(`⚠️ No se agregaron alumnos nuevos. Los ${skippedCount} encontrados ya están en la lista.`);
                  }
              } else {
                  alert("⚠️ No se encontraron datos de estudiantes válidos. Asegúrese de que los nombres estén en la columna correcta debajo del encabezado.");
              }

          } catch (error) {
              console.error("Excel Import Error:", error);
              alert("Error al procesar el archivo. Asegúrese de que sea un archivo Excel (.xlsx) válido y que no esté protegido.");
          } finally {
              if (fileInputRef.current) fileInputRef.current.value = '';
          }
      };
      
      reader.readAsArrayBuffer(file);
  };

  const triggerFileInput = () => {
      fileInputRef.current?.click();
  };

  const handleProcessImport = () => {
    if (!importText.trim()) return;
    const lines = importText.split('\n').filter(l => l.trim().length > 0);
    
    const currentList = students;
    const toAdd: Partial<Student>[] = [];
    let skippedCount = 0;

    lines.forEach(line => {
        const name = line.trim().toUpperCase();
        if (!name) return;

        const isDuplicate = currentList.some(s => s.name.trim().toUpperCase() === name) || 
                            toAdd.some(s => s.name.trim().toUpperCase() === name);
        
        if (isDuplicate) {
            skippedCount++;
        } else {
            toAdd.push({ name });
        }
    });

    if (toAdd.length > 0) {
        setStudents([...students, ...toAdd]);
        alert(`✅ Proceso finalizado:\n- Agregados: ${toAdd.length}\n- Duplicados omitidos: ${skippedCount}`);
    } else {
        alert(`⚠️ No se agregaron nombres. Los ${skippedCount} proporcionados ya están en la lista.`);
    }

    setImportText('');
    setIsImportModalOpen(false);
  };

  const handleAddManualStudent = () => {
    if (!newStudentName.trim()) return;
    
    const name = newStudentName.trim().toUpperCase();
    const dni = newStudentDni.trim() || undefined;

    // Check for duplicate
    const isDuplicate = students.some(s => 
        (dni && s.dni === dni) || 
        (s.name.trim().toUpperCase() === name)
    );

    if (isDuplicate) {
        alert("⚠️ Este alumno ya se encuentra en la lista preliminar.");
        return;
    }

    const filteredParents = parentsList.filter(p => p.name.trim() !== '');
    const newStudent: Partial<Student> = {
        name,
        dni,
        parent: filteredParents.length > 0 ? filteredParents[0] : undefined,
        parents: filteredParents
    };
    setStudents([...students, newStudent]);
    setNewStudentName(''); setNewStudentDni(''); 
    setParentsList([{name: '', dni: '', phone: ''}]);
    alert("✅ Alumno agregado con éxito.");
  };

  const handleRequestAddStudent = async () => {
    if (!selectedClassroom) return;
    if (!newStudentName.trim()) return alert("El nombre es obligatorio.");

    const name = newStudentName.trim().toUpperCase();
    const dni = newStudentDni.trim() || undefined;

    // Check if already in the classroom
    const isAlreadyEnrolled = selectedClassroom.students.some(s => 
        (dni && s.dni === dni) || 
        (s.name.trim().toUpperCase() === name)
    );

    if (isAlreadyEnrolled) {
        alert("⚠️ Este alumno ya está inscrito en esta aula.");
        return;
    }

    const filteredParents = parentsList.filter(p => p.name.trim() !== '');
    const studentData: Partial<Student> = {
        name,
        dni,
        parent: filteredParents.length > 0 ? filteredParents[0] : undefined,
        parents: filteredParents
    };

    await createAddStudentRequest(user.id, selectedClassroom, studentData);
    
    alert("Solicitud enviada al Director. Espere la confirmación para ver al alumno en la lista.");
    
    setNewStudentName(''); setNewStudentDni('');
    setParentsList([{name: '', dni: '', phone: ''}]);
    setIsAddStudentModalOpen(false);
  };

  const handleSubmitRequest = async () => {
    if (!grade || !section || students.length === 0) return alert("Complete los datos del aula y agregue alumnos.");
    const finalCourseName = courseName.trim() || 'Aula General';
    const success = await createClassroomRequest(user.id, level, grade, section, students, finalCourseName);
    if (success) {
        alert("Solicitud enviada al Director para aprobación.");
        setStudents([]); setGrade(''); setSection(''); setCourseName(''); setActiveTab('classrooms');
    }
  };

  const sortStudents = () => {
      setStudents([...students].sort((a,b)=>(a.name||'').localeCompare(b.name||'')));
  };

  const moveStudent = (idx: number, dir: -1 | 1) => {
    const ns = [...students];
    if (dir === -1 && idx > 0) {
        [ns[idx], ns[idx-1]] = [ns[idx-1], ns[idx]];
        setStudents(ns);
    } else if (dir === 1 && idx < ns.length - 1) {
        [ns[idx], ns[idx+1]] = [ns[idx+1], ns[idx]];
        setStudents(ns);
    }
  };

  const removeStudent = (idx: number) => setStudents(students.filter((_, i) => i !== idx));

  // --- EDIT STUDENT HANDLERS ---
  const handleEditStudent = (studentId: string) => {
      // Find current student details (Simplified Sheet Student only has name)
      // We need to fetch full details if possible, or use what we have.
      // Since `sheetState` only has minimal info, we should fetch from backend or just edit what we have.
      // However, dataService `getStudentById` is available.
      
      const fullStudent = getStudentById(studentId);
      if (fullStudent) {
          setEditingStudentId(studentId);
          setNewStudentName(fullStudent.name);
          setNewStudentDni(fullStudent.dni || '');
          setRemovedParentsDnis([]);
          setIsEditStudentModalOpen(true);
          
          const loadParents = async () => {
              let plist: {name: string, dni: string, phone: string, hasAccount?: boolean}[] = [];
              if (fullStudent.parents && fullStudent.parents.length > 0) {
                  plist = fullStudent.parents.map(p => ({
                      name: p.name,
                      dni: p.dni || '',
                      phone: p.phone,
                      hasAccount: false
                  }));
              } else if (fullStudent.parent) {
                  plist = [{
                      name: fullStudent.parent.name,
                      dni: fullStudent.parent.dni || '',
                      phone: fullStudent.parent.phone,
                      hasAccount: false
                  }];
              } else {
                  plist = [{name: '', dni: '', phone: '', hasAccount: false}];
              }
              
              setParentsList(plist); // Initial set without account info
              
              const allUsers = await getUsers();
              setParentsList(plist.map(p => {
                  const exists = p.dni && allUsers.some(u => u.dni === p.dni && u.role === Role.PARENT);
                  return { ...p, hasAccount: !!exists };
              }));
          };
          loadParents();
      } else {
          // Fallback if student not found in global list (rare)
          const sheetStudent = sheetState.students.find(s => s.id === studentId);
          if (sheetStudent) {
              setEditingStudentId(studentId);
              setNewStudentName(sheetStudent.name);
              setIsEditStudentModalOpen(true);
          }
      }
  };

  const handleSaveStudentChanges = async () => {
      console.log("handleSaveStudentChanges called", { editingStudentId, newStudentName });
      if (!editingStudentId) {
          console.error("No student ID being edited");
          return;
      }
      if (!newStudentName.trim()) {
          alert("El nombre del estudiante no puede estar vacío.");
          return;
      }

      try {
          const filteredParents = parentsList.filter(p => p.name.trim() !== '');
          const updates: Partial<Student> = {
              name: newStudentName.trim().toUpperCase(),
              dni: newStudentDni.trim() || undefined,
              parent: filteredParents.length > 0 ? filteredParents[0] : undefined,
              parents: filteredParents
          };

          console.log("Sending updates to dataService", updates);
          const result = await updateStudentDirectly(editingStudentId, updates);
          console.log("Update result", result);
          
          if (result.success) {
              // Deal with removed parents with accounts
              if (removedParentsDnis.length > 0) {
                  for (const dni of removedParentsDnis) {
                      try {
                          await deleteParentAccount(dni, user, selectedClassroom || undefined);
                      } catch(e) {
                          console.error("Error deleting parent account for DNI:", dni, e);
                      }
                  }
              }

              // 1. Update local sheet state immediately
              const newState = { 
                  ...sheetState, 
                  students: sheetState.students.map(s => {
                      if (s.id === editingStudentId) {
                          return {
                              ...s,
                              name: updates.name!,
                              dni: updates.dni,
                              parentPhone: filteredParents.length > 0 
                                  ? filteredParents.map(p => p.phone).filter(p => p).join(' / ')
                                  : undefined
                          };
                      }
                      return s;
                  })
              };
              saveSheet(newState);

              // 2. Update selectedClassroom state so the student list in the UI updates
              if (selectedClassroom) {
                  const updatedClassroom = {
                      ...selectedClassroom,
                      students: selectedClassroom.students.map(s => {
                          if (s.id === editingStudentId) {
                              return { ...s, ...updates };
                          }
                          return s;
                      })
                  };
                  setSelectedClassroom(updatedClassroom);
                  
                  // Also update it in myRequests list
                  setMyRequests(prev => prev.map(r => r.id === updatedClassroom.id ? updatedClassroom : r));
              }
              
              setIsEditStudentModalOpen(false);
              setEditingStudentId(null);
              // Clear form
              setNewStudentName(''); setNewStudentDni(''); 
              setParentsList([{name: '', dni: '', phone: ''}]);
              alert("Cambios guardados correctamente.");
          } else {
              alert(result.message || "Error al actualizar estudiante.");
          }
      } catch (error) {
          console.error("Error in handleSaveStudentChanges:", error);
          alert("Ocurrió un error inesperado al guardar los cambios.");
      }
  };

  const handleCreateParentAccount = async (parentIdx: number) => {
    const parent = parentsList[parentIdx];
    if (parent.hasAccount) return; // Prevent recreation if already has account
    
    if (!parent.dni || !parent.name) {
        alert("Para crear una cuenta de padre, se requiere al nombre y DNI del apoderado.");
        return;
    }
    if (!editingStudentId) return;

    // Call service to create or link parent
    const result = await createParentAccount(parent.dni, parent.name, parent.phone, editingStudentId, user, selectedClassroom || undefined);
    
    if (result.success) {
        // Update local state to reflect account created
        const newList = [...parentsList];
        newList[parentIdx].hasAccount = true;
        setParentsList(newList);
        
        const creds = result.credentials;
        alert(`${result.message}\n\nCredenciales generadas para ${parent.name}:\nUsuario: ${creds?.username}\nClave: ${creds?.password}`);
        // Save student changes as well to ensure data consistency
        await handleSaveStudentChanges();
    } else {
        alert("Error al crear cuenta: " + result.message);
    }
  };

  const handleDeleteParentAccount = async (parentIdx: number) => {
    const parent = parentsList[parentIdx];
    if (!parent.hasAccount || !parent.dni) return;

    if (!confirm(`¿Está seguro que desea eliminar la cuenta de acceso para ${parent.name} (DNI: ${parent.dni})? Esta acción quedará registrada.`)) {
        return;
    }

    const result = await deleteParentAccount(parent.dni, user, selectedClassroom || undefined);
    if (result.success) {
        const newList = [...parentsList];
        newList[parentIdx].hasAccount = false;
        setParentsList(newList);
        alert(result.message);
    } else {
        alert("Error al eliminar cuenta: " + result.message);
    }
  };

  const addParentField = () => {
      setParentsList([...parentsList, {name: '', dni: '', phone: '', hasAccount: false}]);
  };

  const updateParentField = (idx: number, field: keyof typeof parentsList[0], val: string) => {
      const newList = [...parentsList];
      newList[idx] = { ...newList[idx], [field]: val };
      setParentsList(newList);
  };

  const removeParentField = (idx: number) => {
      const parentToRemove = parentsList[idx];
      if (parentToRemove.hasAccount && parentToRemove.dni) {
          setRemovedParentsDnis(prev => Array.from(new Set([...prev, parentToRemove.dni])));
      }
      setParentsList(parentsList.filter((_, i) => i !== idx));
  };

  const [studentToRemoveId, setStudentToRemoveId] = useState<string | null>(null);
  const [removeStudentReason, setRemoveStudentReason] = useState<string>('');

  const initiateRemoveStudent = (studentId: string) => {
      setStudentToRemoveId(studentId);
      setRemoveStudentReason('');
  };

  const cancelRemoveStudent = () => {
      setStudentToRemoveId(null);
      setRemoveStudentReason('');
  };

  const confirmRemoveStudent = async () => {
      if (!selectedClassroom || !studentToRemoveId) return;
      const student = sheetState.students.find(s => s.id === studentToRemoveId);
      if (!student) return;

      const reason = removeStudentReason.trim() || "Sin motivo especificado";
      const success = await removeStudentFromClassroomAndLog(selectedClassroom.id, studentToRemoveId, user, reason);
      
      if (success) {
          const updatedClassroom = {
              ...selectedClassroom,
              students: selectedClassroom.students.filter(s => s.id !== studentToRemoveId)
          };
          setSelectedClassroom(updatedClassroom);
          
          const newSheetState = {
              ...sheetState,
              students: sheetState.students.filter(s => s.id !== studentToRemoveId)
          };
          saveSheet(newSheetState);
          setMyRequests(prev => prev.map(r => r.id === selectedClassroom.id ? updatedClassroom : r));
      } else {
          alert("Ocurrió un error al intentar eliminar al estudiante del aula.");
      }
      setStudentToRemoveId(null);
      setRemoveStudentReason('');
  };

  const handleDismissRejectedRemoval = (logId: string) => {
      dismissRejectedRemoval(logId);
      setRejectedRemovals(prev => prev.filter(r => r.id !== logId));
  };

  const handleDismissRejectedClassroom = async (reqId: string) => {
      await dismissRejectedClassroomRequest(reqId);
      setMyRequests(prev => prev.map(r => r.id === reqId ? { ...r, teacherDismissed: true } as any : r));
  };

  const handleBulkMark = async (mode: 'day' | 'month', selectedDate: string, val: string) => {
      if (isLocked && activeTab === 'sheet_viewer') {
          return { success: false, message: "La planilla está bloqueada para edición." };
      }

      const newState = { ...sheetState };
      let datesToMark: string[] = [];

      if (mode === 'day') {
          if (!selectedDate) {
              return { success: false, message: "Por favor seleccione un día válido." };
          }
          datesToMark = [selectedDate];
      } else {
          datesToMark = [...sheetState.dates];
      }

      if (datesToMark.length === 0) {
          return { success: false, message: "No hay fechas seleccionadas para marcar." };
      }

      let count = 0;
      for (const date of datesToMark) {
          for (const student of newState.students) {
              if (pendingRemovalIds.includes(student.id)) continue;
              if (student.lockedDates && student.lockedDates[date]?.locked) continue;

              student.att[date] = val;
              await submitAttendance(date, student.id, mapCodeToStatus(val), user.id);
              count++;
          }
      }

      saveSheet(newState);
      return { success: true, count, message: `Se marcaron ${count} registros de asistencia como "${val === 'P' ? 'Presente' : val === 'T' ? 'Tardanza' : 'Falta'}".` };
  };

  return {
      activeTab, setActiveTab, myRequests, selectedClassroom, setSelectedClassroom,
      sheetState, searchTerm, setSearchTerm, monthSelect, setMonthSelect, yearInput, setYearInput, isLocked,
      level, setLevel, grade, setGrade, section, setSection, courseName, setCourseName, availableCourses, students, setStudents,
      importText, setImportText, isImportModalOpen, setIsImportModalOpen,
      newStudentName, setNewStudentName, newStudentDni, setNewStudentDni,
      parentsList, setParentsList, addParentField, updateParentField, removeParentField,
      justificationModalOpen, setJustificationModalOpen, justificationText, setJustificationText, currentJustificationData,
      generateMonthDates, handleAttClick, saveJustification, calcStats, toggleLock,
      handleAddTardanzaNote, handleBulkMark,
      handleProcessImport, handleAddManualStudent, handleSubmitRequest, sortStudents, moveStudent, removeStudent,
      handleDeleteDate, handleUndoDelete, lastDeleted,
      isAddStudentModalOpen, setIsAddStudentModalOpen, handleRequestAddStudent,
      isEditStudentModalOpen, setIsEditStudentModalOpen, handleEditStudent, handleSaveStudentChanges, handleCreateParentAccount, handleDeleteParentAccount, 
      studentToRemoveId, removeStudentReason, setRemoveStudentReason, initiateRemoveStudent, cancelRemoveStudent, confirmRemoveStudent,
      rejectedRemovals, handleDismissRejectedRemoval, handleDismissRejectedClassroom, pendingRemovalIds,
      // Excel exports
      fileInputRef, handleExcelUpload, triggerFileInput, downloadImportTemplate
  };
};
