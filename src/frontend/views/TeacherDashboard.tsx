
import React, { useMemo, useState, useEffect } from 'react';
import * as XLSX from 'xlsx-js-style';
import { User, EducationLevel, RequestStatus, AttendanceStatus, RequestType } from '@/backend/types';
import { getLockedAttendanceMap } from '@/backend/services/dataService';
import { useLanguage } from '@/frontend/contexts/LanguageContext';
import { HelpTooltip } from '../components/HelpTooltip';
import { 
    Plus, Upload, Trash2, ArrowUp, ArrowDown, Save, Clock, FileText, 
    CheckCircle, AlertTriangle, ChevronLeft, Calendar as CalendarIcon, Download, Search,
    Smile, X, RotateCcw, UserPlus, Lock, MessageSquare, Edit2, Shield, FileSpreadsheet, Eye, BarChart3, Check, Maximize, ArrowUpDown, Minimize
} from 'lucide-react';
import { useTeacherDashboard } from '@/frontend/hooks/useTeacherDashboard';

const translateLevel = (lvl: string, tFunc: (key: string) => string) => {
  if (!lvl) return '';
  const levelUpper = lvl.toUpperCase();
  if (levelUpper === 'PRIMARY' || levelUpper === 'PRIMARIA') return tFunc('login.primaria') || 'Primaria';
  return lvl;
};

export const TeacherDashboard: React.FC<{ user: User }> = ({ user }) => {
  const { t } = useLanguage();
  const {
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
      fileInputRef, handleExcelUpload, triggerFileInput, downloadImportTemplate
  } = useTeacherDashboard(user);

  const [bulkMode, setBulkMode] = useState<'day' | 'month'>('day');
  const [bulkDate, setBulkDate] = useState<string>('');
  const [bulkStatus, setBulkStatus] = useState<string>('P');
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);
  const [bulkNotification, setBulkNotification] = useState<{ type: 'success' | 'err', text: string } | null>(null);
  const [tableViewMode, setTableViewMode] = useState<'normal' | 'expanded' | 'fullscreen'>('normal');

  useEffect(() => {
    if (bulkNotification) {
      const timer = setTimeout(() => {
        setBulkNotification(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [bulkNotification]);

  useEffect(() => {
    if (sheetState.dates.length > 0 && !bulkDate) {
      setBulkDate(sheetState.dates[sheetState.dates.length - 1]);
    }
  }, [sheetState.dates, bulkDate]);

  const gradeDisplay: Record<string, string> = {
    '1ro': '1°',
    '2do': '2°',
    '3ro': '3°',
    '4to': '4°',
    '5to': '5°',
    'PRIMERO': '1°',
    'SEGUNDO': '2°',
    'TERCERO': '3°',
    'CUARTO': '4°',
    'QUINTO': '5°',
    'SEXTO': '6°'
  };

  const exportExcel = async () => {
    if (!selectedClassroom || sheetState.dates.length === 0) return;

    const workbook = XLSX.utils.book_new();

    // === 1. Preparar datos ===
    const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
    const REPORT_DAY_LABELS = sheetState.dates.map(dateStr => {
        const [y, m, d] = dateStr.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d, 12, 0, 0);
        return dayNames[dateObj.getDay()];
    });

    const headers = [
      "N°",
      "APELLIDOS Y NOMBRES",
      ...sheetState.dates.map(d => d.split('-')[2]),
      "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO (CELULAR(APODERADO))"
    ];

    const data = sheetState.students.map((student, index) => {
        const stats = calcStats(student);
        const attendanceRow = sheetState.dates.map(d => {
          const val = student.att[d];
          if (val === 'P') return 'P';
          if (val === 'T') return 'T';
          if (val === 'F') return 'F';
          if (val === 'J') return 'J';
          return "";
        });

      return [
        index + 1,
        student.name.toUpperCase(),
        ...attendanceRow,
        stats.asis,
        stats.tard,
        stats.falt,
        stats.just,
        stats.pct / 100,
        stats.falt > 2 ? "ALERTA" : "",
        student.parentPhone || "FALTA DATOS"
      ];
    });

    const totalsRow = [
      "",
      "Total Asistencias",
      ...sheetState.dates.map(d => {
        let dailyPresent = 0;
        sheetState.students.forEach(s => {
          if (s.att[d] === 'P') dailyPresent++;
        });
        return dailyPresent;
      }),
      "", "", "", "", "", "", ""
    ];

    const levelLabel = translateLevel(selectedClassroom.level, t).toUpperCase();

    // === 2. Estructura de la hoja con diseño visual ===
    const worksheetData = [
      ["❤️❤️", `CONTROL DE ASISTENCIA DE LOS ESTUDIANTES - NIVEL ${levelLabel}`, "", "", "", "", "", "", "", "", "", "", "", "", "☀️", "", "", "", ""],
      ["", "I.E. FE Y ALEGRIA 52", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
      ["", `SECCION: ${gradeDisplay[selectedClassroom.grade] || selectedClassroom.grade} "${selectedClassroom.section}"`, "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
      ["", `CURSO: ${selectedClassroom.course || 'AULA GENERAL'}`, "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
      [], // fila vacía
      ["N°", "APELLIDOS Y NOMBRES", ...REPORT_DAY_LABELS, "P", "T", "F", "J", "%", "ESTADO"], // fila días (L M M J V)
      headers, // fila con números de fecha + resumen
      ...data,
      [], // separador
      totalsRow
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

    const numCols = headers.length;
    const lastDataRow = 7 + data.length;

    // ====================== MERGES ======================
    worksheet['!merges'] = [
      { s: { r: 0, c: 1 }, e: { r: 0, c: numCols - 3 } }, // Título principal
      { s: { r: 1, c: 1 }, e: { r: 1, c: numCols - 1 } }, // I.E. FE Y ALEGRÍA
      { s: { r: 2, c: 1 }, e: { r: 2, c: numCols - 1 } }, // Sección
      { s: { r: 3, c: 1 }, e: { r: 3, c: numCols - 1 } }  // Curso
    ];

    // ====================== ANCHO DE COLUMNAS ======================
    worksheet['!cols'] = [
      { wch: 6 },                    // N°
      { wch: 42 },                   // Apellidos y Nombres
      ...Array(sheetState.dates.length).fill({ wch: 6 }), // días
      { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, // P T F J
      { wch: 12 },                   // %
      { wch: 14 },                   // ESTADO
      { wch: 25 }                    // TELÉFONO
    ];

    // ====================== ESTILOS ======================
    const range = XLSX.utils.decode_range(worksheet['!ref'] || "A1");

    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = range.s.c; C <= range.e.c; C++) {
        const cellAddr = XLSX.utils.encode_cell({ r: R, c: C });
        if (!worksheet[cellAddr]) {
          worksheet[cellAddr] = { v: "" };
        }
        const cell = worksheet[cellAddr];

        cell.s = {
          border: {
            top: { style: "thin", color: { rgb: "BFBFBF" } },
            bottom: { style: "thin", color: { rgb: "BFBFBF" } },
            left: { style: "thin", color: { rgb: "BFBFBF" } },
            right: { style: "thin", color: { rgb: "BFBFBF" } }
          },
          alignment: { vertical: "center", horizontal: "center", wrapText: true }
        };

        if (R === 0) {
          cell.s.font = { bold: true, sz: 14, name: "Calibri" };
          if (C === 0) cell.s.font.color = { rgb: "FF0000" };
          if (C === 1) {
            cell.s.font.sz = 16;
            cell.s.fill = { fgColor: { rgb: "FFFFFF" } };
          }
          if (C === numCols - 3) cell.s.font.color = { rgb: "FFAA00" };
        }

        if (R === 1 || R === 2 || R === 3) {
          cell.s.font = { bold: true, sz: 12 };
          if (C === 1) cell.s.alignment.horizontal = "center";
        }

        if (R === 5) {
          cell.s.font = { bold: true, sz: 11 };
          cell.s.fill = { fgColor: { rgb: "F0F0F0" } };
        }

        if (R === 6) {
          cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
          cell.s.fill = { fgColor: { rgb: "366092" } };
          if (C >= numCols - 6) {
            const colors = ["FFF2CC", "F4CCCC", "EAD1DC", "DDEBF7", "FCE5CD", "FFFFFF"];
            cell.s.fill = { fgColor: { rgb: colors[C - (numCols - 6)] } };
            if (C >= numCols - 6 && C <= numCols - 1) cell.s.font.color = { rgb: "000000" };
          }
        }

        if (R >= 7 && R < lastDataRow) {
          if (C === 1) {
            cell.s.alignment.horizontal = "left";
          }
          if (C >= 2 && C < 2 + sheetState.dates.length) {
            cell.s.alignment.horizontal = "center";
          }
          if (C === numCols - 3) {
            cell.s.numFmt = "0%";
            cell.s.alignment.horizontal = "center";
          }
          if (C === numCols - 2 && cell.v === "ALERTA") {
            cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
            cell.s.fill = { fgColor: { rgb: "C00000" } };
          }
        }

        if (R === lastDataRow + 1) {
          cell.s.font = { bold: true };
          cell.s.fill = { fgColor: { rgb: "DDEBF7" } };
        }
      }
    }

    worksheet['!freeze'] = { xSplit: 2, ySplit: 7, topLeftCell: "C8", activePane: "bottomRight" };

    XLSX.utils.book_append_sheet(workbook, worksheet, "Asistencia");

    const currentMonthName = monthNames[monthSelect].toUpperCase();
    const currentYear = yearInput;
    const filename = `ASISTENCIA_${currentMonthName}_${currentYear}_${selectedClassroom.grade}_${selectedClassroom.section}_${selectedClassroom.course || 'GENERAL'}.xlsx`;
    XLSX.writeFile(workbook, filename);
  };

  const exportAnnualExcel = async () => {
    if (!selectedClassroom) return;
    
    // 1. Fetch ALL records for these students for the whole year
    const studentIds = selectedClassroom.students.map(s => s.id);
    const allRecords = await getLockedAttendanceMap(studentIds);
    
    const workbook = XLSX.utils.book_new();
    const monthsRange = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // Mar to Dec (0-indexed)
    const monthNamesDetailed = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
    
    // Annual accumulation
    const annualStats: Record<string, {asis: number, tard: number, falt: number, just: number}> = {};
    selectedClassroom.students.forEach(s => {
      annualStats[s.id] = {asis: 0, tard: 0, falt: 0, just: 0};
    });

    const levelLabel = translateLevel(selectedClassroom.level, t).toUpperCase();

    // --- HELPER FOR STYLING ---
    const applyStandardStyles = (worksheet: XLSX.WorkSheet, numCols: number, lastDataRow: number, datesCount: number) => {
      const range = XLSX.utils.decode_range(worksheet['!ref'] || "A1");
      for (let R = range.s.r; R <= range.e.r; R++) {
        for (let C = range.s.c; C <= range.e.c; C++) {
          const cellAddr = XLSX.utils.encode_cell({ r: R, c: C });
          if (!worksheet[cellAddr]) worksheet[cellAddr] = { v: "" };
          const cell = worksheet[cellAddr];
          cell.s = {
            border: {
              top: { style: "thin", color: { rgb: "BFBFBF" } },
              bottom: { style: "thin", color: { rgb: "BFBFBF" } },
              left: { style: "thin", color: { rgb: "BFBFBF" } },
              right: { style: "thin", color: { rgb: "BFBFBF" } }
            },
            alignment: { vertical: "center", horizontal: "center", wrapText: true }
          };

          if (R === 0) {
            cell.s.font = { bold: true, sz: 14, name: "Calibri" };
            if (C === 0) cell.s.font.color = { rgb: "FF0000" };
            if (C === 1) { cell.s.font.sz = 16; cell.s.fill = { fgColor: { rgb: "FFFFFF" } }; }
            if (C === numCols - 1) cell.s.font.color = { rgb: "FFAA00" };
          }
          if (R >= 1 && R <= 3) {
            cell.s.font = { bold: true, sz: 12 };
            if (C === 1) cell.s.alignment.horizontal = "center";
          }
          if (R === 4) { // MONTH NAMES ROW
            cell.s.font = { bold: true, sz: 12, color: { rgb: "366092" } };
            cell.s.fill = { fgColor: { rgb: "F8F9FA" } };
          }
          if (R === 5) { // DAY LETTERS
            cell.s.font = { bold: true, sz: 10 };
            cell.s.fill = { fgColor: { rgb: "F2F2F2" } };
          }
          if (R === 6) { // DAY NUMBERS + ATTENDANCE NAMES
            cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
            cell.s.fill = { fgColor: { rgb: "366092" } };
            if (C >= numCols - 6) {
              const colors = ["FFF2CC", "F4CCCC", "EAD1DC", "DDEBF7", "FCE5CD", "FFFFFF"];
              cell.s.fill = { fgColor: { rgb: colors[C - (numCols - 6)] || "FFFFFF" } };
              if (C >= numCols - 6 && C <= numCols - 1) cell.s.font.color = { rgb: "000000" };
            }
          }
          if (R >= 7 && R < lastDataRow) {
            if (C === 1) cell.s.alignment.horizontal = "left";
            if (C >= 2 && C < 2 + datesCount) cell.s.alignment.horizontal = "center";
            if (C === numCols - 3) { cell.s.numFmt = "0%"; cell.s.alignment.horizontal = "center"; }
            if (C === numCols - 4 && cell.v === "ALERTA") {
              cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
              cell.s.fill = { fgColor: { rgb: "C00000" } };
            }
          }
        }
      }
      worksheet['!cols'] = [
        { wch: 6 }, { wch: 42 },
        ...Array(datesCount).fill({ wch: 4 }),
        { wch: 6 }, { wch: 6 }, { wch: 10 }, { wch: 6 }, { wch: 10 }, { wch: 12 }, { wch: 20 }
      ];
      worksheet['!freeze'] = { xSplit: 2, ySplit: 7 };
    };

    // --- 2. COLLECT ALL WORKING DATES + MONTH GROUPS ---
    const allWorkingDates: string[] = [];
    const monthGroups: { label: string, count: number }[] = [];
    
    monthsRange.forEach(mIdx => {
      let count = 0;
      const daysInMonth = new Date(yearInput, mIdx + 1, 0).getDate();
      for (let i = 1; i <= daysInMonth; i++) {
        const d = new Date(yearInput, mIdx, i);
        if (d.getDay() !== 0 && d.getDay() !== 6) {
          count++;
          allWorkingDates.push(`${yearInput}-${String(mIdx + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`);
        }
      }
      if (count > 0) {
        monthGroups.push({ label: monthNamesDetailed[mIdx], count });
      }
    });

    // --- 3. CONSOLIDATED SHEET ---
    const consDayLabels = allWorkingDates.map(dateStr => {
      const [y, m, d] = dateStr.split('-').map(Number);
      return dayNames[new Date(y, m - 1, d, 12, 0, 0).getDay()];
    });
    const monthNamesHeader = ["", "", ...monthGroups.flatMap(g => [g.label.toUpperCase(), ...Array(g.count - 1).fill("")])];
    const consHeaders = ["N°", "APELLIDOS Y NOMBRES", ...allWorkingDates.map(d => d.split('-')[2]), "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"];
    
    const consData = selectedClassroom.students.map((student, idx) => {
      let mP = 0, mT = 0, mF = 0, mJ = 0;
      const attRow = allWorkingDates.map(date => {
        const record = allRecords[student.id]?.[date];
        if (!record) return "";
        const status = record.status;
        if (status === 'PRESENT') { mP++; annualStats[student.id].asis++; return 'P'; }
        if (status === 'LATE' || status === 'JUSTIFIED_LATE') { mT++; annualStats[student.id].tard++; return status === 'LATE' ? 'T' : 'TJ'; }
        if (status === 'ABSENT') { mF++; annualStats[student.id].falt++; return 'F'; }
        if (status === 'JUSTIFIED_ABSENCE') { mJ++; annualStats[student.id].just++; return 'J'; }
        return "";
      });
      const total = mP + mT + mF + mJ;
      const pct = total > 0 ? (mP + mJ) / total : 0;
      const fAbsPct = total > 0 ? Math.round((mF / total) * 100) : 0;
      const mFValue = `${mF} [${fAbsPct}%]`;
      return [idx + 1, student.name.toUpperCase(), ...attRow, mP, mT, mFValue, mJ, pct, mF > 5 ? "ALERTA" : "", student.parentPhone || ""];
    });

    const consSheetData = [
      ["❤️❤️", `REPORTE CONSOLIDADO ANUAL ${yearInput} - NIVEL ${levelLabel}`, "", "", "", "", "☀️"],
      ["", "I.E. FE Y ALEGRIA 52"],
      ["", `SECCION: ${gradeDisplay[selectedClassroom.grade] || selectedClassroom.grade} "${selectedClassroom.section}"`],
      ["", `CURSO: ${selectedClassroom.course || 'AULA GENERAL'}`],
      monthNamesHeader,
      ["N°", "APELLIDOS Y NOMBRES", ...consDayLabels, "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"],
      consHeaders,
      ...consData
    ];

    const consWs = XLSX.utils.aoa_to_sheet(consSheetData);
    
    // Setup Merges for Consolidated
    const baseMerges = [
      { s: { r: 0, c: 1 }, e: { r: 0, c: consHeaders.length - 2 } },
      { s: { r: 1, c: 1 }, e: { r: 1, c: consHeaders.length - 2 } },
      { s: { r: 2, c: 1 }, e: { r: 2, c: consHeaders.length - 2 } },
      { s: { r: 3, c: 1 }, e: { r: 3, c: consHeaders.length - 2 } }
    ];
    
    let currentCol = 2;
    monthGroups.forEach(g => {
      baseMerges.push({
        s: { r: 4, c: currentCol },
        e: { r: 4, c: currentCol + g.count - 1 }
      });
      currentCol += g.count;
    });
    
    consWs['!merges'] = baseMerges;
    applyStandardStyles(consWs, consHeaders.length, 7 + consData.length, allWorkingDates.length);
    XLSX.utils.book_append_sheet(workbook, consWs, "CONSOLIDADO");

    // --- 4. INDIVIDUAL MONTHS ---
    monthsRange.forEach(mIdx => {
      const dates: string[] = [];
      const daysInMonth = new Date(yearInput, mIdx + 1, 0).getDate();
      for (let i = 1; i <= daysInMonth; i++) {
        const d = new Date(yearInput, mIdx, i);
        if (d.getDay() !== 0 && d.getDay() !== 6) {
          dates.push(`${yearInput}-${String(mIdx + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`);
        }
      }
      if (dates.length === 0) return;

      const mDayLabels = dates.map(ds => dayNames[new Date(ds + 'T12:00:00').getDay()]);
      const mHeaders = ["N°", "APELLIDOS Y NOMBRES", ...dates.map(d => d.split('-')[2]), "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"];
      
      const mData = selectedClassroom.students.map((student, idx) => {
        let mP = 0, mT = 0, mF = 0, mJ = 0;
        const attRow = dates.map(date => {
          const record = allRecords[student.id]?.[date];
          if (!record) return "";
          if (record.status === 'PRESENT') { mP++; return 'P'; }
          if (record.status === 'LATE' || record.status === 'JUSTIFIED_LATE') { mT++; return record.status === 'LATE' ? 'T' : 'TJ'; }
          if (record.status === 'ABSENT') { mF++; return 'F'; }
          if (record.status === 'JUSTIFIED_ABSENCE') { mJ++; return 'J'; }
          return "";
        });
        const total = mP + mT + mF + mJ;
        const pct = total > 0 ? (mP + mJ) / total : 0;
        return [idx + 1, student.name.toUpperCase(), ...attRow, mP, mT, mF, mJ, pct, mF > 2 ? "ALERTA" : "", student.parentPhone || ""];
      });

      const mSheetData = [
        ["❤️❤️", `CONTROL MENSUAL: ${monthNamesDetailed[mIdx].toUpperCase()} ${yearInput}`, "", "", "", "", "☀️"],
        ["", "I.E. FE Y ALEGRIA 52"],
        ["", `SECCION: ${gradeDisplay[selectedClassroom.grade] || selectedClassroom.grade} "${selectedClassroom.section}"`],
        ["", `CURSO: ${selectedClassroom.course || 'AULA GENERAL'}`],
        [],
        ["N°", "APELLIDOS Y NOMBRES", ...mDayLabels, "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"],
        mHeaders,
        ...mData
      ];

      const mWs = XLSX.utils.aoa_to_sheet(mSheetData);
      mWs['!merges'] = [
        { s: { r: 0, c: 1 }, e: { r: 0, c: mHeaders.length - 2 } },
        { s: { r: 1, c: 1 }, e: { r: 1, c: mHeaders.length - 2 } },
        { s: { r: 2, c: 1 }, e: { r: 2, c: mHeaders.length - 2 } },
        { s: { r: 3, c: 1 }, e: { r: 3, c: mHeaders.length - 2 } }
      ];
      applyStandardStyles(mWs, mHeaders.length, 7 + mData.length, dates.length);
      XLSX.utils.book_append_sheet(workbook, mWs, monthNamesDetailed[mIdx].toUpperCase());
    });

    // --- 5. ANNUAL SUMMARY ---
    const summaryHeaders = ["N°", "ESTUDIANTE", "TOTAL ASISTENCIAS (P)", "TOTAL TARDANZAS (T)", "TOTAL FALTAS (F)", "TOTAL JUSTIFICADOS (J)", "PROMEDIO ANUAL %"];
    const summaryRows = selectedClassroom.students.map((student, idx) => {
      const s = annualStats[student.id];
      const total = s.asis + s.tard + s.falt + s.just;
      const pct = total > 0 ? Math.round(((s.asis + s.just) / total) * 100) : 0;
      return [idx + 1, student.name.toUpperCase(), s.asis, s.tard, s.falt, s.just, `${pct}%`];
    });
    
    const summaryWs = XLSX.utils.aoa_to_sheet([
        ["❤️❤️", `REPORTE ANUAL DE ASISTENCIA - ${yearInput}`, "", "", "", "", "☀️"], 
        ["", `AULA: ${selectedClassroom.grade} "${selectedClassroom.section}" - ${selectedClassroom.course || 'GENERAL'}`],
        [], 
        summaryHeaders, 
        ...summaryRows
    ]);

    summaryWs['!cols'] = [{ wch: 6 }, { wch: 45 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(workbook, summaryWs, "RESUMEN ANUAL");

    XLSX.writeFile(workbook, `REPORTE_ANUAL_${selectedClassroom.grade}_${selectedClassroom.section}_${yearInput}.xlsx`);
  };

  // Helper to group dates into Weeks for the UI
  const weeks = useMemo(() => {
    const groupsMap = new Map<number, string[]>();
    if (sheetState.dates.length === 0) return [];

    sheetState.dates.forEach((dateString) => {
        // Safe parsing to avoid timezone shifts
        const [y, m, dNum] = dateString.split('-').map(Number);
        const date = new Date(y, m - 1, dNum, 12, 0, 0);

        // Find the first day of the month
        const firstDay = new Date(y, m - 1, 1, 12, 0, 0);
        
        // JS Sunday is 0, Monday is 1... We want Monday = 1, Sunday = 7
        const firstDayWeekday = firstDay.getDay() === 0 ? 7 : firstDay.getDay(); 
        
        const dayOfMonth = date.getDate();
        const offsetDate = dayOfMonth + firstDayWeekday - 1;
        const weekNum = Math.ceil(offsetDate / 7);

        if (!groupsMap.has(weekNum)) {
            groupsMap.set(weekNum, []);
        }
        groupsMap.get(weekNum)!.push(dateString);
    });
    
    const sortedWeeks = Array.from(groupsMap.keys()).sort((a, b) => a - b);
    return sortedWeeks.map(weekNum => ({
        name: `SEMANA ${weekNum}`,
        dates: groupsMap.get(weekNum)!
    }));
  }, [sheetState.dates]);

  // FIX: Safe date parsing that doesn't use new Date(iso) directly to avoid timezone shifts
  const getDayLabel = (iso: string) => {
      const days = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
      const [y, m, d] = iso.split('-').map(Number);
      // Construct date using Noon to avoid Midnight timezone shifts
      const date = new Date(y, m - 1, d, 12, 0, 0);
      return days[date.getDay()];
  };

  const getDayNumber = (iso: string) => {
      return iso.split('-')[2];
  };
  
  const formatDateLabel = (iso: string) => {
      const [y, m, d] = iso.split('-');
      return `${d}/${m}`;
  };

  const weekGroups = useMemo(() => {
    const groups: { label: string; count: number }[] = [];
    if (!sheetState.dates.length) return groups;

    let currentCount = 0;
    sheetState.dates.forEach((dateStr, index) => {
      const date = new Date(dateStr + 'T12:00:00');
      const day = date.getDay(); 

      if (day === 1 && currentCount > 0) {
        groups.push({ label: `Semana ${groups.length + 1}`, count: currentCount });
        currentCount = 1;
      } else {
        currentCount++;
      }

      if (index === sheetState.dates.length - 1) {
        groups.push({ label: `Semana ${groups.length + 1}`, count: currentCount });
      }
    });
    return groups;
  }, [sheetState.dates]);

  const getDayName = (iso: string) => {
      const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      const [y, m, d] = iso.split('-').map(Number);
      const date = new Date(y, m - 1, d, 12, 0, 0); // Noon
      return days[date.getDay()];
  };

  const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

  const getStatusBadge = (status: RequestStatus) => {
    switch(status) {
        case RequestStatus.APPROVED: return <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-xs font-bold flex items-center gap-1"><CheckCircle size={12}/> Aprobado</span>;
        case RequestStatus.PENDING: return <span className="bg-yellow-100 text-yellow-700 px-2 py-1 rounded text-xs font-bold flex items-center gap-1"><Clock size={12}/> Pendiente</span>;
        case RequestStatus.REJECTED: return <span className="bg-red-100 text-red-700 px-2 py-1 rounded text-xs font-bold flex items-center gap-1"><AlertTriangle size={12}/> Rechazado</span>;
    }
  };

  return (
    <div className="space-y-6 sheet-container">
        
        {/* Header */}
        <div className="flex justify-between items-center">
            <div>
                <h1 className="text-2xl font-bold flex items-center gap-2">
                    {t('teacher.panel_docente')}
                    <HelpTooltip text="Administre los registros de asistencia de sus estudiantes dictados. Los cambios se guardan de forma segura." />
                </h1>
                <p className="text-gray-500">{t('teacher.gestion_aulas')}</p>
            </div>
            {(activeTab !== 'sheet_editor' && activeTab !== 'sheet_viewer') && (
                <div className="flex bg-white rounded-lg p-1 border border-gray-200">
                    <button onClick={() => setActiveTab('classrooms')} className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === 'classrooms' ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:bg-gray-50'}`}>{t('teacher.mis_aulas')}</button>
                    <button onClick={() => setActiveTab('create')} className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === 'create' ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:bg-gray-50'}`}><Plus size={16} className="inline mr-1"/> {t('teacher.nueva_aula')}</button>
                </div>
            )}
        </div>

        {/* --- CLASSROOMS TAB --- */}
        {activeTab === 'classrooms' && (
            <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {myRequests.filter(req => (!req.type || req.type === RequestType.CREATE_CLASSROOM) && req.status !== RequestStatus.REJECTED).length === 0 ? (
                    <div className="col-span-full text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                        <p className="text-gray-400">{t('teacher.no_aulas')}</p>
                        <button onClick={() => setActiveTab('create')} className="mt-4 text-primary-600 hover:underline">{t('teacher.crear_primera')}</button>
                    </div>
                ) : (
                    myRequests.filter(req => (!req.type || req.type === RequestType.CREATE_CLASSROOM) && req.status !== RequestStatus.REJECTED).map(req => (
                        <div key={req.id} className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <h3 className="font-bold text-lg">{req.grade} "{req.section}"</h3>
                                    <p className="text-sm font-semibold text-primary-700">{req.course || t('teacher.aula_general')}</p>
                                    <span className="text-xs text-gray-500 uppercase font-semibold">{translateLevel(req.level, t)}</span>
                                </div>
                                {getStatusBadge(req.status)}
                            </div>
                            <div className="flex items-center gap-2 text-sm text-gray-600 mb-4">
                                <FileText size={16}/> {req.students.length} {t('teacher.alumnos_inscritos')}
                            </div>
                            {req.status === RequestStatus.APPROVED && (
                                <div className="space-y-2">
                                    <button 
                                        onClick={() => { setSelectedClassroom(req); setActiveTab('sheet_editor'); }}
                                        className="w-full py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 flex items-center justify-center gap-2"
                                    >
                                        <Clock size={16}/> {t('teacher.control_asistencia')}
                                    </button>
                                </div>
                            )}
                        </div>
                    ))
                )}
            </div>
            </div>
        )}

        {/* --- SHEET EDITOR TAB --- */}
        {activeTab === 'sheet_editor' && selectedClassroom && (
            <div className="space-y-4 animate-fade-in">
                <div className="flex items-center justify-between">
                    <button onClick={() => setActiveTab('classrooms')} className="flex items-center gap-1 text-gray-500 hover:text-gray-800 text-sm font-medium">
                        <ChevronLeft size={16}/> {t('layout.volver')}
                    </button>
                    <div className="flex gap-2">
                        {/* NEW: Button to request adding a student */}
                        <button onClick={() => setIsAddStudentModalOpen(true)} className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-medium hover:bg-blue-100 flex items-center gap-1.5">
                            <UserPlus size={14}/> {t('teacher.solicitar_alumno')}
                        </button>
                        <button onClick={() => setActiveTab('sheet_viewer')} className="px-3 py-1.5 bg-primary-soft text-primary-700 border border-primary-200 rounded-lg text-xs font-medium hover:bg-primary-100 flex items-center gap-1.5">
                            <Eye size={14}/> {t('teacher.vista_alumnos')}
                        </button>
                    </div>
                </div>

                {/* Institution Info Header */}
                <div className="bg-white p-3 rounded-xl shadow-sm border-t-4 border-primary-600">
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-[11px]">
                        <div className="flex items-center gap-1.5"><span className="font-black text-primary-700 uppercase">{t('teacher.institucion')}:</span> <span className="bg-gray-50 px-2 py-0.5 rounded border text-gray-700">Fe y Alegría 52</span></div>
                        <div className="flex items-center gap-1.5"><span className="font-black text-primary-700 uppercase">{t('teacher.docente')}:</span> <span className="bg-gray-50 px-2 py-0.5 rounded border text-gray-700">{selectedClassroom.teacherName}</span></div>
                        <div className="flex items-center gap-1.5"><span className="font-black text-primary-700 uppercase">{t('teacher.curso')}:</span> <span className="bg-gray-50 px-2 py-0.5 rounded border text-gray-700 font-bold">{selectedClassroom.course || t('teacher.aula_general')}</span></div>
                        <div className="flex items-center gap-1.5"><span className="font-black text-primary-700 uppercase">{t('teacher.nivel')}:</span> <span className="bg-gray-50 px-2 py-0.5 rounded border text-gray-700">{translateLevel(selectedClassroom.level, t)}</span></div>
                        <div className="flex items-center gap-1.5"><span className="font-black text-primary-700 uppercase">{t('teacher.grado_seccion')}:</span> <span className="bg-gray-50 px-2 py-0.5 rounded border text-gray-700">{selectedClassroom.grade} "{selectedClassroom.section}"</span></div>
                    </div>
                </div>

                {/* Controls Bar */}
                <div className="bg-white p-2 rounded-xl shadow-sm border border-gray-100 flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px] bg-gray-50 p-1.5 rounded-lg border">
                        <Search size={16} className="text-gray-400"/>
                        <input 
                            placeholder={t('teacher.buscar')}
                            className="bg-transparent outline-none text-xs w-full text-gray-700"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    
                    <div className="flex items-center gap-2 bg-gray-50 p-1.5 rounded-lg border">
                        <span className="text-[10px] font-bold text-gray-500 uppercase">{t('teacher.generar_mes')}:</span>
                        <select 
                            className="text-[11px] bg-white border rounded px-1.5 py-0.5 text-gray-700"
                            value={monthSelect}
                            onChange={(e) => setMonthSelect(parseInt(e.target.value))}
                        >
                            {monthNames.map((m, i) => (
                                <option key={i} value={i}>{m}</option>
                            ))}
                        </select>
                        <input 
                            type="number" 
                            className="text-[11px] bg-white border rounded px-1.5 py-0.5 w-14 text-gray-700"
                            value={yearInput}
                            onChange={(e) => setYearInput(parseInt(e.target.value))}
                        />
                        <button onClick={generateMonthDates} className="bg-primary-600 text-white p-1 rounded hover:bg-primary-700"><CalendarIcon size={14}/></button>
                    </div>

                    {lastDeleted && (
                        <button 
                            onClick={handleUndoDelete}
                            className="flex items-center gap-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1.5 rounded-lg border border-blue-200 animate-fade-in"
                        >
                            <RotateCcw size={14}/> {t('teacher.deshacer')}
                        </button>
                    )}

                    <div className="w-px h-6 bg-gray-200"></div>

                    <button onClick={exportExcel} className="flex items-center gap-1.5 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 px-2 py-1.5 rounded-lg border border-green-200" title="Reporte del mes actual">
                        <Download size={14}/> {t('teacher.excel_mes')}
                    </button>
                    <button onClick={exportAnnualExcel} className="flex items-center gap-1.5 text-xs font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 px-2 py-1.5 rounded-lg border border-purple-200" title="Reporte consolidado de todo el año">
                        <FileSpreadsheet size={14}/> {t('teacher.reporte_anual')}
                    </button>
                </div>

                {/* Marcado Rápido Box */}
                <div className="bg-gradient-to-r from-amber-50 to-orange-50/50 p-3 rounded-xl border border-amber-100 flex flex-wrap items-center gap-4 shadow-sm animate-fade-in">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-amber-500 text-white rounded-lg">
                            <CheckCircle size={16} />
                        </div>
                        <div>
                            <h4 className="text-xs font-bold text-amber-900 uppercase">Marcado Rápido</h4>
                            <p className="text-[10px] text-amber-700 font-medium">Registra asistencia masiva en segundos</p>
                        </div>
                    </div>

                    <div className="h-8 w-px bg-amber-200/60 hidden md:block"></div>

                    <div className="flex flex-wrap items-center gap-3">
                        {/* Selector de modo */}
                        <div className="flex bg-white border border-amber-200 rounded-lg p-0.5">
                            <button
                                type="button"
                                onClick={() => setBulkMode('day')}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold uppercase transition-all ${
                                    bulkMode === 'day' 
                                        ? 'bg-amber-500 text-white shadow-sm' 
                                        : 'text-amber-700 hover:bg-amber-50'
                                }`}
                            >
                                Por Día
                            </button>
                            <button
                                type="button"
                                onClick={() => setBulkMode('month')}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold uppercase transition-all ${
                                    bulkMode === 'month' 
                                        ? 'bg-amber-500 text-white shadow-sm' 
                                        : 'text-amber-700 hover:bg-amber-50'
                                }`}
                            >
                                Todo el Mes
                            </button>
                        </div>

                        {/* Selector de fecha (solo si modo es "Por Día") */}
                        {bulkMode === 'day' && (
                            <div className="flex items-center gap-1.5 bg-white border border-amber-200 rounded-lg px-2 py-1">
                                <span className="text-[10px] font-bold text-gray-500 uppercase">Fecha:</span>
                                <select
                                    value={bulkDate}
                                    onChange={(e) => setBulkDate(e.target.value)}
                                    className="text-xs bg-transparent border-none outline-none font-medium text-gray-700 cursor-pointer"
                                >
                                    {sheetState.dates.map(date => (
                                        <option key={date} value={date}>
                                            {formatDateLabel(date)} ({getDayName(date)})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Selector de estado (P / T / F) */}
                        <div className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg px-3 py-1">
                            <span className="text-[10px] font-bold text-gray-500 uppercase mr-1">Asistencia:</span>
                            <div className="flex gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setBulkStatus('P')}
                                    className={`w-6 h-6 rounded-full text-xs font-black transition-all border ${
                                        bulkStatus === 'P'
                                            ? 'bg-green-600 border-green-600 text-white'
                                            : 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                                    }`}
                                    title="Presente"
                                >
                                    P
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setBulkStatus('T')}
                                    className={`w-6 h-6 rounded-full text-xs font-black transition-all border ${
                                        bulkStatus === 'T'
                                            ? 'bg-amber-500 border-amber-500 text-white'
                                            : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                                    }`}
                                    title="Tardanza"
                                >
                                    T
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setBulkStatus('F')}
                                    className={`w-6 h-6 rounded-full text-xs font-black transition-all border ${
                                        bulkStatus === 'F'
                                            ? 'bg-red-500 border-red-500 text-white'
                                            : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                                    }`}
                                    title="Falta"
                                >
                                    F
                                </button>
                            </div>
                        </div>

                        {/* Botón Aplicar */}
                        <button
                            type="button"
                            onClick={() => setShowBulkConfirmModal(true)}
                            className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-sm border border-amber-700 flex items-center gap-1 transition-all"
                        >
                            <Save size={13} />
                            Aplicar Marcado
                        </button>
                    </div>
                </div>

                {/* Main Grid Visor Panorámico */}
                <div className={`transition-all duration-300 ${tableViewMode === 'fullscreen' ? 'fixed inset-4 z-[100] bg-gray-50 rounded-xl shadow-2xl border border-gray-300 flex flex-col overflow-hidden' : 'relative'}`}>
                    <div className={`flex justify-between items-center mb-2 ${tableViewMode === 'fullscreen' ? 'p-3 bg-white border-b border-gray-200 shadow-sm' : ''}`}>
                        {tableViewMode === 'fullscreen' ? (
                            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                                <Maximize size={20} className="text-primary-600"/> Visor Panorámico de Asistencia
                            </h3>
                        ) : <div></div>}
                        <div className="flex justify-end gap-2 ml-auto">
                            <button 
                                onClick={() => setTableViewMode(prev => prev === 'expanded' ? 'normal' : 'expanded')} 
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${tableViewMode === 'expanded' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-200'}`}
                                title="Ampliar altura de la tabla sin salir de la página"
                            >
                                <ArrowUpDown size={14}/> {tableViewMode === 'expanded' ? 'Contraer Altura' : 'Expandir Altura'}
                            </button>
                            <button 
                                onClick={() => setTableViewMode(prev => prev === 'fullscreen' ? 'normal' : 'fullscreen')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${tableViewMode === 'fullscreen' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-200'}`}
                                title="Ver tabla en modalidad expandida para ver todos los alumnos y días"
                            >
                                {tableViewMode === 'fullscreen' ? <Minimize size={14}/> : <Maximize size={14}/>} 
                                {tableViewMode === 'fullscreen' ? 'Cerrar Pantalla Completa' : 'Visor Pantalla Completa'}
                            </button>
                        </div>
                    </div>

                    <div className={`bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto overflow-y-auto ${
                        tableViewMode === 'fullscreen' 
                            ? 'flex-1' 
                            : (tableViewMode === 'expanded' ? 'max-h-[85vh]' : 'max-h-[450px]')
                    }`}>
                    <table className="w-full text-sm border-collapse">
                        <thead className="sticky top-0 z-30">
                            <tr className="bg-gray-100 border-b border-gray-200">
                                <th rowSpan={2} className="p-3 text-center sticky left-0 top-0 bg-gray-100 z-40 border-r border-gray-200 border-b w-12 text-gray-700">{t('teacher.n')}</th>
                                <th rowSpan={2} className="p-3 text-left sticky left-12 top-0 bg-gray-100 z-40 border-r border-gray-200 border-b min-w-[200px] text-gray-700">{t('teacher.estudiante')}</th>
                                {weekGroups.map((g, i) => (
                                    <th key={i} colSpan={g.count} className="p-1 px-4 text-center border-r border-gray-200 text-[10px] font-black text-primary-700 uppercase bg-primary-50/50 border-b sticky top-0 z-30">
                                        {g.label}
                                    </th>
                                ))}
                            </tr>
                            <tr className="bg-gray-50 border-b border-gray-200">
                                {sheetState.dates.map(date => (
                                    <th key={date} className="p-2 min-w-[50px] text-center border-r border-red-100/50 group relative sticky top-[25px] bg-gray-50 z-20">
                                        <div className="flex flex-col items-center">
                                            <span className="text-[10px] text-gray-500 uppercase font-bold">{getDayName(date)}</span>
                                            <span className="text-xs font-medium text-gray-600">{formatDateLabel(date)}</span>
                                        </div>
                                        <button
                                            onClick={() => handleDeleteDate(date)}
                                            className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20 hover:bg-red-700 hover:scale-110 shadow-sm"
                                            title="Eliminar día"
                                        >
                                            <X size={10} strokeWidth={3}/>
                                        </button>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {sheetState.students
                                .filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()))
                                .map((student, idx) => {
                                    const isPendingRemoval = pendingRemovalIds.includes(student.id);
                                    return (
                                <tr key={student.id} className={`border-b border-gray-100 hover:bg-gray-50 group/row ${isPendingRemoval ? 'bg-yellow-50' : ''}`}>
                                    <td className={`p-3 text-center font-bold text-gray-400 sticky left-0 z-10 border-r border-gray-200 group-hover/row:bg-red-50 transition-colors ${isPendingRemoval ? 'bg-yellow-50' : 'bg-white'}`}>
                                        {idx + 1}
                                    </td>
                                    <td className={`p-3 sticky left-12 z-10 border-r border-gray-200 font-medium text-gray-700 group-hover/row:bg-red-50 transition-colors ${isPendingRemoval ? 'bg-yellow-50' : 'bg-white'}`}>
                                        <div className="flex justify-between items-center group/edit">
                                            <div className="flex flex-col">
                                                <span className="flex items-center gap-2">
                                                    {student.name}
                                                    {isPendingRemoval && <span className="text-[10px] bg-yellow-200 text-yellow-800 px-2 py-0.5 rounded-full font-bold">Pendiente Retiro</span>}
                                                </span>
                                                {student.dni && <span className="text-[10px] text-gray-400 font-normal">DNI: {student.dni}</span>}
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button 
                                                    onClick={() => initiateRemoveStudent(student.id)} 
                                                    className="p-1 text-gray-300 hover:text-red-600 hover:bg-red-50 rounded-full opacity-0 group-hover/edit:opacity-100 transition-all font-bold"
                                                    title="Eliminar alumno"
                                                >
                                                    <Trash2 size={14}/>
                                                </button>
                                                <button 
                                                    onClick={() => handleEditStudent(student.id)} 
                                                    className="p-1 text-gray-300 hover:text-blue-600 hover:bg-blue-50 rounded-full opacity-0 group-hover/edit:opacity-100 transition-all font-bold"
                                                    title="Editar datos del alumno"
                                                >
                                                    <Edit2 size={14}/>
                                                </button>
                                            </div>
                                        </div>
                                    </td>
                                    {sheetState.dates.map(date => {
                                        const val = student.att[date];
                                        const lockedInfo = student.lockedDates?.[date];
                                        const noteText = student.justifications?.[date];
                                        
                                        return (
                                    <td key={date} className="p-1 text-center border-r border-red-100/30 relative min-w-[140px]">
                                                {lockedInfo?.locked ? (
                                                    <div className="flex items-center justify-center h-full w-full py-1 text-gray-400 cursor-not-allowed">
                                                        <div className="flex flex-col items-center group relative">
                                                            <Lock size={14} className="text-red-400 mb-1"/>
                                                            <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-1 rounded">{val}</span>
                                                            {noteText && (
                                                                <div className="absolute bottom-full mb-2 hidden group-hover:block bg-black text-white text-xs rounded p-2 z-50 w-48 text-left shadow-lg pointer-events-none">
                                                                    <div className="font-bold text-yellow-300 mb-1">Nota de {lockedInfo.roleLabel || (lockedInfo.role === 'TEACHER' ? 'Docente' : lockedInfo.role === 'AUXILIARY' ? 'Auxiliar' : 'Personal')} ({lockedInfo.by}):</div>
                                                                    {noteText}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="relative flex gap-1 justify-center">
                                                        <button onClick={() => handleAttClick(student.id, date, 'P')} className={`ptf-btn ${val === 'P' ? 'sel-p' : ''}`} title="Presente">P</button>
                                                        <div className="relative group/tardanza">
                                                            <button onClick={() => handleAttClick(student.id, date, 'T')} className={`ptf-btn ${val === 'T' ? 'sel-t' : ''}`} title="Tardanza">T</button>
                                                            {val === 'T' && (
                                                                <button 
                                                                    onClick={() => handleAddTardanzaNote(student.id, date)}
                                                                    className="absolute -top-6 left-1/2 -translate-x-1/2 bg-white hover:bg-amber-50 text-amber-500 border border-amber-200 rounded-full w-5 h-5 flex items-center justify-center shadow-lg opacity-0 group-hover/tardanza:opacity-100 transition-opacity duration-200 z-30 cursor-pointer"
                                                                    title="Motivo / Descripción de Tardanza"
                                                                >
                                                                    <MessageSquare size={10} className="stroke-[2.5]" />
                                                                </button>
                                                            )}
                                                        </div>
                                                        <button onClick={() => handleAttClick(student.id, date, 'F')} className={`ptf-btn ${val === 'F' ? 'sel-f' : ''}`} title="Falta">F</button>
                                                        <button onClick={() => handleAttClick(student.id, date, 'J')} className={`ptf-btn ${val === 'J' ? 'sel-fj' : ''}`} title="Justificación (Agregar Nota)">J</button>
                                                        
                                                        {noteText && (
                                                            <div className="absolute -top-1 -right-1 group z-10">
                                                                <div className="w-2 h-2 bg-purple-500 rounded-full shadow-sm cursor-help"></div>
                                                                <div className="absolute top-2 right-0 hidden group-hover:block bg-white text-gray-700 text-xs rounded p-2 border border-gray-200 shadow-xl w-40 text-left z-50">
                                                                    <div className="font-bold text-purple-600 text-[10px] uppercase mb-1 flex items-center gap-1">
                                                                        <MessageSquare size={10}/> {t('teacher.nota_guardada')}:
                                                                    </div>
                                                                    "{noteText}"
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>
                </div>

                <div className="border-t-4 border-primary-600 bg-white rounded-xl shadow-sm p-4 overflow-x-auto">
                    <h3 className="font-bold text-sm text-primary-700 mb-3 uppercase flex items-center gap-2">
                        <BarChart3 size={18}/> {t('teacher.estadisticas')}
                    </h3>
                    <div className="flex gap-3 pb-2">
                        {sheetState.students
                            .filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()))
                            .map(s => {
                                const stats = calcStats(s);
                                return (
                                    <div key={s.id} className="min-w-[160px] bg-gray-50 p-3 rounded-lg border border-gray-100 flex flex-col items-center">
                                        <div className="font-bold text-gray-700 text-[10px] text-center mb-1 truncate w-full" title={s.name}>{s.name}</div>
                                        <div className="text-2xl font-black text-primary-600 mb-2">{stats.pct}%</div>
                                        <div className="grid grid-cols-2 gap-1.5 w-full text-[9px]">
                                            <div className="flex flex-col items-center bg-white p-1 rounded border border-gray-50"><span className="text-gray-400 font-bold uppercase">{t('teacher.asist')}</span> <span className="font-bold text-green-700">{stats.asis}</span></div>
                                            <div className="flex flex-col items-center bg-white p-1 rounded border border-gray-50"><span className="text-gray-400 font-bold uppercase">{t('teacher.faltas')}</span> <span className="font-bold text-red-700">{stats.falt}</span></div>
                                            <div className="flex flex-col items-center bg-white p-1 rounded border border-gray-50"><span className="text-gray-400 font-bold uppercase">{t('teacher.tard')}</span> <span className="font-bold text-yellow-700">{stats.tard}</span></div>
                                            <div className="flex flex-col items-center bg-white p-1 rounded border border-gray-50"><span className="text-gray-400 font-bold uppercase">{t('teacher.just')}</span> <span className="font-bold text-purple-700">{stats.just}</span></div>
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                </div>
            </div>
        )}

        {/* ... (Existing JSX for Sheet Viewer and Quick Attendance skipped for brevity, keeping structure) ... */}
        {/* --- SHEET VIEWER TAB (Vista de Alumnos/Padres) --- */}
        {activeTab === 'sheet_viewer' && selectedClassroom && (
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <button onClick={() => setActiveTab('sheet_editor')} className="flex items-center gap-1 text-gray-500 hover:text-gray-800 text-sm font-medium">
                        <ChevronLeft size={16}/> {t('teacher.volver_editor')}
                    </button>
                    <div className="bg-primary-50 px-4 py-2 rounded-lg border border-primary-100 flex items-center gap-3">
                        <span className="text-sm font-bold text-primary-800 flex items-center gap-2">
                            {isLocked ? <span className="text-red-600">🔒 {t('teacher.bloqueadas')}</span> : <span className="text-green-700">🔓 {t('teacher.desbloqueadas')}</span>}
                        </span>
                        <button onClick={toggleLock} className="text-xs bg-white border border-gray-300 px-2 py-1 rounded hover:bg-gray-50 text-gray-600">
                            {isLocked ? t('teacher.desbloquear') : t('teacher.bloquear')}
                        </button>
                    </div>
                </div>

                <div className="text-center">
                     <h1 className="text-3xl font-extrabold text-primary-600 mb-1">Fe y Alegría 52</h1>
                     <p className="text-gray-500 text-sm mb-4">"Año de la recuperación y consolidación de la economía peruana"</p>
                </div>

                {/* --- MONTH SELECTOR & LOAD BTN (Requested Feature) --- */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <h2 className="text-2xl font-bold text-red-600">
                             {monthNames[monthSelect]} {yearInput}
                        </h2>
                        
                        <div className="flex items-center gap-2 bg-gray-50 p-2 rounded-lg border border-gray-200">
                             <select 
                                className="bg-white border border-gray-300 rounded px-3 py-1.5 text-sm font-medium outline-none focus:ring-1 focus:ring-red-500 text-gray-700"
                                value={monthSelect}
                                onChange={(e) => setMonthSelect(parseInt(e.target.value))}
                            >
                                {monthNames.map((m, i) => (
                                    <option key={i} value={i}>{m}</option>
                                ))}
                            </select>
                            <input 
                                type="number" 
                                className="w-20 bg-white border border-gray-300 rounded px-3 py-1.5 text-sm font-medium outline-none focus:ring-1 focus:ring-red-500 text-gray-700"
                                value={yearInput}
                                onChange={(e) => setYearInput(parseInt(e.target.value))}
                            />
                            <button 
                                onClick={generateMonthDates}
                                className="bg-red-700 text-white px-4 py-1.5 rounded text-sm font-bold hover:bg-red-800 transition-colors shadow-sm"
                            >
                                {t('teacher.cargar_mes')}
                            </button>
                        </div>
                    </div>
                </div>

                {isLocked && (
                    <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded flex items-center justify-center gap-2">
                        🔒 {t('teacher.msg_bloqueadas')}
                    </div>
                )}

                {/* Main Grid Visor Panorámico en Vista Simplificada */}
                <div className={`transition-all duration-300 ${tableViewMode === 'fullscreen' ? 'fixed inset-4 z-[100] bg-gray-50 rounded-xl shadow-2xl border border-gray-300 flex flex-col overflow-hidden' : 'relative'}`}>
                    <div className={`flex justify-between items-center mb-2 ${tableViewMode === 'fullscreen' ? 'p-3 bg-white border-b border-gray-200 shadow-sm' : ''}`}>
                         {tableViewMode === 'fullscreen' ? (
                            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                                <Maximize size={20} className="text-primary-600"/> Visor Panorámico de Asistencia
                            </h3>
                        ) : <div></div>}
                        <div className="flex justify-end gap-2 ml-auto">
                            <button 
                                onClick={() => setTableViewMode(prev => prev === 'expanded' ? 'normal' : 'expanded')} 
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${tableViewMode === 'expanded' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-200'}`}
                                title="Ampliar altura de la tabla sin salir de la página"
                            >
                                <ArrowUpDown size={14}/> {tableViewMode === 'expanded' ? 'Contraer Altura' : 'Expandir Altura'}
                            </button>
                            <button 
                                onClick={() => setTableViewMode(prev => prev === 'fullscreen' ? 'normal' : 'fullscreen')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${tableViewMode === 'fullscreen' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-200'}`}
                                title="Ver tabla en modalidad expandida para ver todos los alumnos y días"
                            >
                                {tableViewMode === 'fullscreen' ? <Minimize size={14}/> : <Maximize size={14}/>} 
                                {tableViewMode === 'fullscreen' ? 'Cerrar Pantalla Completa' : 'Visor Pantalla Completa'}
                            </button>
                        </div>
                    </div>

                    <div className={`bg-white rounded-xl shadow border border-gray-100 overflow-x-auto overflow-y-auto ${
                        tableViewMode === 'fullscreen' 
                            ? 'flex-1' 
                            : (tableViewMode === 'expanded' ? 'max-h-[85vh]' : 'max-h-[450px]')
                    }`}>
                    <table className="w-full text-sm border-collapse">
                        <thead className="sticky top-0 z-30">
                            {/* --- WEEKS GROUPING HEADER (Requested Feature) --- */}
                            <tr className="bg-gray-100 border-b border-gray-200">
                                <th rowSpan={2} className="p-3 text-center font-bold text-gray-600 sticky left-0 top-0 bg-gray-100 z-40 border-r border-gray-200 border-b w-12 uppercase text-[10px]">
                                    {t('teacher.n')}
                                </th>
                                <th rowSpan={2} className="p-3 text-left font-bold text-gray-600 sticky left-12 top-0 bg-gray-100 z-40 border-r border-gray-200 border-b w-64 min-w-[200px] uppercase text-[10px]">
                                    {t('teacher.estudiante')}
                                </th>
                                {weekGroups.map((group, idx) => (
                                    <th 
                                        key={idx} 
                                        colSpan={group.count} 
                                        className="py-1 text-center font-black text-red-700 bg-red-50/50 border-r border-red-100 uppercase tracking-wider text-[10px] sticky top-0 z-30 border-b"
                                    >
                                        {group.label}
                                    </th>
                                ))}
                            </tr>
                            <tr className="bg-white border-b border-gray-200">
                                {sheetState.dates.map(date => (
                                    <th key={date} className="p-2 min-w-[50px] text-center border-r border-red-100/50 sticky top-[25px] bg-white z-20">
                                        <div className="flex flex-col items-center leading-tight">
                                            <span className="text-[10px] text-gray-500 font-bold uppercase">{getDayLabel(date)}</span>
                                            <span className="text-xs font-bold text-gray-700">{getDayNumber(date)}</span>
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {sheetState.students.map((student, idx) => {
                                const isPendingRemoval = pendingRemovalIds.includes(student.id);
                                return (
                                <tr key={student.id} className={`border-b border-gray-100 hover:bg-gray-50 group/row ${isPendingRemoval ? 'bg-yellow-50' : ''}`}>
                                    <td className={`p-3 font-semibold text-gray-400 text-center sticky left-0 z-10 border-r border-gray-100 group-hover/row:bg-red-50 transition-colors ${isPendingRemoval ? 'bg-yellow-50' : 'bg-white'}`}>{idx + 1}</td>
                                    <td className={`p-3 font-semibold text-gray-700 sticky left-12 z-10 border-r border-gray-100 group-hover/row:bg-red-50 transition-colors ${isPendingRemoval ? 'bg-yellow-50' : 'bg-white'}`}>
                                        <div className="flex flex-col">
                                            <span className="flex items-center gap-2">
                                                {student.name}
                                                {isPendingRemoval && <span className="text-[10px] bg-yellow-200 text-yellow-800 px-2 py-0.5 rounded-full font-bold">Pendiente Retiro</span>}
                                            </span>
                                            {student.dni && <span className="text-[10px] text-gray-400 font-normal">DNI: {student.dni}</span>}
                                        </div>
                                    </td>
                                    {sheetState.dates.map(date => {
                                        const isPresent = student.att[date] === 'P';
                                        return (
                                            <td key={date} className="p-2 text-center border-r border-red-100/30">
                                                <button 
                                                    onClick={() => handleAttClick(student.id, date, isPresent ? '' : 'P')}
                                                    disabled={isLocked || isPendingRemoval}
                                                    className={`attendance-checkbox ${isPresent ? 'checked' : ''} ${isPendingRemoval ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                >
                                                    {isPresent && <CheckCircle size={16}/>}
                                                </button>
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>
                </div>
            </div>
        )}

        {/* --- CLASSROOM CREATION TAB --- */}
        {activeTab === 'create' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-1 space-y-6">
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h3 className="font-bold text-lg mb-4 text-gray-900">{t('teacher.datos_aula')}</h3>
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-600 mb-1">{t('teacher.grado')}</label>
                                    <input 
                                        type="text" 
                                        placeholder="Ej. 5to, 3 Años"
                                        value={grade}
                                        onChange={(e) => setGrade(e.target.value)}
                                        className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-600 mb-1">{t('teacher.seccion')}</label>
                                    <input 
                                        type="text" 
                                        placeholder="Ej. A, Ositos"
                                        value={section}
                                        onChange={(e) => setSection(e.target.value)}
                                        className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h3 className="font-bold text-lg mb-4 text-gray-900">{t('teacher.agregar_alumno')}</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-400 uppercase mb-1">{t('teacher.datos_estudiante')}</label>
                                <input 
                                    type="text" 
                                    placeholder={t('teacher.apellidos_nombres')}
                                    value={newStudentName}
                                    onChange={(e) => setNewStudentName(e.target.value)}
                                    className="w-full border border-gray-300 rounded-lg p-2 text-sm mb-2 text-gray-700"
                                />
                                <input 
                                    type="text" 
                                    placeholder="DNI Estudiante (Opcional)"
                                    value={newStudentDni}
                                    onChange={(e) => setNewStudentDni(e.target.value)}
                                    className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                />
                            </div>
                            
                            <div className="space-y-3">
                                <div className="flex justify-between items-center">
                                    <label className="block text-xs font-medium text-gray-400 uppercase">{t('teacher.datos_apoderado')}</label>
                                    <button 
                                        onClick={addParentField}
                                        className="text-primary-600 hover:text-primary-700 text-xs font-bold flex items-center gap-1"
                                    >
                                        <Plus size={14}/> {t('teacher.agregar_otro')}
                                    </button>
                                </div>
                                
                                {parentsList.map((p, pIdx) => (
                                    <div key={pIdx} className="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-2 relative group">
                                        <button 
                                            type="button"
                                            onClick={(e) => { e.preventDefault(); removeParentField(pIdx); }}
                                            className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-sm hover:bg-red-600"
                                        >
                                            <X size={12}/>
                                        </button>
                                        <input 
                                            type="text" 
                                            placeholder="Nombre del Padre/Madre"
                                            value={p.name}
                                            onChange={(e) => updateParentField(pIdx, 'name', e.target.value)}
                                            className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                        />
                                        <div className="grid grid-cols-2 gap-2">
                                            <input 
                                                type="text" 
                                                placeholder="DNI (8 dígitos)"
                                                maxLength={8}
                                                value={p.dni}
                                                onChange={(e) => updateParentField(pIdx, 'dni', e.target.value.replace(/\D/g, ''))}
                                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                            />
                                            <input 
                                                type="tel" 
                                                placeholder="Teléfono (9 dígitos)"
                                                maxLength={9}
                                                value={p.phone}
                                                onChange={(e) => updateParentField(pIdx, 'phone', e.target.value.replace(/\D/g, ''))}
                                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <button 
                                onClick={handleAddManualStudent}
                                className="w-full bg-gray-100 text-gray-600 py-2 rounded-lg text-sm font-semibold hover:bg-gray-200"
                            >
                                {t('teacher.anadir_lista')}
                            </button>
                            
                            <div className="relative my-4">
                                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200"></div></div>
                                <div className="relative flex justify-center text-sm"><span className="px-2 bg-white text-gray-400">{t('teacher.importar_masivo')}</span></div>
                            </div>

                            {/* NEW: PADRON EXCEL BUTTON */}
                            <input 
                                type="file" 
                                accept=".xlsx, .xls" 
                                ref={fileInputRef} 
                                className="hidden" 
                                onChange={handleExcelUpload}
                            />
                            
                            <div className="flex gap-2">
                                <button 
                                    onClick={triggerFileInput}
                                    className="flex-1 bg-green-50 text-green-700 py-2 rounded-lg text-sm font-semibold hover:bg-green-100 flex items-center justify-center gap-2 border border-green-200"
                                    title={t('teacher.importar_excel')}
                                >
                                    <FileSpreadsheet size={16}/> {t('teacher.importar_excel')}
                                </button>
                                <button 
                                    onClick={() => setIsImportModalOpen(true)}
                                    className="flex-1 bg-blue-50 text-blue-700 py-2 rounded-lg text-sm font-semibold hover:bg-blue-100 flex items-center justify-center gap-2 border border-blue-200"
                                    title={t('teacher.pegar_texto')}
                                >
                                    <Upload size={16}/> {t('teacher.pegar_texto')}
                                </button>
                            </div>

                            <div className="mt-3 text-center">
                                <button 
                                    onClick={downloadImportTemplate}
                                    className="text-[11px] font-bold text-primary-600 hover:text-primary-700 hover:underline flex items-center justify-center gap-1.5 mx-auto bg-primary-50 px-3 py-1.5 rounded-full border border-primary-100 transition-all"
                                >
                                    <Download size={14}/> {t('teacher.no_tienes_formato')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Col: List Preview */}
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col h-full">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="font-bold text-lg text-gray-900">{t('teacher.lista_preliminar')} ({students.length})</h3>
                        {students.length > 0 && (
                            <button onClick={sortStudents} className="text-xs text-primary-600 font-medium hover:underline">
                                {t('teacher.ordenar_az')}
                            </button>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto border border-gray-200 rounded-lg bg-gray-50 p-2 max-h-[500px]">
                        {students.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-400">
                                <FileText size={48} className="mb-2 opacity-20"/>
                                <p>{t('teacher.lista_vacia')}</p>
                            </div>
                        ) : (
                            <ul className="space-y-2">
                                {students.map((student, idx) => (
                                    <li key={idx} className="bg-white p-3 rounded shadow-sm flex justify-between items-start group">
                                        <div>
                                            <div className="font-semibold text-gray-700">
                                                {idx + 1}. {student.name}
                                                {student.dni && <span className="text-xs font-normal text-gray-400 ml-2">(DNI: {student.dni})</span>}
                                            </div>
                                            {student.parents && student.parents.length > 0 ? (
                                                <div className="text-xs text-gray-400 mt-1">
                                                    {t('teacher.apoderados')}: {student.parents.map(p => p.name).join(' / ')}
                                                </div>
                                            ) : student.parent ? (
                                                <div className="text-xs text-gray-400 mt-1">
                                                    {t('teacher.apoderado')}: {student.parent.name} 
                                                </div>
                                            ) : null}
                                        </div>
                                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => moveStudent(idx, -1)} className="p-1 hover:bg-gray-100 rounded text-gray-400"><ArrowUp size={14}/></button>
                                            <button onClick={() => moveStudent(idx, 1)} className="p-1 hover:bg-gray-100 rounded text-gray-400"><ArrowDown size={14}/></button>
                                            <button onClick={() => removeStudent(idx)} className="p-1 hover:bg-red-50 rounded text-red-500 ml-2"><Trash2 size={14}/></button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="mt-4 pt-4 border-t border-gray-100 flex justify-end">
                        <button 
                            onClick={handleSubmitRequest}
                            className="bg-primary-600 text-white px-6 py-3 rounded-lg font-bold shadow-lg hover:bg-primary-700 flex items-center gap-2"
                        >
                            <Save size={18}/> {t('teacher.enviar_director')}
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* --- MODALS --- */}
        {isImportModalOpen && (
            <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6">
                    <h3 className="text-lg font-bold mb-2">Importar Lista Masiva</h3>
                    <p className="text-sm text-gray-500 mb-4">Copia y pega la lista de nombres (un alumno por línea).</p>
                    <textarea 
                        value={importText}
                        onChange={(e) => setImportText(e.target.value)}
                        placeholder="ALVAREZ PEREZ, Juan&#10;BENITEZ LOPEZ, Maria&#10;..."
                        className="w-full h-64 border border-gray-300 rounded-lg p-3 text-sm mb-4 font-mono focus:ring-2 focus:ring-primary-500 outline-none text-gray-700"
                    />
                    <div className="flex justify-end gap-3">
                        <button onClick={() => setIsImportModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium">Cancelar</button>
                        <button onClick={handleProcessImport} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700">Procesar Lista</button>
                    </div>
                </div>
            </div>
        )}

        {justificationModalOpen && (() => {
            const isTardanzaNote = currentJustificationData ? (
                currentJustificationData.pendingStatus === 'T' || 
                (sheetState.students.find(s => s.id === currentJustificationData.sid)?.att[currentJustificationData.date] === 'T')
            ) : false;
            return (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                        <h3 className={`text-lg font-bold ${isTardanzaNote ? 'text-amber-600 font-medium tracking-tight' : 'text-purple-600 font-medium tracking-tight'} mb-4`}>
                            {isTardanzaNote ? 'Motivo de la Tardanza' : 'Justificación de Inasistencia'}
                        </h3>
                        <textarea 
                            value={justificationText}
                            onChange={(e) => setJustificationText(e.target.value)}
                            placeholder={isTardanzaNote ? 'Describe el motivo o descripción de la tardanza...' : 'Describe el motivo de la justificación...'}
                            className={`w-full h-32 border border-gray-300 rounded-lg p-3 text-sm mb-4 focus:ring-2 ${isTardanzaNote ? 'focus:ring-amber-500' : 'focus:ring-purple-500'} outline-none text-gray-700`}
                        />
                        <div className="flex justify-end gap-3">
                            <button onClick={() => setJustificationModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
                            <button onClick={saveJustification} className={`px-4 py-2 ${isTardanzaNote ? 'bg-amber-600 hover:bg-amber-700' : 'bg-purple-600 hover:bg-purple-700'} text-white rounded-lg transition-colors font-medium`}>
                                {isTardanzaNote ? 'Guardar Motivo' : 'Guardar Justificación'}
                            </button>
                        </div>
                    </div>
                </div>
            );
        })()}
        
        {/* NEW MODAL: Edit Student Directly */}
        {isEditStudentModalOpen && (
            <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200 overflow-y-auto max-h-[90vh]">
                    <div className="flex justify-between items-center mb-4 border-b pb-2">
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <Edit2 size={20} className="text-blue-600"/> Editar Estudiante
                        </h3>
                        <button onClick={() => setIsEditStudentModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 text-xs text-blue-700 mb-2">
                            <p><strong>Atención:</strong> Los cambios se guardarán inmediatamente sin requerir aprobación del director.</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Nombre Completo <span className="text-gray-400 lowercase font-normal">(no modificable)</span></label>
                            <input 
                                type="text" 
                                placeholder="Apellidos y Nombres"
                                value={newStudentName}
                                disabled
                                className="w-full border border-gray-200 bg-gray-100 p-2 rounded-lg text-sm text-gray-500 font-bold cursor-not-allowed"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">DNI <span className="text-gray-400 lowercase font-normal">(no modificable)</span></label>
                            <input 
                                type="text" 
                                placeholder="DNI del Estudiante"
                                value={newStudentDni ? `****${newStudentDni.slice(-4)}` : 'No asignado'}
                                disabled
                                className="w-full border border-gray-200 bg-gray-100 p-2 rounded-lg text-sm text-gray-500 cursor-not-allowed"
                            />
                        </div>

                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <label className="block text-xs font-bold text-gray-600 uppercase">Apoderados</label>
                                <button 
                                    onClick={addParentField}
                                    className="text-primary-600 hover:text-primary-700 text-xs font-bold flex items-center gap-1"
                                >
                                    <Plus size={14}/> Agregar otro
                                </button>
                            </div>
                            
                            {parentsList.map((p, pIdx) => (
                                <div key={pIdx} className="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-2 relative">
                                        <button 
                                            type="button"
                                            onClick={(e) => { e.preventDefault(); removeParentField(pIdx); }}
                                            className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-sm hover:bg-red-600"
                                        >
                                            <X size={12}/>
                                        </button>
                                    <input 
                                        type="text" 
                                        placeholder="Padre/Madre/Tutor"
                                        value={p.name}
                                        onChange={(e) => updateParentField(pIdx, 'name', e.target.value)}
                                        className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                    />
                                    <div className="grid grid-cols-2 gap-2">
                                        <input 
                                            type="text" 
                                            placeholder="DNI (8 dígitos)"
                                            maxLength={8}
                                            value={p.dni}
                                            onChange={(e) => updateParentField(pIdx, 'dni', e.target.value.replace(/\D/g, ''))}
                                            className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                        />
                                        <input 
                                            type="tel" 
                                            placeholder="Celular (9 dígitos)"
                                            maxLength={9}
                                            value={p.phone}
                                            onChange={(e) => updateParentField(pIdx, 'phone', e.target.value.replace(/\D/g, ''))}
                                            className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                        />
                                    </div>

                                    {/* SECTION: GRANT PARENT ACCESS */}
                                    <div className="border-t pt-2 mt-2">
                                        <h4 className="font-bold text-gray-700 text-[10px] flex items-center gap-1 mb-1 uppercase">
                                            <Shield size={12}/> Acceso
                                        </h4>
                                        {p.dni && p.name ? (
                                            <div className="flex flex-col gap-2">
                                                <div className="flex flex-col gap-1 text-[10px] sm:text-xs mt-1">
                                                    <div className="bg-white px-2 border rounded py-1 whitespace-normal break-all"><strong>U:</strong> {p.dni}</div>
                                                    <div className="bg-white px-2 border rounded py-1 whitespace-normal break-all"><strong>C:</strong> {p.name.trim().split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '')}.{p.dni.slice(-4)}</div>
                                                </div>
                                                <div className="flex justify-end mt-1">
                                                    {p.hasAccount ? (
                                                        <div className="text-green-600 font-bold text-xs bg-green-50 py-1 px-3 border border-green-200 rounded">
                                                            Cuenta Creada
                                                        </div>
                                                    ) : (
                                                        <button 
                                                            type="button"
                                                            onClick={(e) => { e.preventDefault(); handleCreateParentAccount(pIdx); }}
                                                            className="bg-green-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-green-700 transition"
                                                        >
                                                            Crear Cuenta
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ) : (
                                            <p className="text-[10px] text-gray-400 italic">Falta DNI/Nombre</p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="pt-4 flex justify-end gap-3 border-t mt-2">
                            <button 
                                onClick={() => setIsEditStudentModalOpen(false)}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium"
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={handleSaveStudentChanges}
                                className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-sm font-bold flex items-center gap-2"
                            >
                                <Save size={16}/> Guardar Cambios
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* NEW MODAL: Add Single Student to Existing Class */}
        {isAddStudentModalOpen && (
            <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
                    <div className="flex justify-between items-center mb-4 border-b pb-2">
                        <h3 className="text-lg font-bold text-gray-900">Solicitar Agregar Alumno</h3>
                        <button onClick={() => setIsAddStudentModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 text-xs text-blue-700 mb-2">
                            <p><strong>Nota:</strong> Este alumno no aparecerá en la lista inmediatamente. La solicitud será enviada al Director para su aprobación.</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Nombre Completo *</label>
                            <input 
                                type="text" 
                                placeholder="Apellidos y Nombres"
                                value={newStudentName}
                                onChange={(e) => setNewStudentName(e.target.value)}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">DNI (Opcional)</label>
                            <input 
                                type="text" 
                                placeholder="DNI del Estudiante"
                                value={newStudentDni}
                                onChange={(e) => setNewStudentDni(e.target.value)}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                            />
                        </div>
                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <label className="block text-xs font-bold text-gray-600 uppercase">Apoderados</label>
                                <button 
                                    onClick={addParentField}
                                    className="text-primary-600 hover:text-primary-700 text-xs font-bold flex items-center gap-1"
                                >
                                    <Plus size={14}/> Agregar otro
                                </button>
                            </div>
                            
                            {parentsList.map((p, pIdx) => (
                                <div key={pIdx} className="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-2 relative">
                                        <button 
                                            type="button"
                                            onClick={(e) => { e.preventDefault(); removeParentField(pIdx); }}
                                            className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-sm hover:bg-red-600"
                                        >
                                            <X size={12}/>
                                        </button>
                                    <input 
                                        type="text" 
                                        placeholder="Padre/Madre/Tutor"
                                        value={p.name}
                                        onChange={(e) => updateParentField(pIdx, 'name', e.target.value)}
                                        className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                    />
                                    <div className="grid grid-cols-2 gap-2">
                                        <input 
                                            type="text" 
                                            placeholder="DNI (8 dígitos)"
                                            maxLength={8}
                                            value={p.dni}
                                            onChange={(e) => updateParentField(pIdx, 'dni', e.target.value.replace(/\D/g, ''))}
                                            className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                        />
                                        <input 
                                            type="tel" 
                                            placeholder="Celular (9 dígitos)"
                                            maxLength={9}
                                            value={p.phone}
                                            onChange={(e) => updateParentField(pIdx, 'phone', e.target.value.replace(/\D/g, ''))}
                                            className="w-full border border-gray-300 rounded-lg p-2 text-sm text-gray-700"
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="pt-4 flex justify-end gap-3">
                            <button 
                                onClick={() => setIsAddStudentModalOpen(false)}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium"
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={handleRequestAddStudent}
                                className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-sm font-bold flex items-center gap-2"
                            >
                                <Save size={16}/> Solicitar Inclusión
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* Custom Remove Student Modal */}
        {studentToRemoveId && (
            <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-2 bg-red-500"></div>
                    <h3 className="text-xl font-bold text-gray-800 mb-2">Eliminar Estudiante</h3>
                    
                    <p className="text-sm text-gray-600 mb-6">
                        ¿Está seguro que desea eliminar a "{sheetState.students.find(s => s.id === studentToRemoveId)?.name}" de la lista?
                        Esta acción <strong>quedará registrada en el sistema</strong>.
                    </p>

                    <div className="mb-6">
                        <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
                            Motivo de la eliminación (Opcional)
                        </label>
                        <input 
                            type="text" 
                            value={removeStudentReason}
                            onChange={e => setRemoveStudentReason(e.target.value)}
                            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500/20 focus:border-red-500 focus:bg-white transition-all outline-none"
                            placeholder="Ej: Se trasladó de colegio..."
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                        <button 
                            onClick={cancelRemoveStudent}
                            className="px-5 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
                        >
                            Cancelar
                        </button>
                        <button 
                            onClick={confirmRemoveStudent}
                            className="px-5 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 shadow-md shadow-red-200 rounded-xl transition-all"
                        >
                            Eliminar Estudiante
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* --- REJECTED REQUESTS MODAL --- */}
        {myRequests.filter(req => req.status === RequestStatus.REJECTED && !(req as any).teacherDismissed).map(req => {
            const modifications = (req as any).modificationHistory || [];
            const lastMod = modifications[modifications.length - 1];
            const adminName = lastMod?.updatedBy || 'el Administrador';
            const adminNotes = lastMod?.notes || 'No se proporcionó motivo adicional.';
            const isAddStudents = req.type === RequestType.ADD_STUDENTS;

            return (
                <div key={req.id} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl w-full max-w-md p-8 shadow-2xl relative overflow-hidden transform animate-in zoom-in-95 duration-200">
                        <div className="absolute top-0 left-0 w-full h-2 bg-red-500"></div>
                        
                        <div className="flex justify-center mb-6">
                            <div className="p-4 rounded-full bg-red-50 text-red-500">
                                <AlertTriangle size={36} />
                            </div>
                        </div>

                        <h3 className="text-2xl font-bold text-center text-gray-900 mb-2">
                            {isAddStudents ? 'Adición de Alumno Rechazada' : 'Creación de Aula Rechazada'}
                        </h3>
                        
                        <div className="text-center text-gray-600 mb-6 space-y-2">
                            <p>
                                {isAddStudents ? (
                                    <>La solicitud para añadir alumnos al aula <strong className="text-gray-900">{req.grade} "{req.section}"</strong> ha sido rechazada por <strong>{adminName}</strong>.</>
                                ) : (
                                    <>La solicitud para crear el aula <strong className="text-gray-900">{req.grade} "{req.section}"</strong> ha sido rechazada por <strong>{adminName}</strong>.</>
                                )}
                            </p>
                        </div>

                        {adminNotes && (
                            <div className="mb-8">
                                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 text-center">
                                    Motivo del Administrador
                                </label>
                                <div className="px-4 py-3 rounded-xl text-sm font-medium text-center bg-red-50 text-red-800 border border-red-100">
                                    {adminNotes}
                                </div>
                            </div>
                        )}

                        <button 
                            onClick={() => handleDismissRejectedClassroom(req.id)}
                            className="w-full py-3.5 bg-gray-900 text-white rounded-xl text-sm font-bold shadow-md hover:bg-black hover:shadow-lg transition-all focus:ring-4 focus:ring-gray-200"
                        >
                            Entendido / Eliminar de la lista
                        </button>
                    </div>
                </div>
            );
        })}

        {/* --- REJECTED REMOVALS MODALS --- */}
        {rejectedRemovals.map(log => {
            const adminNameMatch = log.notes?.match(/\|\|ADMIN_NAME:(.*?)\|\|/);
            const adminName = adminNameMatch ? adminNameMatch[1] : 'el Administrador';
            
            const adminNotesMatch = log.notes?.match(/\|\|ADMIN_NOTES:(.*?)$/);
            let adminNotes = adminNotesMatch ? adminNotesMatch[1] : '';

            // Fallback for older logs
            if (!adminNotes && log.notes) {
                adminNotes = log.notes.split('. Motivo Admin:')[1] || '';
            }

            const studentName = log.userName.replace('Estudiante: ', '');

            return (
                <div key={log.id} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl w-full max-w-md p-8 shadow-2xl relative overflow-hidden transform animate-in zoom-in-95 duration-200">
                        {log.status === 'Rechazado' ? (
                            <div className="absolute top-0 left-0 w-full h-2 bg-red-500"></div>
                        ) : (
                            <div className="absolute top-0 left-0 w-full h-2 bg-yellow-500"></div>
                        )}
                        
                        <div className="flex justify-center mb-6">
                            <div className={`p-4 rounded-full ${log.status === 'Rechazado' ? 'bg-red-50 text-red-500' : 'bg-yellow-50 text-yellow-500'}`}>
                                <AlertTriangle size={36} />
                            </div>
                        </div>

                        <h3 className="text-2xl font-bold text-center text-gray-900 mb-2">
                            {log.status === 'Rechazado' ? 'Retiro Rechazado' : 'Retiro en Revisión'}
                        </h3>
                        
                        <div className="text-center text-gray-600 mb-6 space-y-2">
                            <p>
                                {log.status === 'Rechazado'
                                    ? `La solicitud para retirar al estudiante`
                                    : `La solicitud de retiro del estudiante`
                                } <strong className="text-gray-900">{studentName}</strong> {log.status === 'Rechazado' ? 'ha sido denegada' : 'se encuentra pendiente'} por <strong>{adminName}</strong>.
                            </p>
                            {log.status === 'Rechazado' && (
                                <p className="text-sm mt-3 font-semibold">El estudiante permanecerá en la lista de su aula con normalidad.</p>
                            )}
                        </div>

                        {adminNotes && (
                            <div className="mb-8">
                                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 text-center">
                                    Motivo del Administrador
                                </label>
                                <div className={`px-4 py-3 rounded-xl text-sm font-medium text-center ${log.status === 'Rechazado' ? 'bg-red-50 text-red-800 border border-red-100' : 'bg-yellow-50 text-yellow-800 border border-yellow-100'}`}>
                                    "{adminNotes}"
                                </div>
                            </div>
                        )}

                        <div className="flex justify-center">
                            <button 
                                onClick={() => handleDismissRejectedRemoval(log.id)}
                                className={`w-full px-6 py-3 rounded-xl font-bold text-white shadow-md transition-all ${
                                    log.status === 'Rechazado'
                                        ? 'bg-red-600 hover:bg-red-700 shadow-red-200'
                                        : 'bg-yellow-600 hover:bg-yellow-700 shadow-yellow-200'
                                }`}
                            >
                                Entendido
                            </button>
                        </div>
                    </div>
                </div>
            );
        })}

        {/* Custom Confirmation Modal for Marcado Rápido */}
        {showBulkConfirmModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-gray-100 overflow-hidden transform scale-100 transition-all text-left">
              <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gradient-to-r from-amber-50 to-orange-50">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-amber-500 text-white rounded-lg">
                    <CheckCircle size={18} />
                  </span>
                  <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">Confirmar Marcado Rápido</h3>
                </div>
                <button 
                  onClick={() => setShowBulkConfirmModal(false)}
                  className="text-gray-400 hover:text-gray-600 font-bold"
                >
                  <X size={18} />
                </button>
              </div>
              
              <div className="p-5 space-y-4">
                <div className="flex items-start gap-3 bg-amber-50 p-3 rounded-xl border border-amber-100">
                  <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={20} />
                  <p className="text-xs text-amber-900 font-medium leading-relaxed">
                    ¿Estás seguro de marcar a todos los alumnos como <strong className="text-amber-950">"{bulkStatus === 'P' ? 'Presente' : bulkStatus === 'T' ? 'Tardanza' : 'Falta'}"</strong> {bulkMode === 'day' ? `para el día ${formatDateLabel(bulkDate)}` : 'para todos los días generados de este mes'}? 
                  </p>
                </div>
                
                <p className="text-xs text-gray-500 leading-relaxed">
                  Esta acción actualizará de forma masiva a los alumnos que no tengan la asistencia bloqueada o que no tengan solicitudes de retiro pendientes.
                </p>
              </div>

              <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowBulkConfirmModal(false)}
                  className="px-4 py-2 text-xs font-bold text-gray-500 hover:bg-gray-100 rounded-lg border border-gray-200 transition-all uppercase"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setShowBulkConfirmModal(false);
                    const res = await handleBulkMark(bulkMode, bulkDate, bulkStatus);
                    if (res && res.success) {
                      setBulkNotification({ type: 'success', text: res.message });
                    } else if (res) {
                      setBulkNotification({ type: 'err', text: res.message });
                    }
                  }}
                  className="px-4 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg border border-amber-700 shadow-sm flex items-center gap-1.5 transition-all uppercase"
                >
                  <Save size={14} />
                  Confirmar y Aplicar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Floating Toast Notification for Marcado Rápido */}
        {bulkNotification && (
          <div className="fixed bottom-5 right-5 z-50 animate-bounce-short">
            <div className={`p-4 rounded-xl shadow-lg border flex items-center gap-3 max-w-sm ${
              bulkNotification.type === 'success' 
                ? 'bg-green-50 border-green-200 text-green-950' 
                : 'bg-red-50 border-red-200 text-red-950'
            }`}>
              <div className={`p-1 rounded-full ${bulkNotification.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {bulkNotification.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
              </div>
              <div className="flex-1 text-left">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{bulkNotification.type === 'success' ? 'Éxito' : 'Error'}</p>
                <p className="text-xs font-semibold">{bulkNotification.text}</p>
              </div>
              <button onClick={() => setBulkNotification(null)} className="text-gray-400 hover:text-gray-600 font-bold text-lg leading-none">×</button>
            </div>
          </div>
        )}

    </div>
  );
};
