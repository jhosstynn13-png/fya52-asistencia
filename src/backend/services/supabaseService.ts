import { supabase } from '../../lib/supabase';
import { User, Student, AttendanceRecord, ClassroomRequest, SystemSettings, EntryStudent, UserApprovalLog } from '../types';

/**
 * Servicio para interactuar con Supabase.
 * Provee mapeo entre camelCase (JS) y snake_case (Postgres).
 */

const mapUser = (u: any): User => ({
  id: u.id,
  name: u.name,
  firstName: u.first_name,
  middleName: u.middle_name,
  lastName: u.last_name,
  secondSurname: u.second_surname,
  role: u.role,
  gender: u.gender,
  dni: u.dni,
  email: u.email,
  phone: u.phone,
  password: u.password,
  avatar: u.avatar,
  isActive: u.is_active,
  isPending: u.is_pending,
  registrationCode: u.registration_code,
  assignedLevel: u.assigned_level,
  childrenIds: u.children_ids,
  cv: u.cv
});

const unmapUser = (u: User) => {
  const result: any = {
    id: u.id,
    name: u.name,
    first_name: u.firstName,
    last_name: u.lastName,
    role: u.role,
    gender: u.gender,
    dni: u.dni,
    is_active: u.isActive,
    is_pending: u.isPending,
    password: u.password || 'defaultPassword123' // Fallback to avoid constraint errors if missing in mock data
  };
  
  if (u.middleName) result.middle_name = u.middleName;
  if (u.secondSurname) result.second_surname = u.secondSurname;
  if (u.phone) result.phone = u.phone;
  if (u.avatar) result.avatar = u.avatar;
  if (u.registrationCode) result.registration_code = u.registrationCode;
  if (u.assignedLevel) result.assigned_level = u.assignedLevel;
  if (u.childrenIds) result.children_ids = u.childrenIds;
  if (u.cv) result.cv = u.cv;
  // if (u.email) result.email = u.email; // Attempt to include it if it's there
  
  return result;
};

const mapStudent = (s: any): Student => ({
  id: s.id,
  name: s.name,
  dni: s.dni,
  level: s.level,
  grade: s.grade,
  section: s.section,
  parent: s.parent,
  parents: s.parents
});

const unmapStudent = (s: Student) => ({
  id: s.id,
  name: s.name,
  dni: s.dni && s.dni.trim() !== '' ? s.dni.trim() : null,
  level: s.level,
  grade: s.grade,
  section: s.section,
  parent: s.parent,
  parents: s.parents
});

const mapRecord = (r: any): AttendanceRecord => ({
  id: r.id,
  date: r.date,
  studentId: r.student_id,
  status: r.status,
  markedBy: r.marked_by,
  timestamp: r.timestamp,
  observation: r.observation,
  type: r.type,
  markedByDetails: r.marked_by_details
});

const unmapRecord = (r: AttendanceRecord) => ({
  id: r.id,
  date: r.date,
  student_id: r.studentId,
  status: r.status,
  marked_by: r.markedBy,
  timestamp: r.timestamp,
  observation: r.observation,
  type: r.type,
  marked_by_details: r.markedByDetails
});

const mapRequest = (r: any): ClassroomRequest => ({
  id: r.id,
  teacherId: r.teacher_id,
  teacherName: r.teacher_name,
  level: r.level,
  grade: r.grade,
  section: r.section,
  course: r.course,
  status: r.status,
  type: r.type,
  targetClassroomId: r.target_classroom_id,
  students: r.students,
  createdAt: r.created_at
});

const unmapRequest = (r: ClassroomRequest) => ({
  id: r.id,
  teacher_id: r.teacherId,
  teacher_name: r.teacherName,
  level: r.level,
  grade: r.grade,
  section: r.section,
  course: r.course,
  status: r.status,
  type: r.type,
  target_classroom_id: r.targetClassroomId,
  students: r.students,
  created_at: r.createdAt
});

const mapEntryStudent = (s: any): EntryStudent => ({
  id: s.id,
  name: s.name,
  parentPhone: s.parent_phone,
  grade: s.grade,
  section: s.section,
  level: s.level
});

const unmapEntryStudent = (s: EntryStudent) => ({
  id: s.id,
  name: s.name,
  parent_phone: s.parentPhone,
  grade: s.grade,
  section: s.section,
  level: s.level
});

const mapApprovalLog = (row: any): UserApprovalLog => ({
  id: row.id,
  userId: row.user_id,
  createdAt: row.created_at,
  userName: row.user_name,
  userRole: row.user_role,
  userDni: row.user_dni,
  responsableName: row.responsable_name,
  responsableRole: row.responsable_role,
  responsableDni: row.responsable_dni,
  status: row.status,
  isModification: row.is_modification,
  notes: row.notes,
});

const unmapApprovalLog = (log: UserApprovalLog): any => ({
  id: log.id,
  user_id: log.userId,
  created_at: log.createdAt,
  user_name: log.userName,
  user_role: log.userRole,
  user_dni: log.userDni,
  responsable_name: log.responsableName,
  responsable_role: log.responsableRole,
  responsable_dni: log.responsableDni,
  status: log.status,
  is_modification: log.isModification || false,
  notes: log.notes || null,
});

export const supabaseService = {
  // --- Usuarios ---
  async getUsers(): Promise<User[]> {
    let allData: any[] = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .range(from, from + step - 1);
      
      if (error) throw error;
      if (data && data.length > 0) {
        allData = [...allData, ...data];
        from += step;
        if (data.length < step) hasMore = false;
      } else {
        hasMore = false;
      }
    }
    return allData.map(mapUser);
  },

  async saveUser(user: User) {
    const { error } = await supabase.from('users').upsert(unmapUser(user));
    if (error) console.error('Error saving user to Supabase:', error);
    return !error;
  },

  async saveUsersBulk(users: User[]) {
    if (!users.length) return true;
    const mappedUsers = users.map(unmapUser);
    let success = true;
    for (let i = 0; i < mappedUsers.length; i += 200) {
      const chunk = mappedUsers.slice(i, i + 200);
      let retries = 3;
      let chunkSuccess = false;
      while (retries > 0 && !chunkSuccess) {
        try {
          const { error } = await supabase.from('users').upsert(chunk);
          if (error) {
            console.error(`Error saving users chunk (${i}), retries left ${retries-1}:`, error);
            retries--;
            await new Promise(r => setTimeout(r, 1000));
          } else {
            chunkSuccess = true;
          }
        } catch (e) {
          console.error(`Caught exception saving users chunk (${i}):`, e);
          retries--;
          await new Promise(r => setTimeout(r, 1000));
        }
      }
      if (!chunkSuccess) success = false;
      await new Promise(r => setTimeout(r, 300));
    }
    return success;
  },

  async deleteUser(userId: string) {
    const { error } = await supabase.from('users').delete().eq('id', userId);
    return !error;
  },

  // --- Estudiantes ---
  async getStudents(): Promise<Student[]> {
    let allData: any[] = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('students')
        .select('*')
        .range(from, from + step - 1);
      
      if (error) throw error;
      if (data && data.length > 0) {
        allData = [...allData, ...data];
        from += step;
        if (data.length < step) hasMore = false;
      } else {
        hasMore = false;
      }
    }
    return allData.map(mapStudent);
  },

  async saveStudent(student: Student) {
    const { error } = await supabase.from('students').upsert(unmapStudent(student));
    if (error) console.error('Error saving student to Supabase:', error);
    return !error;
  },

  async saveStudentsBulk(students: Student[]) {
    if (!students.length) return true;
    const mappedStudents = students.map(unmapStudent);
    let success = true;
    for (let i = 0; i < mappedStudents.length; i += 500) {
      const chunk = mappedStudents.slice(i, i + 500);
      let retries = 3;
      let chunkSuccess = false;
      while (retries > 0 && !chunkSuccess) {
        try {
          const { error } = await supabase.from('students').upsert(chunk);
          if (error) {
            console.error(`Error saving students chunk (${i}), retries left ${retries-1}:`, error);
            retries--;
            if (retries === 0) {
              console.warn("Fallback to row-by-row insert for chunk due to persistent error...");
              for (const student of chunk) {
                const { error: rowErr } = await supabase.from('students').upsert(student);
                if (rowErr) {
                   console.error(`Failed to insert student ${student.name} (DNI ${student.dni}):`, rowErr);
                   success = false;
                }
              }
              chunkSuccess = true; // Handled individually
            } else {
              await new Promise(r => setTimeout(r, 1000));
            }
          } else {
            chunkSuccess = true;
          }
        } catch (e) {
          console.error(`Caught exception saving students chunk (${i}):`, e);
          retries--;
          await new Promise(r => setTimeout(r, 1000));
        }
      }
      if (!chunkSuccess) success = false;
      await new Promise(r => setTimeout(r, 300));
    }
    return success;
  },

  // --- Asistencia ---
  async getAttendance(): Promise<AttendanceRecord[]> {
    let allData: any[] = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('attendance_records')
        .select('*')
        .range(from, from + step - 1);
      
      if (error) throw error;
      if (data && data.length > 0) {
        allData = [...allData, ...data];
        from += step;
        if (data.length < step) hasMore = false;
      } else {
        hasMore = false;
      }
    }
    return allData.map(mapRecord);
  },

  async saveAttendance(record: AttendanceRecord) {
    const { error } = await supabase.from('attendance_records').upsert(unmapRecord(record));
    if (error) console.error('Error saving record to Supabase:', error);
    return !error;
  },

  async saveAttendanceBulk(records: AttendanceRecord[]) {
    if (!records.length) return true;
    const mappedRecords = records.map(unmapRecord);
    let success = true;
    
    // Chunk massive for efficiency to prevent network bottleneck
    for (let i = 0; i < mappedRecords.length; i += 500) {
      const chunk = mappedRecords.slice(i, i + 500);
      let retries = 3;
      let chunkSuccess = false;
      
      while (retries > 0 && !chunkSuccess) {
        try {
          const { error } = await supabase.from('attendance_records').upsert(chunk);
          if (error) {
            console.error(`Error saving records chunk (${i}), retries left ${retries-1}:`, error);
            retries--;
            await new Promise(r => setTimeout(r, 2000));
          } else {
            chunkSuccess = true;
          }
        } catch (e) {
          console.error(`Caught exception saving records chunk (${i}), retries left ${retries-1}:`, e);
          retries--;
          await new Promise(r => setTimeout(r, 2000));
        }
      }
      
      if (!chunkSuccess) success = false;
      
      // Delay between chunks to let browser breathe
      await new Promise(r => setTimeout(r, 500));
    }
    return success;
  },

  async deleteAttendance(recordId: string) {
    const { error } = await supabase.from('attendance_records').delete().eq('id', recordId);
    return !error;
  },

  // --- Solicitudes ---
  async getRequests(): Promise<ClassroomRequest[]> {
    let allData: any[] = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('classroom_requests')
        .select('*')
        .range(from, from + step - 1);
      
      if (error) throw error;
      if (data && data.length > 0) {
        allData = [...allData, ...data];
        from += step;
        if (data.length < step) hasMore = false;
      } else {
        hasMore = false;
      }
    }
    return allData.map(mapRequest);
  },

  async saveRequest(request: ClassroomRequest) {
    const { error } = await supabase.from('classroom_requests').upsert(unmapRequest(request));
    if (error) console.error('Error saving request to Supabase:', error);
    return !error;
  },

  async saveRequestsBulk(requests: ClassroomRequest[]) {
    if (!requests.length) return true;
    const mappedRequests = requests.map(unmapRequest);
    let success = true;
    for (let i = 0; i < mappedRequests.length; i += 50) {
      const chunk = mappedRequests.slice(i, i + 50);
      let retries = 3;
      let chunkSuccess = false;
      while (retries > 0 && !chunkSuccess) {
        try {
          const { error } = await supabase.from('classroom_requests').upsert(chunk);
          if (error) {
            console.error(`Error saving requests chunk (${i}), retries left ${retries-1}:`, error);
            retries--;
            await new Promise(r => setTimeout(r, 1000));
          } else {
            chunkSuccess = true;
          }
        } catch (e) {
          console.error(`Caught exception saving requests chunk (${i}):`, e);
          retries--;
          await new Promise(r => setTimeout(r, 1000));
        }
      }
      if (!chunkSuccess) success = false;
      await new Promise(r => setTimeout(r, 300));
    }
    return success;
  },

  // --- Estudiantes de Entrada ---
  async getEntryStudents(): Promise<EntryStudent[]> {
    let allData: any[] = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('entry_students')
        .select('*')
        .range(from, from + step - 1);
      
      if (error) throw error;
      if (data && data.length > 0) {
        allData = [...allData, ...data];
        from += step;
        if (data.length < step) hasMore = false;
      } else {
        hasMore = false;
      }
    }
    return allData.map(mapEntryStudent);
  },

  async saveEntryStudent(student: EntryStudent) {
    const { error } = await supabase.from('entry_students').upsert(unmapEntryStudent(student));
    if (error) console.error('Error saving entry student to Supabase:', error);
    return !error;
  },

  async saveEntryStudentsBulk(students: EntryStudent[]) {
    if (!students.length) return true;
    const mappedStudents = students.map(unmapEntryStudent);
    let success = true;
    for (let i = 0; i < mappedStudents.length; i += 500) {
      const chunk = mappedStudents.slice(i, i + 500);
      let retries = 3;
      let chunkSuccess = false;
      while (retries > 0 && !chunkSuccess) {
        try {
          const { error } = await supabase.from('entry_students').upsert(chunk);
          if (error) {
            console.error(`Error saving entry students chunk (${i}), retries left ${retries-1}:`, error);
            retries--;
            await new Promise(r => setTimeout(r, 1000));
          } else {
            chunkSuccess = true;
          }
        } catch (e) {
          console.error(`Caught exception saving entry students chunk (${i}):`, e);
          retries--;
          await new Promise(r => setTimeout(r, 1000));
        }
      }
      if (!chunkSuccess) success = false;
      await new Promise(r => setTimeout(r, 300));
    }
    return success;
  },

  async deleteEntryStudent(id: string) {
    const { error } = await supabase.from('entry_students').delete().eq('id', id);
    return !error;
  },

  // --- Logs de Aprobación ---
  async getApprovalLogs(): Promise<UserApprovalLog[]> {
    let allData: any[] = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('approval_logs')
        .select('*')
        .range(from, from + step - 1);
      
      if (error) throw error;
      if (data && data.length > 0) {
        allData = [...allData, ...data];
        from += step;
        if (data.length < step) hasMore = false;
      } else {
        hasMore = false;
      }
    }
    return allData.map(mapApprovalLog);
  },

  async saveApprovalLog(log: UserApprovalLog) {
    const { error } = await supabase.from('approval_logs').upsert(unmapApprovalLog(log));
    if (error) console.error('Error saving approval log to Supabase:', error);
    return !error;
  },

  async saveApprovalLogsBulk(logs: UserApprovalLog[]) {
    if (!logs.length) return true;
    const mappedLogs = logs.map(unmapApprovalLog);
    let success = true;
    for (let i = 0; i < mappedLogs.length; i += 200) {
      const chunk = mappedLogs.slice(i, i + 200);
      let retries = 3;
      let chunkSuccess = false;
      while (retries > 0 && !chunkSuccess) {
        try {
          const { error } = await supabase.from('approval_logs').upsert(chunk);
          if (error) {
            console.error(`Error saving approval logs chunk (${i}), retries left ${retries-1}:`, error);
            retries--;
            await new Promise(r => setTimeout(r, 1000));
          } else {
            chunkSuccess = true;
          }
        } catch (e) {
          console.error(`Caught exception saving approval logs chunk (${i}):`, e);
          retries--;
          await new Promise(r => setTimeout(r, 1000));
        }
      }
      if (!chunkSuccess) success = false;
      await new Promise(r => setTimeout(r, 300));
    }
    return success;
  },

  // --- Configuración ---
  async getSettings(): Promise<SystemSettings | null> {
    const { data, error } = await supabase.from('system_settings').select('*').eq('id', 1).single();
    if (error) return null;
    return {
      allowRegistration: data.allow_registration,
      registrationCode: data.registration_code,
      allowDirectorRegistration: data.allow_director_registration,
      directorRegistrationCode: data.director_registration_code
    };
  },

  async saveSettings(settings: SystemSettings) {
    const { error } = await supabase.from('system_settings').upsert({
      id: 1,
      allow_registration: settings.allowRegistration,
      registration_code: settings.registrationCode,
      allow_director_registration: settings.allowDirectorRegistration,
      director_registration_code: settings.directorRegistrationCode
    });
    return !error;
  },

  // --- Respaldo y Limpieza ---
  async saveBackup(data: any, customId?: string) {
    try {
      console.log("📤 Cargando respaldo a Supabase...");
      
      // Auto-generate UUID in case the user's Supabase schema doesn't have gen_random_uuid() default
      const id = customId || (typeof crypto !== 'undefined' && crypto.randomUUID 
        ? crypto.randomUUID() 
        : Math.random().toString(36).substring(2) + Date.now().toString(36));

      const insertPromise = supabase.from('backups').insert({
         id: id,
         timestamp: new Date().toISOString(),
         data: data,
         created_by: 'factory_reset'
      });

      // Timeout de seguridad (10 segundos)
      const timeoutPromise = new Promise<{error: any}>((_, reject) => 
         setTimeout(() => reject(new Error('Tiempo de espera agotado subiendo respaldo')), 10000)
      );

      const { error } = await Promise.race([insertPromise, timeoutPromise]);
      
      if (error) {
        console.warn('⚠️ No se pudo guardar el respaldo en Supabase:', error.message);
        console.warn('Detalles del error:', error);
        return false;
      }
      
      console.log("✅ Respaldo guardado con éxito en Supabase.");
      return true;
    } catch (e) {
      console.error("❌ Error inesperado conectando con Supabase:", e);
      return false;
    }
  },

  async deleteBackup(id: string) {
      try {
          console.log("🗑️ Eliminando respaldo:", id);
          const { error } = await supabase.from('backups').delete().eq('id', id);
          if (error) {
              console.error("Error al eliminar respaldo:", error);
              return false;
          }
          return true;
      } catch (e) {
          console.error("Error conectando con Supabase:", e);
          return false;
      }
  },

  async getBackups() {
    try {
      // SOLO traemos los metadatos para que cargue rápido y no se cuelgue
      // Trayendo MB de datos en lista trancaría el navegador
      const fetchPromise = supabase
        .from('backups')
        .select('id, timestamp, created_by')
        .order('timestamp', { ascending: false });
        
      // Timeout de seguridad (8 segundos)
      const timeoutPromise = new Promise<{data: any, error: any}>((_, reject) => 
         setTimeout(() => reject(new Error('Tiempo de espera agotado al conectar con Supabase')), 8000)
      );

      const { data, error } = await Promise.race([fetchPromise, timeoutPromise]);
        
      if (error) {
        console.error('Error fetching backups from Supabase:', error);
        return [];
      }
      return data || [];
    } catch (e) {
      console.error('Error fetching backups:', e);
      return [];
    }
  },

  async getBackupData(backupId: string) {
    try {
      const { data, error } = await supabase
        .from('backups')
        .select('data')
        .eq('id', backupId)
        .single();
        
      if (error) {
        console.error('Error fetching backup data from Supabase:', error);
        return null;
      }
      return data?.data || null;
    } catch (e) {
      console.error('Error fetching backup data:', e);
      return null;
    }
  },

  async clearTable(tableName: string, excludeAdmins: boolean = false) {
    try {
      console.log(`🧹 Iniciando limpieza rápida de: ${tableName}...`);
      
      let query = supabase.from(tableName).delete();
      
      if (tableName === 'users' && excludeAdmins) {
         query = query.neq('role', 'ADMIN');
      } else {
         query = query.not('id', 'is', null);
      }

      const { error } = await query;
      
      if (error) {
         console.warn(`Error borrando en ${tableName}:`, error);
         throw error;
      }
      
      console.log(`✅ Limpieza de ${tableName} completada de forma masiva.`);
      return true;
    } catch (e) {
      console.error(`❌ Error crítico al vaciar la tabla ${tableName}:`, e);
      return false; // Retornamos false pero el factoryReset local debería continuar
    }
  },

  // --- Real-time Subscription ---
  subscribeToTable(table: string, callback: (payload: any) => void) {
    const uniqueId = Math.random().toString(36).substring(7);
    return supabase
      .channel(`public:${table}:${uniqueId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        callback(payload);
      })
      .subscribe();
  }
};
