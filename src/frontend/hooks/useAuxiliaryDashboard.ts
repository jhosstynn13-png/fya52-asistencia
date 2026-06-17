
import { useState, useEffect, useMemo } from 'react';
import { User, Student, AttendanceStatus, AttendanceRecord, EducationLevel, ClassroomRequest } from '@/backend/types';
import { getStudents, submitAttendance, deleteAttendance, getDailyAttendance, updateUserLevel, getApprovedClassrooms, getAttendanceByRange } from '@/backend/services/dataService';

export const useAuxiliaryDashboard = (user: User) => {
  const [activeTab, setActiveTab] = useState<'registration' | 'reports'>('registration');
  const [reportViewMode, setReportViewMode] = useState<'grid' | 'detail'>('grid');
  const [selectedReportClassroom, setSelectedReportClassroom] = useState<ClassroomRequest | null>(null);
  const [rangeAttendanceMap, setRangeAttendanceMap] = useState<Record<string, Record<string, AttendanceRecord>>>({});
  const [reportSearchTerm, setReportSearchTerm] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomRequest[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string | "all">("all");
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<string>("all");
  const [selectedSectionFilter, setSelectedSectionFilter] = useState<string>("all");
  
  // FIX: Use manual string construction for Local Time instead of toISOString (UTC)
  // This prevents the date from skipping to tomorrow (or yesterday) based on timezone.
  const [date, setDate] = useState(() => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
  });
  
  const [searchTerm, setSearchTerm] = useState("");

  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceRecord>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [justification, setJustification] = useState("");
  const [selectedModalStatus, setSelectedModalStatus] = useState<AttendanceStatus | null>(null);

  const [assignedLevel, setAssignedLevel] = useState<EducationLevel | undefined>(user.assignedLevel);

  const loadData = async () => {
    if (!assignedLevel) return;
    const [allStudents, allClassrooms] = await Promise.all([
        getStudents(),
        getApprovedClassrooms()
    ]);

    const levelStudents = allStudents.filter(s => s.level === assignedLevel);
    setStudents(levelStudents);

    const levelClassrooms = allClassrooms.filter(c => c.level === assignedLevel);
    setClassrooms(levelClassrooms);
  };

  useEffect(() => {
    loadData();

    const handleDataChange = () => {
        console.log("🔔 Real-time change detected, refreshing Auxiliary Dashboard...");
        loadData();
    };

    window.addEventListener('fya_data_changed', handleDataChange);
    return () => window.removeEventListener('fya_data_changed', handleDataChange);
  }, [assignedLevel]);

  useEffect(() => {
    setAttendanceMap({}); 
    getDailyAttendance(date).then(records => {
      const map: Record<string, AttendanceRecord> = {};
      records.forEach(r => {
        map[r.studentId] = r;
      });
      setAttendanceMap(map);
    });
  }, [date]);

  const filteredStudents = useMemo(() => {
    let list = students;

    if (selectedClassroomId !== "all") {
        const classroom = classrooms.find(c => c.id === selectedClassroomId);
        if (classroom) {
            list = classroom.students;
        }
    } else {
        // If "all" classrooms is selected, filter students of classrooms matching the selected grade/section
        const matchingClassroomIds = classrooms
            .filter(c => {
                if (selectedGradeFilter !== "all" && c.grade !== selectedGradeFilter) return false;
                if (selectedSectionFilter !== "all" && c.section !== selectedSectionFilter) return false;
                return true;
            })
            .map(c => c.id);

        if (selectedGradeFilter !== "all" || selectedSectionFilter !== "all") {
            // Filter students that actually belong to any of the matching classrooms
            list = students.filter(student => {
                return classrooms.some(c => matchingClassroomIds.includes(c.id) && c.students.some(s => s.id === student.id));
            });
        }
    }

    if (!searchTerm.trim()) return list;
    return list.filter(student => 
        student.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [students, searchTerm, selectedClassroomId, classrooms, selectedGradeFilter, selectedSectionFilter]);

  const filteredClassrooms = useMemo(() => {
    if (!reportSearchTerm.trim()) return classrooms;
    const term = reportSearchTerm.toLowerCase();
    return classrooms.filter(c => 
        c.grade.toLowerCase().includes(term) || 
        c.section.toLowerCase().includes(term) ||
        c.course?.toLowerCase().includes(term) ||
        c.teacherName.toLowerCase().includes(term)
    );
  }, [classrooms, reportSearchTerm]);

  const handleLevelSelect = async (level: EducationLevel) => {
      await updateUserLevel(user.id, level);
      setAssignedLevel(level);
  };

  const handleChangeLevel = async () => {
      setAssignedLevel(undefined);
      setSearchTerm(""); // Reset search when changing level
      setSelectedGradeFilter("all");
      setSelectedSectionFilter("all");
      setSelectedClassroomId("all");
  };

  // Handler for "Quick Status" (Present or Late)
  const handleQuickStatus = async (student: Student, status: AttendanceStatus) => {
    setSaving(prev => ({ ...prev, [student.id]: true }));
    
    const existingRecord = attendanceMap[student.id];
    
    if (existingRecord && existingRecord.status === status) {
        // If the status is the same, unmark it (delete)
        await deleteAttendance(date, student.id);
        setAttendanceMap(prev => {
            const newMap = { ...prev };
            delete newMap[student.id];
            return newMap;
        });
    } else {
        // Otherwise, submit the new status
        const newRecord = await submitAttendance(date, student.id, status, user.id);
        setAttendanceMap(prev => ({ ...prev, [student.id]: newRecord }));
    }
    
    setSaving(prev => ({ ...prev, [student.id]: false }));
  };

  // Open Modal for other options
  const openActionModal = (student: Student) => {
    setSelectedStudent(student);
    
    // PRE-FILL LOGIC: Check if record exists and has observation
    const existingRecord = attendanceMap[student.id];
    setJustification(existingRecord?.observation || ""); 
    setSelectedModalStatus(existingRecord?.status || null);
    
    setModalOpen(true);
  };

  const handleModalSubmit = async () => {
    if (!selectedStudent || !selectedModalStatus) return;
    
    setModalOpen(false);
    setSaving(prev => ({ ...prev, [selectedStudent.id]: true }));

    const newRecord = await submitAttendance(
      date, 
      selectedStudent.id, 
      selectedModalStatus, 
      user.id, 
      justification
    );

    setAttendanceMap(prev => ({ ...prev, [selectedStudent.id]: newRecord }));
    setSaving(prev => ({ ...prev, [selectedStudent.id]: false }));
  };

  // NEW: Load attendance for a range of dates (for detailed report)
  const loadRangeAttendance = async (dates: string[]) => {
    const records = await getAttendanceByRange(dates);
    const map: Record<string, Record<string, AttendanceRecord>> = {};
    records.forEach(r => {
      if (!map[r.studentId]) map[r.studentId] = {};
      map[r.studentId][r.date] = r;
    });
    setRangeAttendanceMap(map);
    return map;
  };

  // NEW: Toggle mark in range (cycles: Present -> Absent -> Late -> null)
  const toggleMarkInRange = async (studentId: string, date: string) => {
    const currentRecord = rangeAttendanceMap[studentId]?.[date];
    const currentStatus = currentRecord?.status;
    
    let nextStatus: AttendanceStatus | null = null;
    if (!currentStatus) nextStatus = AttendanceStatus.PRESENT;
    else if (currentStatus === AttendanceStatus.PRESENT) nextStatus = AttendanceStatus.ABSENT;
    else if (currentStatus === AttendanceStatus.ABSENT) nextStatus = AttendanceStatus.LATE;
    else nextStatus = null;

    if (nextStatus) {
      const newRecord = await submitAttendance(date, studentId, nextStatus, user.id);
      setRangeAttendanceMap(prev => ({
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [date]: newRecord
        }
      }));
    } else {
      await deleteAttendance(date, studentId);
      setRangeAttendanceMap(prev => {
        const studentMap = { ...(prev[studentId] || {}) };
        delete studentMap[date];
        return {
          ...prev,
          [studentId]: studentMap
        };
      });
    }
  };

  return {
    students,
    classrooms,
    selectedClassroomId, setSelectedClassroomId,
    filteredStudents, 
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
  };
};
