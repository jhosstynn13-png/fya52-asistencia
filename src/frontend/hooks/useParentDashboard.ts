
import { useState, useEffect } from 'react';
import { User, Student, AttendanceRecord } from '@/backend/types';
import { getStudentRecords, getStudentById, getStudentAttendanceSummary, getStaffAssignedToStudent } from '@/backend/services/dataService';

export const useParentDashboard = (user: User) => {
  const [children, setChildren] = useState<Student[]>([]);
  const [childrenStats, setChildrenStats] = useState<Record<string, { present: number, late: number, absent: number, pct: number }>>({});
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [assignedStaff, setAssignedStaff] = useState<{ teachers: User[], auxiliaries: User[] }>({ teachers: [], auxiliaries: [] });
  const [loading, setLoading] = useState(true);
  
  // Calendar State
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(new Date().toISOString().split('T')[0]);

  // Load Children Info & Stats
  useEffect(() => {
    const loadData = async () => {
        if (!user.childrenIds || user.childrenIds.length === 0) return;
        
        const loadedChildren = (await Promise.all(
          user.childrenIds!.map(id => getStudentById(id))
        )).filter((s): s is Student => !!s);
        
        setChildren(loadedChildren);
        
        // Load stats for all children
        const statsMap: Record<string, any> = {};
        await Promise.all(loadedChildren.map(async (child) => {
            const stats = await getStudentAttendanceSummary(child.id);
            statsMap[child.id] = stats;
        }));
        setChildrenStats(statsMap);

        if (loadedChildren.length > 0 && !selectedChildId) {
          setSelectedChildId(loadedChildren[0].id);
        }
    };

    loadData();

    const handleDataChange = () => {
        console.log("🔔 Real-time change detected, refreshing Parent Dashboard...");
        loadData();
    };

    window.addEventListener('fya_data_changed', handleDataChange);
    return () => window.removeEventListener('fya_data_changed', handleDataChange);
  }, [user.childrenIds]);

  // Load Records for selected child
  useEffect(() => {
    if (selectedChildId) {
      setLoading(true);
      Promise.all([
        getStudentRecords(selectedChildId),
        getStaffAssignedToStudent(selectedChildId)
      ]).then(([recordsData, staffData]) => {
        setRecords(recordsData);
        setAssignedStaff(staffData);
        setLoading(false);
      });
    }
  }, [selectedChildId]);

  // Calendar Logic
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  const getRecordForDate = (day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return records.find(r => r.date === dateStr);
  };

  const selectedRecord = selectedDate 
    ? records.find(r => r.date === selectedDate)
    : null;

  return {
    children,
    childrenStats, // Export stats map
    selectedChildId, setSelectedChildId,
    records,
    loading,
    currentDate, setCurrentDate,
    selectedDate, setSelectedDate,
    year, month,
    prevMonth, nextMonth,
    getRecordForDate,
    selectedRecord,
    assignedStaff
  };
};
