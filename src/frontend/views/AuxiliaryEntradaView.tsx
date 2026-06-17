import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx-js-style';
import { User, EntryStudent, AttendanceStatus, AttendanceType, AttendanceRecord } from '@/backend/types';
import { getEntryStudents, addEntryStudent, updateEntryStudent, deleteEntryStudent, submitAttendance, deleteAttendance, getDailyAttendance, importEntryStudents, getStudentAttendanceSummary, getAttendanceByRange } from '@/backend/services/dataService';
import { Search, Filter, Download, Check, Clock, MoreVertical, RotateCcw, User as UserIcon, Calendar, FileSpreadsheet, Plus, Edit2, Trash2, X, GraduationCap, ChevronDown } from 'lucide-react';

export const AuxiliaryEntradaView: React.FC<{ user: User }> = ({ user }) => {
  const [students, setStudents] = useState<EntryStudent[]>([]);
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceRecord>>({});
  const [alertsMap, setAlertsMap] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGrade, setSelectedGrade] = useState<string>("");
  const [selectedSection, setSelectedSection] = useState<string>("");
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportType, setReportType] = useState<'monthly' | 'yearly'>('monthly');
  const [reportMonth, setReportMonth] = useState<number>(new Date().getMonth());
  const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingStudent, setEditingStudent] = useState<EntryStudent | null>(null);
  const [formData, setFormData] = useState({ name: '', parentPhone: '', grade: '', section: '' });

  const [date, setDate] = useState(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });

  const loadData = async () => {
    const allStudents = await getEntryStudents();
    
    // Filter by auxiliary's assigned level if they have one
    const filteredByLevel = user.assignedLevel 
      ? allStudents.filter(s => s.level === user.assignedLevel)
      : allStudents;

    const sortedStudents = [...filteredByLevel].sort((a, b) => a.name.localeCompare(b.name));
    setStudents(sortedStudents);

    const dailyRecords = await getDailyAttendance(date, AttendanceType.ENTRY);
    const map: Record<string, AttendanceRecord> = {};
    dailyRecords.forEach(r => {
      map[r.studentId] = r;
    });
    setAttendanceMap(map);

    // Fetch alerts
    const alerts: Record<string, boolean> = {};
    await Promise.all(sortedStudents.map(async (student) => {
      const stats = await getStudentAttendanceSummary(student.id, AttendanceType.ENTRY);
      if (stats.absent > 2) {
        alerts[student.id] = true;
      }
    }));
    setAlertsMap(alerts);
  };

  useEffect(() => {
    loadData();
  }, [date]);

  const handleQuickStatus = async (studentId: string, status: AttendanceStatus) => {
    setSaving(prev => ({ ...prev, [studentId]: true }));
    try {
      const record = await submitAttendance(date, studentId, status, user.id, undefined, AttendanceType.ENTRY);
      setAttendanceMap(prev => ({ ...prev, [studentId]: record }));
    } catch (error) {
      console.error("Error saving attendance", error);
    } finally {
      setSaving(prev => ({ ...prev, [studentId]: false }));
    }
  };

  const handleUndo = async (studentId: string) => {
    setSaving(prev => ({ ...prev, [studentId]: true }));
    try {
      await deleteAttendance(date, studentId, AttendanceType.ENTRY);
      setAttendanceMap(prev => {
        const newMap = { ...prev };
        delete newMap[studentId];
        return newMap;
      });
    } catch (error) {
      console.error("Error deleting attendance", error);
    } finally {
      setSaving(prev => ({ ...prev, [studentId]: false }));
    }
  };

  const handleOpenModal = (student?: EntryStudent) => {
    if (student) {
      setEditingStudent(student);
      setFormData({ name: student.name, parentPhone: student.parentPhone, grade: student.grade || '', section: student.section || '' });
    } else {
      setEditingStudent(null);
      setFormData({ name: '', parentPhone: '', grade: '', section: '' });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingStudent(null);
    setFormData({ name: '', parentPhone: '', grade: '', section: '' });
  };

  const handleSubmitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingStudent) {
      await updateEntryStudent(editingStudent.id, formData);
    } else {
      await addEntryStudent({ ...formData, level: user.assignedLevel });
    }
    handleCloseModal();
    loadData();
  };

  const handleDeleteStudent = (id: string) => {
    setConfirmDeleteId(id);
  };

  const confirmDelete = async () => {
    if (confirmDeleteId) {
      await deleteEntryStudent(confirmDeleteId);
      loadData();
      setConfirmDeleteId(null);
    }
  };

  const handleImport = () => {
    setIsImportModalOpen(true);
  };

  const processImport = () => {
    setIsImportModalOpen(false);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx, .xls';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = async (evt: any) => {
          try {
            const bstr = evt.target.result;
            const wb = XLSX.read(bstr, { type: 'binary' });
            const wsname = wb.SheetNames[0];
            const ws = wb.Sheets[wsname];
            const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
            
            // Find the header row
            let headerRowIndex = -1;
            for (let i = 0; i < data.length; i++) {
              if (data[i].includes('APELLIDOS Y NOMBRES')) {
                headerRowIndex = i;
                break;
              }
            }

            if (headerRowIndex === -1) {
              setAlertMessage('No se encontró la cabecera "APELLIDOS Y NOMBRES" en el archivo Excel.');
              return;
            }

            const headers = data[headerRowIndex];
            const nameIndex = headers.indexOf('APELLIDOS Y NOMBRES');
            const phoneIndex = headers.indexOf('CELULAR APODERADO');
            const gradeSectionIndex = headers.indexOf('Grado/Sección');

            const newStudents: Partial<EntryStudent>[] = [];

            for (let i = headerRowIndex + 1; i < data.length; i++) {
              const row = data[i];
              if (!row || row.length === 0 || !row[nameIndex]) continue;

              const name = row[nameIndex]?.toString().trim();
              const phone = row[phoneIndex]?.toString().trim() || '';
              const gradeSection = row[gradeSectionIndex]?.toString().trim() || '';
              
              let grade = '';
              let section = '';
              
              if (gradeSection) {
                const parts = gradeSection.split(' ');
                if (parts.length > 0) grade = parts[0].replace('°', '');
                if (parts.length > 1) section = parts[1].replace('"', '').replace('"', '');
              }

              newStudents.push({
                name,
                parentPhone: phone,
                grade,
                section,
                level: user.assignedLevel
              });
            }

            if (newStudents.length > 0) {
              await importEntryStudents(newStudents);
              loadData();
              setAlertMessage(`Se importaron ${newStudents.length} estudiantes correctamente.`);
            } else {
              setAlertMessage('No se encontraron datos válidos para importar.');
            }
          } catch (error) {
            console.error('Error importing Excel:', error);
            setAlertMessage('Ocurrió un error al importar el archivo. Asegúrate de que el formato sea correcto.');
          }
        };
        reader.readAsBinaryString(file);
      }
    };
    input.click();
  };

  const downloadTemplate = () => {
    setIsImportModalOpen(false);
    const workbook = XLSX.utils.book_new();
    const headers = [
      "N°",
      "APELLIDOS Y NOMBRES",
      "CELULAR APODERADO",
      "Grado/Sección"
    ];
    
    const worksheetData = [
      ["❤️❤️", "CONTROL DE ASISTENCIA DE LOS ESTUDIANTES - ENTRADA AL PLANTEL", "", ""],
      ["", "I.E. FE Y ALEGRIA 52", "", ""],
      ["", `FECHA: ${formatDate(new Date().toISOString().split('T')[0])}`, "", ""],
      [], // fila vacía
      headers,
      [1, "EJEMPLO APELLIDO NOMBRE", "999888777", "5 B"]
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    
    worksheet['!merges'] = [
      { s: { r: 0, c: 1 }, e: { r: 0, c: 3 } }, // Título principal
      { s: { r: 1, c: 1 }, e: { r: 1, c: 3 } }, // I.E. FE Y ALEGRÍA
      { s: { r: 2, c: 1 }, e: { r: 2, c: 3 } }  // Fecha
    ];

    worksheet['!cols'] = [
      { wch: 6 },  // N°
      { wch: 42 }, // Nombre
      { wch: 18 }, // Celular
      { wch: 15 }  // Grado/Sección
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, "Plantilla");
    XLSX.writeFile(workbook, "Plantilla_Importacion_Estudiantes.xlsx");
  };

  const filteredStudents = useMemo(() => {
    return students.filter(student => {
      const matchesSearch = student.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            student.parentPhone.includes(searchTerm);
      const matchesGrade = selectedGrade ? student.grade === selectedGrade : true;
      const matchesSection = selectedSection ? student.section === selectedSection : true;
      
      return matchesSearch && matchesGrade && matchesSection;
    }).sort((a, b) => {
      const gradeA = a.grade || '0';
      const gradeB = b.grade || '0';
      if (gradeA !== gradeB) return gradeA.localeCompare(gradeB);
      
      const sectionA = a.section || '';
      const sectionB = b.section || '';
      if (sectionA !== sectionB) return sectionA.localeCompare(sectionB);
      
      return a.name.localeCompare(b.name);
    });
  }, [students, searchTerm, selectedGrade, selectedSection]);

  const getMonthWorkingDays = (year: number, month: number) => {
    const dates: string[] = [];
    const labels: string[] = [];
    const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
    
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    
    for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
      const dayOfWeek = d.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Skip Sunday (0) and Saturday (6)
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dates.push(dateStr);
        labels.push(dayNames[dayOfWeek]);
      }
    }
    
    return { dates, labels };
  };

  const getMarkLabel = (status?: AttendanceStatus) => {
    if (status === AttendanceStatus.PRESENT) return 'P';
    if (status === AttendanceStatus.ABSENT || status === AttendanceStatus.JUSTIFIED_ABSENCE) return 'F';
    if (status === AttendanceStatus.LATE || status === AttendanceStatus.JUSTIFIED_LATE) return 'T';
    return null;
  };

  const exportMonthlyReport = async () => {
    const { dates: REPORT_DATES, labels: REPORT_DAY_LABELS } = getMonthWorkingDays(reportYear, reportMonth);
    const workbook = XLSX.utils.book_new();

    const rangeRecords = await getAttendanceByRange(REPORT_DATES, AttendanceType.ENTRY);
    const rangeAttendanceMap: Record<string, Record<string, AttendanceRecord>> = {};
    rangeRecords.forEach(r => {
      if (!rangeAttendanceMap[r.studentId]) rangeAttendanceMap[r.studentId] = {};
      rangeAttendanceMap[r.studentId][r.date] = r;
    });

    const nivelStrTitle = user.assignedLevel === 'PRIMARY' ? 'PRIMARIA' : 'GENERAL';
    const title = `CONTROL DE ASISTENCIA MENSUAL - NIVEL ${nivelStrTitle} - Entrada`;

    const createSheet = (sheetStudents: EntryStudent[], sectionTitle: string, isTodos: boolean) => {
      const headers = [
        "N°", "APELLIDOS Y NOMBRES",
        ...(isTodos ? ["GRADO/SECCIÓN"] : []),
        ...REPORT_DATES.map(d => d.split('-')[2]),
        "P", "T", "F", "%", "ESTADO", "Telefono"
      ];

      const dayLabelsRow = [
        "N°", "APELLIDOS Y NOMBRES",
        ...(isTodos ? ["GRADO/SECCIÓN"] : []),
        ...REPORT_DAY_LABELS,
        "P", "T", "F", "%", "ESTADO", "Telefono"
      ];

      const data = sheetStudents.map((student, index) => {
        let p = 0, f = 0, t = 0;
        const studentAttendance = rangeAttendanceMap[student.id] || {};
        
        const attendanceRow = REPORT_DATES.map(d => {
          const record = studentAttendance[d];
          const label = getMarkLabel(record?.status);
          if (label === 'P') p++;
          else if (label === 'F') f++;
          else if (label === 'T') t++;
          return label || "";
        });

        const totalDays = REPORT_DATES.length;
        const percentage = totalDays === 0 ? 0 : Math.round((p / totalDays) * 100) / 100;
        
        const hasAlert = f > 2;
        return [
          index + 1,
          student.name.toUpperCase(),
          ...(isTodos ? [`${student.grade || '-'} ${student.section || ''}`.trim()] : []),
          ...attendanceRow,
          p, t, f, percentage, 
          hasAlert ? "ALERTA" : "", 
          hasAlert ? student.parentPhone : ""
        ];
      });

      const totalsRow = [
        "", "Total Asistencias",
        ...(isTodos ? [""] : []),
        ...REPORT_DATES.map(d => {
          let dailyPresent = 0;
          sheetStudents.forEach(s => {
            if (rangeAttendanceMap[s.id]?.[d]?.status === AttendanceStatus.PRESENT) dailyPresent++;
          });
          return dailyPresent;
        }),
        "", "", "", "", "", ""
      ];

      let fechaText = "Sin fechas";
      if (REPORT_DATES.length > 0) {
        const mm = new Date(REPORT_DATES[0] + 'T12:00:00').toLocaleString('es-ES', { month: 'long' });
        fechaText = `Fecha: ${REPORT_DATES[0].split('-')[2]} ${mm} - ${REPORT_DATES[REPORT_DATES.length - 1].split('-')[2]} ${mm}`;
      }

      const worksheetData = [
        ["❤️❤️", title, ...Array(headers.length - 2).fill("")],
        ["", "I.E. FE Y ALEGRIA 52", ...Array(headers.length - 2).fill("")],
        ["", sectionTitle, ...Array(headers.length - 2).fill("")],
        [], 
        dayLabelsRow,
        headers,
        ...data,
        [],
        totalsRow,
        [],
        [fechaText, ...Array(headers.length - 1).fill("")]
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      const numCols = headers.length;
      worksheet['!cols'] = [{ wch: 6 }, { wch: 42 }];
      if (isTodos) worksheet['!cols'].push({ wch: 15 });
      worksheet['!cols'].push(
        ...Array(REPORT_DATES.length).fill({ wch: 6 }), 
        { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 10 }, { wch: 15 }, { wch: 18 }
      );

      return worksheet;
    };

    const groups: Record<string, EntryStudent[]> = {};
    filteredStudents.forEach(student => {
      const key = `${student.grade || '0'}|${student.section || ''}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(student);
    });

    const todosWs = createSheet(filteredStudents, "CONSOLIDADO", true);
    XLSX.utils.book_append_sheet(workbook, todosWs, "CONSOLIDADO");

    Object.keys(groups).sort().forEach(key => {
      const [grade, section] = key.split('|');
      const gradeText = grade !== '0' ? grade : 'Sin Grado';
      const sectionText = section ? section : 'Unica';
      const ws = createSheet(groups[key], `SECCION: ${gradeText} "${sectionText}"`, false);
      
      let sheetName = `${gradeText === 'Sin Grado' ? 'SG' : gradeText} ${sectionText}`.substring(0, 31).replace(/[\\/?*[\]:]/g, '');
      if (!sheetName.trim()) sheetName = "Hoja";
      
      // Handle duplicate sheet names
      let finalName = sheetName;
      let counter = 1;
      while (workbook.SheetNames.includes(finalName)) {
        finalName = `${sheetName.substring(0, 28)} (${counter})`;
        counter++;
      }

      XLSX.utils.book_append_sheet(workbook, ws, finalName);
    });

    const monthStr = new Date(reportYear, reportMonth, 1).toLocaleString('es-ES', { month: 'long' }).toUpperCase();
    XLSX.writeFile(workbook, `Reporte_Entrada_Mensual_${monthStr}_${reportYear}.xlsx`);
    setIsReportModalOpen(false);
  };

  const exportYearlyReport = async () => {
    const workbook = XLSX.utils.book_new();
    const headers = ["N°", "ESTUDIANTE", "GRADO/SECCIÓN", "ASIST.", "FALT. INJ", "FALT. JUST", "TARDANZAS", "% ASIST.", "CONDICIÓN"];

    const dates: string[] = [];
    for(let m = 0; m < 12; m++) dates.push(...getMonthWorkingDays(reportYear, m).dates);
    
    const rangeRecords = await getAttendanceByRange(dates, AttendanceType.ENTRY);
    const map: Record<string, Record<string, AttendanceRecord>> = {};
    rangeRecords.forEach(r => {
      if (!map[r.studentId]) map[r.studentId] = {};
      map[r.studentId][r.date] = r;
    });

    const data = filteredStudents.map((s, idx) => {
        let p = 0, f = 0, j = 0, t = 0;
        dates.forEach(d => {
            const st = map[s.id]?.[d]?.status;
            if(st === AttendanceStatus.PRESENT) p++;
            else if(st === AttendanceStatus.ABSENT) f++;
            else if(st === AttendanceStatus.JUSTIFIED_ABSENCE) j++;
            else if(st === AttendanceStatus.LATE || st === AttendanceStatus.JUSTIFIED_LATE) t++;
        });
        const tot = p + f + j + t;
        const perc = tot === 0 ? 0 : Math.round(((p+j)/tot)*100);
        return [idx+1, s.name.toUpperCase(), `${s.grade||'-'} ${s.section||''}`, p, f, j, t, `${perc}%`, perc >= 75 ? "APROBADO" : "EN RIESGO"];
    });

    const wsData = [
        ["❤️❤️", `REPORTE ANUAL ${reportYear} - Entrada`, "", "", "", "", "", "", ""],
        ["", "I.E. FE Y ALEGRIA 52", "", "", "", "", "", "", ""],
        [],
        headers,
        ...data
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(wsData);
    worksheet['!cols'] = [{ wch: 6 }, { wch: 45 }, { wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 15 }];
    XLSX.utils.book_append_sheet(workbook, worksheet, "Reporte Anual");
    XLSX.writeFile(workbook, `Reporte_Entrada_Anual_${reportYear}.xlsx`);
    setIsReportModalOpen(false);
  };

  const formatDate = (dateString: string) => {
    const options: Intl.DateTimeFormatOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const d = new Date(dateString + 'T12:00:00'); // Prevent timezone shift
    return d.toLocaleDateString('es-ES', options).replace(/^\w/, c => c.toUpperCase());
  };

  const getStatusBadge = (record?: AttendanceRecord) => {
    if (!record) return <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-500 border border-gray-200">Pendiente</span>;
    
    switch (record.status) {
      case AttendanceStatus.PRESENT:
        return <span className="px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 border border-green-200 flex items-center gap-1"><Check size={12} /> A Tiempo</span>;
      case AttendanceStatus.LATE:
        return <span className="px-3 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700 border border-yellow-200 flex items-center gap-1"><Clock size={12} /> Tardanza</span>;
      case AttendanceStatus.JUSTIFIED_LATE:
        return <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700 border border-blue-200 flex items-center gap-1"><Clock size={12} /> Tardanza Justificada</span>;
      case AttendanceStatus.ABSENT:
        return <span className="px-3 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700 border border-red-200 flex items-center gap-1"><X size={12} /> Ausente</span>;
      case AttendanceStatus.JUSTIFIED_ABSENCE:
        return <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700 border border-blue-200 flex items-center gap-1">Justificado</span>;
      default:
        return null;
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-blue-600 p-2 rounded-lg text-white">
              <UserIcon size={24} />
            </div>
            <h1 className="text-3xl font-bold text-gray-900">Entrada al Plantel</h1>
          </div>
          <div className="flex items-center text-gray-500 text-sm gap-2">
            <Calendar size={16} />
            <div className="flex items-center gap-2 bg-gray-100 px-2 py-1 rounded-md">
              <input 
                type="date" 
                value={date} 
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent border-none outline-none text-gray-700 font-medium cursor-pointer"
              />
            </div>
            <span>• Registro de Ingreso General</span>
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="flex gap-2">
          <select
            className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-white text-gray-700"
            value={selectedGrade}
            onChange={(e) => setSelectedGrade(e.target.value)}
          >
            <option value="">Todos los Grados</option>
            <option value="1">1° Grado</option>
            <option value="2">2° Grado</option>
            <option value="3">3° Grado</option>
            <option value="4">4° Grado</option>
            <option value="5">5° Grado</option>
          </select>
          <select
            className="px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-white text-gray-700"
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
          >
            <option value="">Todas las Secciones</option>
            <option value="A">Sección A</option>
            <option value="B">Sección B</option>
            <option value="C">Sección C</option>
            <option value="D">Sección D</option>
            <option value="E">Sección E</option>
            <option value="F">Sección F</option>
          </select>
        </div>

        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Buscar por Apellidos o Celular..." 
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-blue-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="flex gap-2">
          <button 
            onClick={() => setIsReportModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-xl transition-colors font-medium text-sm"
          >
            <Download size={18} />
            Descargar Reporte
          </button>
          <button 
            onClick={handleImport}
            className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-xl transition-colors font-medium text-sm"
          >
            <FileSpreadsheet size={18} />
            Importar
          </button>
          <button 
            onClick={() => handleOpenModal()}
            className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl transition-colors font-medium text-sm"
          >
            <Plus size={18} />
            Agregar Alumno
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        <div className="overflow-x-auto overflow-y-auto max-h-[60vh]">
          <table className="w-full text-left border-collapse relative">
            <thead className="sticky top-0 z-10 bg-gray-50 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4 w-16 text-center">N°</th>
                <th className="px-6 py-4">ESTUDIANTE</th>
                <th className="px-6 py-4">NIVEL</th>
                <th className="px-6 py-4">GRADO/SECCIÓN</th>
                <th className="px-6 py-4">ALERTA / CONTACTO</th>
                <th className="px-6 py-4">HORA INGRESO</th>
                <th className="px-6 py-4 text-center">ACCIONES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredStudents.map((student, index) => {
                const record = attendanceMap[student.id];
                const isSaving = saving[student.id];
                
                const prevStudent = index > 0 ? filteredStudents[index - 1] : null;
                const showGroupHeader = !prevStudent || prevStudent.grade !== student.grade || prevStudent.section !== student.section;
                
                const firstInGroupIndex = filteredStudents.findIndex(s => s.grade === student.grade && s.section === student.section);
                const groupIndex = index - firstInGroupIndex + 1;
                
                return (
                  <React.Fragment key={student.id}>
                    {showGroupHeader && (student.grade || student.section) && (
                      <tr className="bg-gray-100/80 border-y border-gray-200">
                        <td colSpan={7} className="px-6 py-2">
                          <div className="flex items-center gap-2 font-bold text-gray-700 text-sm">
                            <GraduationCap size={16} className="text-blue-600" />
                            {student.grade ? `${student.grade}° Grado` : 'Sin Grado'} {student.section ? `- Sección "${student.section}"` : ''}
                          </div>
                        </td>
                      </tr>
                    )}
                    <tr className="hover:bg-gray-50/50 transition-colors group">
                      <td className="px-6 py-4 text-center">
                        <div className="w-8 h-8 mx-auto rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm">
                          {groupIndex}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg shrink-0">
                            {student.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900">{student.name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-100">
                          {student.level === 'PRIMARY' ? 'Primaria' : student.level || 'No asignado'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-600">
                          {student.grade ? `${student.grade}°` : '-'} {student.section ? `"${student.section}"` : ''}
                        </div>
                      </td>
                    <td className="px-6 py-4">
                      {alertsMap[student.id] ? (
                        <div className="flex flex-col gap-1">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 border border-red-200 w-max">
                            ALERTA
                          </span>
                          <span className="font-medium text-gray-700 text-sm">{student.parentPhone}</span>
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {record ? (
                        <div className="flex items-center gap-1.5 text-blue-600 font-medium text-sm">
                          <Clock size={14} />
                          {record.timestamp}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm italic">Sin registro</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-2">
                        {isSaving ? (
                          <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                        ) : record ? (
                          <div className="flex items-center gap-3">
                            <div className="flex flex-col items-end gap-1">
                              {getStatusBadge(record)}
                              {record?.observation && (
                                <span className="text-[10px] text-gray-500 italic">Obs: {record.observation}</span>
                              )}
                            </div>
                            <button 
                              onClick={() => handleUndo(student.id)}
                              className="text-xs font-medium text-gray-400 hover:text-gray-700 transition-colors px-3 py-1.5 rounded-lg hover:bg-gray-100"
                            >
                              Deshacer
                            </button>
                          </div>
                        ) : (
                          <>
                            <button 
                              onClick={() => handleQuickStatus(student.id, AttendanceStatus.PRESENT)}
                              className="w-8 h-8 rounded-full border border-green-200 text-green-600 hover:bg-green-50 flex items-center justify-center transition-colors"
                              title="A Tiempo"
                            >
                              <Check size={16} />
                            </button>
                            <button 
                              onClick={() => handleQuickStatus(student.id, AttendanceStatus.LATE)}
                              className="w-8 h-8 rounded-full border border-yellow-200 text-yellow-600 hover:bg-yellow-50 flex items-center justify-center transition-colors"
                              title="Tardanza"
                            >
                              <Clock size={16} />
                            </button>
                            <button 
                              onClick={() => handleQuickStatus(student.id, AttendanceStatus.ABSENT)}
                              className="w-8 h-8 rounded-full border border-red-200 text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                              title="Falta"
                            >
                              <X size={16} />
                            </button>
                            <button 
                              onClick={() => handleOpenModal(student)}
                              className="w-8 h-8 rounded-full text-gray-400 hover:bg-blue-50 hover:text-blue-600 flex items-center justify-center transition-colors"
                              title="Editar Estudiante"
                            >
                              <Edit2 size={16} />
                            </button>
                            <button 
                              onClick={() => handleDeleteStudent(student.id)}
                              className="w-8 h-8 rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600 flex items-center justify-center transition-colors"
                              title="Eliminar Estudiante"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  </React.Fragment>
                );
              })}
              
              {filteredStudents.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                    No se encontraron estudiantes con los filtros actuales.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        
        {/* Pagination Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
          <div className="text-sm text-gray-500">
            Mostrando <span className="font-medium text-gray-900">{filteredStudents.length}</span> estudiantes registrados
          </div>
          <div className="flex gap-2">
            <button className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors bg-white">
              Anterior
            </button>
            <button className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors bg-white">
              Siguiente
            </button>
          </div>
        </div>
      </div>

      {/* Modal for Add/Edit Student */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <h3 className="text-lg font-bold text-gray-900">
                {editingStudent ? 'Editar Alumno' : 'Agregar Alumno'}
              </h3>
              <button 
                onClick={handleCloseModal}
                className="text-gray-400 hover:text-gray-600 transition-colors p-1 hover:bg-gray-100 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSubmitStudent} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Apellidos y Nombres</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="Ej. Perez Garcia, Juan"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Celular del Apoderado</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                  value={formData.parentPhone}
                  onChange={(e) => setFormData({...formData, parentPhone: e.target.value})}
                  placeholder="Ej. 987654321"
                />
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Grado</label>
                  <select
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-white"
                    value={formData.grade}
                    onChange={(e) => setFormData({...formData, grade: e.target.value})}
                  >
                    <option value="">Seleccionar...</option>
                    <option value="1">1°</option>
                    <option value="2">2°</option>
                    <option value="3">3°</option>
                    <option value="4">4°</option>
                    <option value="5">5°</option>
                  </select>
                </div>
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sección</label>
                  <select
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-white"
                    value={formData.section}
                    onChange={(e) => setFormData({...formData, section: e.target.value})}
                  >
                    <option value="">Seleccionar...</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                    <option value="E">E</option>
                    <option value="F">F</option>
                  </select>
                </div>
              </div>
              
              <div className="pt-4 flex gap-3">
                <button 
                  type="button"
                  onClick={handleCloseModal}
                  className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium"
                >
                  {editingStudent ? 'Guardar Cambios' : 'Agregar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-blue-50/50">
              <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                <FileSpreadsheet className="text-blue-600" size={24} />
                Importar Estudiantes
              </h3>
              <button onClick={() => setIsImportModalOpen(false)} className="text-gray-400 hover:text-gray-600 transition-colors p-1 hover:bg-white rounded-full">
                <X size={20} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-gray-600 mb-6 text-center">
                ¿Tienes el archivo Excel con los datos de los estudiantes listo para importar?
                <br /><br />
                Si no lo tienes, haz clic en "Descargar Plantilla" para obtener un archivo con el formato correcto.
              </p>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={processImport}
                  className="w-full px-4 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium flex items-center justify-center gap-2"
                >
                  <FileSpreadsheet size={18} />
                  Sí, importar archivo
                </button>
                <button 
                  onClick={downloadTemplate}
                  className="w-full px-4 py-3 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium flex items-center justify-center gap-2"
                >
                  <Download size={18} />
                  No, descargar plantilla
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Alert Modal */}
      {alertMessage && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden text-center p-6">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="text-blue-600" size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Aviso</h3>
            <p className="text-gray-600 mb-6">{alertMessage}</p>
            <button 
              onClick={() => setAlertMessage(null)}
              className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium"
            >
              Aceptar
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden text-center p-6">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="text-red-600" size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Eliminar Estudiante</h3>
            <p className="text-gray-600 mb-6">¿Está seguro de eliminar este estudiante? Esta acción no se puede deshacer.</p>
            <div className="flex gap-3">
              <button 
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button 
                onClick={confirmDelete}
                className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors font-medium"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {isReportModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden text-left">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <FileSpreadsheet size={20} className="text-green-600" />
                Descargar Reporte Excel
              </h3>
              <button onClick={() => setIsReportModalOpen(false)} className="text-gray-400 hover:text-gray-600 bg-white p-1 rounded-full hover:bg-gray-100">
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Tipo de Reporte</label>
                <select 
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as any)}
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="monthly">Reporte Mensual</option>
                  <option value="yearly">Reporte Anual</option>
                </select>
              </div>

              {reportType === 'monthly' && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Mes del Reporte</label>
                  <div className="flex gap-2">
                    <select 
                      value={reportMonth}
                      onChange={(e) => setReportMonth(Number(e.target.value))}
                      className="flex-1 px-4 py-2 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {Array.from({length: 12}).map((_, i) => (
                        <option key={i} value={i}>{new Date(reportYear, i, 1).toLocaleString('es-ES', { month: 'long' })}</option>
                      ))}
                    </select>
                    <select 
                      value={reportYear}
                      onChange={(e) => setReportYear(Number(e.target.value))}
                      className="w-32 px-4 py-2 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value={new Date().getFullYear()}>{new Date().getFullYear()}</option>
                      <option value={new Date().getFullYear() - 1}>{new Date().getFullYear() - 1}</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
            <div className="px-6 py-4 bg-gray-50 flex gap-3 border-t border-gray-100">
              <button 
                onClick={() => setIsReportModalOpen(false)}
                className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl hover:bg-white transition-colors font-medium text-sm text-center"
              >
                Cancelar
              </button>
              <button 
                onClick={() => {
                  if (reportType === 'monthly') exportMonthlyReport();
                  else exportYearlyReport();
                }}
                className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors font-medium flex items-center justify-center gap-2"
              >
                <Download size={18} /> Descargar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
