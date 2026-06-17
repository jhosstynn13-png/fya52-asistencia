
import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx-js-style';
import { User, AttendanceStatus, EducationLevel, ClassroomRequest, AttendanceRecord } from '@/backend/types';
import { Check, MoreHorizontal, Clock, XCircle, AlertTriangle, FileText, X, Settings, Baby, Book, GraduationCap, ArrowRight, Search, RefreshCw, FileSpreadsheet, Maximize, Minimize } from 'lucide-react';
import { useAuxiliaryDashboard } from '@/frontend/hooks/useAuxiliaryDashboard';
import { useLanguage } from '@/frontend/contexts/LanguageContext';
import { HelpTooltip } from '../components/HelpTooltip';

export const AuxiliaryDashboard: React.FC<{ user: User }> = ({ user }) => {
  const { t } = useLanguage();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const {
    students,
    filteredStudents, // Use filtered list
    searchTerm, setSearchTerm,
    date, setDate,
    attendanceMap,
    saving,
    modalOpen, setModalOpen,
    selectedStudent,
    justification, setJustification,
    selectedModalStatus, setSelectedModalStatus,
    handleQuickStatus,
    openActionModal,
    handleModalSubmit,
    assignedLevel,
    handleLevelSelect,
    handleChangeLevel,
    classrooms,
    selectedClassroomId, setSelectedClassroomId,
    loadData,
    activeTab, setActiveTab,
    reportViewMode, setReportViewMode,
    selectedReportClassroom, setSelectedReportClassroom,
    rangeAttendanceMap,
    loadRangeAttendance,
    toggleMarkInRange,
    reportSearchTerm, setReportSearchTerm,
    filteredClassrooms,
    selectedGradeFilter, setSelectedGradeFilter,
    selectedSectionFilter, setSelectedSectionFilter
  } = useAuxiliaryDashboard(user);

  const getMonthWorkingDays = (selectedDate: string) => {
    const dates: string[] = [];
    const labels: string[] = [];
    const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
    
    const [year, month] = selectedDate.split('-').map(Number);
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    
    for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
      const dayOfWeek = d.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Skip Sunday (0) and Saturday (6)
        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dates.push(dateStr);
        labels.push(dayNames[dayOfWeek]);
      }
    }
    
    return { dates, labels };
  };

  const { dates: REPORT_DATES, labels: REPORT_DAY_LABELS } = getMonthWorkingDays(date);

  const exportToExcel = async () => {
    if (!selectedReportClassroom) return;

    // Load data if not present
    const currentRangeMap = await loadRangeAttendance(REPORT_DATES);

    const workbook = XLSX.utils.book_new();

    // === 1. Preparar datos ===
    const headers = [
      "N°",
      "APELLIDOS Y NOMBRES",
      ...REPORT_DATES.map(d => d.split('-')[2]),
      "P", "T", "F", "%", "ESTADO", "TELÉFONO (CELULAR(APODERADO))"
    ];

    const dayLabelsRow = [
      "", "",
      ...REPORT_DAY_LABELS,
      "", "", "", "", "", ""
    ];

      const data = selectedReportClassroom.students.map((student, index) => {
        const stats = getStudentRangeStats(student.id, currentRangeMap);
        const attendanceRow = REPORT_DATES.map(d => {
          const record = currentRangeMap[student.id]?.[d];
          return getMarkLabel(record?.status) || "";
        });

      return [
        index + 1,
        student.name.toUpperCase(),           // uppercase como en tu ejemplo
        ...attendanceRow,
        stats.p,
        stats.t,
        stats.f,
        stats.percentage / 100,               // número para formato % real
        stats.alerta ? "ALERTA" : "",
        stats.alerta ? (
          student.parents && student.parents.length > 0 
            ? student.parents.map(p => p.phone).filter(Boolean).join(' / ')
            : (student.parent?.phone || "FALTA DATOS")
        ) : ""
      ];
    });

    const totalsRow = [
      "",
      "Total Asistencias",
      ...REPORT_DATES.map(d => {
        let dailyPresent = 0;
        selectedReportClassroom.students.forEach(s => {
          if (currentRangeMap[s.id]?.[d]?.status === AttendanceStatus.PRESENT) dailyPresent++;
        });
        return dailyPresent;
      }),
      "", "", "", "", "", ""
    ];

    const levelLabel = getLevelLabel().toUpperCase();

    // === 2. Estructura de la hoja con diseño visual ===
    const worksheetData = [
      ["❤️❤️", `CONTROL DE ASISTENCIA DE LOS ESTUDIANTES - NIVEL ${levelLabel}`, "", "", "", "", "", "", "", "", "", "", "", "", "☀️", "", "", "", ""],
      ["", "I.E. FE Y ALEGRIA 52", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
      ["", `SECCION: ${gradeDisplay[selectedReportClassroom.grade] || selectedReportClassroom.grade} "${selectedReportClassroom.section}"`, "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
      [], // fila vacía
      ["N°", "APELLIDOS Y NOMBRES", ...REPORT_DAY_LABELS, "P", "T", "F", "%", "ESTADO"], // fila días (L M M J V)
      headers, // fila con números de fecha + resumen
      ...data,
      [], // separador
      totalsRow
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

    const numCols = headers.length; // total de columnas
    const lastDataRow = 5 + data.length; // fila donde terminan los estudiantes

    // ====================== MERGES ======================
    worksheet['!merges'] = [
      { s: { r: 0, c: 1 }, e: { r: 0, c: numCols - 3 } }, // Título principal (colspan)
      { s: { r: 1, c: 1 }, e: { r: 1, c: numCols - 1 } }, // I.E. FE Y ALEGRÍA
      { s: { r: 2, c: 1 }, e: { r: 2, c: numCols - 1 } }  // Sección
    ];

    // ====================== ANCHO DE COLUMNAS ======================
    worksheet['!cols'] = [
      { wch: 6 },                    // N°
      { wch: 42 },                   // Apellidos y Nombres (más ancho)
      ...Array(REPORT_DATES.length).fill({ wch: 6 }), // días
      { wch: 10 }, { wch: 10 }, { wch: 10 }, // P T F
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

        // === Fila 0: Título con emojis ===
        if (R === 0) {
          cell.s.font = { bold: true, sz: 14, name: "Calibri" };
          if (C === 0) cell.s.font.color = { rgb: "FF0000" }; // ❤️
          if (C === 1) {
            cell.s.font.sz = 16;
            cell.s.fill = { fgColor: { rgb: "FFFFFF" } };
          }
          if (C === numCols - 3) cell.s.font.color = { rgb: "FFAA00" }; // ☀️
        }

        // === Filas 1 y 2: Institución y Sección ===
        if (R === 1 || R === 2) {
          cell.s.font = { bold: true, sz: 12 };
          if (C === 1) cell.s.alignment.horizontal = "center";
        }

        // === Fila 4: Iniciales de días (L M M J V) ===
        if (R === 4) {
          cell.s.font = { bold: true, sz: 11 };
          cell.s.fill = { fgColor: { rgb: "F0F0F0" } };
        }

        // === Fila 5: Encabezados fuertes ===
        if (R === 5) {
          cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
          cell.s.fill = { fgColor: { rgb: "366092" } }; // azul oscuro como ribbon de Excel
          if (C >= numCols - 5) { // columnas de resumen
            const colors = ["D9EAD3", "FFF2CC", "F4CCCC", "FCE5CD", "FFFFFF"];
            cell.s.fill = { fgColor: { rgb: colors[C - (numCols - 5)] } };
            cell.s.font.color = { rgb: "000000" };
          }
        }

        // === Datos de estudiantes ===
        if (R >= 6 && R < lastDataRow) {
          if (C === 1) { // nombre
            cell.s.alignment.horizontal = "left";
          }
          if (C >= 2 && C < 2 + REPORT_DATES.length) {
            cell.s.alignment.horizontal = "center";
          }
          if (C === numCols - 4) { // columna %
            cell.s.numFmt = "0%";
            cell.s.alignment.horizontal = "center";
          }
          if (C === numCols - 1 && cell.v === "ALERTA") { // ALERTA en rojo
            cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
            cell.s.fill = { fgColor: { rgb: "C00000" } };
          }
        }

        // === Fila de totales ===
        if (R === lastDataRow + 1) {
          cell.s.font = { bold: true };
          cell.s.fill = { fgColor: { rgb: "DDEBF7" } };
        }
      }
    }

    // Congelar panel superior (encabezados)
    worksheet['!freeze'] = { xSplit: 2, ySplit: 6, topLeftCell: "C7", activePane: "bottomRight" };

    // Agregar hoja y descargar
    XLSX.utils.book_append_sheet(workbook, worksheet, "Asistencia");

    const currentMonthName = new Date().toLocaleString('es-ES', { month: 'long' }).toUpperCase();
    const currentYear = new Date().getFullYear();
    const filename = `ASISTENCIA_${currentMonthName}_${currentYear}_${selectedReportClassroom.grade}_${selectedReportClassroom.section}.xlsx`;
    XLSX.writeFile(workbook, filename);
  };

  const exportAllToExcel = async () => {
    if (!filteredClassrooms || filteredClassrooms.length === 0) return;

    // Load data for the whole year
    const yearInput = Number(date.substring(0, 4)) || new Date().getFullYear();
    const monthsRange = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // Mar to Dec (0-indexed)
    const monthNamesDetailed = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

    const monthGroups = [];
    const allWorkingDates = [];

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

    const currentRangeMap = await loadRangeAttendance(allWorkingDates);

    const workbook = XLSX.utils.book_new();

    const applyStandardStyles = (worksheet, numCols, lastDataRow, datesCount) => {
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
          if (R === 4) { 
            cell.s.font = { bold: true, sz: 12, color: { rgb: "366092" } };
            cell.s.fill = { fgColor: { rgb: "F8F9FA" } };
          }
          if (R === 5) { 
            cell.s.font = { bold: true, sz: 10 };
            cell.s.fill = { fgColor: { rgb: "F2F2F2" } };
          }
          if (R === 6) { 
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
      worksheet['!freeze'] = { xSplit: 2, ySplit: 7, topLeftCell: "C8", activePane: "bottomRight" };
    };

    const levelLabel = getLevelLabel().toUpperCase();

    const consDayLabels = allWorkingDates.map(dateStr => {
      const [y, m, d] = dateStr.split('-').map(Number);
      return dayNames[new Date(y, m - 1, d, 12, 0, 0).getDay()];
    });
    const monthNamesHeader = ["", "", ...monthGroups.flatMap(g => [g.label.toUpperCase(), ...Array(g.count - 1).fill("")])];
    const consHeaders = ["N°", "APELLIDOS Y NOMBRES", ...allWorkingDates.map(d => d.split('-')[2]), "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"];

    filteredClassrooms.forEach(classroom => {
      const data = classroom.students.map((student, idx) => {
        let mP = 0, mT = 0, mF = 0, mJ = 0;
        const attRow = allWorkingDates.map(date => {
          const record = currentRangeMap[student.id]?.[date];
          if (!record) return "";
          const status = record.status;
          if (status === AttendanceStatus.PRESENT) { mP++; return 'P'; }
          if (status === AttendanceStatus.LATE || status === AttendanceStatus.JUSTIFIED_LATE) { mT++; return status === AttendanceStatus.LATE ? 'T' : 'TJ'; }
          if (status === AttendanceStatus.ABSENT) { mF++; return 'F'; }
          if (status === AttendanceStatus.JUSTIFIED_ABSENCE) { mJ++; return 'J'; }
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
        ["", `SECCION: ${classroom.grade} "${classroom.section}"`],
        ["", `CURSO: ${classroom.course || 'AULA GENERAL'}`],
        monthNamesHeader,
        ["N°", "APELLIDOS Y NOMBRES", ...consDayLabels, "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"],
        consHeaders,
        ...data
      ];

      const consWs = XLSX.utils.aoa_to_sheet(consSheetData);
      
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
      applyStandardStyles(consWs, consHeaders.length, 7 + data.length, allWorkingDates.length);

      const rawSheetName = `${classroom.grade} "${classroom.section}"`;
      let sheetName = rawSheetName.replace(/[:\\/?*[\]]/g, '').substring(0, 31).trim();
      if (!sheetName) sheetName = 'Asistencia';
      
      let finalName = sheetName;
      let counter = 1;
      while (workbook.SheetNames.includes(finalName)) {
        finalName = `${sheetName.substring(0, 27)} (${counter})`;
        counter++;
      }
      
      XLSX.utils.book_append_sheet(workbook, consWs, finalName);
    });

    const filename = `ASISTENCIA_CONSOLIDADO_ANUAL_${yearInput}_NIVEL_${levelLabel}.xlsx`;
    XLSX.writeFile(workbook, filename);
  };

  const getMarkLabel = (status?: AttendanceStatus) => {
    if (status === AttendanceStatus.PRESENT) return 'P';
    if (status === AttendanceStatus.ABSENT || status === AttendanceStatus.JUSTIFIED_ABSENCE) return 'F';
    if (status === AttendanceStatus.LATE || status === AttendanceStatus.JUSTIFIED_LATE) return 'T';
    return null;
  };

  const getMarkCellStyle = (status?: AttendanceStatus) => {
    const label = getMarkLabel(status);
    if (label === 'P') return 'bg-green-100 text-green-700 border-green-300';
    if (label === 'F') return 'bg-red-100 text-red-700 border-red-300';
    if (label === 'T') return 'bg-yellow-100 text-yellow-700 border-yellow-300';
    return 'bg-white hover:bg-gray-50';
  };

  const getStudentRangeStats = (studentId: string, customMap?: Record<string, Record<string, AttendanceRecord>>) => {
    let p = 0, f = 0, t = 0;
    const studentAttendance = (customMap || rangeAttendanceMap)[studentId] || {};
    
    REPORT_DATES.forEach(d => {
      const status = studentAttendance[d]?.status;
      const label = getMarkLabel(status);
      if (label === 'P') p++;
      else if (label === 'F') f++;
      else if (label === 'T') t++;
    });

    const totalDays = REPORT_DATES.length;
    const percentage = totalDays === 0 ? 0 : Math.round((p / totalDays) * 100);
    const alerta = f > 2;
    
    return { p, f, t, percentage, alerta };
  };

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
  };

  // --- LEVEL SELECTION SCREEN ---
  if (!assignedLevel) {
      return (
          <div className="max-w-4xl mx-auto p-8">
              <div className="bg-white rounded-2xl shadow-xl p-8 text-center animate-fade-in">
                  <h1 className="text-3xl font-bold text-gray-900 mb-4">Bienvenido/a, {user.firstName}</h1>
                  <p className="text-gray-500 mb-8 text-lg">Para comenzar, selecciona el nivel educativo que gestionarás.</p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-1 gap-6">
                      <button 
                        onClick={() => handleLevelSelect(EducationLevel.PRIMARY)}
                        className="p-6 border-2 border-gray-100 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all group text-left"
                      >
                          <div className="bg-blue-100 p-4 rounded-full w-fit mb-4 group-hover:bg-blue-200">
                              <Book size={32} className="text-blue-600"/>
                          </div>
                          <h3 className="text-xl font-bold text-gray-800 mb-1">Primaria</h3>
                          <p className="text-sm text-gray-500">1ro a 6to Grado</p>
                      </button>
                  </div>
              </div>
          </div>
      );
  }

  // --- DASHBOARD HELPERS ---
  const getStatusIcon = (status: AttendanceStatus) => {
    switch (status) {
      case AttendanceStatus.PRESENT: return <Check className="text-blue-600" size={16} />;
      case AttendanceStatus.LATE: return <Clock className="text-yellow-600" size={16} />;
      case AttendanceStatus.JUSTIFIED_LATE: return <Clock className="text-yellow-600" size={16} />; 
      case AttendanceStatus.ABSENT: return <XCircle className="text-red-600" size={16} />;
      case AttendanceStatus.JUSTIFIED_ABSENCE: return <AlertTriangle className="text-orange-600" size={16} />;
      default: return null;
    }
  };

  const getStatusLabel = (status: AttendanceStatus) => {
    switch (status) {
      case AttendanceStatus.PRESENT: return "Presente";
      case AttendanceStatus.LATE: return "Tardanza";
      case AttendanceStatus.JUSTIFIED_LATE: return "Tardanza Justificada (TJ)";
      case AttendanceStatus.ABSENT: return "Falta";
      case AttendanceStatus.JUSTIFIED_ABSENCE: return "Falta Justificada (FJ)";
      default: return "";
    }
  };

  const getLevelLabel = () => {
      switch(assignedLevel) {
          case EducationLevel.PRIMARY: return "Primaria";
      }
  };

  const getLevelColor = () => {
      switch(assignedLevel) {
          case EducationLevel.PRIMARY: return "text-blue-700 bg-blue-50 border-blue-200";
      }
  };

  const uniqueGrades = classrooms.length > 0 ? (Array.from(new Set(classrooms.map((c) => String(c.grade)))) as string[])
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })) : [];
  const uniqueSections = classrooms.length > 0 ? (Array.from(new Set(classrooms.map((c) => String(c.section)))) as string[])
    .sort() : [];

  const visibleClassrooms = classrooms.filter(c => {
    if (selectedGradeFilter !== "all" && c.grade !== selectedGradeFilter) return false;
    if (selectedSectionFilter !== "all" && c.section !== selectedSectionFilter) return false;
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* --- TAB NAVIGATION --- */}
      <div className="flex bg-white p-1 rounded-xl shadow-sm border border-gray-100">
        <button 
          onClick={() => setActiveTab('registration')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all ${activeTab === 'registration' ? 'bg-primary-600 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}
        >
          <Check size={18}/>
          {t('auxiliary.registro_diario')}
        </button>
        <button 
          onClick={() => setActiveTab('reports')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all ${activeTab === 'reports' ? 'bg-primary-600 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}
        >
          <FileText size={18}/>
          {t('auxiliary.reportes_aulas')}
        </button>
      </div>

      {activeTab === 'registration' && (
        <React.Fragment>
          <div className="bg-white p-4 md:p-6 rounded-xl shadow-sm border border-gray-100 relative md:sticky top-0 z-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    {t('auxiliary.registro_asistencia_aulas')}
                    <HelpTooltip text="Seleccione el grado y la sección correspondiente para emitir y/o consolidar registros masivos de las aulas."/>
                </h1>
                <div className="flex items-center gap-2 mt-1">
                    <p className="text-gray-500 text-sm">{t('auxiliary.auxiliar')}: {user.name}</p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase ${getLevelColor()}`}>
                        {getLevelLabel()}
                    </span>
                    <button 
                        onClick={handleChangeLevel}
                        className="text-xs text-gray-400 hover:text-gray-600 underline ml-2"
                    >
                        ({t('auxiliary.cambiar')})
                    </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={loadData}
                  className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-all"
                  title={t('auxiliary.actualizar_datos')}
                >
                  <RefreshCw size={18} />
                </button>
                <label className="text-sm font-medium text-gray-700">{t('auxiliary.fecha')}:</label>
                <input 
                  type="date" 
                  value={date} 
                  onChange={(e) => setDate(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                />
              </div>
            </div>

            {/* --- SEARCH BAR --- */}
            <div className="mt-4 relative">
                 <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search size={18} className="text-gray-400"/>
                 </div>
                 <input 
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={`${t('auxiliary.buscar_estudiante')} ${getLevelLabel()}...`}
                    className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                 />
             </div>

            {/* --- CLASSROOM SELECTOR WITH GRADE & SECTION FILTERS (STICKY) --- */}
            {classrooms.length > 0 && (
              <div className="mt-4 space-y-3">
                <div className="space-y-3 p-3 bg-gray-50 rounded-xl border border-gray-150 animate-fade-in text-left">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 tracking-wider">
                        📅 {t('auxiliary.grado') || 'Grado'}:
                      </label>
                      <select
                        value={selectedGradeFilter}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedGradeFilter(val);
                          if (val !== "all" && selectedClassroomId !== "all") {
                            const sel = classrooms.find(c => c.id === selectedClassroomId);
                            if (sel && sel.grade !== val) {
                              setSelectedClassroomId("all");
                            }
                          }
                        }}
                        className="w-full text-xs bg-white border border-gray-200 rounded-lg p-2 font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all cursor-pointer"
                      >
                        <option value="all">🎓 Todos los Grados</option>
                        {uniqueGrades.map((grade) => (
                          <option key={grade} value={grade}>
                            {grade}° Grado
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 tracking-wider">
                        🗂️ {t('auxiliary.seccion') || 'Sección'}:
                      </label>
                      <select
                        value={selectedSectionFilter}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedSectionFilter(val);
                          if (val !== "all" && selectedClassroomId !== "all") {
                            const sel = classrooms.find(c => c.id === selectedClassroomId);
                            if (sel && sel.section !== val) {
                              setSelectedClassroomId("all");
                            }
                          }
                        }}
                        className="w-full text-xs bg-white border border-gray-200 rounded-lg p-2 font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all cursor-pointer"
                      >
                        <option value="all">🔍 Todas las Secciones</option>
                        {uniqueSections.map((section) => (
                          <option key={section} value={section}>
                            Sección "{section}"
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Classroom Buttons (Filtered) - NON-STICKY SO IT SCROLLS AWAY */}
          {classrooms.length > 0 && (
            <div className="bg-white px-4 md:px-6 py-4 rounded-xl shadow-sm border border-gray-100 my-4">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">
                  {t('auxiliary.filtrar_aula_docente')}:
                </p>
                <div className="flex flex-nowrap md:flex-wrap overflow-x-auto overflow-y-auto max-h-48 md:overflow-visible gap-2 pb-2 -mx-2 px-2 md:max-h-none scrollbar-thin scrollbar-thumb-gray-200">
                  <button
                    onClick={() => setSelectedClassroomId("all")}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all border shrink-0 ${
                      selectedClassroomId === "all"
                        ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300'
                    }`}
                  >
                    {t('auxiliary.todos_estudiantes')}
                    {selectedGradeFilter !== "all" || selectedSectionFilter !== "all" ? " (Filtrados)" : ""}
                  </button>
                  {visibleClassrooms.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setSelectedClassroomId(c.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all border shrink-0 ${
                        selectedClassroomId === c.id
                          ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300'
                      }`}
                    >
                      <span className="opacity-70 mr-1">{c.grade}{c.section}</span>
                      {c.course} - <span className="italic">{c.teacherName}</span>
                    </button>
                  ))}
                  {visibleClassrooms.length === 0 && (
                    <p className="text-xs text-gray-400 py-1.5 px-3 italic animate-pulse">
                      No hay aulas con esta combinación de filtros.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {students.length === 0 ? (
            <div className="p-10 text-center">
                <p className="text-gray-400 mb-2">{t('auxiliary.no_estudiantes_nivel')} {getLevelLabel()}.</p>
                <p className="text-sm text-gray-400">{t('auxiliary.listas_actualizaran')}</p>
            </div>
        ) : filteredStudents.length === 0 ? (
            <div className="p-10 text-center">
                <p className="text-gray-400 mb-2">{t('auxiliary.no_resultados')} "{searchTerm}".</p>
            </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{t('auxiliary.estudiante')}</th>
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{t('auxiliary.aula_docente')}</th>
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase text-center">{t('auxiliary.acciones')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredStudents.map((student) => {
                const record = attendanceMap[student.id];
                const currentStatus = record?.status;
                const isSaving = saving[student.id];

                // Find the specific classroom this student record belongs to
                const classroom = classrooms.find(c => c.students.some(s => s.id === student.id));

                return (
                  <tr key={student.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-medium text-gray-900">{student.name}</span>
                        {record ? (
                          <div className="flex items-center gap-3 mt-1">
                             <span className="text-xs font-bold text-gray-700 flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded-md">
                              {getStatusIcon(currentStatus!)}
                              {getStatusLabel(currentStatus!)}
                            </span>
                            <span className="text-xs text-gray-500 flex items-center gap-0.5">
                              <Clock size={12}/> {record.timestamp}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400 mt-1 italic">{t('auxiliary.sin_registro')}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-700 bg-gray-100 px-2 py-1 rounded">
                            {student.grade} "{student.section}"
                          </span>
                          {classroom && (
                             <span className="text-[10px] font-semibold text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-100">
                               {classroom.course}
                             </span>
                          )}
                        </div>
                        {classroom && (
                          <span className="text-[10px] text-gray-500 italic flex items-center gap-1">
                            Docente: <span className="font-medium not-italic text-gray-700">{classroom.teacherName}</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-2">
                        {/* Quick Present Button */}
                        <button
                          onClick={() => handleQuickStatus(student, AttendanceStatus.PRESENT)}
                          disabled={isSaving}
                          className={`
                            flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold transition-all
                            ${currentStatus === AttendanceStatus.PRESENT
                              ? 'bg-green-100 text-green-700 ring-2 ring-green-500'
                              : 'bg-gray-100 text-gray-600 hover:bg-green-50 hover:text-green-700'}
                          `}
                          title={t('auxiliary.marcar_presente')}
                        >
                          <Check size={16} />
                          <span className="hidden sm:inline">{t('auxiliary.presente')}</span>
                        </button>

                        {/* Quick Late Button - NEW */}
                        <button
                          onClick={() => handleQuickStatus(student, AttendanceStatus.LATE)}
                          disabled={isSaving}
                          className={`
                            flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold transition-all
                            ${currentStatus === AttendanceStatus.LATE
                              ? 'bg-yellow-100 text-yellow-700 ring-2 ring-yellow-500'
                              : 'bg-gray-100 text-gray-600 hover:bg-yellow-50 hover:text-yellow-700'}
                          `}
                          title={t('auxiliary.marcar_tardanza')}
                        >
                          <Clock size={16} />
                          <span className="hidden sm:inline">{t('auxiliary.tardanza')}</span>
                        </button>

                        {/* Quick Absent Button - NEW */}
                        <button
                          onClick={() => handleQuickStatus(student, AttendanceStatus.ABSENT)}
                          disabled={isSaving}
                          className={`
                            flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold transition-all
                            ${currentStatus === AttendanceStatus.ABSENT
                              ? 'bg-red-100 text-red-700 ring-2 ring-red-500'
                              : 'bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-700'}
                          `}
                          title={t('auxiliary.marcar_falta')}
                        >
                          <X size={16} />
                          <span className="hidden sm:inline">{t('auxiliary.falta')}</span>
                        </button>

                        {/* More Options Button */}
                        <button
                          onClick={() => openActionModal(student)}
                          disabled={isSaving}
                          className={`
                             p-2 rounded-lg text-sm font-medium transition-all
                            ${currentStatus && currentStatus !== AttendanceStatus.PRESENT && currentStatus !== AttendanceStatus.LATE && currentStatus !== AttendanceStatus.ABSENT
                              ? 'bg-orange-100 text-orange-700 ring-2 ring-orange-500'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}
                          `}
                          title={t('auxiliary.justificacion')}
                        >
                          <MoreHorizontal size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>
        </React.Fragment>
      )}

      {/* --- REPORTS VIEW --- */}
      {activeTab === 'reports' && (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          {reportViewMode === 'grid' ? (
            <React.Fragment>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-6">
                 <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-gray-900">Reportes de Aulas</h2>
                      <p className="text-sm text-gray-500">Resumen de asistencia del nivel {getLevelLabel()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={exportAllToExcel}
                        className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm"
                      >
                        <FileSpreadsheet size={16} />
                        Descargar Reportes
                      </button>
                      <label className="text-sm font-medium text-gray-700 ml-2">Fecha:</label>
                      <input 
                        type="date" 
                        value={date} 
                        onChange={(e) => setDate(e.target.value)}
                        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                      />
                    </div>
                 </div>

                 <div className="mt-4 relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                       <Search size={18} className="text-gray-400"/>
                    </div>
                    <input 
                       type="text"
                       value={reportSearchTerm}
                       onChange={(e) => setReportSearchTerm(e.target.value)}
                       placeholder="Filtrar por grado, sección, curso o docente..."
                       className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
                    />
                 </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredClassrooms.map((classroom) => {
                  const classroomStudents = classroom.students;
                  const studentIds = classroomStudents.map(s => s.id);
                  const classroomRecords = (Object.values(attendanceMap) as AttendanceRecord[]).filter(r => studentIds.includes(r.studentId));
                  
                  const presentCount = classroomRecords.filter(r => r.status === AttendanceStatus.PRESENT).length;
                  const lateCount = classroomRecords.filter(r => r.status === AttendanceStatus.LATE || r.status === AttendanceStatus.JUSTIFIED_LATE).length;
                  const absentCount = classroomRecords.filter(r => r.status === AttendanceStatus.ABSENT || r.status === AttendanceStatus.JUSTIFIED_ABSENCE).length;
                  const totalMarked = classroomRecords.length;
                  const totalStudents = classroomStudents.length;
                  const pending = totalStudents - totalMarked;
                  
                  const attendancePct = totalStudents === 0 ? 0 : Math.round(((presentCount + lateCount) / totalStudents) * 100);

                  return (
                    <div key={classroom.id} className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-100">
                              {classroom.grade} "{classroom.section}"
                            </span>
                            <span className="text-xs font-medium text-gray-500">{classroom.course}</span>
                          </div>
                          <p className="text-xs text-gray-400 italic">Docente: {classroom.teacherName}</p>
                        </div>
                        <div className={`text-lg font-bold ${attendancePct > 90 ? 'text-green-600' : attendancePct > 70 ? 'text-yellow-600' : 'text-red-600'}`}>
                          {attendancePct}%
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div className="bg-blue-50 p-2 rounded-lg">
                          <div className="text-xs font-bold text-blue-700">{presentCount}</div>
                          <div className="text-[10px] text-blue-500 uppercase">Pres.</div>
                        </div>
                        <div className="bg-yellow-50 p-2 rounded-lg">
                          <div className="text-xs font-bold text-yellow-700">{lateCount}</div>
                          <div className="text-[10px] text-yellow-500 uppercase">Tard.</div>
                        </div>
                        <div className="bg-red-50 p-2 rounded-lg">
                          <div className="text-xs font-bold text-red-700">{absentCount}</div>
                          <div className="text-[10px] text-red-500 uppercase">Falt.</div>
                        </div>
                        <div className="bg-gray-50 p-2 rounded-lg">
                          <div className="text-xs font-bold text-gray-700">{pending}</div>
                          <div className="text-[10px] text-gray-500 uppercase">Pend.</div>
                        </div>
                      </div>

                      <div className="mt-4 w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className={`h-full transition-all duration-500 ${attendancePct > 90 ? 'bg-green-500' : attendancePct > 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                          style={{ width: `${attendancePct}%` }}
                        ></div>
                      </div>
                      
                      <button 
                        onClick={() => {
                          setSelectedReportClassroom(classroom);
                          setReportViewMode('detail');
                          loadRangeAttendance(REPORT_DATES);
                        }}
                        className="mt-4 w-full py-2 text-xs font-bold text-primary-600 hover:bg-primary-50 rounded-lg border border-primary-100 transition-colors flex items-center justify-center gap-2"
                      >
                        Ver Detalle de Aula
                        <ArrowRight size={14}/>
                      </button>
                    </div>
                  );
                })}
              </div>

              {filteredClassrooms.length === 0 && (
                <div className="bg-white p-12 rounded-xl shadow-sm border border-gray-100 text-center">
                  <p className="text-gray-400">
                    {reportSearchTerm ? `No se encontraron aulas que coincidan con "${reportSearchTerm}"` : "No hay aulas registradas para generar reportes."}
                  </p>
                </div>
              )}
            </React.Fragment>
          ) : (
            /* DETAILED REPORT VIEW (Based on provided JSX) */
            <div className="bg-white rounded-3xl shadow-xl overflow-hidden animate-in zoom-in duration-300">
              {/* HEADER */}
              <div className="bg-gradient-to-r from-primary-700 to-primary-600 text-white px-8 py-6">
                <div className="flex flex-col md:flex-row justify-between items-start gap-4">
                  <div>
                    <h1 className="text-2xl font-bold uppercase tracking-tight">CONTROL DE ASISTENCIA DE ESTUDIANTES</h1>
                    <p className="text-primary-100 mt-1 flex items-center gap-2">
                      <Baby size={16}/>
                      I.E. FE Y ALEGRÍA 52 • MARZO 2026
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <button 
                      onClick={() => setReportViewMode('grid')}
                      className="bg-white/20 hover:bg-white/30 text-white text-sm font-medium px-6 py-2.5 rounded-3xl transition-all border border-white/10 flex items-center gap-2"
                    >
                      <RefreshCw size={14}/>
                      VOLVER AL LISTADO
                    </button>
                    <div className="bg-white text-primary-700 text-sm font-semibold px-6 py-2.5 rounded-3xl shadow-inner flex items-center gap-2">
                      <Book size={18}/>
                      {selectedReportClassroom?.students.length} ESTUDIANTES
                    </div>
                  </div>
                </div>
              </div>

              {/* SELECTION BAR */}
              <div className="px-8 py-6 border-b bg-gray-50/50">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">
                  SELECCIÓN RÁPIDA DE AULA:
                </div>
                <div className="flex flex-wrap gap-4">
                  {filteredClassrooms.map((classroom) => {
                    const isSelected = selectedReportClassroom?.id === classroom.id;
                    return (
                      <div 
                        key={classroom.id} 
                        className={`flex items-center bg-white border rounded-[2rem] p-1.5 transition-all shadow-sm ${
                          isSelected ? 'border-primary-300 ring-2 ring-primary-50' : 'border-gray-200'
                        }`}
                      >
                        <button
                          onClick={() => {
                            setSelectedReportClassroom(classroom);
                            loadRangeAttendance(REPORT_DATES);
                          }}
                          className={`px-5 py-2 text-sm font-black rounded-full transition-all ${
                            isSelected
                              ? 'bg-primary-600 text-white shadow-md shadow-primary-500/30'
                              : 'text-primary-800 bg-primary-50/80 hover:bg-primary-100'
                          }`}
                        >
                          {gradeDisplay[classroom.grade] || classroom.grade} "{classroom.section}"
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* CURRENT SECTION HEADER */}
              {selectedReportClassroom && (
                <div className="px-8 py-6">
                  <div className="flex items-center gap-4 bg-gray-900 text-white px-6 py-4 rounded-3xl shadow-lg mb-8">
                    <div className="w-12 h-12 bg-primary-500 rounded-2xl flex items-center justify-center text-2xl font-black shadow-inner">
                      {selectedReportClassroom.section}
                    </div>
                    <div>
                      <div className="text-2xl font-black">
                        {gradeDisplay[selectedReportClassroom.grade] || selectedReportClassroom.grade} GRADO “{selectedReportClassroom.section}”
                      </div>
                      <div className="text-primary-300 text-xs font-bold uppercase tracking-tighter">
                        Docente: {selectedReportClassroom.teacherName} • {selectedReportClassroom.course || 'General'}
                      </div>
                    </div>
                  </div>

                  {/* CLASS SUMMARY & FILTERS */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                    <div className="lg:col-span-2 bg-white border border-gray-200 rounded-3xl p-6 flex flex-col md:flex-row items-center gap-8 shadow-sm">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 bg-primary-50 rounded-2xl flex items-center justify-center text-primary-600">
                          <GraduationCap size={32} />
                        </div>
                        <div>
                          <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Rendimiento de Aula</div>
                          <div className="text-3xl font-black text-gray-800">
                            {(() => {
                              let totalP = 0;
                              let totalPossible = 0;
                              selectedReportClassroom.students.forEach(s => {
                                const stats = getStudentRangeStats(s.id);
                                totalP += stats.p;
                                totalPossible += REPORT_DATES.length;
                              });
                              return totalPossible > 0 ? Math.round((totalP / totalPossible) * 100) : 0;
                            })()}%
                          </div>
                        </div>
                      </div>
                      <div className="h-12 w-px bg-gray-100 hidden md:block"></div>
                      <div className="flex-1 w-full">
                        <div className="flex justify-between text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">
                          <span>Asistencia Promedio</span>
                          <span>Meta: 95%</span>
                        </div>
                        <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-primary-500 rounded-full shadow-[0_0_10px_rgba(59,130,246,0.5)]" 
                            style={{ width: `${(() => {
                              let totalP = 0;
                              let totalPossible = 0;
                              selectedReportClassroom.students.forEach(s => {
                                const stats = getStudentRangeStats(s.id);
                                totalP += stats.p;
                                totalPossible += REPORT_DATES.length;
                              });
                              return totalPossible > 0 ? Math.round((totalP / totalPossible) * 100) : 0;
                            })()}%` }}
                          ></div>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white border border-gray-200 rounded-3xl p-6 shadow-sm flex flex-col justify-center gap-4">
                      <div>
                        <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Filtrar Estudiante</div>
                        <div className="relative">
                          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                          <input
                            type="text"
                            placeholder="Buscar por apellidos..."
                            className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl text-sm font-bold text-gray-700 focus:ring-2 focus:ring-primary-500 transition-all"
                            value={reportSearchTerm}
                            onChange={(e) => setReportSearchTerm(e.target.value)}
                          />
                        </div>
                      </div>
                      <button 
                        onClick={exportToExcel}
                        className="w-full bg-primary-600 hover:bg-primary-700 text-white font-black text-xs px-6 py-3 rounded-2xl shadow-lg shadow-primary-500/30 flex items-center justify-center gap-3 transition-all active:scale-95 uppercase tracking-widest"
                      >
                        <FileSpreadsheet size={18}/>
                        Descargar Aula Actual
                      </button>
                    </div>
                  </div>

                  {/* ATTENDANCE TABLE HEADER ACTIONS */}
                  <div className="flex justify-end mb-2">
                    <button
                      onClick={() => setIsFullscreen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs transition-colors shadow-sm"
                    >
                      <Maximize size={16} />
                      Pantalla Completa
                    </button>
                  </div>

                  {/* ATTENDANCE TABLE */}
                  <div className={`${isFullscreen ? 'fixed inset-0 z-[100] bg-white w-screen h-screen flex flex-col p-2 md:p-6' : 'overflow-hidden border border-gray-200 rounded-3xl shadow-sm bg-white overflow-x-auto max-h-[600px]'} scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent`}>
                    {isFullscreen && (
                      <div className="flex justify-between items-center mb-4 shrink-0 bg-white p-2 rounded-xl border border-gray-200 shadow-sm">
                        <div className="font-bold text-primary-800 text-sm md:text-lg flex items-center gap-2">
                          <Baby size={20}/>
                          {selectedReportClassroom.grade} "{selectedReportClassroom.section}" - Asistencia
                        </div>
                        <button
                          onClick={() => setIsFullscreen(false)}
                          className="flex items-center gap-2 px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-xl font-bold text-xs transition-colors"
                        >
                          <Minimize size={16} />
                          Cerrar Pantalla Completa
                        </button>
                      </div>
                    )}
                    <div className={`${isFullscreen ? 'flex-1 overflow-auto rounded-2xl border border-gray-200' : ''} scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent w-full`}>
                    <table className="w-full border-collapse text-sm">
                      <thead className="sticky top-0 z-20 shadow-sm">
                        <tr className="bg-gray-50 border-b border-gray-200">
                          <th className="px-4 py-5 text-center font-bold text-gray-400 w-12 border-r border-gray-100 uppercase text-[10px] bg-gray-50">N°</th>
                          <th className="px-6 py-5 text-left font-bold text-gray-600 border-r border-gray-200 uppercase text-xs tracking-wider sticky left-0 bg-gray-50 z-30 min-w-[250px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Apellidos y Nombres</th>
                          {REPORT_DATES.map((dateStr, i) => (
                            <th key={i} className="px-1 py-4 text-center border-r border-gray-100 min-w-[48px] bg-gray-50">
                              <div className="font-bold text-gray-400 text-[9px] mb-1">{REPORT_DAY_LABELS[i]}</div>
                              <div className="text-base font-black text-gray-800 leading-none">{dateStr.split('-')[2]}</div>
                            </th>
                          ))}
                          <th className="px-4 py-5 text-center font-black bg-emerald-50 text-emerald-700 border-l-2 border-emerald-100 min-w-[50px]">P</th>
                          <th className="px-4 py-5 text-center font-black bg-yellow-50 text-yellow-700 border-l border-yellow-100 min-w-[50px]">T</th>
                          <th className="px-4 py-5 text-center font-black bg-red-50 text-red-700 border-l border-red-100 min-w-[50px]">F</th>
                          <th className="px-4 py-5 text-center font-black bg-primary-50 text-primary-700 border-l border-primary-100 min-w-[60px]">%</th>
                          <th className="px-6 py-5 text-center font-black bg-gray-50 text-gray-400 uppercase text-[10px] min-w-[100px]">Estado</th>
                          <th className="px-6 py-5 text-center font-black bg-gray-50 text-gray-400 uppercase text-[10px] min-w-[150px]">Teléfono (Celular(Apoderado))</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {selectedReportClassroom.students
                          .filter(s => s.name.toLowerCase().includes(reportSearchTerm.toLowerCase()))
                          .map((student, idx) => {
                          const stats = getStudentRangeStats(student.id);
                          return (
                            <tr key={student.id} className="hover:bg-primary-50/30 transition-colors group">
                              <td className="px-4 py-4 text-center font-bold text-gray-400 bg-gray-50/10 border-r border-gray-100">{idx + 1}</td>
                              <td className="px-6 py-4 font-bold text-gray-700 border-r border-gray-200 whitespace-nowrap sticky left-0 bg-white z-10 group-hover:bg-primary-50/30 transition-colors shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                                {student.name}
                              </td>
                              {REPORT_DATES.map((d, dateIdx) => {
                                const record = rangeAttendanceMap[student.id]?.[d];
                                const mark = getMarkLabel(record?.status);
                                return (
                                  <td
                                    key={dateIdx}
                                    onClick={() => toggleMarkInRange(student.id, d)}
                                    className={`px-1 py-4 text-center text-lg font-black cursor-pointer border-r border-gray-50 transition-all select-none hover:scale-110 active:scale-95 ${getMarkCellStyle(record?.status)}`}
                                    title="Clic: P → F → T → vacío"
                                  >
                                    {mark || <span className="text-gray-200 font-normal">·</span>}
                                  </td>
                                );
                              })}
                              <td className="px-4 py-4 text-center font-bold text-emerald-700 bg-emerald-50/20 border-l-2 border-emerald-100">{stats.p}</td>
                              <td className="px-4 py-4 text-center font-bold text-yellow-700 bg-yellow-50/20 border-l border-yellow-100">{stats.t}</td>
                              <td className="px-4 py-4 text-center font-bold text-red-700 bg-red-50/20 border-l border-red-100">{stats.f}</td>
                              <td className="px-4 py-4 text-center font-black text-primary-700 bg-primary-50/20 border-l border-primary-100">{stats.percentage}%</td>
                              <td className="px-6 py-4 text-center border-l border-gray-100">
                                {stats.alerta ? (
                                  <span className="inline-flex items-center justify-center px-3 py-1 text-[9px] font-black bg-red-600 text-white rounded-full shadow-sm uppercase tracking-tighter">
                                    ALERTA
                                  </span>
                                ) : (
                                  <span className="text-gray-300 text-[10px] font-medium tracking-widest">—</span>
                                )}
                              </td>
                              <td className="px-6 py-4 text-center border-l border-gray-100">
                                {stats.alerta ? (
                                  <span className="text-sm font-bold text-gray-700">
                                    {student.parent?.phone || "FALTA DATOS"}
                                  </span>
                                ) : (
                                  <span className="text-gray-300 text-[10px] font-medium tracking-widest">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="sticky bottom-0 z-20 bg-gray-900 text-white border-t border-gray-700">
                        <tr>
                          <td colSpan={2} className="px-6 py-4 font-black uppercase text-xs tracking-widest text-center sticky left-0 bg-gray-900 z-30 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.3)]">
                            Total Asistencias
                          </td>
                          {REPORT_DATES.map((d, i) => {
                            let dailyPresent = 0;
                            selectedReportClassroom.students.forEach(s => {
                              const status = rangeAttendanceMap[s.id]?.[d]?.status;
                              if (status === AttendanceStatus.PRESENT) dailyPresent++;
                            });
                            return (
                              <td key={i} className="px-1 py-4 text-center font-black text-primary-400 border-r border-gray-800">
                                {dailyPresent}
                              </td>
                            );
                          })}
                          <td colSpan={5} className="bg-gray-800 px-4 py-4 text-center text-[10px] font-bold text-gray-400 uppercase">
                            Resumen de Aula
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal for Non-Present Statuses */}
      {modalOpen && selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-gray-50 px-6 py-4 border-b border-gray-100 flex justify-between items-center">
              <h3 className="font-bold text-lg text-gray-900">Registrar Incidencia</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
            </div>
            
            <div className="p-6 space-y-6">
              <div>
                <p className="text-sm text-gray-500 mb-2">Estudiante:</p>
                <div className="flex items-center gap-2">
                  <p className="text-lg font-bold text-primary-900">{selectedStudent.name}</p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium text-gray-700">Seleccione Estado:</p>
                
                <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={() => setSelectedModalStatus(AttendanceStatus.LATE)}
                    className={`p-3 rounded-lg border text-left text-sm ${selectedModalStatus === AttendanceStatus.LATE ? 'bg-yellow-50 border-yellow-500 ring-1 ring-yellow-500' : 'border-gray-200 hover:border-yellow-400'}`}
                  >
                    <div className="font-bold text-yellow-800 flex items-center gap-2"><Clock size={16}/> {t('auxiliary.tardanza')}</div>
                    <div className="text-xs text-yellow-600">Valor: 60%</div>
                  </button>

                  <button 
                    onClick={() => setSelectedModalStatus(AttendanceStatus.JUSTIFIED_LATE)}
                    className={`p-3 rounded-lg border text-left text-sm ${selectedModalStatus === AttendanceStatus.JUSTIFIED_LATE ? 'bg-yellow-50 border-yellow-500 ring-1 ring-yellow-500' : 'border-gray-200 hover:border-yellow-400'}`}
                  >
                    <div className="font-bold text-yellow-800 flex items-center gap-2"><FileText size={16}/> {t('auxiliary.tj')}</div>
                    <div className="text-xs text-yellow-600">Justificada</div>
                  </button>

                  <button 
                    onClick={() => setSelectedModalStatus(AttendanceStatus.ABSENT)}
                    className={`p-3 rounded-lg border text-left text-sm ${selectedModalStatus === AttendanceStatus.ABSENT ? 'bg-red-50 border-red-500 ring-1 ring-red-500' : 'border-gray-200 hover:border-red-400'}`}
                  >
                    <div className="font-bold text-red-800 flex items-center gap-2"><XCircle size={16}/> {t('auxiliary.falta')}</div>
                    <div className="text-xs text-red-600">Injustificada</div>
                  </button>

                  <button 
                    onClick={() => setSelectedModalStatus(AttendanceStatus.JUSTIFIED_ABSENCE)}
                    className={`p-3 rounded-lg border text-left text-sm ${selectedModalStatus === AttendanceStatus.JUSTIFIED_ABSENCE ? 'bg-orange-50 border-orange-500 ring-1 ring-orange-500' : 'border-gray-200 hover:border-orange-400'}`}
                  >
                    <div className="font-bold text-orange-800 flex items-center gap-2"><AlertTriangle size={16}/> {t('auxiliary.fj')}</div>
                    <div className="text-xs text-orange-600">Justificada</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Observación / Motivo (Requerido):
                </label>
                <textarea
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Explique el motivo de la tardanza o falta..."
                  className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-primary-500 outline-none min-h-[80px]"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
              <button 
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 rounded-lg"
              >
                Cancelar
              </button>
              <button 
                onClick={handleModalSubmit}
                disabled={!selectedModalStatus || !justification.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Guardar Registro
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
