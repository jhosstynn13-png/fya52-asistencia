
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { User, Role, SystemSettings, EducationLevel, AttendanceRecord, Student, ClassroomRequest, RequestStatus, RequestType, AttendanceStatus } from '@/backend/types';
import { getUsers, getSystemSettings, factoryReset, adminUpdateUser, deleteUser, toggleRegistrationLock, toggleDirectorRegistrationLock, createDirectUser, getStudents, getAttendanceStats, getClassroomRanking, importAllData, getApprovedClassrooms, getPendingRequests, approveUser, rejectUser, updateRequestStatus, getApprovalLogs, getAllAttendanceRecords, UserApprovalLog, rectifyUserStatus, rectifyRequestStatus, getAllRequests, generateMockData, getStudentAttendanceSummary, getStudentRecords, getUserById } from '@/backend/services/dataService';
import { supabaseService } from '@/backend/services/supabaseService';
import { Shield, Search, User as UserIcon, LogIn, Lock, Unlock, Database, Code, Key, Trash2, Edit, AlertTriangle, RefreshCw, Server, Save, X, RotateCcw, UserPlus, BarChart3, PieChart as PieIcon, TrendingUp, Users, CloudDownload, Bell, BookOpen, Calendar, Check, AlertCircle, Baby, Book, GraduationCap } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';
import * as XLSX from 'xlsx-js-style';
import { HelpTooltip } from '../components/HelpTooltip';

export const AdminDashboard: React.FC<{ user: User, onImpersonate: (u: User) => void }> = ({ user, onImpersonate }) => {
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get('tab');
    
    const activeTab = useMemo<'users' | 'system' | 'stats' | 'solicitudes' | 'registros' | 'aulas'>(() => {
        if (tabParam && ['users', 'system', 'stats', 'solicitudes', 'registros', 'aulas'].includes(tabParam)) {
            return tabParam as any;
        }
        return 'users';
    }, [tabParam]);

    const setActiveTab = (tab: 'users' | 'system' | 'stats' | 'solicitudes' | 'registros') => {
        setSearchParams({ tab });
    };

    const [allUsers, setAllUsers] = useState<User[]>([]);
    const [allStudents, setAllStudents] = useState<Student[]>([]);
    const [approvedClassrooms, setApprovedClassrooms] = useState<ClassroomRequest[]>([]);
    const [selectedClassroom, setSelectedClassroom] = useState<ClassroomRequest | null>(null);
    const [selectedTeacher, setSelectedTeacher] = useState<User | undefined>(undefined);
    const [classroomStudentsWithStats, setClassroomStudentsWithStats] = useState<any[]>([]);
    const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth());
    const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
    const [attendanceStats, setAttendanceStats] = useState<any[]>([]);
    const [classroomStats, setClassroomStats] = useState<any[]>([]);
    const [settings, setSettings] = useState<SystemSettings | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [roleFilter, setRoleFilter] = useState<string>("all");
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [levelFilter, setLevelFilter] = useState<string>("all");

    // Solicitudes & Registros States
    const [pendingRequests, setPendingRequests] = useState<ClassroomRequest[]>([]);
    const [allClassroomRequests, setAllClassroomRequests] = useState<ClassroomRequest[]>([]);
    const [approvalLogs, setApprovalLogs] = useState<UserApprovalLog[]>([]);
    const [rawAttendanceRecords, setRawAttendanceRecords] = useState<AttendanceRecord[]>([]);
    const [solicitudesInnerTab, setSolicitudesInnerTab] = useState<'personal' | 'classrooms' | 'students'>('personal');
    const [registrosInnerTab, setRegistrosInnerTab] = useState<'creation' | 'attendance' | 'classroom_requests'>('creation');
    const [isWorking, setIsWorking] = useState(false);

    // Rectification Modal States
    const [rectificationTarget, setRectificationTarget] = useState<{
        type: 'user' | 'request';
        id: string; // userId or requestId
        logId?: string; // Additional ID specifically for tracking logs
        name: string; // Target person name
        roleOrType: string; // role of user or type of request
        dni?: string;
        currentStatus: string;
        details?: string;
    } | null>(null);
    const [rectificationStatus, setRectificationStatus] = useState<string>('');
    const [rectificationNotes, setRectificationNotes] = useState<string>('');

    // Filter states for audit / logs
    const [logStatusFilter, setLogStatusFilter] = useState<string>("all");
    const [logRoleFilter, setLogRoleFilter] = useState<string>("all");
    const [logTypeFilter, setLogTypeFilter] = useState<string>("all");
    const [logDateFilter, setLogDateFilter] = useState<string>("");
    const [logSearchTerm, setLogSearchTerm] = useState("");
    
    // Attendance Audit Filters
    const [auditLevelFilter, setAuditLevelFilter] = useState<string>("all");
    const [auditClassFilter, setAuditClassFilter] = useState<string>("all");
    const [auditSearchTerm, setAuditSearchTerm] = useState("");
    const [auditDateFilter, setAuditDateFilter] = useState<string>("");
    const [auditStatusFilter, setAuditStatusFilter] = useState<string>("all");

    // Pagination for heavy lists
    const [visibleCount, setVisibleCount] = useState<Record<string, number>>({});
    
    // Edit Modal State
    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [editForm, setEditForm] = useState<Partial<User>>({});

    const [rejectRequestTarget, setRejectRequestTarget] = useState<string | null>(null);
    const [rejectRequestReason, setRejectRequestReason] = useState("");

    const [isCreatingUser, setIsCreatingUser] = useState(false);
    const [createForm, setCreateForm] = useState<Partial<User>>({ role: Role.TEACHER, gender: 'MALE' });
    const [parentLevel, setParentLevel] = useState<EducationLevel | ''>('');
    const [parentGrade, setParentGrade] = useState('');
    const [parentSection, setParentSection] = useState('');
    const [parentStudentId, setParentStudentId] = useState('');
    const [newStudentForm, setNewStudentForm] = useState({ firstName: '', lastName: '', dni: '' });

    // Create User Modal State
    const availableClassrooms = useMemo(() => {
        if (!parentLevel) return [];
        const rooms = approvedClassrooms
            .filter(c => c.level === parentLevel)
            .map(c => `${c.grade} - ${c.section}`);
        return [...new Set(rooms)].sort();
    }, [approvedClassrooms, parentLevel]);

    const [isProcessing, setIsProcessing] = useState(false);
    const [processStep, setProcessStep] = useState<string>('');
    const [processProgress, setProcessProgress] = useState<number>(0);
    const [processStartTime, setProcessStartTime] = useState<number | null>(null);
    const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState<string>('');
    const [confirmAction, setConfirmAction] = useState<{ type: 'DELETE' | 'IMPERSONATE' | 'RESET_SYSTEM' | 'RESTORE_BACKUP' | 'RESTORE_CLOUD_BACKUP' | 'GENERATE_MOCK', target?: User, id?: string, file?: File, backupData?: any } | null>(null);
    const [showCloudBackups, setShowCloudBackups] = useState(false);
    
    // Cancellation Ref
    const cancelTokenRef = useRef({ isCancelled: false });
    const [cloudBackups, setCloudBackups] = useState<any[]>([]);
    const [isLoadingBackups, setIsLoadingBackups] = useState(false);

    const loadCloudBackups = async () => {
        setIsLoadingBackups(true);
        setShowCloudBackups(true);
        try {
            const backups = await supabaseService.getBackups();
            setCloudBackups(backups);
        } catch(e) {
            console.error("Error cargando respaldos:", e);
        } finally {
            setIsLoadingBackups(false);
        }
    };

    useEffect(() => {
        if (selectedClassroom) {
            getUserById(selectedClassroom.teacherId).then(teacher => {
                setSelectedTeacher(teacher);
            });
            const loadStudentsStats = async () => {
                const detailedStudents = await Promise.all(selectedClassroom.students.map(async (s) => {
                    const att = await getStudentAttendanceSummary(s.id, undefined, selectedMonth, selectedYear);
                    return { ...s, attendance: att };
                }));
                detailedStudents.sort((a,b) => a.name.localeCompare(b.name));
                setClassroomStudentsWithStats(detailedStudents);
            };
            loadStudentsStats();
        } else {
            setSelectedTeacher(undefined);
            setClassroomStudentsWithStats([]);
        }
    }, [selectedClassroom, selectedMonth, selectedYear]);

    const refreshData = () => {
        getUsers().then(users => {
            setAllUsers([...users]); 
        });
        getStudents().then(students => {
            setAllStudents([...students]);
        });
        getApprovedClassrooms().then(classrooms => {
            setApprovedClassrooms([...classrooms]);
        });
        getAttendanceStats().then(stats => {
            setAttendanceStats([...stats]);
        });
        getClassroomRanking().then(ranking => {
            setClassroomStats([...ranking]);
        });
        getSystemSettings().then(s => setSettings({...s}));
        getPendingRequests().then(reqs => {
            setPendingRequests([...reqs]);
        });
        getAllRequests().then(reqs => {
            setAllClassroomRequests([...reqs]);
        });
        getApprovalLogs().then(logs => {
            setApprovalLogs([...logs]);
        });
        getAllAttendanceRecords().then(recs => {
            setRawAttendanceRecords([...recs]);
        });
    };

    useEffect(() => {
        refreshData();
        
        const handleDataChange = () => {
            console.log("🔔 Real-time change detected, refreshing Admin Dashboard...");
            refreshData();
        };

        window.addEventListener('fya_data_changed', handleDataChange);
        return () => window.removeEventListener('fya_data_changed', handleDataChange);
    }, []);

    const handleActionApproveUser = async (uid: string) => {
        setIsWorking(true);
        try {
            const success = await approveUser(uid);
            if (success) {
                refreshData();
            } else {
                alert("Error al aprobar el usuario.");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsWorking(false);
        }
    };

    const handleActionRejectUser = async (uid: string) => {
        setIsWorking(true);
        try {
            const success = await rejectUser(uid);
            if (success) {
                refreshData();
            } else {
                alert("Error al rechazar el usuario.");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsWorking(false);
        }
    };

    const handleActionApproveRequest = async (reqId: string) => {
        setIsWorking(true);
        try {
            const success = await rectifyRequestStatus(reqId, RequestStatus.APPROVED, "Aprobado por el Administrador");
            if (success) {
                refreshData();
            } else {
                alert("Error al aprobar la solicitud académica.");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsWorking(false);
        }
    };

    const handleActionRejectRequest = (reqId: string) => {
        setRejectRequestTarget(reqId);
        setRejectRequestReason("");
    };

    const confirmRejectRequest = async () => {
        if (!rejectRequestTarget) return;
        if (!rejectRequestReason.trim()) {
            alert("El motivo de rechazo es obligatorio.");
            return;
        }

        setIsWorking(true);
        try {
            const success = await rectifyRequestStatus(rejectRequestTarget, RequestStatus.REJECTED, rejectRequestReason.trim());
            if (success) {
                setRejectRequestTarget(null);
                setRejectRequestReason("");
                refreshData();
            } else {
                alert("Error al rechazar la solicitud académica.");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsWorking(false);
        }
    };


    const handleExportData = async () => {
        const { exportAllData } = await import('@/backend/services/dataService');
        const dataStr = await exportAllData();
        const blob = new Blob([dataStr], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `respaldo_sistema_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setConfirmAction({ type: 'RESTORE_BACKUP', file });
        e.target.value = ''; // Reset input
    };

    const superAdminEmails = ['jhosstynn13@gmail.com', 'desconocidojijas@gmail.com'];
    const isDev = user.id.startsWith('admin-') || user.password === 'TEMPORARY_PASSWORD_BYPASS' || superAdminEmails.includes(user.email?.toLowerCase() || '');

    // OPTIMIZATION: Memoize filtering to handle 10,000+ users efficiently
    const filteredUsers = useMemo(() => {
        // Enforce unique IDs to prevent rendering errors
        const uniqueUsersMap = new Map();
        for (const u of allUsers) {
            if (!uniqueUsersMap.has(u.id)) {
                uniqueUsersMap.set(u.id, u);
            }
        }
        const uniqueUsers = Array.from(uniqueUsersMap.values());

        return uniqueUsers.filter(u => {
            const matchesSearch = (u.name.toLowerCase().includes(searchTerm.toLowerCase()) || u.dni?.includes(searchTerm));
            const matchesRole = roleFilter === "all" || u.role === roleFilter;
            const matchesStatus = statusFilter === "all" || (statusFilter === "active" ? u.isActive : !u.isActive);
            const matchesLevel = levelFilter === "all" || u.assignedLevel === levelFilter;
            
            const isSelf = u.id === user.id;

            const isTargetSuperAdmin = u.id.startsWith('admin-') || u.password === 'TEMPORARY_PASSWORD_BYPASS' || superAdminEmails.includes(u.email?.toLowerCase() || '');
            if (!isDev && isTargetSuperAdmin) {
                return false;
            }

            return matchesSearch && matchesRole && matchesStatus && matchesLevel && !isSelf;
        });
    }, [allUsers, searchTerm, roleFilter, statusFilter, levelFilter, user.id, isDev]);

    // OPTIMIZATION: Memoize grouping
    const groupedUsers = useMemo(() => {
        const displayRoles = [Role.ADMIN, Role.DIRECTOR, Role.AUXILIARY, Role.TEACHER, Role.PARENT];

        return displayRoles.map(role => {
            const usersInRole = filteredUsers
                .filter(u => u.role === role)
                .sort((a, b) => a.name.localeCompare(b.name));
            return { role, users: usersInRole };
        }).filter(group => group.users.length > 0);
    }, [filteredUsers, isDev]);

    const getRoleBadge = (role: Role) => {
        switch(role) {
            case Role.ADMIN: return <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded font-bold border border-red-200">ADMIN</span>;
            case Role.DIRECTOR: return <span className="bg-indigo-100 text-indigo-800 text-xs px-2 py-1 rounded font-bold border border-indigo-200">DIRECTOR</span>;
            case Role.TEACHER: return <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded font-bold border border-blue-200">DOCENTE</span>;
            case Role.AUXILIARY: return <span className="bg-orange-100 text-orange-800 text-xs px-2 py-1 rounded font-bold border border-orange-200">AUXILIAR</span>;
            case Role.PARENT: return <span className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded font-bold border border-green-200">PADRE</span>;
            default: return <span className="bg-gray-100 text-gray-800 text-xs px-2 py-1 rounded font-bold">{role}</span>;
        }
    };

    useEffect(() => {
        if (isProcessing && processProgress > 0 && processProgress < 100 && processStartTime) {
            const timer = setInterval(() => {
                const now = Date.now();
                const elapsed = Math.max(1000, now - processStartTime);
                // Calculate estimated total duration based on current progress mapping to time
                const estimatedTotal = (elapsed / processProgress) * 100;
                let remaining = estimatedTotal - elapsed;
                
                // Add a small buffer since some steps are heavier
                if (processProgress < 30) remaining *= 1.5;

                if (remaining > 0) {
                    const seconds = Math.ceil(remaining / 1000);
                    if (seconds > 60) {
                        const mins = Math.floor(seconds / 60);
                        const secs = seconds % 60;
                        setEstimatedTimeRemaining(`~${mins}m ${secs}s restantes`);
                    } else {
                        setEstimatedTimeRemaining(`~${seconds}s restantes`);
                    }
                } else {
                    setEstimatedTimeRemaining('Terminando...');
                }
            }, 1000);
            return () => clearInterval(timer);
        } else if (processProgress === 100) {
            setEstimatedTimeRemaining('Completado');
        } else if (!isProcessing) {
            setEstimatedTimeRemaining('');
            setProcessStartTime(null);
        }
    }, [isProcessing, processProgress, processStartTime]);

    // --- ACTIONS HANDLERS ---

    const handleToggleLock = async (currentStatus: boolean) => {
        await toggleRegistrationLock(!currentStatus);
        refreshData();
    };

    const handleToggleDirectorLock = async (currentStatus: boolean) => {
        await toggleDirectorRegistrationLock(!currentStatus);
        refreshData();
    };

    const handleEditUser = (targetUser: User) => {
        setEditingUser(targetUser);
        setEditForm({ ...targetUser });
    };

    const handleSaveEdit = async () => {
        if (!editingUser) return;
        const success = await adminUpdateUser(editingUser.id, editForm);
        if (success) {
            setEditingUser(null);
            refreshData();
        } else {
            alert("Error al actualizar usuario. El DNI ya está registrado en el sistema.");
        }
    };

    const handleRectify = async () => {
        if (!rectificationTarget) return;
        if (!rectificationNotes.trim()) {
            alert("Por favor ingrese un motivo/justificación de la rectificación.");
            return;
        }

        setIsWorking(true);
        try {
            if (rectificationTarget.type === 'user') {
                const success = await rectifyUserStatus(
                    rectificationTarget.id,
                    rectificationStatus as 'Aceptado' | 'Rechazado' | 'Pendiente',
                    rectificationNotes,
                    rectificationTarget.logId
                );
                if (success) {
                    setRectificationTarget(null);
                    setRectificationNotes('');
                    refreshData();
                } else {
                    alert("No se pudo rectificar el estado de la cuenta.");
                }
            } else if (rectificationTarget.type === 'request') {
                const success = await rectifyRequestStatus(
                    rectificationTarget.id,
                    rectificationStatus as any,
                    rectificationNotes
                );
                if (success) {
                    setRectificationTarget(null);
                    setRectificationNotes('');
                    refreshData();
                } else {
                    alert("No se pudo rectificar el estado de la solicitud académica.");
                }
            }
        } catch (err: any) {
            console.error("Error during rectification: ", err);
            alert("Ocurrió un error inesperado al procesar la rectificación.");
        } finally {
            setIsWorking(false);
        }
    };

    // Trigger Delete Modal
    const requestDeleteUser = (e: React.MouseEvent, u: User) => {
        e.preventDefault();
        e.stopPropagation();
        setConfirmAction({ type: 'DELETE', target: u, id: u.id });
    };

    // Trigger Impersonate Modal
    const requestImpersonate = (e: React.MouseEvent, u: User) => {
        e.preventDefault();
        e.stopPropagation();
        setConfirmAction({ type: 'IMPERSONATE', target: u });
    };

    // --- EXECUTE ACTIONS ---

    const executeAction = async () => {
        if (!confirmAction) return;
        setIsProcessing(true);
        cancelTokenRef.current.isCancelled = false; // Reset cancel flag

        try {
            if (confirmAction.type === 'DELETE' && confirmAction.id) {
                const success = await deleteUser(confirmAction.id);
                if (success) {
                    setAllUsers(prev => prev.filter(u => u.id !== confirmAction.id));
                    refreshData(); 
                } else {
                    alert("Error al eliminar usuario.");
                }
            } 
            else if (confirmAction.type === 'IMPERSONATE' && confirmAction.target) {
                onImpersonate(confirmAction.target);
            }
            else if (confirmAction.type === 'RESET_SYSTEM') {
                try {
                    // 1. Crear respaldo para descarga local
                    console.log("💾 Generando respaldo local antes del reset...");
                    setProcessStep("Descargando respaldo local...");
                    setProcessProgress(0);
                    setProcessStartTime(Date.now());

                    const backupData = {
                        users: allUsers,
                        students: allStudents,
                        attendanceCount: attendanceStats.length,
                        date: new Date().toISOString(),
                        type: "pre_reset_backup"
                    };
                    
                    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `respaldo_seguridad_${new Date().toISOString().split('T')[0]}.json`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);

                    // 2. Ejecutar reset
                    console.log("🔥 Ejecutando reset de base de datos...");
                    await factoryReset((step, progress) => {
                        setProcessStep(step);
                        setProcessProgress(progress);
                    }, () => cancelTokenRef.current.isCancelled);
                    
                    if (cancelTokenRef.current.isCancelled) {
                        return; // Detener flujo si se canceló
                    }

                    // Pequeña pausa para asegurar que el usuario vea que terminó
                    setTimeout(() => {
                        window.location.reload();
                    }, 1000);
                    return; // Don't close modal yet, we are reloading
                } catch (error) {
                    console.error("Reset failed:", error);
                    alert("Error al realizar el reset. Revisa la consola para más detalles.");
                }
            }
            else if (confirmAction.type === 'RESTORE_BACKUP' && confirmAction.file) {
                const text = await confirmAction.file.text();
                const { importAllData } = await import('@/backend/services/dataService');
                const success = await importAllData(text);
                if (success) {
                    alert("Respaldo restaurado con éxito. La página se recargará.");
                    window.location.reload();
                    return;
                } else {
                    alert("Error al restaurar el respaldo. Verifica el formato del archivo.");
                }
            }
            else if (confirmAction.type === 'RESTORE_CLOUD_BACKUP' && confirmAction.id) {
                // Fetch full data using backup ID
                const backupData = await supabaseService.getBackupData(confirmAction.id);
                if (!backupData) {
                    alert("No se pudo obtener el cuerpo completo del respaldo seleccionado desde Supabase.");
                    return;
                }
                
                const dataString = typeof backupData === 'string' 
                    ? backupData 
                    : JSON.stringify(backupData);
                    
                const { importAllData } = await import('@/backend/services/dataService');
                const success = await importAllData(dataString);
                if (success) {
                    alert("Respaldo de la nube restaurado con éxito. La página se recargará.");
                    window.location.reload();
                    return;
                } else {
                    alert("Error al restaurar el respaldo de la nube.");
                }
            }
            else if (confirmAction.type === 'GENERATE_MOCK') {
                try {
                    await generateMockData(() => cancelTokenRef.current.isCancelled);
                    if (cancelTokenRef.current.isCancelled) return;
                    alert("Datos masivos generados exitosamente. La página se recargará.");
                    window.location.reload();
                    return;
                } catch (error) {
                    console.error("Error generating mock data:", error);
                    alert("Error al generar datos masivos.");
                }
            }
        } catch (err) {
            console.error("Action execution failed:", err);
        } finally {
            setIsProcessing(false);
            setConfirmAction(null); // Close modal
        }
    };

    const handleCreateUser = async () => {
        if (!createForm.firstName || !createForm.lastName || !createForm.dni) {
            alert("Nombre, Apellido y DNI son obligatorios.");
            return;
        }

        let userToCreate = { ...createForm };

        if (createForm.role === Role.PARENT) {
            if (!parentStudentId) {
                alert("Debe asignar un estudiante al padre de familia.");
                return;
            }
            if (parentStudentId === 'NEW' && (!newStudentForm.firstName || !newStudentForm.lastName || !newStudentForm.dni)) {
                alert("Debe completar los datos del nuevo estudiante.");
                return;
            }

            let finalChildrenIds: string[] = [];

            if (parentStudentId === 'NEW') {
                const { addStudentDirectly } = await import('@/backend/services/dataService');
                const studentName = `${newStudentForm.firstName} ${newStudentForm.lastName}`;
                const newStud = await addStudentDirectly({
                    name: studentName,
                    dni: newStudentForm.dni,
                    level: parentLevel as EducationLevel,
                    grade: parentGrade.split('-')[0].trim(),
                    section: parentGrade.split('-')[1]?.trim() || 'A',
                    parent: {
                        name: `${createForm.firstName} ${createForm.lastName}`,
                        dni: createForm.dni,
                        phone: createForm.phone || ''
                    },
                    parents: [{
                        name: `${createForm.firstName} ${createForm.lastName}`,
                        dni: createForm.dni,
                        phone: createForm.phone || ''
                    }]
                });
                if (newStud.success && newStud.student) {
                    finalChildrenIds = [newStud.student.id];
                } else {
                    alert(newStud.message || "Error al crear el estudiante.");
                    return;
                }
            } else {
                finalChildrenIds = [parentStudentId];
                // Update parent info in existing student
                const { updateStudentDirectly, getStudentById } = await import('@/backend/services/dataService');
                const existing = getStudentById(parentStudentId);
                if (existing) {
                    const newParent = {
                        name: `${createForm.firstName} ${createForm.lastName}`,
                        dni: createForm.dni,
                        phone: createForm.phone || ''
                    };
                    const updatedParents = existing.parents ? [...existing.parents, newParent] : [newParent];
                    await updateStudentDirectly(parentStudentId, { parents: updatedParents, parent: updatedParents[0] });
                }
            }
            userToCreate.childrenIds = finalChildrenIds;
        }

        // This function creates a user with a standard ID (u-timestamp), not u-adm-
        const success = await createDirectUser(userToCreate);
        if (success) {
            setIsCreatingUser(false);
            setCreateForm({ role: Role.TEACHER, gender: 'MALE' }); 
            setParentLevel('');
            setParentGrade('');
            setParentSection('');
            setParentStudentId('');
            setNewStudentForm({ firstName: '', lastName: '', dni: '' });
            refreshData();
        } else {
            alert("Error al crear usuario. El DNI ya está registrado en el sistema.");
        }
    };

    const loadMoreAction = (role: string) => {
        setVisibleCount(prev => ({
            ...prev,
            [role]: (prev[role] || 30) + 50
        }));
    };

    const filteredApprovalLogs = useMemo(() => {
        return approvalLogs.filter(log => {
            // Status filter
            if (logStatusFilter !== "all" && log.status.toLowerCase() !== logStatusFilter.toLowerCase()) return false;
            
            // Role filter
            if (logRoleFilter !== "all" && log.userRole.toLowerCase() !== logRoleFilter.toLowerCase()) return false;

            // Type filter
            if (logTypeFilter === "modification" && !log.isModification) return false;
            if (logTypeFilter === "normal" && log.isModification) return false;
            
            // Date filter
            if (logDateFilter) {
                const logDate = new Date(log.createdAt).toISOString().split('T')[0];
                if (logDate !== logDateFilter) return false;
            }

            // Search filter
            if (logSearchTerm) {
                const term = logSearchTerm.toLowerCase();
                const nameMatches = log.userName.toLowerCase().includes(term);
                const dniMatches = log.userDni.toLowerCase().includes(term);
                if (!nameMatches && !dniMatches) return false;
            }
            
            return true;
        }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }, [approvalLogs, logStatusFilter, logRoleFilter, logTypeFilter, logDateFilter, logSearchTerm]);

    const filteredAttendanceLogs = useMemo(() => {
        return rawAttendanceRecords.filter(r => {
            const student = allStudents.find(s => s.id === r.studentId);
            if (!student) return false;
            
            // Level Filter
            if (auditLevelFilter !== "all" && student.level !== auditLevelFilter) return false;
            
            // Class/Aula Filter
            if (auditClassFilter !== "all") {
                const classKey = `${student.level}-${student.grade}-${student.section}`;
                if (classKey !== auditClassFilter) return false;
            }
            
            // Date Filter
            if (auditDateFilter && r.date !== auditDateFilter) return false;
            
            // Status Filter (P, T, F, J)
            if (auditStatusFilter !== "all") {
                if (auditStatusFilter === "P" && r.status !== "PRESENT") return false;
                if (auditStatusFilter === "T" && r.status !== "LATE" && r.status !== "JUSTIFIED_LATE") return false;
                if (auditStatusFilter === "F" && r.status !== "ABSENT") return false;
                if (auditStatusFilter === "J" && r.status !== "JUSTIFIED_ABSENCE" && r.status !== "JUSTIFIED_LATE") return false;
            }
            
            // Search filter by student name or DNI
            if (auditSearchTerm) {
                const term = auditSearchTerm.toLowerCase();
                const nameMatches = student.name.toLowerCase().includes(term);
                const dniMatches = student.dni ? student.dni.toLowerCase().includes(term) : false;
                if (!nameMatches && !dniMatches) return false;
            }
            
            return true;
        });
    }, [rawAttendanceRecords, allStudents, auditLevelFilter, auditClassFilter, auditDateFilter, auditStatusFilter, auditSearchTerm]);

    return (
        <div className="space-y-6 p-4">
            {/* Header Clean Style per View */}
            {activeTab === 'users' && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <Code className="text-primary-600" size={24}/> Gestión de Usuarios (Admin)
                            <HelpTooltip text="Administre todos los roles del sistema, apruebe registros nuevos y controle el acceso de la institución." />
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Administra las cuentas de directores, docentes, auxiliares y padres de familia.</p>
                    </div>
                </div>
            )}

            {activeTab === 'solicitudes' && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <Bell className="text-amber-500" size={24}/> Solicitudes y Aprobaciones
                            <HelpTooltip text="Bandeja de entrada para procesar cuentas pendientes de activación." />
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Revisa y procesa las solicitudes de registro de cuentas y creación de nuevas aulas académicas.</p>
                    </div>
                </div>
            )}

            {activeTab === 'registros' && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <BookOpen className="text-blue-600" size={24}/> Historial de Registros
                            <HelpTooltip text="Mantenga el registro inmutable de todos los accesos al sistema y cambios, nadie puede alterar estos eventos para auditoría transparente." />
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Consulta los registros de creación de usuarios, accesos y auditorías de asistencia de aulas.</p>
                    </div>
                </div>
            )}

            {activeTab === 'aulas' && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <Book className="text-indigo-600" size={24}/> Aulas Activas
                            <HelpTooltip text="Gestión del estado de las aulas activas donde el personal registra asistencias diariamente." />
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Revisa el estado y configuración de las aulas creadas y aprobadas en el sistema.</p>
                    </div>
                </div>
            )}

            {activeTab === 'system' && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <Server className="text-purple-600" size={24}/> Configuración del Sistema
                            <HelpTooltip text="Ajustes de seguridad del servidor y opciones de reseteo para el mantenimiento." />
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Configura parámetros de seguridad global, realiza copias de seguridad de datos o restaura el sistema.</p>
                    </div>
                </div>
            )}

            {activeTab === 'stats' && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                            <BarChart3 className="text-green-600" size={24}/> Métricas del Sistema
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Gráficos y analíticas en tiempo real sobre la asistencia estudiantil y actividad de los usuarios.</p>
                    </div>
                </div>
            )}

            {/* --- USERS TAB --- */}
            {activeTab === 'users' && (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="p-4 border-b border-gray-200 flex flex-col lg:flex-row justify-between items-center gap-4 bg-gray-50">
                        <div className="flex flex-col md:flex-row gap-2 w-full lg:w-auto flex-1">
                            <div className="relative flex-1 lg:max-w-xs">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16}/>
                                <input 
                                    className="pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:border-primary-500 w-full"
                                    placeholder="Buscar por nombre o DNI..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            
                            <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
                                <select 
                                    value={roleFilter}
                                    onChange={e => setRoleFilter(e.target.value)}
                                    className="border border-gray-300 rounded-lg py-2 px-3 text-xs bg-white hover:bg-gray-50 transition-colors outline-none focus:border-primary-500 min-w-[120px]"
                                >
                                    <option value="all">Todos los Roles</option>
                                    <option value={Role.ADMIN}>Administradores</option>
                                    <option value={Role.DIRECTOR}>Directores</option>
                                    <option value={Role.TEACHER}>Docentes</option>
                                    <option value={Role.AUXILIARY}>Auxiliares</option>
                                    <option value={Role.PARENT}>Padres</option>
                                </select>

                                <select 
                                    value={statusFilter}
                                    onChange={e => setStatusFilter(e.target.value)}
                                    className="border border-gray-300 rounded-lg py-2 px-3 text-xs bg-white hover:bg-gray-50 transition-colors outline-none focus:border-primary-500"
                                >
                                    <option value="all">Todo Estado</option>
                                    <option value="active">Activos</option>
                                    <option value="blocked">Bloqueados</option>
                                </select>

                                <select 
                                    value={levelFilter}
                                    onChange={e => setLevelFilter(e.target.value)}
                                    className="border border-gray-300 rounded-lg py-2 px-3 text-xs bg-white hover:bg-gray-50 transition-colors outline-none focus:border-primary-500"
                                >
                                    <option value="all">Todo Nivel</option>
                                    <option value={EducationLevel.PRIMARY}>Primaria</option>
                                </select>
                            </div>
                        </div>

                        <button 
                            onClick={() => setIsCreatingUser(true)}
                            className="w-full lg:w-auto px-4 py-2 bg-green-600 text-white text-sm font-bold rounded-lg hover:bg-green-700 flex items-center justify-center gap-2 shadow-sm transition-all"
                        >
                            <UserPlus size={16}/> Crear Usuario
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-gray-100 text-xs text-gray-500 uppercase font-semibold">
                                <tr>
                                    <th className="px-6 py-3">Usuario</th>
                                    <th className="px-6 py-3">Rol</th>
                                    <th className="px-6 py-3">Estado</th>
                                    <th className="px-6 py-3 text-center">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {groupedUsers.map(group => (
                                    <React.Fragment key={group.role}>
                                        <tr className="bg-gray-200/60 border-t border-b border-gray-300">
                                            <td colSpan={4} className="px-6 py-2 text-xs font-bold text-gray-700 uppercase tracking-wider">
                                                {group.role === Role.PARENT ? "PADRES DE FAMILIA" : 
                                                 group.role === Role.TEACHER ? "DOCENTES" : 
                                                 group.role === Role.AUXILIARY ? "AUXILIARES" : 
                                                 group.role === Role.DIRECTOR ? "DIRECTORES" : 
                                                 group.role === Role.ADMIN ? "ADMINISTRADORES" : group.role} ({group.users.length})
                                            </td>
                                        </tr>
                                        {group.users.slice(0, visibleCount[group.role] || 30).map(u => (
                                            <tr key={u.id} className="hover:bg-gray-50 animate-in fade-in duration-300">
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <img src={u.avatar} className="w-9 h-9 rounded-full bg-gray-200 border border-gray-200" loading="lazy" referrerPolicy="no-referrer"/>
                                                        <div>
                                                            <div className="font-bold text-gray-900 text-sm">{u.name}</div>
                                                            <div className="text-xs text-gray-400">{u.id}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    {getRoleBadge(u.role)}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {u.isActive ? (
                                                        <span className="flex items-center gap-1 text-green-600 text-xs font-bold"><Unlock size={12}/> Activo</span>
                                                    ) : (
                                                        <span className="flex items-center gap-1 text-red-600 text-xs font-bold"><Lock size={12}/> Bloqueado</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <div className="flex items-center justify-center gap-2">
                                                        {(!(!isDev && u.role === Role.ADMIN)) && (
                                                            <button 
                                                                onClick={(e) => requestImpersonate(e, u)}
                                                                className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                                                title="Impersonar"
                                                            >
                                                                <LogIn size={18}/>
                                                            </button>
                                                        )}
                                                        <button 
                                                            onClick={(e) => { e.preventDefault(); handleEditUser(u); }}
                                                            className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors"
                                                            title="Editar"
                                                        >
                                                            <Edit size={18}/>
                                                        </button>
                                                        <button 
                                                            onClick={(e) => requestDeleteUser(e, u)}
                                                            className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                                            title="Eliminar"
                                                        >
                                                            <Trash2 size={18}/>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {group.users.length > (visibleCount[group.role] || 30) && (
                                            <tr>
                                                <td colSpan={4} className="p-0">
                                                    <button 
                                                        onClick={() => loadMoreAction(group.role)}
                                                        className="w-full py-3 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-primary-600 uppercase tracking-widest border-b border-gray-200"
                                                    >
                                                        Cargar más de {group.role === Role.PARENT ? "PADRES" : group.role} (+{group.users.length - (visibleCount[group.role] || 30)} restantes)
                                                    </button>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                ))}
                                {filteredUsers.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="text-center py-8 text-gray-400 text-sm">No se encontraron usuarios que coincidan con la búsqueda.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
            
            {/* --- SOLICITUDES TAB --- */}
            {activeTab === 'solicitudes' && (
                <div className="space-y-6">
                    {/* Inner tab controls */}
                    <div className="flex border-b border-gray-200 gap-4">
                        <button
                            onClick={() => setSolicitudesInnerTab('personal')}
                            className={`pb-3 text-sm font-bold border-b-2 hover:text-primary-600 transition-colors ${solicitudesInnerTab === 'personal' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
                        >
                            Registro de Personal ({allUsers.filter(u => u.isPending).length})
                        </button>
                        <button
                            onClick={() => setSolicitudesInnerTab('classrooms')}
                            className={`pb-3 text-sm font-bold border-b-2 hover:text-primary-600 transition-colors ${solicitudesInnerTab === 'classrooms' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
                        >
                            Creación de Aulas ({pendingRequests.filter(r => r.type !== RequestType.ADD_STUDENTS).length})
                        </button>
                        <button
                            onClick={() => setSolicitudesInnerTab('students')}
                            className={`pb-3 text-sm font-bold border-b-2 hover:text-primary-600 transition-colors ${solicitudesInnerTab === 'students' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
                        >
                            Adición de Alumnos ({pendingRequests.filter(r => r.type === RequestType.ADD_STUDENTS).length})
                        </button>
                    </div>

                    {solicitudesInnerTab === 'personal' && (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                    <Bell size={18} className="text-amber-500"/> Solicitudes de Registro de Personal
                                </h3>
                                <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-1 rounded-full">
                                    {allUsers.filter(u => u.isPending).length} pendientes
                                </span>
                            </div>
                            <div className="p-6">
                                {allUsers.filter(u => u.isPending).length === 0 ? (
                                    <div className="text-center py-12 text-gray-500">
                                        <Bell size={48} className="mx-auto mb-3 text-gray-300 stroke-1" />
                                        <p className="font-medium">No hay solicitudes de registro de cuentas pendientes.</p>
                                        <p className="text-xs text-gray-400 mt-1">Todos los docentes, auxiliares, directores y padres están activos.</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {allUsers.filter(u => u.isPending).map(u => (
                                            <div key={u.id} className="p-5 border border-gray-200 rounded-xl hover:shadow-md transition-shadow flex flex-col justify-between bg-white">
                                                <div>
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="flex items-center gap-3">
                                                            <img src={u.avatar} alt={u.name} className="w-10 h-10 rounded-full bg-gray-100 border border-gray-100" referrerPolicy="no-referrer" />
                                                            <div>
                                                                <h4 className="font-bold text-gray-800 text-sm leading-snug">{u.name}</h4>
                                                                <span className={`inline-block text-[10px] font-extrabold tracking-wider px-2 py-0.5 rounded-full mt-1 ${
                                                                    u.role === Role.DIRECTOR ? 'bg-purple-100 text-purple-800' :
                                                                    u.role === Role.TEACHER ? 'bg-blue-100 text-blue-800' :
                                                                    u.role === Role.AUXILIARY ? 'bg-orange-100 text-orange-850' : 'bg-gray-100 text-gray-850'
                                                                }`}>
                                                                    {u.role}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <span className="text-xs font-mono text-gray-500 bg-gray-50 px-2 py-1 rounded border border-gray-100">
                                                            DNI: {u.dni}
                                                        </span>
                                                    </div>
                                                    <div className="mt-4 space-y-1.5 text-xs text-gray-600">
                                                        {u.phone && <p>📞 <strong>Teléfono:</strong> {u.phone}</p>}
                                                        {u.assignedLevel && <p>🏫 <strong>Nivel Asignado:</strong> {u.assignedLevel}</p>}
                                                    </div>
                                                </div>
                                                <div className="flex gap-2 mt-5 border-t border-gray-100 pt-4">
                                                    <button
                                                        onClick={() => handleActionApproveUser(u.id)}
                                                        disabled={isWorking}
                                                        className="flex-1 bg-green-600 hover:bg-green-700 text-white text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                                                    >
                                                        <Check size={14}/> Aprobar
                                                    </button>
                                                    <button
                                                        onClick={() => handleActionRejectUser(u.id)}
                                                        disabled={isWorking}
                                                        className="flex-1 border border-red-200 hover:bg-red-50 text-red-600 text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                                    >
                                                        <X size={14}/> Rechazar
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {solicitudesInnerTab === 'classrooms' && (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                    <Users size={18} className="text-blue-500"/> Solicitudes de Creación de Aulas
                                </h3>
                                <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-1 rounded-full">
                                    {pendingRequests.filter(r => r.type !== RequestType.ADD_STUDENTS).length} pendientes
                                </span>
                            </div>
                            <div className="p-6">
                                {pendingRequests.filter(r => r.type !== RequestType.ADD_STUDENTS).length === 0 ? (
                                    <div className="text-center py-12 text-gray-500">
                                        <Users size={48} className="mx-auto mb-3 text-gray-300 stroke-1" />
                                        <p className="font-medium">No hay solicitudes de creación de aula pendientes.</p>
                                        <p className="text-xs text-gray-400 mt-1">Todas las creaciones de aula han sido procesadas.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {pendingRequests.filter(r => r.type !== RequestType.ADD_STUDENTS).map(r => (
                                            <div key={r.id} className="p-5 border border-gray-200 rounded-xl hover:shadow-md transition-shadow bg-white">
                                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4 mb-4">
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="text-[10px] font-extrabold tracking-wider px-2.5 py-1 rounded-full bg-blue-100 text-blue-850">
                                                                CREACIÓN DE AULA
                                                            </span>
                                                            <span className="text-xs font-bold text-gray-700 bg-gray-50 px-2 py-0.5 rounded border">
                                                                {r.grade} {r.section} - {r.level}
                                                            </span>
                                                        </div>
                                                        <h4 className="font-bold text-gray-800 text-base mt-2">
                                                            Solicitado por el docente: <span className="text-primary-700 font-extrabold">{r.teacherName}</span>
                                                        </h4>
                                                        {r.course && <p className="text-xs text-gray-500 mt-0.5"><strong>Curso:</strong> {r.course}</p>}
                                                    </div>
                                                    <div className="flex gap-2 self-start lg:self-center">
                                                        <button
                                                            onClick={() => handleActionApproveRequest(r.id)}
                                                            disabled={isWorking}
                                                            className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold py-2 px-4 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                                                        >
                                                            <Check size={14}/> Aprobar Aula
                                                        </button>
                                                        <button
                                                            onClick={() => handleActionRejectRequest(r.id)}
                                                            disabled={isWorking}
                                                            className="border border-red-200 hover:bg-red-50 text-red-600 text-xs font-bold py-2 px-4 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                                                        >
                                                            <X size={14}/> Rechazar
                                                        </button>
                                                    </div>
                                                </div>
                                                <div>
                                                    <p className="text-xs font-bold text-gray-700 mb-2">Estudiantes de la Nueva Aula ({r.students?.length || 0}):</p>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                                        {r.students?.map((s, idx) => (
                                                            <div key={idx} className="p-2.5 bg-gray-50 rounded border border-gray-100 text-xs flex items-center justify-between gap-1">
                                                                <span className="font-semibold text-gray-800">{s.name}</span>
                                                                {s.dni && <span className="text-[10px] font-mono text-gray-400 bg-white px-1.5 py-0.5 rounded border font-bold">DNI: {s.dni}</span>}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {solicitudesInnerTab === 'students' && (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                    <UserPlus size={18} className="text-orange-500"/> Solicitudes de Adición de Alumnos Nuevos
                                </h3>
                                <span className="bg-orange-100 text-orange-800 text-xs font-bold px-2.5 py-1 rounded-full">
                                    {pendingRequests.filter(r => r.type === RequestType.ADD_STUDENTS).length} pendientes
                                </span>
                            </div>
                            <div className="p-6">
                                {pendingRequests.filter(r => r.type === RequestType.ADD_STUDENTS).length === 0 ? (
                                    <div className="text-center py-12 text-gray-500">
                                        <UserPlus size={48} className="mx-auto mb-3 text-gray-300 stroke-1" />
                                        <p className="font-medium">No hay solicitudes de adición de alumnos pendientes.</p>
                                        <p className="text-xs text-gray-400 mt-1">Todas las solicitudes de alumnos nuevos están procesadas.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {pendingRequests.filter(r => r.type === RequestType.ADD_STUDENTS).map(r => (
                                            <div key={r.id} className="p-5 border border-gray-200 rounded-xl hover:shadow-md transition-shadow bg-white">
                                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4 mb-4">
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="text-[10px] font-extrabold tracking-wider px-2.5 py-1 rounded-full bg-orange-100 text-orange-850">
                                                                AGREGAR ALUMNO NUEVO
                                                            </span>
                                                            <span className="text-xs font-bold text-gray-700 bg-gray-50 px-2 py-0.5 rounded border">
                                                                {r.grade} {r.section} - {r.level}
                                                            </span>
                                                        </div>
                                                        <h4 className="font-bold text-gray-800 text-base mt-2">
                                                            Solicitado por el docente: <span className="text-primary-700 font-extrabold">{r.teacherName}</span>
                                                        </h4>
                                                        {r.course && <p className="text-xs text-gray-500 mt-0.5"><strong>Curso:</strong> {r.course}</p>}
                                                    </div>
                                                    <div className="flex gap-2 self-start lg:self-center">
                                                        <button
                                                            onClick={() => handleActionApproveRequest(r.id)}
                                                            disabled={isWorking}
                                                            className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold py-2 px-4 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                                                        >
                                                            <Check size={14}/> Aprobar Alumno(s)
                                                        </button>
                                                        <button
                                                            onClick={() => handleActionRejectRequest(r.id)}
                                                            disabled={isWorking}
                                                            className="border border-red-200 hover:bg-red-50 text-red-600 text-xs font-bold py-2 px-4 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                                                        >
                                                            <X size={14}/> Rechazar
                                                        </button>
                                                    </div>
                                                </div>
                                                <div>
                                                    <p className="text-xs font-bold text-gray-700 mb-2">Estudiantes Solicitados ({r.students?.length || 0}):</p>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                                        {r.students?.map((s, idx) => (
                                                            <div key={idx} className="p-2.5 bg-gray-50 rounded border border-gray-100 text-xs flex items-center justify-between gap-1">
                                                                <span className="font-semibold text-gray-800">{s.name}</span>
                                                                {s.dni && <span className="text-[10px] font-mono text-gray-400 bg-white px-1.5 py-0.5 rounded border font-bold">DNI: {s.dni}</span>}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* --- REGISTROS TAB --- */}
            {activeTab === 'registros' && (
                <div className="space-y-6">
                    {/* Inner tab controls */}
                    <div className="flex border-b border-gray-200 gap-4 overflow-x-auto">
                        <button
                            onClick={() => setRegistrosInnerTab('creation')}
                            className={`pb-3 text-sm font-bold border-b-2 whitespace-nowrap hover:text-primary-600 transition-colors ${registrosInnerTab === 'creation' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
                        >
                            Registro de Accesos y Creación ({filteredApprovalLogs.length})
                        </button>
                        <button
                            onClick={() => setRegistrosInnerTab('classroom_requests')}
                            className={`pb-3 text-sm font-bold border-b-2 whitespace-nowrap hover:text-primary-600 transition-colors ${registrosInnerTab === 'classroom_requests' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
                        >
                            Registro de Solicitudes Académicas ({allClassroomRequests.length})
                        </button>
                        <button
                            onClick={() => setRegistrosInnerTab('attendance')}
                            className={`pb-3 text-sm font-bold border-b-2 whitespace-nowrap hover:text-primary-600 transition-colors ${registrosInnerTab === 'attendance' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
                        >
                            Registro de Asistencias por Aula ({filteredAttendanceLogs.length})
                        </button>
                    </div>

                    {registrosInnerTab === 'creation' && (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                            {/* Filters Bar */}
                            <div className="p-4 border-b border-gray-200 flex flex-col items-stretch gap-4 bg-gray-50">
                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                    <div className="text-xs font-bold text-gray-500">
                                        Mostrando {filteredApprovalLogs.length} registros
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                    <div className="relative lg:col-span-2">
                                        <Search className="absolute left-3 top-2 text-gray-400" size={14}/>
                                        <input 
                                            type="text" 
                                            placeholder="Buscar por Nombre / DNI..."
                                            value={logSearchTerm}
                                            onChange={e => setLogSearchTerm(e.target.value)}
                                            className="pl-9 pr-4 py-1.5 text-xs border border-gray-300 rounded-lg w-full outline-none focus:border-primary-500 bg-white"
                                        />
                                    </div>
                                    <select
                                        value={logStatusFilter}
                                        onChange={e => setLogStatusFilter(e.target.value)}
                                        className="border border-gray-300 rounded-lg py-1.5 px-3 text-xs bg-white hover:bg-gray-50 transition-colors outline-none focus:border-primary-500"
                                    >
                                        <option value="all">Todos los Estados</option>
                                        <option value="Aceptado">Aceptados</option>
                                        <option value="Rechazado">Rechazados</option>
                                        <option value="Pendiente">Pendientes</option>
                                    </select>
                                    <select
                                        value={logRoleFilter}
                                        onChange={e => setLogRoleFilter(e.target.value)}
                                        className="border border-gray-300 rounded-lg py-1.5 px-3 text-xs bg-white hover:bg-gray-50 transition-colors outline-none focus:border-primary-500 w-full"
                                    >
                                        <option value="all">Todos los Roles</option>
                                        <option value="PADRE">Apoderado</option>
                                        <option value="ALUMNO">Alumno</option>
                                        <option value="DOCENTE">Docente</option>
                                        <option value="AUXILIAR">Auxiliar</option>
                                        <option value="DIRECTOR">Director</option>
                                    </select>
                                    <select
                                        value={logTypeFilter}
                                        onChange={e => setLogTypeFilter(e.target.value)}
                                        className="border border-gray-300 rounded-lg py-1.5 px-3 text-xs bg-white hover:bg-gray-50 transition-colors outline-none focus:border-primary-500 w-full"
                                    >
                                        <option value="all">Cualquier Tipo</option>
                                        <option value="normal">Altas (Comunes)</option>
                                        <option value="modification">Bajas / Rectificados</option>
                                    </select>
                                    <input
                                        type="date"
                                        value={logDateFilter}
                                        onChange={e => setLogDateFilter(e.target.value)}
                                        className="border border-gray-300 rounded-lg py-1.5 px-3 text-xs bg-white hover:bg-gray-50 transition-colors outline-none focus:border-primary-500 w-full"
                                    />
                                    {logDateFilter && (
                                        <button
                                            onClick={() => setLogDateFilter("")}
                                            className="text-[10px] text-red-500 hover:text-red-700 underline text-left lg:col-span-5"
                                        >
                                            Limpiar fecha
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Table */}
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-gray-100 text-xs text-gray-500 uppercase font-semibold">
                                        <tr>
                                            <th className="px-6 py-3">Fecha y Hora</th>
                                            <th className="px-6 py-3">Usuario Registrante / Rol</th>
                                            <th className="px-6 py-3">DNI Cuenta</th>
                                            <th className="px-6 py-3">Aprobador Responsable</th>
                                            <th className="px-6 py-3">Estado</th>
                                            <th className="px-6 py-3 text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
                                        {filteredApprovalLogs.map(log => (
                                            <tr key={log.id} className="hover:bg-gray-50">
                                                <td className="px-6 py-4 whitespace-nowrap font-mono text-gray-500">
                                                    {new Date(log.createdAt).toLocaleString()}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div>
                                                        <span className="font-bold text-gray-900">{log.userName}</span>
                                                        <span className={`ml-2 inline-block text-[9px] font-extrabold tracking-wider px-1.5 py-0.5 rounded-full ${
                                                            log.userRole === 'DIRECTOR' ? 'bg-purple-100 text-purple-800' :
                                                            log.userRole === 'DOCENTE' ? 'bg-blue-100 text-blue-800' :
                                                            log.userRole === 'AUXILIAR' ? 'bg-orange-100 text-orange-850' : 'bg-gray-100 text-gray-850'
                                                        }`}>
                                                            {log.userRole}
                                                        </span>
                                                        {log.isModification && (
                                                            <div className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 mt-1 inline-block font-semibold">
                                                                📝 Rectificado: {log.notes || 'Modificación de estado'}
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 font-mono font-medium">
                                                    DNI: {log.userDni}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {log.responsableName ? (
                                                        <div>
                                                            <div className="font-semibold text-gray-900">{log.responsableName}</div>
                                                            <div className="text-[10px] text-gray-400">DNI {log.responsableDni} • {log.responsableRole}</div>
                                                        </div>
                                                    ) : (
                                                        <span className="text-gray-400 font-medium font-bold">Autoregistro (Pendiente)</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {log.status === 'Aceptado' && (
                                                        <span className="inline-flex items-center gap-1 font-bold text-green-600 bg-green-50 px-2.5 py-1 rounded-full"><Check size={12}/> Aceptado</span>
                                                    )}
                                                    {log.status === 'Rechazado' && (
                                                        <span className="inline-flex items-center gap-1 font-bold text-red-600 bg-red-50 px-2.5 py-1 rounded-full"><X size={12}/> Rechazado</span>
                                                    )}
                                                    {log.status === 'Pendiente' && (
                                                        <span className="inline-flex items-center gap-1 font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full"><AlertCircle size={12}/> Pendiente</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <button 
                                                        onClick={() => {
                                                            setRectificationTarget({
                                                                type: 'user',
                                                                id: log.userId,
                                                                logId: log.id,
                                                                name: log.userName,
                                                                roleOrType: log.userRole,
                                                                dni: log.userDni,
                                                                currentStatus: log.status,
                                                                details: log.notes
                                                            });
                                                            setRectificationStatus(log.status);
                                                            setRectificationNotes('');
                                                        }}
                                                        className="text-amber-600 hover:text-amber-800 font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <Edit size={12}/> Rectificar
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                        {filteredApprovalLogs.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="text-center py-12 text-gray-400">
                                                    No se encontraron registros de accesos correspondientes a los filtros.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {registrosInnerTab === 'classroom_requests' && (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                            {/* Academic request status filtering bar */}
                            <div className="p-4 border-b border-gray-200 flex flex-col md:flex-row justify-between items-center bg-gray-50">
                                <div className="text-xs font-bold text-gray-500">
                                    Historial Completo de Solicitudes Académicas (Aulas y Alumnos)
                                </div>
                                <div className="text-xs font-bold text-gray-500">
                                    Mostrando {allClassroomRequests.length} solicitudes registradas
                                </div>
                            </div>
                            
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-gray-100 text-xs text-gray-500 uppercase font-semibold">
                                        <tr>
                                            <th className="px-6 py-3">Fecha y Hora</th>
                                            <th className="px-6 py-3">Tipo de Solicitud</th>
                                            <th className="px-6 py-3">Docente Solicitante</th>
                                            <th className="px-6 py-3">Aula / Curso / Detalle</th>
                                            <th className="px-6 py-3">Estado Actual</th>
                                            <th className="px-6 py-3 text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
                                        {allClassroomRequests
                                          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                                          .map(req => {
                                            const totalStudents = req.students?.length || 0;
                                            const hasOverride = (req as any).modificationHistory && (req as any).modificationHistory.length > 0;
                                            const latestOverride = hasOverride ? (req as any).modificationHistory[(req as any).modificationHistory.length - 1] : null;
                                            
                                            return (
                                                <tr key={req.id} className="hover:bg-gray-50">
                                                    <td className="px-6 py-4 whitespace-nowrap font-mono text-gray-400">
                                                        {new Date(req.createdAt).toLocaleString()}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`inline-flex items-center gap-1 font-bold text-[10px] px-2.5 py-0.5 rounded-full ${
                                                            req.type === RequestType.ADD_STUDENTS 
                                                              ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                                                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                                        }`}>
                                                            {req.type === RequestType.ADD_STUDENTS ? 'Adición de Alumnos' : 'Creación de Aula'}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 font-semibold text-gray-900">
                                                        {req.teacherName}
                                                        <span className="block font-mono text-[10px] text-gray-400 font-normal">ID: {req.teacherId}</span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div>
                                                            <div className="font-semibold text-gray-800">
                                                                {'Primaria'} • {req.grade} de {req.section}
                                                            </div>
                                                            {req.course && <div className="text-[10px] text-gray-500">Curso: {req.course}</div>}
                                                            <div className="text-[10px] text-gray-400 font-medium">{totalStudents} alumno(s) en la solicitud</div>
                                                            
                                                            {hasOverride && latestOverride && (
                                                                <div className="text-[10px] bg-amber-50 border border-amber-200 text-amber-800 p-2 rounded-lg mt-2 max-w-sm shadow-sm">
                                                                    <div className="font-bold flex items-center gap-1">📝 Rectificado por: <span className="text-gray-900 font-normal">{latestOverride.updatedBy}</span></div>
                                                                    <div className="italic mt-1 text-gray-700">Motivo: "{latestOverride.notes}"</div>
                                                                    <div className="text-[9px] text-opacity-75 text-gray-500 mt-1">{new Date(latestOverride.updatedAt).toLocaleString()}</div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap">
                                                        {req.status === RequestStatus.APPROVED && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-green-600 bg-green-50 px-2.5 py-1 rounded-full"><Check size={12}/> Aceptado</span>
                                                        )}
                                                        {req.status === RequestStatus.REJECTED && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-red-600 bg-red-50 px-2.5 py-1 rounded-full"><X size={12}/> Rechazado</span>
                                                        )}
                                                        {req.status === RequestStatus.PENDING && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full"><AlertCircle size={12}/> Pendiente</span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-right whitespace-nowrap">
                                                        <button 
                                                            onClick={() => {
                                                                setRectificationTarget({
                                                                    type: 'request',
                                                                    id: req.id,
                                                                    name: req.teacherName,
                                                                    roleOrType: req.type === RequestType.ADD_STUDENTS ? 'Adición de Alumnos' : 'Creación de Aula',
                                                                    currentStatus: req.status,
                                                                    details: `${req.grade} de ${req.section} [${req.level}]`
                                                                });
                                                                setRectificationStatus(req.status);
                                                                setRectificationNotes('');
                                                            }}
                                                            className="text-amber-600 hover:text-amber-800 font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <Edit size={12}/> Rectificar
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                          })}
                                        {allClassroomRequests.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="text-center py-12 text-gray-400">
                                                    No se encontraron solicitudes académicas en el historial.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {registrosInnerTab === 'attendance' && (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden pb-4">
                            {/* Attendance Filters Bar */}
                            <div className="p-4 border-b border-gray-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 bg-gray-50">
                                <div className="relative">
                                    <Search className="absolute left-3 top-2.5 text-gray-400" size={14}/>
                                    <input 
                                        type="text" 
                                        placeholder="Buscar Alumno / DNI..." 
                                        value={auditSearchTerm}
                                        onChange={e => setAuditSearchTerm(e.target.value)}
                                        className="pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg w-full bg-white outline-none focus:border-primary-500"
                                    />
                                </div>
                                <select 
                                    value={auditLevelFilter}
                                    onChange={e => {
                                        setAuditLevelFilter(e.target.value);
                                        setAuditClassFilter("all");
                                    }}
                                    className="border border-gray-300 rounded-lg py-1.5 px-3 text-xs bg-white hover:bg-gray-50 outline-none focus:border-primary-500 text-gray-700"
                                >
                                    <option value="all">Todo Nivel</option>
                                    <option value={EducationLevel.PRIMARY}>Primaria</option>
                                </select>
                                <select 
                                    value={auditClassFilter}
                                    onChange={e => setAuditClassFilter(e.target.value)}
                                    className="border border-gray-300 rounded-lg py-1.5 px-3 text-xs bg-white hover:bg-gray-50 outline-none focus:border-primary-500 text-gray-700"
                                >
                                    <option value="all">Todas las Aulas</option>
                                    {approvedClassrooms
                                        .filter(c => auditLevelFilter === "all" || c.level === auditLevelFilter)
                                        .map(c => (
                                            <option key={c.id} value={`${c.level}-${c.grade}-${c.section}`}>
                                                {c.grade} {c.section} ({c.level})
                                            </option>
                                        ))
                                    }
                                </select>
                                <div className="relative flex items-center">
                                    <Calendar className="absolute left-3 text-gray-400" size={14}/>
                                    <input 
                                        type="date" 
                                        value={auditDateFilter}
                                        onChange={e => setAuditDateFilter(e.target.value)}
                                        className="pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg w-full bg-white outline-none focus:border-primary-500 text-gray-750"
                                    />
                                    {auditDateFilter && (
                                        <button 
                                            onClick={() => setAuditDateFilter("")}
                                            className="absolute right-2 text-gray-400 hover:text-gray-600 text-xs font-bold"
                                        >
                                            Limpiar
                                        </button>
                                    )}
                                </div>
                                <select 
                                    value={auditStatusFilter}
                                    onChange={e => setAuditStatusFilter(e.target.value)}
                                    className="border border-gray-300 rounded-lg py-1.5 px-3 text-xs bg-white hover:bg-gray-50 outline-none focus:border-primary-500 text-gray-700"
                                >
                                    <option value="all">Asistencia (Todos)</option>
                                    <option value="P">P (Presentes)</option>
                                    <option value="T">T (Tardes)</option>
                                    <option value="F">F (Faltas)</option>
                                    <option value="J">J (Justificadas)</option>
                                </select>
                            </div>

                            {/* Attendance Table */}
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-gray-100 text-xs text-gray-500 uppercase font-semibold">
                                        <tr>
                                            <th className="px-6 py-3">Estudiante</th>
                                            <th className="px-6 py-3">DNI Estudiante</th>
                                            <th className="px-6 py-3">Aula / Curso</th>
                                            <th className="px-6 py-3">Fecha y Hora</th>
                                            <th className="px-6 py-3">Marcado De Asistencia</th>
                                            <th className="px-6 py-3">Registrado Por</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
                                        {filteredAttendanceLogs.map(r => {
                                            const student = allStudents.find(s => s.id === r.studentId);
                                            return (
                                                <tr key={r.id} className="hover:bg-gray-50">
                                                    <td className="px-6 py-4 font-bold text-gray-900">
                                                        {student?.name || 'Estudiante Desconocido'}
                                                    </td>
                                                    <td className="px-6 py-4 font-mono">
                                                        DNI: {student?.dni || '----'}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div>
                                                            <div className="font-semibold text-gray-800">{student?.grade} "{student?.section}"</div>
                                                            <div className="text-[10px] text-gray-400">{student?.level}</div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 font-mono text-gray-600">
                                                        <div>{r.date}</div>
                                                        <div className="text-[10px] text-gray-400 mt-0.5">{r.timestamp || '08:00 AM'}</div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex flex-col items-start gap-1">
                                                        {r.status === 'PRESENT' && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-green-700 bg-green-50 px-2.5 py-1 rounded-full">
                                                                P • Presente
                                                            </span>
                                                        )}
                                                        {r.status === 'LATE' && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-orange-700 bg-orange-50 px-2.5 py-1 rounded-full">
                                                                T • Tarde
                                                            </span>
                                                        )}
                                                        {r.status === 'JUSTIFIED_LATE' && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-orange-700 bg-orange-50 px-2.5 py-1 rounded-full">
                                                                T • Tarde Justificado
                                                            </span>
                                                        )}
                                                        {r.status === 'ABSENT' && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-red-700 bg-red-50 px-2.5 py-1 rounded-full">
                                                                F • Falta
                                                            </span>
                                                        )}
                                                        {r.status === 'JUSTIFIED_ABSENCE' && (
                                                            <span className="inline-flex items-center gap-1 font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                                                                J • Falta Justificada
                                                            </span>
                                                        )}
                                                        <span className="text-[10px] uppercase font-bold text-gray-400">
                                                            {r.type === 'ENTRY' ? '(Entrada General)' : '(Aula)'}
                                                        </span>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap">
                                                        {r.markedByDetails ? (
                                                            <div>
                                                                <div className="font-semibold text-gray-800">{r.markedByDetails.name}</div>
                                                                <div className="text-[10px] text-gray-400">
                                                                    DNI {r.markedByDetails.dni} • {(r.markedByDetails.roleLabel || r.markedByDetails.role) === Role.TEACHER ? 'Docente' : 'Auxiliar'}
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <span className="text-gray-400 font-mono">ID: {r.markedBy}</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {filteredAttendanceLogs.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="text-center py-12 text-gray-400">
                                                    No se encontraron marcados de asistencia correspondientes a los filtros en esta aula o nivel.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* --- MEMOS FOR REGISTROS FILTERS --- */}
            {(() => {
                // Return nothing, just run the dynamic memos inline or ensure they are calculated cleanly.
                return null;
            })()}
            
            {/* --- AULAS TAB --- */}
            {activeTab === 'aulas' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {approvedClassrooms.map(classroom => {
                            const teacher = allUsers.find(u => u.id === classroom.teacherId);
                            // Find the stats for this classroom
                            const stat = classroomStats.find(c => c.level === classroom.level && c.grade === classroom.grade && c.section === classroom.section);
                            const efficiency = stat ? stat.efficiency : 0;
                            return (
                                <div key={classroom.id} className="bg-white rounded-xl shadow-sm border p-5 hover:shadow-md transition-shadow relative overflow-hidden group">
                                    <div className="flex justify-between items-start mb-3">
                                        <div>
                                            <h4 className="text-lg font-bold text-gray-900">{classroom.grade} "{classroom.section}"</h4>
                                            <p className="text-sm font-medium text-gray-600">{classroom.course || 'Aula General'} - {classroom.level}</p>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <span className={`text-lg font-black ${efficiency >= 90 ? 'text-green-600' : efficiency >= 75 ? 'text-yellow-600' : 'text-red-600'}`}>
                                                {efficiency.toFixed(0)}%
                                            </span>
                                            <span className="text-[10px] text-gray-400 uppercase font-bold">Asistencia</span>
                                        </div>
                                    </div>
                                    <div className="w-full bg-gray-100 rounded-full h-1.5 mb-4 overflow-hidden">
                                        <div 
                                            className={`h-1.5 rounded-full ${efficiency >= 90 ? 'bg-green-500' : efficiency >= 75 ? 'bg-yellow-500' : 'bg-red-500'}`} 
                                            style={{ width: `${efficiency}%` }}
                                        ></div>
                                    </div>
                                    <div className="flex justify-between items-center text-sm border-t border-gray-100 pt-3">
                                        <div className="flex flex-col gap-1">
                                            <span className="text-gray-500 text-xs flex items-center gap-1"><UserIcon size={12}/> {teacher?.name || classroom.teacherName}</span>
                                            <span className="text-gray-500 text-xs flex items-center gap-1"><Users size={12}/> {classroom.students.length} Alumnos</span>
                                        </div>
                                        <button 
                                            onClick={() => setSelectedClassroom(classroom)}
                                            className="px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-bold rounded hover:bg-indigo-100 transition-colors"
                                        >
                                            Ver Detalles
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                        {approvedClassrooms.length === 0 && (
                            <div className="col-span-full bg-white p-8 rounded-xl shadow-sm border border-gray-200 text-center text-gray-500">
                                No se encontraron aulas activas en el sistema.
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* --- SYSTEM TAB --- */}
            {activeTab === 'system' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <Shield size={20} className="text-gray-600"/> Configuración de Seguridad
                        </h3>
                        {settings && (
                            <div className="space-y-4">
                                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <span className="text-sm font-medium text-gray-700">Registro de Docentes</span>
                                    <button 
                                        onClick={() => handleToggleLock(settings.allowRegistration)}
                                        className={`px-3 py-1 rounded text-xs font-bold transition-colors ${settings.allowRegistration ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                                    >
                                        {settings.allowRegistration ? 'ABIERTO' : 'CERRADO'}
                                    </button>
                                </div>
                                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <span className="text-sm font-medium text-gray-700">Registro de Directores</span>
                                    <button 
                                        onClick={() => handleToggleDirectorLock(settings.allowDirectorRegistration)}
                                        className={`px-3 py-1 rounded text-xs font-bold transition-colors ${settings.allowDirectorRegistration ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                                    >
                                        {settings.allowDirectorRegistration ? 'ABIERTO' : 'CERRADO'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Development & Test section removed as requested */}

                    <div className="bg-red-50 p-6 rounded-xl border border-red-100 md:col-span-2">
                        <h3 className="font-bold text-red-800 mb-4 flex items-center gap-2">
                            <AlertTriangle size={20}/> Zona de Peligro
                        </h3>
                        <p className="text-sm text-red-700 mb-6">
                            Estas acciones son destructivas y borrarán todos los datos locales.
                        </p>

                        {isProcessing && !confirmAction && (
                            <div className="mb-6 bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                                <div className="flex justify-between items-center mb-2">
                                    <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                        <RefreshCw size={16} className="animate-spin text-primary-600"/> 
                                        Procesando en segundo plano...
                                    </h4>
                                    <button 
                                        onClick={() => {
                                            cancelTokenRef.current.isCancelled = true;
                                            setIsProcessing(false);
                                            setProcessStep('');
                                            setProcessProgress(0);
                                            setEstimatedTimeRemaining('');
                                        }}
                                        className="text-xs bg-red-100 text-red-700 px-3 py-1 rounded font-bold hover:bg-red-200 transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                </div>
                                <div className="flex justify-between text-xs font-medium text-gray-500 mb-1">
                                    <span>{processStep}</span>
                                    <span>{processProgress}%</span>
                                </div>
                                <div className="w-full bg-gray-200 rounded-full h-2">
                                    <div 
                                        className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                                        style={{ width: `${processProgress}%` }}
                                    ></div>
                                </div>
                                {estimatedTimeRemaining && (
                                    <div className="text-xs text-center text-gray-400 mt-2 font-medium animate-pulse">
                                        {estimatedTimeRemaining}
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="flex flex-col gap-3">
                            <button 
                                onClick={() => setConfirmAction({ type: 'RESET_SYSTEM' })}
                                className="w-full bg-red-600 text-white py-3 rounded-lg font-bold hover:bg-red-700 shadow-sm flex items-center justify-center gap-2 transition-colors"
                            >
                                <RefreshCw size={18}/> Factory Reset (Borrar Todo)
                            </button>
                            <div className="flex flex-col gap-3">
                                <div className="flex gap-3">
                                    <button 
                                        onClick={handleExportData}
                                        className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 shadow-sm flex items-center justify-center gap-2 transition-colors text-sm"
                                    >
                                        <Save size={18}/> Bajar JSON
                                    </button>
                                    <label className="flex-1 bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer text-center text-sm">
                                        <Database size={18}/> Subir JSON
                                        <input 
                                            type="file" 
                                            accept=".json" 
                                            className="hidden" 
                                            onChange={handleImportData}
                                        />
                                    </label>
                                </div>
                                <button
                                    onClick={loadCloudBackups}
                                    className="w-full bg-slate-800 text-white py-3 rounded-lg font-bold hover:bg-slate-900 shadow-sm flex items-center justify-center gap-2 transition-colors"
                                >
                                    <CloudDownload size={18} /> Ver Respaldos en Nube
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* --- METRICS TAB --- */}
            {activeTab === 'stats' && isDev && (
                <div className="space-y-6">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                            <div className="text-gray-500 text-xs font-bold uppercase mb-1">Usuarios</div>
                            <div className="text-2xl font-black text-gray-900">{allUsers.length}</div>
                            <div className="flex items-center gap-1 text-[10px] text-primary-600 mt-1">
                                <Users size={10}/> Sistema FYA
                            </div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                            <div className="text-gray-500 text-xs font-bold uppercase mb-1">Estudiantes</div>
                            <div className="text-2xl font-black text-gray-900">{allStudents.length}</div>
                            <div className="flex items-center gap-1 text-[10px] text-green-600 mt-1">
                                <TrendingUp size={10}/> Matriculados
                            </div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                            <div className="text-gray-500 text-xs font-bold uppercase mb-1">Aulas Activas</div>
                            <div className="text-2xl font-black text-gray-900">{approvedClassrooms.length}</div>
                            <div className="text-[10px] text-indigo-400 mt-1 flex items-center gap-1"><BookOpen size={10}/> Registradas</div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                            <div className="text-gray-500 text-xs font-bold uppercase mb-1">Niveles</div>
                            <div className="text-2xl font-black text-gray-900">2</div>
                            <div className="text-[10px] text-gray-400 mt-1">Primaria</div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                            <div className="text-gray-500 text-xs font-bold uppercase mb-1">Eficiencia Global</div>
                            <div className="text-2xl font-black text-gray-900">
                                {classroomStats.length > 0 
                                    ? Math.round(classroomStats.reduce((acc, c) => acc + (c.efficiency || 0), 0) / classroomStats.length)
                                    : 0}%
                            </div>
                            <div className="text-[10px] text-gray-400 mt-1">Promedio Asistencia</div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Role Distribution Chart */}
                        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                            <h3 className="font-bold text-gray-800 mb-6 flex items-center gap-2 uppercase tracking-tighter">
                                <PieIcon size={18} className="text-primary-600"/> Distribución de Roles
                            </h3>
                            <div className="h-64">
                                <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                                    <PieChart>
                                        <Pie
                                            data={[
                                                { name: 'Admins', value: allUsers.filter(u => u.role === Role.ADMIN).length },
                                                { name: 'Directores', value: allUsers.filter(u => u.role === Role.DIRECTOR).length },
                                                { name: 'Docentes', value: allUsers.filter(u => u.role === Role.TEACHER).length },
                                                { name: 'Auxiliares', value: allUsers.filter(u => u.role === Role.AUXILIARY).length },
                                                { name: 'Padres', value: allUsers.filter(u => u.role === Role.PARENT).length },
                                            ]}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={60}
                                            outerRadius={80}
                                            paddingAngle={5}
                                            dataKey="value"
                                        >
                                            <Cell name="Admins" fill="#ef4444" />
                                            <Cell name="Directores" fill="#6366f1" />
                                            <Cell name="Docentes" fill="#3b82f6" />
                                            <Cell name="Auxiliares" fill="#f97316" />
                                            <Cell name="Padres" fill="#22c55e" />
                                        </Pie>
                                        <Tooltip />
                                        <Legend verticalAlign="bottom" height={36}/>
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        {/* Attendance Trends */}
                        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                            <h3 className="font-bold text-gray-800 mb-6 flex items-center gap-2 uppercase tracking-tighter">
                                <TrendingUp size={18} className="text-blue-600"/> Tendencia de Asistencia (7d)
                            </h3>
                            <div className="h-64">
                                <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                                    <BarChart data={attendanceStats}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                                        <XAxis 
                                            dataKey="name" 
                                            axisLine={false} 
                                            tickLine={false} 
                                            tick={{fontSize: 10, fill: '#9ca3af'}}
                                            tickFormatter={(val) => val.split('-').slice(1).reverse().join('/')}
                                        />
                                        <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#9ca3af'}} />
                                        <Tooltip 
                                            contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                                        />
                                        <Legend verticalAlign="top" align="right" iconType="circle" />
                                        <Bar dataKey="present" name="Presentes" fill="#22c55e" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="late" name="Tardanzas" fill="#f97316" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="absent" name="Faltas" fill="#ef4444" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>

                    {/* Level Distribution */}
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <h3 className="font-bold text-gray-800 mb-6 flex items-center gap-2 uppercase tracking-tighter">
                            <Users size={18} className="text-orange-500"/> Población por Nivel
                        </h3>
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                                <BarChart 
                                    layout="vertical"
                                    data={[
                                        { name: 'PRIMARIA', total: allStudents.filter(s => s.level === EducationLevel.PRIMARY).length }
                                    ]}
                                    margin={{ left: 40 }}
                                >
                                    <XAxis type="number" hide />
                                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 'bold'}} />
                                    <Tooltip cursor={{fill: '#f9fafb'}} />
                                    <Bar dataKey="total" name="Total Estudiantes" fill="#6366f1" radius={[0, 4, 4, 0]} barSize={40} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            )}

            {/* --- CONFIRMATION MODAL --- */}
            {confirmAction && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden animate-in zoom-in duration-200">
                        <div className="p-6 text-center">
                            <div className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-4 ${
                                confirmAction.type === 'DELETE' ? 'bg-red-100 text-red-600' :
                                confirmAction.type === 'IMPERSONATE' ? 'bg-blue-100 text-blue-600' :
                                confirmAction.type === 'RESTORE_BACKUP' || confirmAction.type === 'RESTORE_CLOUD_BACKUP' ? 'bg-green-100 text-green-600' :
                                'bg-orange-100 text-orange-600'
                            }`}>
                                {confirmAction.type === 'DELETE' && <Trash2 size={24}/>}
                                {confirmAction.type === 'IMPERSONATE' && <LogIn size={24}/>}
                                {confirmAction.type === 'RESET_SYSTEM' && <AlertTriangle size={24}/>}
                                {(confirmAction.type === 'RESTORE_BACKUP' || confirmAction.type === 'RESTORE_CLOUD_BACKUP') && <Database size={24}/>}
                                {confirmAction.type === 'GENERATE_MOCK' && <Code size={24}/>}
                            </div>
                            
                            <h3 className="text-lg font-bold text-gray-900 mb-2">Confirmar Acción</h3>
                            
                            <p className="text-sm text-gray-500 mb-6">
                                {confirmAction.type === 'DELETE' && `¿Eliminar usuario "${confirmAction.target?.name}"?`}
                                {confirmAction.type === 'IMPERSONATE' && `¿Acceder como "${confirmAction.target?.name}"?`}
                                {confirmAction.type === 'RESET_SYSTEM' && `¿Estás seguro de borrar TODA la base de datos?`}
                                {confirmAction.type === 'RESTORE_BACKUP' && `¿Estás seguro de restaurar el respaldo desde su archivo local? Esto sobrescribirá todos los datos actuales.`}
                                {confirmAction.type === 'RESTORE_CLOUD_BACKUP' && `¿Estás seguro de restaurar este respaldo de la nube? Esto sobrescribirá todos los datos actuales y es una acción irreversible.`}
                                {confirmAction.type === 'GENERATE_MOCK' && `¿Generar 4 docentes, 1 auxiliar, 423 alumnos y registros de asistencia para el mes de mayo? Esto añadirá nuevos registros a los actuales.`}
                            </p>

                            {isProcessing && processStep && (
                                <div className="mb-6 text-left">
                                    <div className="flex justify-between text-xs font-medium text-gray-500 mb-1">
                                        <span>{processStep}</span>
                                        <span>{processProgress}%</span>
                                    </div>
                                    <div className="w-full bg-gray-200 rounded-full h-2">
                                        <div 
                                            className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                                            style={{ width: `${processProgress}%` }}
                                        ></div>
                                    </div>
                                    {estimatedTimeRemaining && (
                                        <div className="text-xs text-center text-gray-400 mt-2 font-medium animate-pulse">
                                            {estimatedTimeRemaining}
                                        </div>
                                    )}
                                </div>
                            )}

                            {isProcessing ? (
                                <div className="flex flex-col gap-3">
                                    <div className="flex gap-3">
                                        <button 
                                            onClick={() => {
                                                cancelTokenRef.current.isCancelled = true;
                                                setIsProcessing(false);
                                                setConfirmAction(null);
                                                setProcessStep('');
                                                setProcessProgress(0);
                                                setEstimatedTimeRemaining('');
                                            }}
                                            className="flex-1 py-2 bg-red-100 text-red-700 rounded-lg text-sm font-bold hover:bg-red-200 transition-colors"
                                        >
                                            Cancelar
                                        </button>
                                        <button 
                                            onClick={() => setConfirmAction(null)}
                                            className="flex-1 py-2 bg-gray-800 text-white rounded-lg text-sm font-bold hover:bg-gray-900 transition-colors"
                                        >
                                            Salir y Cargar en 2do Plano
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex gap-3">
                                    <button 
                                        disabled={isProcessing}
                                        onClick={() => setConfirmAction(null)}
                                        className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-200 disabled:opacity-50"
                                    >
                                        Cancelar
                                    </button>
                                    <button 
                                        disabled={isProcessing}
                                        onClick={executeAction}
                                        className={`flex-1 py-2 text-white rounded-lg text-sm font-bold shadow-sm flex items-center justify-center gap-2 ${
                                            confirmAction.type === 'DELETE' || confirmAction.type === 'RESET_SYSTEM' 
                                            ? 'bg-red-600 hover:bg-red-700' 
                                            : confirmAction.type === 'RESTORE_BACKUP' || confirmAction.type === 'RESTORE_CLOUD_BACKUP'
                                            ? 'bg-green-600 hover:bg-green-700'
                                            : 'bg-primary-600 hover:bg-primary-700'
                                        } disabled:opacity-50`}
                                    >
                                        Confirmar
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* --- CREATE USER MODAL --- */}
            {isCreatingUser && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 animate-in zoom-in duration-200">
                        <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                             <h3 className="text-lg font-bold text-gray-900">Crear Nuevo Usuario</h3>
                             <button onClick={() => setIsCreatingUser(false)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                        </div>
                        <div className="space-y-4">
                             <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Nombre *</label>
                                    <input className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none" value={createForm.firstName || ''} onChange={e => setCreateForm({...createForm, firstName: e.target.value})}/>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Apellido *</label>
                                    <input className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none" value={createForm.lastName || ''} onChange={e => setCreateForm({...createForm, lastName: e.target.value})}/>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">DNI (Usuario) *</label>
                                    <input 
                                        className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none font-mono" 
                                        value={createForm.dni || ''} 
                                        maxLength={8}
                                        onChange={e => setCreateForm({...createForm, dni: e.target.value.replace(/\D/g, '')})}
                                    />
                                    <p className="text-[10px] text-gray-500 mt-1">Exactamente 8 dígitos.</p>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Contraseña</label>
                                    <input className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none font-mono" placeholder="Default: 123456" value={createForm.password || ''} onChange={e => setCreateForm({...createForm, password: e.target.value})}/>
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Rol en el Sistema</label>
                                <select 
                                    value={createForm.role}
                                    onChange={e => setCreateForm({...createForm, role: e.target.value as Role})}
                                    className="w-full border border-gray-300 p-2 rounded text-sm bg-white focus:ring-2 focus:ring-primary-500 outline-none"
                                >
                                    <option value={Role.ADMIN}>ADMINISTRADOR</option>
                                    <option value={Role.DIRECTOR}>DIRECTOR</option>
                                    <option value={Role.TEACHER}>DOCENTE</option>
                                    <option value={Role.AUXILIARY}>AUXILIAR</option>
                                    <option value={Role.PARENT}>PADRE DE FAMILIA</option>
                                </select>
                            </div>
                            
                            {(createForm.role === Role.AUXILIARY || createForm.role === Role.TEACHER) && (
                                <div className="bg-orange-50 p-3 rounded border border-orange-100">
                                    <label className="block text-xs font-bold text-orange-800 uppercase mb-1">Nivel Asignado (Primaria)</label>
                                    <select 
                                        value={createForm.assignedLevel || ''}
                                        onChange={e => setCreateForm({...createForm, assignedLevel: e.target.value as EducationLevel})}
                                        className="w-full border border-orange-200 p-2 rounded text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none"
                                    >
                                        <option value={EducationLevel.PRIMARY}>PRIMARIA</option>
                                    </select>
                                </div>
                            )}

                            {createForm.role === Role.PARENT && (
                                <div className="bg-blue-50 p-4 rounded border border-blue-100 space-y-3">
                                    <h4 className="font-bold text-blue-900 text-sm">Asignar Estudiante</h4>
                                    
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-xs font-bold text-blue-800 uppercase mb-1">Nivel</label>
                                            <select 
                                                value={parentLevel}
                                                onChange={e => {setParentLevel(e.target.value as EducationLevel); setParentGrade(''); setParentStudentId('');}}
                                                className="w-full border border-blue-200 p-1.5 rounded text-xs bg-white"
                                            >
                                                <option value="" disabled>Seleccione nivel...</option>
                                                <option value={EducationLevel.PRIMARY}>PRIMARIA</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-blue-800 uppercase mb-1">Aula</label>
                                            <select 
                                                value={parentGrade}
                                                onChange={e => {setParentGrade(e.target.value); setParentStudentId('');}}
                                                disabled={!parentLevel}
                                                className="w-full border border-blue-200 p-1.5 rounded text-xs bg-white disabled:opacity-50"
                                            >
                                                <option value="" disabled>Seleccione aula...</option>
                                                {availableClassrooms.length > 0 ? (
                                                    availableClassrooms.map(g => <option key={g} value={g}>{g}</option>)
                                                ) : (
                                                    <option value="" disabled>No hay aulas registradas</option>
                                                )}
                                            </select>
                                        </div>
                                    </div>

                                    {parentGrade && (
                                        <div>
                                            <label className="block text-xs font-bold text-blue-800 uppercase mb-1">Estudiante</label>
                                            <select 
                                                value={parentStudentId}
                                                onChange={e => setParentStudentId(e.target.value)}
                                                className="w-full border border-blue-200 p-1.5 rounded text-xs bg-white mb-2"
                                            >
                                                <option value="" disabled>Seleccione un estudiante...</option>
                                                {allStudents
                                                    .filter(s => s.level === parentLevel && `${s.grade} - ${s.section}` === parentGrade)
                                                    .map(s => <option key={s.id} value={s.id}>{s.name} ({s.dni || 'Sin DNI'})</option>)
                                                }
                                                <option value="NEW" className="font-bold text-green-700 bg-green-50">+ REGISTRAR NUEVO ESTUDIANTE</option>
                                            </select>
                                        </div>
                                    )}

                                    {parentStudentId === 'NEW' && (
                                        <div className="bg-white p-3 rounded border border-green-200 mt-2 space-y-2">
                                            <div className="text-[10px] font-bold text-green-800 bg-green-100 p-1 px-2 rounded mb-2 inline-block">NUEVO ESTUDIANTE EN {parentGrade}</div>
                                            <div className="grid grid-cols-2 gap-2">
                                                <input placeholder="Nombre" className="border p-2 rounded text-xs" value={newStudentForm.firstName} onChange={e=>setNewStudentForm({...newStudentForm, firstName: e.target.value})} />
                                                <input placeholder="Apellido" className="border p-2 rounded text-xs" value={newStudentForm.lastName} onChange={e=>setNewStudentForm({...newStudentForm, lastName: e.target.value})} />
                                            </div>
                                            <input placeholder="DNI del estudiante (opcional)" className="border p-2 rounded text-xs w-full font-mono" value={newStudentForm.dni} onChange={e=>setNewStudentForm({...newStudentForm, dni: e.target.value.replace(/\D/g, '')})} maxLength={8} />
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-2">
                                <button onClick={() => setIsCreatingUser(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded text-sm font-medium">Cancelar</button>
                                <button onClick={handleCreateUser} className="px-4 py-2 bg-primary-600 text-white hover:bg-primary-700 rounded text-sm font-bold shadow-sm">
                                    Crear Usuario
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* --- EDIT MODAL --- */}
            {editingUser && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 animate-in zoom-in duration-200">
                        <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                            <h3 className="text-lg font-bold text-gray-900">Editar Usuario</h3>
                            <button onClick={() => setEditingUser(null)} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
                        </div>
                        
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Nombre</label>
                                    <input 
                                        value={editForm.firstName || ''}
                                        onChange={e => setEditForm({...editForm, firstName: e.target.value})}
                                        className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Apellido</label>
                                    <input 
                                        value={editForm.lastName || ''}
                                        onChange={e => setEditForm({...editForm, lastName: e.target.value})}
                                        className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Rol</label>
                                <select 
                                    value={editForm.role}
                                    onChange={e => setEditForm({...editForm, role: e.target.value as Role})}
                                    className="w-full border border-gray-300 p-2 rounded text-sm bg-white focus:ring-2 focus:ring-primary-500 outline-none"
                                >
                                    <option value={Role.ADMIN}>ADMINISTRADOR</option>
                                    <option value={Role.DIRECTOR}>DIRECTOR</option>
                                    <option value={Role.TEACHER}>DOCENTE</option>
                                    <option value={Role.AUXILIARY}>AUXILIAR</option>
                                    <option value={Role.PARENT}>PADRE</option>
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">DNI <span className="text-gray-400 lowercase font-normal">(no modificable)</span></label>
                                    <input 
                                        value={editForm.dni ? `****${editForm.dni.slice(-4)}` : ''}
                                        disabled
                                        className="w-full border border-gray-200 bg-gray-100 text-gray-500 p-2 rounded text-sm focus:outline-none font-mono cursor-not-allowed"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Contraseña</label>
                                    <input 
                                        value={editForm.password || ''}
                                        onChange={e => setEditForm({...editForm, password: e.target.value})}
                                        className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-primary-500 outline-none font-mono"
                                    />
                                </div>
                            </div>

                            {(editForm.role === Role.AUXILIARY || editForm.role === Role.TEACHER) && (
                                <div className="bg-orange-50 p-3 rounded border border-orange-100 mb-4">
                                    <label className="block text-xs font-bold text-orange-800 uppercase mb-1">Nivel Asignado (Primaria)</label>
                                    <select 
                                        value={editForm.assignedLevel || ''}
                                        onChange={e => setEditForm({...editForm, assignedLevel: e.target.value as EducationLevel})}
                                        className="w-full border border-orange-200 p-2 rounded text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none"
                                    >
                                        <option value={EducationLevel.PRIMARY}>PRIMARIA</option>
                                    </select>
                                </div>
                            )}

                            <div className="flex items-center gap-2 pt-2 bg-gray-50 p-2 rounded border border-gray-200">
                                <input 
                                    type="checkbox" 
                                    id="isActive"
                                    checked={editForm.isActive}
                                    onChange={e => setEditForm({...editForm, isActive: e.target.checked})}
                                    className="w-4 h-4 text-primary-600 focus:ring-primary-500 rounded"
                                />
                                <label htmlFor="isActive" className="text-sm text-gray-700 font-medium">Cuenta Activa (Permitir Acceso)</label>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-gray-100">
                            <button onClick={() => setEditingUser(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded text-sm font-medium">Cancelar</button>
                            <button onClick={handleSaveEdit} className="px-4 py-2 bg-primary-600 text-white hover:bg-primary-700 rounded text-sm font-bold shadow-sm">
                                Guardar Cambios
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- RECTIFICATION STATUS MODAL --- */}
            {rectificationTarget && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 animate-in zoom-in duration-200">
                        <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                            <h3 className="text-lg font-bold text-gray-905 flex items-center gap-2">
                                <RefreshCw size={20} className="text-amber-600"/> Rectificar Estado
                            </h3>
                            <button onClick={() => setRectificationTarget(null)} className="text-gray-400 hover:text-gray-600 cursor-pointer"><X size={20}/></button>
                        </div>

                        <div className="space-y-4">
                            <div className="bg-amber-50 rounded-lg p-3 border border-amber-200 text-xs text-amber-900">
                                <span className="font-bold">Atención:</span> Modificar el estado de este registro sobrescribirá la decisión previa e intentará actualizar o restaurar los datos asociados si corresponde. Esta acción quedará registrada en la auditoría con su usuario.
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-gray-50 p-3 rounded border border-gray-200">
                                    <label className="block text-[10px] font-bold text-gray-500 uppercase">Destinatario</label>
                                    <div className="text-sm font-bold text-gray-900 mt-1">{rectificationTarget.name}</div>
                                    <div className="text-[11px] text-gray-500 font-medium">{rectificationTarget.roleOrType}</div>
                                    {rectificationTarget.dni && <div className="text-[11px] text-gray-400 font-mono mt-0.5">DNI: {rectificationTarget.dni}</div>}
                                </div>
                                <div className="bg-gray-50 p-3 rounded border border-gray-200">
                                    <label className="block text-[10px] font-bold text-gray-500 uppercase">Detalle / Contexto</label>
                                    <div className="text-xs font-semibold text-gray-700 mt-1.5">{rectificationTarget.details || 'Registro de Acceso'}</div>
                                    <div className="text-[11px] mt-1 text-gray-500">
                                        Estado Actual: <span className="font-bold text-amber-700">{rectificationTarget.currentStatus}</span>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Nuevo Estado</label>
                                <select 
                                    value={rectificationStatus}
                                    onChange={e => setRectificationStatus(e.target.value)}
                                    className="w-full border border-gray-300 p-2 rounded text-sm bg-white focus:ring-2 focus:ring-amber-500 outline-none font-semibold text-gray-800"
                                >
                                    {rectificationTarget.type === 'request' ? (
                                        <>
                                            <option value={RequestStatus.APPROVED}>Aceptado (Aprobado)</option>
                                            <option value={RequestStatus.REJECTED}>Rechazado</option>
                                        </>
                                    ) : (
                                        <>
                                            <option value="Aceptado">Aceptado (Aprobado)</option>
                                            <option value="Rechazado">Rechazado</option>
                                            <option value="Pendiente">Pendiente (En espera)</option>
                                        </>
                                    )}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Motivo de la Rectificación</label>
                                <textarea 
                                    value={rectificationNotes}
                                    onChange={e => setRectificationNotes(e.target.value)}
                                    placeholder="Detalle el motivo por el cual modifica el estado de este registro..."
                                    rows={3}
                                    className="w-full border border-gray-300 p-2 rounded text-sm focus:ring-2 focus:ring-amber-500 outline-none text-gray-800"
                                />
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-gray-100">
                            <button 
                                onClick={() => setRectificationTarget(null)} 
                                className="px-4 py-2 text-gray-650 hover:bg-gray-100 rounded text-sm font-medium cursor-pointer"
                                disabled={isWorking}
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={handleRectify} 
                                className="px-4 py-2 bg-amber-600 text-white hover:bg-amber-700 rounded text-sm font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
                                disabled={isWorking}
                            >
                                {isWorking ? <RefreshCw size={14} className="animate-spin"/> : null}
                                Guardar Rectificación
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- REJECT REQUEST MODAL --- */}
            {rejectRequestTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                            <h3 className="font-bold text-gray-900 flex items-center gap-2">
                                <AlertTriangle size={18} className="text-red-600"/> Rechazar Solicitud
                            </h3>
                            <button onClick={() => setRejectRequestTarget(null)} className="text-gray-400 hover:text-gray-600 cursor-pointer"><X size={20}/></button>
                        </div>

                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-2">Motivo del Rechazo <span className="text-red-500">*</span></label>
                                <textarea 
                                    value={rejectRequestReason}
                                    onChange={e => setRejectRequestReason(e.target.value)}
                                    placeholder="Indique claramente el motivo por el cual se rechaza esta solicitud..."
                                    rows={4}
                                    className="w-full border border-gray-300 p-3 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none text-gray-800 resize-none"
                                />
                            </div>
                        </div>

                        <div className="p-4 border-t border-gray-100 flex justify-end gap-2 bg-gray-50">
                            <button 
                                onClick={() => setRejectRequestTarget(null)} 
                                className="px-4 py-2 text-gray-650 hover:bg-gray-100 rounded text-sm font-medium cursor-pointer"
                                disabled={isWorking}
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={confirmRejectRequest} 
                                className="px-5 py-2 bg-red-600 text-white hover:bg-red-700 rounded text-sm font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
                                disabled={isWorking || !rejectRequestReason.trim()}
                            >
                                {isWorking ? <RefreshCw size={14} className="animate-spin"/> : null}
                                Confirmar Rechazo
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- CLOUD BACKUPS MODAL --- */}
            {showCloudBackups && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-[70] flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in duration-200">
                        <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-900 flex items-center gap-2">
                                <CloudDownload size={20} className="text-primary-600" /> Respaldos en Supabase
                            </h3>
                            <button onClick={() => setShowCloudBackups(false)} className="text-gray-500 hover:text-gray-700 bg-gray-200 hover:bg-gray-300 rounded-full p-1">
                                <X size={18} />
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
                            {isLoadingBackups ? (
                                <div className="text-center py-10 flex flex-col items-center">
                                    <RefreshCw className="animate-spin text-primary-500 mb-2" size={32} />
                                    <p className="text-gray-500">Cargando respaldos...</p>
                                </div>
                            ) : cloudBackups.length === 0 ? (
                                <div className="text-center py-10">
                                    <Database className="mx-auto text-gray-300 mb-3" size={48} />
                                    <p className="text-gray-500 font-medium">No hay respaldos disponibles en la nube.</p>
                                    <p className="text-sm text-gray-400 mt-1">Los respaldos se generan automáticamente al realizar un Factory Reset.</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {cloudBackups.map(backup => (
                                        <div key={backup.id} className="bg-white border border-gray-200 p-4 rounded-lg flex items-center justify-between shadow-sm hover:border-primary-300 transition-colors">
                                            <div>
                                                <div className="font-bold text-gray-900">
                                                    Respaldo del {new Date(backup.timestamp).toLocaleString()}
                                                </div>
                                                <div className="text-xs text-gray-500 flex gap-2 items-center mt-1">
                                                    <span className="bg-gray-100 px-2 py-0.5 rounded text-gray-600 font-mono">ID: {backup.id.substring(0, 8)}...</span>
                                                    <span>Creado por: {backup.created_by}</span>
                                                </div>
                                            </div>
                                            <button 
                                                onClick={() => {
                                                    setConfirmAction({
                                                        type: 'RESTORE_CLOUD_BACKUP',
                                                        id: backup.id
                                                    });
                                                    setShowCloudBackups(false);
                                                }}
                                                className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-bold shadow hover:bg-green-700 transition"
                                            >
                                                Restaurar
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {/* CLASSROOM DETAILS MODAL */}
            {selectedClassroom && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center p-4 z-50">
                    <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl animate-in zoom-in-95 duration-200">
                        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/80">
                            <div>
                                <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                                    <BookOpen className="text-indigo-600"/>
                                    {selectedClassroom.grade} "{selectedClassroom.section}"
                                </h3>
                                <p className="text-sm font-medium text-gray-500 mt-1">
                                    {selectedClassroom.course || 'Aula General'} - {selectedClassroom.level} | Módulo de Rendimiento y Asistencia
                                </p>
                            </div>
                            <button 
                                onClick={() => setSelectedClassroom(null)}
                                className="p-2 hover:bg-gray-200 rounded-full transition-colors"
                            >
                                <X size={20}/>
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
                            {/* TEACHER INFO */}
                            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm mb-6 flex items-center gap-4">
                                <div className="h-12 w-12 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-700 font-bold text-xl overflow-hidden">
                                    {selectedTeacher?.avatar ? <img src={selectedTeacher.avatar} alt="Avatar" className="w-full h-full object-cover"/> : selectedTeacher?.name.charAt(0) || selectedClassroom.teacherName.charAt(0)}
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-0.5">Docente Asignado</h4>
                                    <p className="text-lg font-bold text-gray-900">{selectedTeacher?.name || selectedClassroom.teacherName}</p>
                                    <p className="text-sm text-gray-500 font-mono">ID: {selectedTeacher?.dni || selectedClassroom.teacherId.split('-').pop()}</p>
                                </div>
                            </div>
                            
                            {/* STUDENTS LIST & STATS */}
                            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
                                    <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                        <Users size={18} className="text-indigo-500"/>
                                        Listado de Alumnos ({classroomStudentsWithStats.length})
                                    </h4>
                                    <div className="flex bg-gray-100 p-1 rounded-lg">
                                        <select 
                                            value={selectedMonth}
                                            onChange={(e) => setSelectedMonth(Number(e.target.value))}
                                            className="bg-transparent border-none text-sm font-bold outline-none cursor-pointer"
                                        >
                                            {Array.from({length: 12}).map((_, i) => (
                                                <option key={i} value={i}>{new Date(2024, i, 1).toLocaleString('es-ES', { month: 'long' })}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse min-w-[600px]">
                                        <thead>
                                            <tr className="bg-gray-50 text-xs uppercase font-bold text-gray-500 tracking-wider">
                                                <th className="p-4 pl-6">Alumno</th>
                                                <th className="p-4 text-center">Faltas Injustificadas</th>
                                                <th className="p-4 text-center">Faltas Justificadas</th>
                                                <th className="p-4 text-center">Tardanzas</th>
                                                <th className="p-4 text-center">Asistencias</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 min-h-[100px]">
                                            {classroomStudentsWithStats.length === 0 ? (
                                                <tr>
                                                    <td colSpan={5} className="p-8 text-center text-gray-400">Cargando datos de asistencia...</td>
                                                </tr>
                                            ) : classroomStudentsWithStats.map(student => (
                                                <tr key={student.id} className="hover:bg-gray-50/50 transition-colors">
                                                    <td className="p-4 pl-6">
                                                        <div className="font-semibold text-sm text-gray-900">{student.name}</div>
                                                        <div className="text-xs text-gray-500 font-mono">DNI: {student.dni}</div>
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <span className="inline-block px-3 py-1 rounded bg-red-50 text-red-700 font-bold text-center w-full max-w-[4rem]">
                                                            {student.attendance?.unjustifiedAbsences || 0}
                                                        </span>
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <span className="inline-block px-3 py-1 rounded bg-orange-50 text-orange-700 font-bold text-center w-full max-w-[4rem]">
                                                            {student.attendance?.justifiedAbsences || 0}
                                                        </span>
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <span className="inline-block px-3 py-1 rounded bg-yellow-50 text-yellow-700 font-bold text-center w-full max-w-[4rem]">
                                                            {student.attendance?.late || 0}
                                                        </span>
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <span className="inline-block px-3 py-1 rounded bg-green-50 text-green-700 font-bold text-center w-full max-w-[4rem]">
                                                            {student.attendance?.present || 0}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
