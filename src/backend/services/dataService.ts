import {
  User,
  Role,
  Student,
  EntryStudent,
  AttendanceRecord,
  AttendanceStatus,
  DailyStats,
  EducationLevel,
  ClassroomStat,
  ClassroomRequest,
  RequestStatus,
  SystemSettings,
  RequestType,
  AttendanceType,
} from "../types";
import { supabase } from "../../lib/supabase";
import { supabaseService } from "./supabaseService";
import emailjs from "@emailjs/browser";
import bcrypt from "bcryptjs";

// --- CONSTANTS & INITIAL DATA ---

const EMAILJS_SERVICE_ID =
  import.meta.env.VITE_EMAILJS_SERVICE_ID || "service_fetorkc";
const EMAILJS_TEMPLATE_ID =
  import.meta.env.VITE_EMAILJS_TEMPLATE_ID || "template_zunelni";
const EMAILJS_PUBLIC_KEY =
  import.meta.env.VITE_EMAILJS_PUBLIC_KEY || "wvHL6x0e0ai7it2_L";

const STORAGE_KEYS = {
  USERS: "fya_users_v3",
  STUDENTS: "fya_students_v3",
  RECORDS: "fya_records_v3",
  REQUESTS: "fya_requests_v3",
  SETTINGS: "fya_settings_v4",
  ENTRY_STUDENTS: "fya_entry_students_v2",
};

const INITIAL_SETTINGS: SystemSettings = {
  allowRegistration: true,
  registrationCode: "FYA2025",
  allowDirectorRegistration: false,
  directorRegistrationCode: "DIRECTOR2025",
};

const INITIAL_USERS: User[] = [];
const INITIAL_STUDENTS: Student[] = [];
const INITIAL_REQUESTS: ClassroomRequest[] = [];
const INITIAL_RECORDS: AttendanceRecord[] = [];

// Storage Helpers
const IN_MEMORY_ONLY_KEYS = new Set<string>();

const loadFromStorage = <T>(key: string, fallback: T): T => {
  if (IN_MEMORY_ONLY_KEYS.has(key)) {
    return fallback;
  }
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch (e) {
    console.error(`Error loading ${key} from storage:`, e);
    return fallback;
  }
};

const saveToStorage = (key: string, data: any) => {
  try {
    const serialized = JSON.stringify(data);
    // Protected save: if data > 4MB, don't save to localStorage to avoid crashes
    if (serialized.length > 4000000) {
      console.warn(
        `⚠️ [Storage] Data for "${key}" is too large (${(serialized.length / 1024 / 1024).toFixed(2)}MB). Keeping in memory only.`,
      );
      IN_MEMORY_ONLY_KEYS.add(key);
      return;
    }
    IN_MEMORY_ONLY_KEYS.delete(key);
    localStorage.setItem(key, serialized);
  } catch (e) {
    console.warn(
      `⚠️ [Storage] Failed to save "${key}". Local storage may be full.`,
      e,
    );
    IN_MEMORY_ONLY_KEYS.add(key);
  }
};

// Variables
let users: User[] = loadFromStorage(STORAGE_KEYS.USERS, INITIAL_USERS);
let students: Student[] = loadFromStorage(
  STORAGE_KEYS.STUDENTS,
  INITIAL_STUDENTS,
);
let records: AttendanceRecord[] = loadFromStorage(
  STORAGE_KEYS.RECORDS,
  INITIAL_RECORDS,
);
let requests: ClassroomRequest[] = loadFromStorage(
  STORAGE_KEYS.REQUESTS,
  INITIAL_REQUESTS,
);
let settings: SystemSettings = loadFromStorage(
  STORAGE_KEYS.SETTINGS,
  INITIAL_SETTINGS,
);
let entryStudents: EntryStudent[] = loadFromStorage(
  STORAGE_KEYS.ENTRY_STUDENTS,
  [],
);

// --- SYNC WITH SUPABASE ---
const syncWithSupabase = async () => {
  try {
    console.log("🔄 Iniciando sincronización robusta con Supabase...");

    const isSupabaseConfigured = !!supabase;

    // 1. Usuarios
    try {
      const remoteUsers = await supabaseService.getUsers();
      if (remoteUsers.length > 0) {
        // Solo actualizamos si realmente hay un cambio en la cuenta
        if (remoteUsers.length !== users.length) {
          users = remoteUsers;
          saveToStorage(STORAGE_KEYS.USERS, users);
          console.log(
            `✅ [Users]: ${users.length} registros cargados desde Supabase (PAGINADOS).`,
          );
        }
      } else if (users.length > 0 && users.length < 50) {
        console.log("📤 Supabase vacío, subiendo data local...");
        await supabaseService.saveUsersBulk(users);
      }
    } catch (e) {
      console.warn("⚠️ [Users] sync error:", e);
    }

    // Similar para estudiantes
    try {
      const remoteStudents = await supabaseService.getStudents();
      if (remoteStudents.length > 0) {
        if (remoteStudents.length !== students.length) {
          students = remoteStudents;
          saveToStorage(STORAGE_KEYS.STUDENTS, students);
          console.log(
            `✅ [Students]: ${students.length} registros cargados (PAGINADOS).`,
          );
        }
      } else if (students.length > 0) {
        console.log("📤 Supabase estudiantes vacío, subiendo data local...");
        await supabaseService.saveStudentsBulk(students);
      }
    } catch (e) {
      console.warn("⚠️ [Students] sync error:", e);
    }

    // Sync records too
    try {
      const remoteRecords = await supabaseService.getAttendance();
      if (remoteRecords.length > 0) {
        if (remoteRecords.length !== records.length) {
          records = remoteRecords;
          saveToStorage(STORAGE_KEYS.RECORDS, records);
          console.log(
            `✅ [Attendance]: ${records.length} registros cargados (PAGINADOS).`,
          );
        }
      } else if (records.length > 0) {
        console.log("📤 Supabase asistencias vacío, subiendo data local...");
        await supabaseService.saveAttendanceBulk(records);
      }
    } catch (e) {
      console.warn("⚠️ [Attendance] sync error:", e);
    }

    // Sync Classrooms/Requests
    try {
      const remoteRequests = await supabaseService.getRequests();
      if (remoteRequests.length > 0) {
        remoteRequests.forEach((remoteReq) => {
          const localReq = requests.find((loc) => loc.id === remoteReq.id);
          if (localReq) {
            (remoteReq as any).modificationHistory = (
              localReq as any
            ).modificationHistory;
            (remoteReq as any).teacherDismissed = (
              localReq as any
            ).teacherDismissed;

            // If Supabase status changed, reset the dismissed flag for teacher notice
            if (
              remoteReq.status !== localReq.status &&
              (remoteReq.status === RequestStatus.REJECTED ||
                remoteReq.status === RequestStatus.APPROVED)
            ) {
              (remoteReq as any).teacherDismissed = false;
            }
          }
        });

        // SELF-HEAL: Ensure all students in APPROVED requests exist in the global students table
        // And fix duplicate DNIs where the ID in the request differs from the DB ID
        const approvedRequests = remoteRequests.filter(
          (r) => r.status === RequestStatus.APPROVED,
        );
        let missingStudents: Student[] = [];
        let requestsUpdated = false;

        approvedRequests.forEach((req) => {
          req.students = req.students.map((reqStudent) => {
            // Check if student exists exactly by ID
            const byId = students.find((s) => s.id === reqStudent.id);
            if (byId) return reqStudent;

            // Check if student exists by DNI but has a different ID
            const byDni =
              reqStudent.dni && reqStudent.dni.trim() !== ""
                ? students.find((s) => s.dni === reqStudent.dni.trim())
                : undefined;

            if (byDni) {
              // Fix the ID in the request to match the DB
              requestsUpdated = true;
              return { ...reqStudent, id: byDni.id };
            } else {
              // Truly missing student, needs uploading
              missingStudents.push(reqStudent);
              return reqStudent;
            }
          });
        });

        if (missingStudents.length > 0) {
          console.log(
            `🩹 [Self-Heal]: Agregando ${missingStudents.length} estudiantes faltantes desde las solicitudes locales/remotas a la tabla students.`,
          );
          // Append missing to memory and local storage
          const uniqueMissing = missingStudents.filter(
            (s, idx, self) => self.findIndex((t) => t.id === s.id) === idx,
          );
          students = [...students, ...uniqueMissing];
          saveToStorage(STORAGE_KEYS.STUDENTS, students);
          // Push to Supabase immediately (re-using ID, or if DNI uniqueness is hit, it will fallback to row-by-row)
          await supabaseService.saveStudentsBulk(uniqueMissing);
        }

        if (requestsUpdated) {
          console.log(
            `🩹 [Self-Heal]: Actualizando IDs de estudiantes dentro de solicitudes para que coincidan con la DB...`,
          );
          // We need to resave the updated requests to Supabase because the array was mutated
          const requToUpdate = remoteRequests.filter(
            (r) => r.status === RequestStatus.APPROVED,
          );
          for (const req of requToUpdate) {
            await supabaseService.saveRequest(req);
          }
        }

        if (
          requestsUpdated ||
          remoteRequests.length !== requests.length ||
          JSON.stringify(requests) !== JSON.stringify(remoteRequests)
        ) {
          requests = remoteRequests;
          saveToStorage(STORAGE_KEYS.REQUESTS, requests);
          console.log(
            `✅ [Requests]: ${requests.length} datos aula cargados (Metadata local preservada).`,
          );
        }
      } else if (requests.length > 0) {
        console.log("📤 Supabase solicitudes vacío, subiendo data local...");
        await supabaseService.saveRequestsBulk(requests);
      }
    } catch (e) {
      console.warn("⚠️ [Requests] sync error:", e);
    }

    // Sync Entry Students
    try {
      const remoteEntry = await supabaseService.getEntryStudents();
      if (remoteEntry.length > 0) {
        if (remoteEntry.length !== entryStudents.length) {
          entryStudents = remoteEntry;
          saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
          console.log(`✅ [EntryStudents]: ${entryStudents.length} cargados.`);
        }
      }
    } catch (e) {
      console.warn("⚠️ [EntryStudents] sync error:", e);
    }

    // Sync Approval Logs
    try {
      const remoteLogs = await supabaseService.getApprovalLogs();
      if (remoteLogs.length > 0) {
        // we compare with local cache if we want but mostly we can just save it. Wait, where is the local storage variable stored in memory?
        // Actually `getApprovalLogs` normally just reads from storage. Maybe we can write directly to local storage?
        const localLogs = loadFromStorage<UserApprovalLog[]>(
          "fya_approval_logs_v1",
          [],
        );
        if (remoteLogs.length !== localLogs.length) {
          saveToStorage("fya_approval_logs_v1", remoteLogs);
          console.log(`✅ [ApprovalLogs]: ${remoteLogs.length} cargados.`);
        }
      }
    } catch (e) {
      console.warn("⚠️ [ApprovalLogs] sync error:", e);
    }

    window.dispatchEvent(new CustomEvent("fya_data_changed"));
    console.log("🚀 ARMONÍA TOTAL: Sincronización completada.");
  } catch (e) {
    console.error("❌ Error CRÍTICO en sincronización:", e);
  }
};

export let isBulkOperation = false;

export const setBulkOperation = (status: boolean) => {
  isBulkOperation = status;
};

// Suscribirse a cambios en tiempo real
const setupRealtime = () => {
  const notifyChange = () => {
    if (isBulkOperation) return;
    window.dispatchEvent(new CustomEvent("fya_data_changed"));
  };

  supabaseService.subscribeToTable("users", () => {
    if (isBulkOperation) return;
    supabaseService.getUsers().then((u) => {
      users = u;
      saveToStorage(STORAGE_KEYS.USERS, users);
      notifyChange();
    });
  });
  supabaseService.subscribeToTable("students", () => {
    if (isBulkOperation) return;
    supabaseService.getStudents().then((s) => {
      students = s;
      saveToStorage(STORAGE_KEYS.STUDENTS, students);
      notifyChange();
    });
  });
  supabaseService.subscribeToTable("attendance_records", () => {
    if (isBulkOperation) return;
    supabaseService.getAttendance().then((r) => {
      records = r;
      saveToStorage(STORAGE_KEYS.RECORDS, records);
      notifyChange();
    });
  });
  supabaseService.subscribeToTable("classroom_requests", () => {
    if (isBulkOperation) return;
    supabaseService.getRequests().then((r) => {
      // Preserve local metadata not synced to Supabase schema
      r.forEach((remoteReq) => {
        const localReq = requests.find((loc) => loc.id === remoteReq.id);
        if (localReq) {
          (remoteReq as any).modificationHistory = (
            localReq as any
          ).modificationHistory;
          (remoteReq as any).teacherDismissed = (
            localReq as any
          ).teacherDismissed;
        }
      });
      requests = r;
      saveToStorage(STORAGE_KEYS.REQUESTS, requests);
      notifyChange();
    });
  });
  supabaseService.subscribeToTable("system_settings", () => {
    if (isBulkOperation) return;
    supabaseService.getSettings().then((s) => {
      if (s) {
        settings = s;
        saveToStorage(STORAGE_KEYS.SETTINGS, settings);
        notifyChange();
      }
    });
  });
  supabaseService.subscribeToTable("entry_students", () => {
    if (isBulkOperation) return;
    supabaseService.getEntryStudents().then((s) => {
      entryStudents = s;
      saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
      notifyChange();
    });
  });
  supabaseService.subscribeToTable("approval_logs", () => {
    if (isBulkOperation) return;
    supabaseService.getApprovalLogs().then((logs) => {
      if (logs.length > 0) {
        saveToStorage("fya_approval_logs_v1", logs);
        notifyChange();
      }
    });
  });
};

// Iniciar sincronización
setTimeout(() => {
  syncWithSupabase().then(() => setupRealtime());
}, 1000);

// --- EXPORTS ---

// User Management
export const getUsers = (): Promise<User[]> => {
  const unique = Array.from(new Map(users.map((u) => [u.id, u])).values());
  return Promise.resolve(unique);
};

export const getUserById = (id: string): Promise<User | undefined> =>
  Promise.resolve(users.find((u) => u.id === id));

export const dismissRejectedClassroomRequest = (
  reqId: string,
): Promise<boolean> => {
  return new Promise((resolve) => {
    requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
    const idx = requests.findIndex((r) => r.id === reqId);
    if (idx !== -1) {
      (requests[idx] as any).teacherDismissed = true;
      saveToStorage(STORAGE_KEYS.REQUESTS, requests);
      supabaseService.saveRequest(requests[idx]);
      resolve(true);
    } else {
      resolve(false);
    }
  });
};

export const deleteRequest = (reqId: string): Promise<boolean> => {
  return new Promise((resolve) => {
    requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
    const idx = requests.findIndex((r) => r.id === reqId);
    if (idx !== -1) {
      const reqToDelete = requests[idx];
      requests.splice(idx, 1);
      saveToStorage(STORAGE_KEYS.REQUESTS, requests);
      if ((supabaseService as any).deleteRequest) {
        (supabaseService as any)
          .deleteRequest(reqToDelete.id)
          .catch(console.error);
      }
      resolve(true);
    } else {
      resolve(false);
    }
  });
};

export const deleteUser = (userId: string): Promise<boolean> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const idx = users.findIndex((u) => u.id === userId);
    if (idx !== -1) {
      const userToDelete = users[idx];
      users.splice(idx, 1);
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.deleteUser(userToDelete.id);

      try {
        const logs = loadFromStorage<UserApprovalLog[]>(
          "fya_approval_logs_v1",
          [],
        );
        const sessionUser = getSessionUser() || {
          name: "Sistema de Gestión",
          role: Role.ADMIN,
          dni: "00000000",
        };
        const logEntry: UserApprovalLog = {
          id: `log-${userToDelete.id}-deleted-${Date.now()}`,
          userId: userToDelete.id,
          createdAt: new Date().toISOString(),
          userName: userToDelete.name,
          userRole:
            userToDelete.role === Role.DIRECTOR
              ? "DIRECTOR"
              : userToDelete.role === Role.TEACHER
                ? "DOCENTE"
                : userToDelete.role === Role.AUXILIARY
                  ? "AUXILIAR"
                  : "PADRE",
          userDni: userToDelete.dni || "****",
          responsableName: sessionUser.name,
          responsableRole:
            sessionUser.role === Role.ADMIN ? "ADMIN" : "DIRECTOR",
          responsableDni: sessionUser.dni || "****",
          status: "Rechazado",
          isModification: true,
          notes: `ELIMINACIÓN DE USUARIO: Cuenta eliminada permanentemente por el ${sessionUser.role === Role.ADMIN ? "Administrador" : "Director"}.`,
        };
        logs.push(logEntry);
        saveToStorage("fya_approval_logs_v1", logs);
        supabaseService
          .saveApprovalLog(logEntry)
          .catch((e) => console.error("Error saving log to Supabase:", e));
      } catch (err) {
        console.error("Error logging user deletion:", err);
      }

      resolve(true);
    } else {
      resolve(false);
    }
  });
};

export const adminUpdateUser = (
  userId: string,
  updates: Partial<User>,
): Promise<boolean> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const idx = users.findIndex((u) => u.id === userId);
    if (idx !== -1) {
      // DNI Uniqueness check if DNI is being updated
      if (updates.dni && updates.dni !== users[idx].dni) {
        const existing = users.find(
          (u) => u.dni === updates.dni && u.id !== userId,
        );
        if (existing) {
          resolve(false);
          return;
        }
        // Also check students table
        students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
        const existingStudent = students.find((s) => s.dni === updates.dni);
        if (existingStudent) {
          resolve(false);
          return;
        }
      }

      if (updates.password) {
        updates.password = bcrypt.hashSync(updates.password, 10);
      }

      const oldUser = users[idx];
      const wasActive = oldUser.isActive;
      const isNowActive =
        updates.isActive !== undefined ? updates.isActive : wasActive;

      users[idx] = { ...users[idx], ...updates };
      if (updates.firstName || updates.lastName) {
        users[idx].name = `${users[idx].firstName} ${users[idx].lastName}`;
      }
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(users[idx]);

      // Add logging for status blocking/unblocking
      if (wasActive !== isNowActive) {
        try {
          const logs = loadFromStorage<UserApprovalLog[]>(
            "fya_approval_logs_v1",
            [],
          );
          const sessionUser = getSessionUser() || {
            name: "Sistema de Gestión",
            role: Role.ADMIN,
            dni: "00000000",
          };
          const u = users[idx];
          const logEntry: UserApprovalLog = {
            id: `log-${u.id}-blockchange-${Date.now()}`,
            userId: u.id,
            createdAt: new Date().toISOString(),
            userName: u.name,
            userRole:
              u.role === Role.DIRECTOR
                ? "DIRECTOR"
                : u.role === Role.TEACHER
                  ? "DOCENTE"
                  : u.role === Role.AUXILIARY
                    ? "AUXILIAR"
                    : "PADRE",
            userDni: u.dni || "****",
            responsableName: sessionUser.name,
            responsableRole:
              sessionUser.role === Role.ADMIN ? "ADMIN" : "DIRECTOR",
            responsableDni: sessionUser.dni || "****",
            status: isNowActive ? "Aceptado" : "Rechazado",
            isModification: true,
            notes: isNowActive
              ? `CUENTA DESBLOQUEADA: Acceso restablecido de forma manual por el ${sessionUser.role === Role.ADMIN ? "Administrador" : "Director"}.`
              : `CUENTA BLOQUEADA/DESACTIVADA: Acceso suspendido de forma manual por el ${sessionUser.role === Role.ADMIN ? "Administrador" : "Director"}.`,
          };
          logs.push(logEntry);
          saveToStorage("fya_approval_logs_v1", logs);
          supabaseService
            .saveApprovalLog(logEntry)
            .catch((e) => console.error("Error saving log to Supabase:", e));
        } catch (err) {
          console.error("Error logging block status change:", err);
        }
      }

      resolve(true);
    } else {
      resolve(false);
    }
  });
};

// CORRECTED: Create Standard User from Admin Panel
// This generates standard "u-TIMESTAMP" IDs, not "u-adm-", ensuring users are normal.
export const createDirectUser = (user: Partial<User>): Promise<boolean> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);

    if (!user.dni || !user.firstName || !user.lastName || !user.role) {
      resolve(false);
      return;
    }

    // DNI Uniqueness check
    const existing = users.find((u) => u.dni === user.dni);
    if (existing) {
      resolve(false);
      return;
    }

    // Also check students table
    students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
    const existingStudent = students.find((s) => s.dni === user.dni);
    if (existingStudent) {
      resolve(false);
      return;
    }

    const inputPassword = user.password || "123456";
    const hashedPassword = bcrypt.hashSync(inputPassword, 10);

    const newUser: User = {
      id: `u-${Date.now()}`, // Standard ID format, vital for normal system operation
      ...user, // Spread user properties first
      name: `${user.firstName} ${user.lastName}`,
      firstName: user.firstName!,
      lastName: user.lastName!,
      role: user.role,
      gender: user.gender || "MALE",
      password: hashedPassword, // Overwrite with hashed password
      isActive: true, // Created active by Admin
      isPending: false, // Created approved by Admin
      avatar:
        user.avatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(user.firstName + " " + user.lastName)}&background=random`,
      dni: user.dni,
    } as User;

    users.push(newUser);
    saveToStorage(STORAGE_KEYS.USERS, users);
    supabaseService.saveUser(newUser);

    try {
      const logs = loadFromStorage<UserApprovalLog[]>(
        "fya_approval_logs_v1",
        [],
      );
      const sessionUser = getSessionUser() || {
        name: "Sistema de Gestión",
        role: Role.ADMIN,
        dni: "00000000",
      };
      const logEntry: UserApprovalLog = {
        id: `log-${newUser.id}-direct-${Date.now()}`,
        userId: newUser.id,
        createdAt: new Date().toISOString(),
        userName: newUser.name,
        userRole:
          newUser.role === Role.DIRECTOR
            ? "DIRECTOR"
            : newUser.role === Role.TEACHER
              ? "DOCENTE"
              : newUser.role === Role.AUXILIARY
                ? "AUXILIAR"
                : "PADRE",
        userDni: newUser.dni || "****",
        responsableName: sessionUser.name,
        responsableRole: sessionUser.role === Role.ADMIN ? "ADMIN" : "DIRECTOR",
        responsableDni: sessionUser.dni || "****",
        status: "Aceptado",
        isModification: false,
        notes: `REGISTRO DIRECTO: Credenciales creadas directamente por el ${sessionUser.role === Role.ADMIN ? "Administrador" : "Director"}.`,
      };
      logs.push(logEntry);
      saveToStorage("fya_approval_logs_v1", logs);
      supabaseService
        .saveApprovalLog(logEntry)
        .catch((e) => console.error("Error saving log to Supabase:", e));
    } catch (err) {
      console.error("Error logging direct user creation:", err);
    }

    resolve(true);
  });
};

// NEW: Create or Update Parent Account linked to a Student

export const getStaffAssignedToStudent = async (studentId: string): Promise<{ teachers: User[], auxiliaries: User[] }> => {
  const allUsers = loadFromStorage(STORAGE_KEYS.USERS, users);
  const allRequests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
  const allStudents = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
  
  const student = allStudents.find(s => s.id === studentId);
  if(!student) return { teachers: [], auxiliaries: [] };
  
  // Find all active classrooms this student is in
  const assignedClassrooms = allRequests.filter(r => 
    r.status === RequestStatus.APPROVED && 
    r.students.some(s => s.id === studentId)
  );
  
  // Get unique teacher IDs from these classrooms
  const teacherIds = Array.from(new Set(assignedClassrooms.map(c => c.teacherId)));
  const teachers = allUsers.filter(u => teacherIds.includes(u.id));
  
  // Get auxiliaries that manage this student's level
  const auxiliaries = allUsers.filter(u => u.role === Role.AUXILIARY && u.assignedLevel === student.level && u.isActive);
  
  return { teachers, auxiliaries };
};
export const createParentAccount = (
  parentDni: string,
  parentName: string,
  parentPhone: string,
  studentId: string,
  teacherUser?: User,
  classroomData?: { grade: string; section: string; course?: string },
): Promise<{
  success: boolean;
  message: string;
  credentials?: { username: string; password: string };
}> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);

    const cleanDni = parentDni.trim();
    const cleanName = parentName.trim();
    const cleanPhone = parentPhone.trim();

    // 1. Check if ANY user already exists with this DNI
    const existingUser = users.find((u) => u.dni === cleanDni);

    // 2. Check if ANY student has this DNI (as their own DNI)
    students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
    const studentWithDni = students.find((s) => s.dni === cleanDni);
    if (studentWithDni) {
      resolve({
        success: false,
        message:
          "Este DNI ya está registrado en el sistema como un estudiante.",
      });
      return;
    }

    // 3. Check if ANY other student has a parent with this DNI but different name
    const otherStudentWithSameParent = students.find(
      (s) =>
        s.id !== studentId &&
        (s.parent?.dni === cleanDni ||
          s.parents?.some((p) => p.dni === cleanDni)),
    );
    if (otherStudentWithSameParent) {
      const existingParentInfo =
        otherStudentWithSameParent.parent?.dni === cleanDni
          ? otherStudentWithSameParent.parent
          : otherStudentWithSameParent.parents?.find((p) => p.dni === cleanDni);
      if (
        existingParentInfo &&
        existingParentInfo.name.toUpperCase() !== cleanName.toUpperCase()
      ) {
        resolve({
          success: false,
          message:
            "Este DNI ya está registrado en el sistema con otro nombre de apoderado.",
        });
        return;
      }
    }

    if (existingUser) {
      // If it exists but is NOT a parent, we have a conflict
      if (existingUser.role !== Role.PARENT) {
        resolve({
          success: false,
          message: "Este DNI ya está registrado en el sistema.",
        });
        return;
      }

      // If it is a parent, update and link
      // Check if student already linked
      if (!existingUser.childrenIds?.includes(studentId)) {
        // Link student
        const childrenIds = existingUser.childrenIds || [];
        existingUser.childrenIds = [...childrenIds, studentId];
      }

      // GENERATE VARIED PASSWORD: FirstName + . + Last4DNI (e.g. juan.5678)
      const firstName = cleanName
        .split(" ")[0]
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const dniSuffix = cleanDni.length >= 4 ? cleanDni.slice(-4) : cleanDni;
      const generatedPassword = `${firstName}.${dniSuffix}`;

      // Force Update password to the new generated one so teacher knows it
      existingUser.password = bcrypt.hashSync(generatedPassword, 10);
      existingUser.phone = cleanPhone;

      const idx = users.findIndex((u) => u.id === existingUser.id);
      users[idx] = existingUser;
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(existingUser);

      if (teacherUser) {
        try {
          const logs = loadFromStorage<UserApprovalLog[]>(
            "fya_approval_logs_v1",
            [],
          );
          const roomInfo = classroomData
            ? ` Aula: ${classroomData.grade} "${classroomData.section}"${classroomData.course ? " - " + classroomData.course : ""}`
            : "";
          const logEntry: UserApprovalLog = {
            id: `log-padre-updated-${existingUser.id}-${Date.now()}`,
            userId: existingUser.id,
            createdAt: new Date().toISOString(),
            userName: existingUser.name,
            userRole: "PADRE",
            userDni: existingUser.dni || "****",
            responsableName: teacherUser.name,
            responsableRole: "DOCENTE",
            responsableDni: teacherUser.dni || "****",
            status: "Aceptado",
            isModification: true,
            notes: `ACTUALIZACIÓN/VINCULACIÓN DE APODERADO.${roomInfo}`,
          };
          logs.push(logEntry);
          saveToStorage("fya_approval_logs_v1", logs);
          supabaseService
            .saveApprovalLog(logEntry)
            .catch((e) => console.error("Error saving log to Supabase:", e));
        } catch (e) {
          console.error(e);
        }
      }

      resolve({
        success: true,
        message: "Cuenta de padre existente actualizada y vinculada.",
        credentials: { username: cleanDni, password: generatedPassword },
      });
    } else {
      // 2. Create new Parent User
      // GENERATE VARIED PASSWORD: FirstName + . + Last4DNI (e.g. juan.5678)
      const firstName = cleanName
        .split(" ")[0]
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const dniSuffix = cleanDni.length >= 4 ? cleanDni.slice(-4) : cleanDni;
      const generatedPassword = `${firstName}.${dniSuffix}`;

      const nameParts = cleanName.split(" ");
      const firstNameObj = nameParts[0] || "Apoderado";
      const lastNameObj = nameParts.slice(1).join(" ") || cleanName;

      const newParent: User = {
        id: `u-${Date.now()}`,
        name: cleanName,
        firstName: firstNameObj,
        lastName: lastNameObj,
        role: Role.PARENT,
        gender: "MALE", // Default
        dni: cleanDni,
        phone: cleanPhone,
        password: bcrypt.hashSync(generatedPassword, 10),
        childrenIds: [studentId],
        isActive: true,
        isPending: false,
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanName)}&background=random`,
      };

      users.push(newParent);
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(newParent);

      // Log entry
      if (teacherUser) {
        try {
          const logs = loadFromStorage<UserApprovalLog[]>(
            "fya_approval_logs_v1",
            [],
          );
          const roomInfo = classroomData
            ? ` Aula: ${classroomData.grade} "${classroomData.section}"${classroomData.course ? " - " + classroomData.course : ""}`
            : "";
          const logEntry: UserApprovalLog = {
            id: `log-padre-created-${newParent.id}-${Date.now()}`,
            userId: newParent.id,
            createdAt: new Date().toISOString(),
            userName: newParent.name,
            userRole: "PADRE",
            userDni: newParent.dni || "****",
            responsableName: teacherUser.name,
            responsableRole: "DOCENTE",
            responsableDni: teacherUser.dni || "****",
            status: "Aceptado",
            notes: `NUEVA CUENTA DE APODERADO CREADA.${roomInfo}`,
          };
          logs.push(logEntry);
          saveToStorage("fya_approval_logs_v1", logs);
          supabaseService
            .saveApprovalLog(logEntry)
            .catch((e) => console.error("Error saving log to Supabase:", e));
        } catch (e) {
          console.error(e);
        }
      }
      resolve({
        success: true,
        message: "Cuenta creada exitosamente.",
        credentials: { username: cleanDni, password: generatedPassword },
      });
    }
  });
};

export const deleteParentAccount = (
  parentDni: string,
  teacherUser: User,
  classroomData?: { grade: string; section: string; course?: string },
): Promise<{ success: boolean; message: string }> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);

    const cleanDni = parentDni.trim();
    const existingParent = users.find(
      (u) => u.dni === cleanDni && u.role === Role.PARENT,
    );

    if (!existingParent) {
      resolve({
        success: false,
        message: "No se encontró la cuenta de apoderado.",
      });
      return;
    }

    users = users.filter((u) => u.id !== existingParent.id);
    saveToStorage(STORAGE_KEYS.USERS, users);
    supabaseService
      .deleteUser(existingParent.id)
      .catch((e) => console.error("Error deleting parent in Supabase:", e));

    try {
      const logs = loadFromStorage<UserApprovalLog[]>(
        "fya_approval_logs_v1",
        [],
      );
      const roomInfo = classroomData
        ? ` Aula: ${classroomData.grade} "${classroomData.section}"${classroomData.course ? " - " + classroomData.course : ""}`
        : "";
      const logEntry: UserApprovalLog = {
        id: `log-padre-deleted-${existingParent.id}-${Date.now()}`,
        userId: existingParent.id,
        createdAt: new Date().toISOString(),
        userName: existingParent.name,
        userRole: "PADRE",
        userDni: existingParent.dni || "****",
        responsableName: teacherUser.name,
        responsableRole: "DOCENTE",
        responsableDni: teacherUser.dni || "****",
        status: "Aceptado",
        isModification: true,
        notes: `CUENTA DE APODERADO ELIMINADA POR DOCENTE. DNI: ${existingParent.dni}.${roomInfo}`,
      };
      logs.push(logEntry);
      saveToStorage("fya_approval_logs_v1", logs);
      supabaseService.saveApprovalLog(logEntry).catch(console.error);
    } catch (e) {
      console.error(e);
    }

    window.dispatchEvent(new CustomEvent("fya_data_changed"));
    resolve({
      success: true,
      message: "Cuenta de apoderado eliminada correctamente.",
    });
  });
};

export const changeUserPassword = (
  userId: string,
  dni: string,
  securityCode: string,
  newPass: string,
): Promise<{ success: boolean; message: string }> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const user = users.find((u) => u.id === userId);
    if (!user) {
      resolve({ success: false, message: "Usuario no encontrado." });
      return;
    }

    if (user.dni !== dni) {
      resolve({
        success: false,
        message: "El DNI ingresado no coincide con el usuario.",
      });
      return;
    }

    const requiredCode =
      user.role === Role.DIRECTOR
        ? settings.directorRegistrationCode
        : settings.registrationCode;
    if (securityCode !== requiredCode) {
      resolve({
        success: false,
        message: "El código de registro es incorrecto.",
      });
      return;
    }

    user.password = bcrypt.hashSync(newPass, 10);
    saveToStorage(STORAGE_KEYS.USERS, users);
    supabaseService.saveUser(user);
    resolve({
      success: true,
      message: "Contraseña actualizada correctamente.",
    });
  });
};

export const updateUserProfile = (
  userId: string,
  updates: Partial<User>,
): Promise<{ success: boolean; user?: User; message?: string }> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const userIndex = users.findIndex((u) => u.id === userId);
    if (userIndex === -1) {
      resolve({ success: false, message: "Usuario no encontrado" });
      return;
    }
    const updatedUser = { ...users[userIndex], ...updates };
    if (updates.firstName || updates.lastName) {
      updatedUser.name = `${updatedUser.firstName} ${updatedUser.lastName}`;
    }
    users[userIndex] = updatedUser;
    saveToStorage(STORAGE_KEYS.USERS, users);
    supabaseService.saveUser(updatedUser);
    resolve({
      success: true,
      user: updatedUser,
      message: "Perfil actualizado correctamente.",
    });
  });
};

export const updateUserLevel = (
  userId: string,
  level: EducationLevel,
): Promise<boolean> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const user = users.find((u) => u.id === userId);
    if (user) {
      user.assignedLevel = level;
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(user);
      resolve(true);
    } else {
      resolve(false);
    }
  });
};

export const authenticateUser = (
  dni: string,
  password?: string,
): Promise<{ success: boolean; user?: User; message?: string }> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const user = users.find((u) => u.dni === dni);

    if (!user) {
      resolve({
        success: false,
        message:
          "No encontramos una cuenta registrada con este DNI. Verifique el número o registre una nueva cuenta.",
      });
      return;
    }

    if (password && user.password) {
      // Compatibilidad hacia atrás: verificar si es hash (inicia con $2a$ o $2b$) o texto plano
      const isHashed =
        user.password.startsWith("$2a$") ||
        user.password.startsWith("$2b$") ||
        user.password.startsWith("$2y$");
      let isValid = false;
      if (isHashed) {
        isValid = bcrypt.compareSync(password, user.password);
      } else {
        isValid = user.password === password;
      }

      if (!isValid) {
        resolve({
          success: false,
          message:
            "La contraseña es incorrecta. Por favor verifique mayúsculas o contacte a soporte si la olvidó.",
        });
        return;
      }
    }

    if (user.isPending) {
      resolve({
        success: false,
        message:
          "⏳ Su cuenta está en revisión. Por favor espere a que la Dirección apruebe su solicitud.",
      });
      return;
    }

    if (!user.isActive) {
      resolve({
        success: false,
        message:
          "🔒 Cuenta desactivada. Comuníquese con la administración del colegio para reactivar su acceso.",
      });
      return;
    }

    resolve({ success: true, user });
  });
};

export interface UserApprovalLog {
  id: string;
  userId: string;
  createdAt: string;
  userName: string;
  userRole: string;
  userDni: string;
  responsableName: string;
  responsableRole: string;
  responsableDni: string;
  status: "Aceptado" | "Rechazado" | "Pendiente";
  isModification?: boolean;
  notes?: string;
}

const getSessionUser = (): User | null => {
  try {
    const saved = sessionStorage.getItem("fya_logged_in_user");
    return saved ? JSON.parse(saved) : null;
  } catch (e) {
    return null;
  }
};

const initApprovalLogs = (): UserApprovalLog[] => {
  let logs = loadFromStorage<UserApprovalLog[]>("fya_approval_logs_v1", []);
  if (logs.length === 0 && users.length > 0) {
    const acceptedUsers = users.filter(
      (u) => !u.isPending && u.role !== Role.ADMIN,
    );
    logs = acceptedUsers.map((u, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (index + 2) * 2);
      date.setHours(9 + (index % 3), 12 * (index % 5), 0, 0);

      return {
        id: `log-${u.id}-${index}`,
        userId: u.id,
        createdAt: date.toISOString(),
        userName: u.name,
        userRole:
          u.role === Role.DIRECTOR
            ? "DIRECTOR"
            : u.role === Role.TEACHER
              ? "DOCENTE"
              : u.role === Role.AUXILIARY
                ? "AUXILIAR"
                : "PADRE",
        userDni: u.dni || "****",
        responsableName: "Sistema de Gestión",
        responsableRole: "ADMIN",
        responsableDni: "00000000",
        status: "Aceptado" as const,
      };
    });
    saveToStorage("fya_approval_logs_v1", logs);
    supabaseService
      .saveApprovalLogsBulk(logs)
      .catch((e) => console.error("Error saving bulks logs to Supabase:", e));
  }
  return logs;
};

export const getApprovalLogs = (): Promise<UserApprovalLog[]> => {
  const logs = initApprovalLogs();
  return Promise.resolve(logs);
};

export const registerUser = (
  data: Partial<User> & { providedCode: string },
  role: Role = Role.TEACHER,
): Promise<{ success: boolean; message: string }> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);

    const existingUser = users.find((u) => u.dni === data.dni);
    if (existingUser) {
      resolve({
        success: false,
        message:
          "Este DNI ya está registrado en el sistema. Intente iniciar sesión o contacte a soporte.",
      });
      return;
    }

    // Also check students table
    students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
    const existingStudent = students.find((s) => s.dni === data.dni);
    if (existingStudent) {
      resolve({
        success: false,
        message:
          "Este DNI ya está registrado en el sistema como un estudiante.",
      });
      return;
    }

    if (
      (role === Role.TEACHER || role === Role.AUXILIARY) &&
      !settings.allowRegistration
    ) {
      resolve({
        success: false,
        message: "El registro de personal está temporalmente cerrado.",
      });
      return;
    }
    if (role === Role.DIRECTOR && !settings.allowDirectorRegistration) {
      resolve({
        success: false,
        message: "El registro de directores está temporalmente cerrado.",
      });
      return;
    }

    const requiredCode =
      role === Role.DIRECTOR
        ? settings.directorRegistrationCode
        : settings.registrationCode;
    if (data.providedCode !== requiredCode) {
      resolve({
        success: false,
        message:
          "El código institucional es incorrecto. Solicítelo a la Dirección.",
      });
      return;
    }

    const fullName = `${data.firstName} ${data.lastName}`;
    const newUser: User = {
      id: `u-${Date.now()}`,
      name: fullName,
      firstName: data.firstName!,
      middleName: data.middleName,
      lastName: data.lastName!,
      secondSurname: data.secondSurname,
      role: role,
      gender: data.gender || "MALE",
      dni: data.dni,
      phone: data.phone,
      password: data.password ? bcrypt.hashSync(data.password, 10) : undefined,
      avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=random`,
      isActive: false,
      isPending: true,
      registrationCode: data.providedCode,
      assignedLevel:
        role === Role.AUXILIARY || role === Role.TEACHER
          ? data.assignedLevel
          : undefined,
    };
    users.push(newUser);
    saveToStorage(STORAGE_KEYS.USERS, users);
    supabaseService.saveUser(newUser);

    try {
      const logs = loadFromStorage<UserApprovalLog[]>(
        "fya_approval_logs_v1",
        [],
      );
      const logEntry: UserApprovalLog = {
        id: `log-${newUser.id}-${Date.now()}`,
        userId: newUser.id,
        createdAt: new Date().toISOString(),
        userName: newUser.name,
        userRole:
          newUser.role === Role.DIRECTOR
            ? "DIRECTOR"
            : newUser.role === Role.TEACHER
              ? "DOCENTE"
              : newUser.role === Role.AUXILIARY
                ? "AUXILIAR"
                : "PADRE",
        userDni: newUser.dni || "****",
        responsableName: "",
        responsableRole: "",
        responsableDni: "",
        status: "Pendiente",
      };
      logs.push(logEntry);
      saveToStorage("fya_approval_logs_v1", logs);
      supabaseService
        .saveApprovalLog(logEntry)
        .catch((e) => console.error("Error saving log to Supabase:", e));
    } catch (err) {
      console.error("Error logging registration:", err);
    }

    resolve({
      success: true,
      message: `Solicitud enviada correctamente. Espere la aprobación del Director para ingresar.`,
    });
  });
};

export const getPendingUsers = (): Promise<User[]> => {
  return Promise.resolve(users.filter((u) => u.isPending));
};

export const approveUser = (userId: string): Promise<boolean> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const idx = users.findIndex((u) => u.id === userId);
    if (idx !== -1) {
      users[idx].isPending = false;
      users[idx].isActive = true;
      (users[idx] as any).isRejected = false;
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(users[idx]);

      try {
        const logs = loadFromStorage<UserApprovalLog[]>(
          "fya_approval_logs_v1",
          [],
        );
        const sessionUser = getSessionUser() || {
          name: "Sistema de Gestión",
          role: Role.ADMIN,
          dni: "00000000",
        };
        const u = users[idx];

        // Keep parallel logs block: Append a NEW Aceptado log entry rather than overwriting Pendiente.
        const logEntry: UserApprovalLog = {
          id: `log-${u.id}-approved-${Date.now()}`,
          userId: u.id,
          createdAt: new Date().toISOString(),
          userName: u.name,
          userRole:
            u.role === Role.DIRECTOR
              ? "DIRECTOR"
              : u.role === Role.TEACHER
                ? "DOCENTE"
                : u.role === Role.AUXILIARY
                  ? "AUXILIAR"
                  : "PADRE",
          userDni: u.dni || "****",
          responsableName: sessionUser.name,
          responsableRole:
            sessionUser.role === Role.ADMIN ? "ADMIN" : "DIRECTOR",
          responsableDni: sessionUser.dni || "****",
          status: "Aceptado",
        };
        logs.push(logEntry);
        saveToStorage("fya_approval_logs_v1", logs);
        supabaseService
          .saveApprovalLog(logEntry)
          .catch((e) => console.error("Error saving log to Supabase:", e));
      } catch (err) {
        console.error("Error saving approval log:", err);
      }

      resolve(true);
    } else resolve(false);
  });
};

export const rejectUser = (userId: string): Promise<boolean> => {
  return new Promise((resolve) => {
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const u = users.find((usr) => usr.id === userId);
    if (u) {
      u.isPending = false;
      u.isActive = false;
      (u as any).isRejected = true;
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(u);

      try {
        const logs = loadFromStorage<UserApprovalLog[]>(
          "fya_approval_logs_v1",
          [],
        );
        const sessionUser = getSessionUser() || {
          name: "Sistema de Gestión",
          role: Role.ADMIN,
          dni: "00000000",
        };

        // Append a NEW Rechazado log entry rather than overwriting Pendiente.
        const logEntry: UserApprovalLog = {
          id: `log-${u.id}-rejected-${Date.now()}`,
          userId: u.id,
          createdAt: new Date().toISOString(),
          userName: u.name,
          userRole:
            u.role === Role.DIRECTOR
              ? "DIRECTOR"
              : u.role === Role.TEACHER
                ? "DOCENTE"
                : u.role === Role.AUXILIARY
                  ? "AUXILIAR"
                  : "PADRE",
          userDni: u.dni || "****",
          responsableName: sessionUser.name,
          responsableRole:
            sessionUser.role === Role.ADMIN ? "ADMIN" : "DIRECTOR",
          responsableDni: sessionUser.dni || "****",
          status: "Rechazado",
        };
        logs.push(logEntry);
        saveToStorage("fya_approval_logs_v1", logs);
        supabaseService
          .saveApprovalLog(logEntry)
          .catch((e) => console.error("Error saving log to Supabase:", e));
      } catch (err) {
        console.error("Error saving reject log:", err);
      }
      resolve(true);
    } else {
      resolve(false);
    }
  });
};

// Rectify state of registered users (Admin status override)
export const rectifyUserStatus = (
  userId: string, // actually the target ID - for ALUMNO this will be the student ID
  newStatus: "Aceptado" | "Rechazado" | "Pendiente",
  notes: string,
  logId?: string,
): Promise<boolean> => {
  return new Promise(async (resolve) => {
    const sessionUser = getSessionUser() || {
      name: "Sistema de Gestión",
      role: Role.ADMIN,
      dni: "00000000",
    };

    // INTERCEPT STUDENT REMOVAL RECTIFICATIONS
    const logs = loadFromStorage<UserApprovalLog[]>("fya_approval_logs_v1", []);

    let userLog: UserApprovalLog | undefined;
    if (logId) {
      userLog = logs.find((l) => l.id === logId);
    } else {
      // Find the most recent log for this user
      userLog = [...logs].reverse().find((l) => l.userId === userId);
    }

    if (userLog && userLog.userRole === "ALUMNO") {
      let targetLog = userLog;
      if (targetLog.id.startsWith("log-rect-")) {
        // Extract the original log ID if possible. Our new format is log-rect-{original_log_id}-{timestamp}
        // However, older logs might just be log-rect-{timestamp}.
        // We must find the exact original log this rectification belonged to.
        const matchOldFormat = targetLog.id.match(
          /^log-rect-(log-rm-.*?)-\d+$/,
        );
        if (matchOldFormat) {
          const originalId = matchOldFormat[1];
          const originalLog = logs.find((l) => l.id === originalId);
          if (originalLog) {
            targetLog = originalLog;
          }
        } else {
          const originalLog = [...logs]
            .reverse()
            .find((l) => l.userId === userId && l.id.startsWith("log-rm-"));
          if (originalLog) {
            targetLog = originalLog;
          }
        }
      }

      if (targetLog.id.startsWith("log-rm-")) {
        // It's a student removal!
        // Format is log-rm-{classroomId}-stu-{studentId}-{timestamp}
        const match = targetLog.id.match(/^log-rm-(.+?)-stu-(.+?)-\d+$/);
        if (match) {
          const classroomId = match[1];
          const studentId = match[2];

          if (newStatus === "Aceptado") {
            // Admin Accepted the removal -> Proceed to delete the student from the classroom list
            const classIdx = requests.findIndex((r) => r.id === classroomId);
            if (classIdx !== -1) {
              const classroom = requests[classIdx];
              classroom.students = classroom.students.filter(
                (s) => s.id !== studentId,
              );
              saveToStorage(STORAGE_KEYS.REQUESTS, requests);
              supabaseService.saveRequest(classroom);
            }
          } else if (newStatus === "Rechazado" || newStatus === "Pendiente") {
            // Admin REJECTED the removal or marked PENDING -> They stay in the classroom.
            // But if they were already removed (because it defaulted to Aceptado), we must restore them.
            const classIdx = requests.findIndex((r) => r.id === classroomId);
            if (classIdx !== -1) {
              const classroom = requests[classIdx];
              if (!classroom.students.some((s) => s.id === studentId)) {
                const globalStudent = students.find((s) => s.id === studentId);
                if (globalStudent) {
                  classroom.students.push(globalStudent);
                  saveToStorage(STORAGE_KEYS.REQUESTS, requests);
                  supabaseService.saveRequest(classroom);
                }
              }
            }
          }

          // Update the log status and append admin info so teacher sees it
          // DO NOT mutate the history logs (targetLog / userLog)!
          // This preserves the audit trail in the Admin Dashboard.

          // Keep the removal history + append admin notes
          const rectLog: UserApprovalLog = {
            id: `log-rect-${targetLog.id}-${Date.now()}`,
            userId: userId,
            createdAt: new Date().toISOString(),
            userName: targetLog.userName,
            userRole: targetLog.userRole,
            userDni: targetLog.userDni,
            responsableName: sessionUser.name,
            responsableRole: "ADMIN",
            responsableDni: sessionUser.dni || "****",
            status: newStatus,
            isModification: true,
            notes: `Rectificado como ${newStatus}. ||ADMIN_NAME:${sessionUser.name}||ADMIN_NOTES:${notes}`,
          };
          logs.push(rectLog);
          saveToStorage("fya_approval_logs_v1", logs);

          resolve(true);
          return;
        }
      }

      // If it's an ALUMNO but doesn't match above, it shouldn't go to user recreation
      resolve(false);
      return;
    }

    // ORIGINAL LOGIC for real system Users
    users = loadFromStorage(STORAGE_KEYS.USERS, users);
    const idx = users.findIndex((u) => u.id === userId);

    let targetUser: User;

    if (idx !== -1) {
      targetUser = users[idx];
      if (newStatus === "Aceptado") {
        targetUser.isActive = true;
        targetUser.isPending = false;
        (targetUser as any).isRejected = false;
      } else if (newStatus === "Rechazado") {
        targetUser.isActive = false;
        targetUser.isPending = false;
        (targetUser as any).isRejected = true;
      } else {
        targetUser.isActive = false;
        targetUser.isPending = true;
        (targetUser as any).isRejected = false;
      }
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(targetUser);
    } else {
      // Recreate missing user from registration logs if previously soft/hard deleted
      const logs = loadFromStorage<UserApprovalLog[]>(
        "fya_approval_logs_v1",
        [],
      );
      const userLog = logs.find((l) => l.userId === userId);
      if (!userLog) {
        resolve(false);
        return;
      }

      let mappedRole = Role.TEACHER;
      if (userLog.userRole === "DIRECTOR") mappedRole = Role.DIRECTOR;
      else if (userLog.userRole === "AUXILIAR") mappedRole = Role.AUXILIARY;
      else if (userLog.userRole === "PADRE") mappedRole = Role.PARENT;

      const nameParts = userLog.userName.split(" ");
      const fName = nameParts[0] || "Usuario";
      const lName = nameParts.slice(1).join(" ") || "Reincorporado";

      const newUser: User = {
        id: userId,
        name: userLog.userName,
        firstName: fName,
        lastName: lName,
        role: mappedRole,
        gender: "MALE",
        dni: userLog.userDni,
        isActive: newStatus === "Aceptado",
        isPending: newStatus === "Pendiente",
        password: bcrypt.hashSync(userLog.userDni || "123456", 10),
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(userLog.userName)}&background=random`,
      };
      if (newStatus === "Rechazado") {
        (newUser as any).isRejected = true;
      }
      users.push(newUser);
      saveToStorage(STORAGE_KEYS.USERS, users);
      supabaseService.saveUser(newUser);
      targetUser = newUser;
    }

    // Add a modification/override log entry
    try {
      const logs = loadFromStorage<UserApprovalLog[]>(
        "fya_approval_logs_v1",
        [],
      );
      const logEntry: UserApprovalLog = {
        id: `log-${userId}-rectified-${Date.now()}`,
        userId: userId,
        createdAt: new Date().toISOString(),
        userName: targetUser.name,
        userDni: targetUser.dni || "****",
        userRole:
          targetUser.role === Role.DIRECTOR
            ? "DIRECTOR"
            : targetUser.role === Role.TEACHER
              ? "DOCENTE"
              : targetUser.role === Role.AUXILIARY
                ? "AUXILIAR"
                : "PADRE",
        responsableName: sessionUser.name,
        responsableRole: sessionUser.role === Role.ADMIN ? "ADMIN" : "DIRECTOR",
        responsableDni: sessionUser.dni || "****",
        status: newStatus,
        isModification: true,
        notes: notes,
      };
      logs.push(logEntry);
      saveToStorage("fya_approval_logs_v1", logs);
      supabaseService
        .saveApprovalLog(logEntry)
        .catch((e) => console.error("Error saving log to Supabase:", e));
    } catch (err) {
      console.error("Error creating rectification log:", err);
    }

    resolve(true);
  });
};

// Rectify state of Classroom/Student Creation Requests (Admin status override)
export const rectifyRequestStatus = (
  reqId: string,
  newStatus: RequestStatus,
  notes: string,
): Promise<boolean> => {
  return new Promise((resolve) => {
    requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
    const idx = requests.findIndex((r) => r.id === reqId);
    if (idx === -1) {
      resolve(false);
      return;
    }

    const req = requests[idx];
    const oldStatus = req.status;
    req.status = newStatus;

    const sessionUser = getSessionUser() || {
      name: "Sistema de Gestión",
      role: Role.ADMIN,
      dni: "00000000",
    };

    // Reset dismissed flag so the teacher sees the state change
    if (
      newStatus === RequestStatus.REJECTED ||
      newStatus === RequestStatus.APPROVED
    ) {
      (req as any).teacherDismissed = false;
    }

    // Track the override history
    if (!(req as any).modificationHistory) {
      (req as any).modificationHistory = [];
    }
    (req as any).modificationHistory.push({
      updatedAt: new Date().toISOString(),
      updatedBy: sessionUser.name,
      updatedByDni: sessionUser.dni || "****",
      oldStatus,
      newStatus,
      notes,
    });

    // Trigger approvals side-effects dynamically
    if (
      newStatus === RequestStatus.APPROVED &&
      oldStatus !== RequestStatus.APPROVED
    ) {
      if (req.type === RequestType.ADD_STUDENTS && req.targetClassroomId) {
        const targetIdx = requests.findIndex(
          (r) => r.id === req.targetClassroomId,
        );
        if (targetIdx !== -1) {
          students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
          const newStudents = req.students
            .map((s) => {
              const exists = students.some((st) => st.dni && st.dni === s.dni);
              return exists
                ? null
                : {
                    ...s,
                    id: `s-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
                  };
            })
            .filter(Boolean) as Student[];

          if (newStudents.length > 0) {
            requests[targetIdx].students = [
              ...requests[targetIdx].students,
              ...newStudents,
            ];
            students = [...students, ...newStudents];
            saveToStorage(STORAGE_KEYS.STUDENTS, students);
            supabaseService.saveStudentsBulk(newStudents);
          }
          saveToStorage(STORAGE_KEYS.REQUESTS, requests);
          supabaseService.saveRequest(requests[targetIdx]);
        }
      } else {
        students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
        const realStudents = req.students
          .map((s) => {
            const exists = students.some((st) => st.dni && st.dni === s.dni);
            return exists
              ? null
              : {
                  ...s,
                  id: `s-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
                };
          })
          .filter(Boolean) as Student[];

        if (realStudents.length > 0) {
          req.students = realStudents;
          students = [...students, ...realStudents];
          saveToStorage(STORAGE_KEYS.STUDENTS, students);
          supabaseService.saveStudentsBulk(realStudents);
        }
      }
    }

    saveToStorage(STORAGE_KEYS.REQUESTS, requests);
    supabaseService.saveRequest(req);
    resolve(true);
  });
};

export const getAllRequests = (): Promise<ClassroomRequest[]> => {
  requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
  return Promise.resolve([...requests]);
};

// Student & Classroom Management

export const getStudents = (): Promise<Student[]> =>
  Promise.resolve([...students]);

// --- ENTRY STUDENTS (Auxiliary Entry View) ---
export const getEntryStudents = (): Promise<EntryStudent[]> => {
  return Promise.resolve([...entryStudents]);
};

export const addEntryStudent = (
  student: Omit<EntryStudent, "id">,
): Promise<EntryStudent> => {
  return new Promise((resolve) => {
    const newStudent = { ...student, id: `es-${Date.now()}` };
    entryStudents.push(newStudent);
    saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
    supabaseService.saveEntryStudent(newStudent);
    resolve(newStudent);
  });
};

export const updateEntryStudent = (
  id: string,
  data: Partial<EntryStudent>,
): Promise<EntryStudent | null> => {
  return new Promise((resolve) => {
    const idx = entryStudents.findIndex((s) => s.id === id);
    if (idx !== -1) {
      entryStudents[idx] = { ...entryStudents[idx], ...data };
      saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
      supabaseService.saveEntryStudent(entryStudents[idx]);
      resolve(entryStudents[idx]);
    } else {
      resolve(null);
    }
  });
};

export const deleteEntryStudent = (id: string): Promise<boolean> => {
  return new Promise((resolve) => {
    const initialLength = entryStudents.length;
    entryStudents = entryStudents.filter((s) => s.id !== id);
    if (entryStudents.length !== initialLength) {
      saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
      supabaseService.deleteEntryStudent(id);
      resolve(true);
    } else {
      resolve(false);
    }
  });
};

export const importEntryStudents = (
  studentsData: Partial<EntryStudent>[],
): Promise<boolean> => {
  return new Promise((resolve) => {
    entryStudents = loadFromStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);

    const newStudents = studentsData.map((data) => ({
      id: `es-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: data.name || "Sin Nombre",
      parentPhone: data.parentPhone || "",
      grade: data.grade,
      section: data.section,
      level: data.level,
    }));

    entryStudents = [...entryStudents, ...newStudents];
    saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
    supabaseService.saveEntryStudentsBulk(newStudents);
    resolve(true);
  });
};
// ---------------------------------------------

export const getStudentById = (id: string): Student | undefined => {
  students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
  return students.find((s) => s.id === id);
};

export const addStudentDirectly = (
  studentData: Omit<Student, "id">,
): Promise<{ success: boolean; message?: string; student?: Student }> => {
  return new Promise((resolve) => {
    students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);

    if (studentData.dni) {
      const existingStudent = students.find((s) => s.dni === studentData.dni);
      users = loadFromStorage(STORAGE_KEYS.USERS, users);
      const existingUser = users.find((u) => u.dni === studentData.dni);

      if (existingStudent || existingUser) {
        resolve({
          success: false,
          message: "Este DNI ya está registrado en el sistema.",
        });
        return;
      }
    }

    const newStudent = {
      ...studentData,
      id: `s-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    };

    students.push(newStudent);
    saveToStorage(STORAGE_KEYS.STUDENTS, students);
    supabaseService.saveStudent(newStudent);
    resolve({ success: true, student: newStudent });
  });
};

export const updateStudentDirectly = (
  studentId: string,
  updates: Partial<Student>,
): Promise<{ success: boolean; message?: string }> => {
  return new Promise((resolve) => {
    students = loadFromStorage(STORAGE_KEYS.STUDENTS, students);
    const idx = students.findIndex((s) => s.id === studentId);

    if (idx !== -1) {
      // DNI Uniqueness check for student's own DNI
      if (updates.dni && updates.dni !== students[idx].dni) {
        users = loadFromStorage(STORAGE_KEYS.USERS, users);
        const existingUser = users.find((u) => u.dni === updates.dni);
        const existingStudent = students.find(
          (s) => s.dni === updates.dni && s.id !== studentId,
        );
        if (existingUser || existingStudent) {
          resolve({
            success: false,
            message: "Este DNI ya está registrado en el sistema.",
          });
          return;
        }
      }

      // DNI Uniqueness check for parent's DNI
      if (updates.parents && updates.parents.length > 0) {
        users = loadFromStorage(STORAGE_KEYS.USERS, users);
        for (const p of updates.parents) {
          if (!p.dni) continue;
          const cleanDni = p.dni.trim();
          const cleanName = p.name.trim();

          const existingUser = users.find((u) => u.dni === cleanDni);
          if (existingUser && existingUser.role !== Role.PARENT) {
            resolve({
              success: false,
              message: `El DNI ${cleanDni} ya está registrado en el sistema.`,
            });
            return;
          }

          const otherStudentWithSameParent = students.find(
            (s) =>
              s.id !== studentId &&
              (s.parent?.dni === cleanDni ||
                s.parents?.some((pa) => pa.dni === cleanDni)),
          );
          if (otherStudentWithSameParent) {
            const existingParentInfo =
              otherStudentWithSameParent.parent?.dni === cleanDni
                ? otherStudentWithSameParent.parent
                : otherStudentWithSameParent.parents?.find(
                    (pa) => pa.dni === cleanDni,
                  );
            if (
              existingParentInfo &&
              existingParentInfo.name.toUpperCase() !== cleanName.toUpperCase()
            ) {
              resolve({
                success: false,
                message: `El DNI ${cleanDni} ya está registrado con otro nombre (${existingParentInfo.name}).`,
              });
              return;
            }
          }
        }
      }

      // Update the student
      students[idx] = { ...students[idx], ...updates };
      // Sync legacy parent field if parents array is updated
      if (updates.parents && updates.parents.length > 0) {
        students[idx].parent = updates.parents[0];
      }
      saveToStorage(STORAGE_KEYS.STUDENTS, students);
      supabaseService.saveStudent(students[idx]);

      // Also update the student inside any classroom requests
      requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
      let requestsUpdated = false;
      requests.forEach((req) => {
        const sIdx = req.students.findIndex((s) => s.id === studentId);
        if (sIdx !== -1) {
          req.students[sIdx] = { ...req.students[sIdx], ...updates };
          requestsUpdated = true;
        }
      });
      if (requestsUpdated) {
        saveToStorage(STORAGE_KEYS.REQUESTS, requests);
      }

      resolve({ success: true });
    } else {
      resolve({ success: false, message: "Estudiante no encontrado." });
    }
  });
};

export const getUniqueCourses = (): Promise<string[]> => {
  const courses = new Set<string>();
  requests.forEach((r) => {
    if (r.course) courses.add(r.course);
  });
  return Promise.resolve(Array.from(courses));
};

export const getPendingRequests = (): Promise<ClassroomRequest[]> => {
  requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
  return Promise.resolve(
    requests.filter((r) => r.status === RequestStatus.PENDING),
  );
};

export const getTeacherRequests = (
  teacherId: string,
): Promise<ClassroomRequest[]> => {
  requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
  return Promise.resolve(requests.filter((r) => r.teacherId === teacherId));
};

export const getApprovedClassrooms = (): Promise<ClassroomRequest[]> => {
  requests = loadFromStorage(STORAGE_KEYS.REQUESTS, requests);
  return Promise.resolve(
    requests.filter(
      (r) =>
        r.status === RequestStatus.APPROVED &&
        (!r.type || r.type === RequestType.CREATE_CLASSROOM),
    ),
  );
};

export const createClassroomRequest = (
  teacherId: string,
  level: EducationLevel,
  grade: string,
  section: string,
  studentsList: Partial<Student>[],
  course?: string,
  initialStatus: RequestStatus = RequestStatus.PENDING,
): Promise<boolean> => {
  return new Promise((resolve) => {
    const newReq: ClassroomRequest = {
      id: `req-${Date.now()}`,
      teacherId,
      teacherName: users.find((u) => u.id === teacherId)?.name || "Unknown",
      level,
      grade,
      section,
      course,
      status: initialStatus,
      createdAt: new Date().toISOString(),
      type: RequestType.CREATE_CLASSROOM,
      students: studentsList.map(
        (s, i) =>
          ({
            id: `st-${Date.now()}-${i}`,
            name: s.name!,
            dni: s.dni,
            level,
            grade,
            section,
            parent: s.parent || (s.parents && s.parents[0]),
            parents: s.parents || (s.parent ? [s.parent] : []),
          }) as Student,
      ),
    };
    requests.push(newReq);
    saveToStorage(STORAGE_KEYS.REQUESTS, requests);
    supabaseService.saveRequest(newReq);
    resolve(true);
  });
};

export const createAddStudentRequest = (
  teacherId: string,
  classroom: ClassroomRequest,
  studentData: Partial<Student>,
): Promise<boolean> => {
  return new Promise((resolve) => {
    const newReq: ClassroomRequest = {
      id: `req-add-${Date.now()}`,
      teacherId,
      teacherName: users.find((u) => u.id === teacherId)?.name || "Unknown",
      level: classroom.level,
      grade: classroom.grade,
      section: classroom.section,
      course: classroom.course,
      status: RequestStatus.PENDING,
      createdAt: new Date().toISOString(),
      type: RequestType.ADD_STUDENTS,
      targetClassroomId: classroom.id,
      students: [
        {
          id: `st-${Date.now()}`,
          name: studentData.name!,
          dni: studentData.dni,
          level: classroom.level,
          grade: classroom.grade,
          section: classroom.section,
          parent:
            studentData.parent ||
            (studentData.parents && studentData.parents[0]),
          parents:
            studentData.parents ||
            (studentData.parent ? [studentData.parent] : []),
        } as Student,
      ],
    };
    requests.push(newReq);
    saveToStorage(STORAGE_KEYS.REQUESTS, requests);
    supabaseService.saveRequest(newReq);
    resolve(true);
  });
};

export const removeStudentFromClassroomAndLog = (
  classroomId: string,
  studentId: string,
  teacherUser: User,
  removeReason: string = "Retirado por docente",
): Promise<boolean> => {
  return new Promise(async (resolve) => {
    const classIdx = requests.findIndex((r) => r.id === classroomId);
    if (classIdx === -1) return resolve(false);

    const classroom = requests[classIdx];
    const studentToRemove = classroom.students.find((s) => s.id === studentId);

    if (!studentToRemove) return resolve(false);

    // Remove from classroom immediately (Admin can rectify later)
    classroom.students = classroom.students.filter((s) => s.id !== studentId);
    saveToStorage(STORAGE_KEYS.REQUESTS, requests);
    supabaseService.saveRequest(classroom);

    // Log this action to approval logs
    try {
      const logs = loadFromStorage<UserApprovalLog[]>(
        "fya_approval_logs_v1",
        [],
      );

      const logEntry: UserApprovalLog = {
        id: `log-rm-${classroomId}-stu-${studentToRemove.id}-${Date.now()}`, // embedded ids for rectification
        userId: studentToRemove.id,
        createdAt: new Date().toISOString(),
        userName: `Estudiante: ${studentToRemove.name}`,
        userRole: "ALUMNO",
        userDni: studentToRemove.dni || "****",
        responsableName: teacherUser.name,
        responsableRole: "DOCENTE",
        responsableDni: teacherUser.dni || "****",
        status: "Aceptado", // Default to accepted because removal is immediate
        isModification: true,
        notes: `ESTUDIANTE RETIRADO DEL AULA: ${classroom.grade} "${classroom.section}" - ${classroom.course || "GENERAL"}. Motivo: ${removeReason}`,
      };
      logs.push(logEntry);
      saveToStorage("fya_approval_logs_v1", logs);
      supabaseService
        .saveApprovalLog(logEntry)
        .catch((e) => console.error("Error saving log to Supabase:", e));
    } catch (err) {
      console.error("Error creating student removal log:", err);
    }

    resolve(true);
  });
};

export const getPendingRemovalStudentIds = (classroomId: string): string[] => {
  const logs = loadFromStorage<UserApprovalLog[]>("fya_approval_logs_v1", []);

  // Find all original removal requests for this classroom
  const originalRemovals = logs.filter(
    (l) => l.userRole === "ALUMNO" && l.id.startsWith(`log-rm-${classroomId}`),
  );

  const pendingIds: string[] = [];

  for (const rmLog of originalRemovals) {
    // Find latest rectification
    const rectLogs = logs.filter(
      (l) =>
        l.userId === rmLog.userId && l.id.startsWith(`log-rect-${rmLog.id}`),
    );

    // Fallback for older logs
    if (rectLogs.length === 0) {
      rectLogs.push(
        ...logs.filter(
          (l) =>
            l.userId === rmLog.userId &&
            l.id.startsWith("log-rect-") &&
            !l.id.includes("log-rm-"),
        ),
      );
    }

    const latestLog =
      rectLogs.length > 0 ? rectLogs[rectLogs.length - 1] : rmLog;

    if (latestLog.status === "Pendiente") {
      pendingIds.push(rmLog.userId);
    }
  }

  return pendingIds;
};

export const getTeacherRejectedRemovals = (
  teacherDni: string,
): UserApprovalLog[] => {
  const logs = loadFromStorage<UserApprovalLog[]>("fya_approval_logs_v1", []);

  // Find all original removal requests by this teacher
  const originalRemovals = logs.filter(
    (l) =>
      l.responsableDni === teacherDni &&
      l.userRole === "ALUMNO" &&
      l.id.startsWith("log-rm-"),
  );

  const activeAlerts: UserApprovalLog[] = [];

  for (const rmLog of originalRemovals) {
    // Find the latest rectification for this removal.
    // It's either the rmLog itself, or the latest rectLog that targets this specific rmLog's ID.
    const rectLogs = logs.filter(
      (l) =>
        l.userId === rmLog.userId && l.id.startsWith(`log-rect-${rmLog.id}`),
    );

    // As a fallback for older rectifications before the bug fix:
    if (rectLogs.length === 0) {
      const oldRectLogs = logs.filter(
        (l) =>
          l.userId === rmLog.userId &&
          l.id.startsWith("log-rect-") &&
          !l.id.includes("log-rm-"),
      );
      rectLogs.push(...oldRectLogs);
    }

    const latestLog =
      rectLogs.length > 0 ? rectLogs[rectLogs.length - 1] : rmLog;

    // If the latest log has [VISTO], the teacher dismissed the current state.
    if (latestLog.notes?.includes("[VISTO]")) {
      continue;
    }

    if (
      latestLog.status === "Rechazado" ||
      (latestLog.status === "Pendiente" &&
        latestLog.notes?.includes("||ADMIN_NAME:"))
    ) {
      // We return a combined log: we use the rmLog id so we can dismiss it,
      // but we use latestLog details so the modal shows correct admin notes and status.
      activeAlerts.push({
        ...rmLog,
        status: latestLog.status,
        notes: latestLog.notes,
      });
    }
  }

  return activeAlerts;
};

export const dismissRejectedRemoval = (logId: string) => {
  const logs = loadFromStorage<UserApprovalLog[]>("fya_approval_logs_v1", []);
  const log = logs.find((l) => l.id === logId); // this is the log-rm- id
  if (log) {
    const rectLogs = logs.filter(
      (l) => l.userId === log.userId && l.id.startsWith(`log-rect-${log.id}`),
    );

    // Fallback for old rectifications
    if (rectLogs.length === 0) {
      rectLogs.push(
        ...logs.filter(
          (l) =>
            l.userId === log.userId &&
            l.id.startsWith("log-rect-") &&
            !l.id.includes("log-rm-"),
        ),
      );
    }

    const latestLog = rectLogs.length > 0 ? rectLogs[rectLogs.length - 1] : log;

    if (!latestLog.notes?.includes("[VISTO]")) {
      latestLog.notes = (latestLog.notes || "") + " [VISTO]";
      saveToStorage("fya_approval_logs_v1", logs);
      supabaseService.saveApprovalLog(latestLog).catch(console.error);
    }
  }
};

export const updateRequestStatus = (
  reqId: string,
  status: RequestStatus,
): Promise<boolean> => {
  return new Promise((resolve) => {
    const idx = requests.findIndex((r) => r.id === reqId);
    if (idx !== -1) {
      requests[idx].status = status;

      if (status === RequestStatus.APPROVED) {
        // Ensure we don't recreate IDs for students that already have a valid DNI in the DB
        const mapToRealStudents = (reqStudents: Student[]) => {
          return reqStudents.map((s) => {
            const existing =
              s.dni && s.dni.trim() !== ""
                ? students.find((ext) => ext.dni === s.dni.trim())
                : undefined;
            // Avoid overwriting a true student id if it starts with s- already
            const hasRealId = s.id && s.id.startsWith("s-");
            const finalId = existing
              ? existing.id
              : hasRealId
                ? s.id
                : `s-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
            return { ...s, id: finalId };
          });
        };

        const updateGlobalStudents = (realStudents: Student[]) => {
          const newAddition = realStudents.filter(
            (rs) => !students.find((st) => st.id === rs.id),
          );
          if (newAddition.length > 0) {
            students = [...students, ...newAddition];
            saveToStorage(STORAGE_KEYS.STUDENTS, students);
            supabaseService.saveStudentsBulk(newAddition);
          }
        };

        if (
          requests[idx].type === RequestType.ADD_STUDENTS &&
          requests[idx].targetClassroomId
        ) {
          const targetIdx = requests.findIndex(
            (r) => r.id === requests[idx].targetClassroomId,
          );
          if (targetIdx !== -1) {
            const realStudents = mapToRealStudents(requests[idx].students);

            // Avoid duplicates in the classroom list
            const currentTargetIds = new Set(
              requests[targetIdx].students.map((s) => s.id),
            );
            const uniqueNewStudents = realStudents.filter(
              (s) => !currentTargetIds.has(s.id),
            );

            requests[targetIdx].students = [
              ...requests[targetIdx].students,
              ...uniqueNewStudents,
            ];
            updateGlobalStudents(realStudents);

            saveToStorage(STORAGE_KEYS.REQUESTS, requests);
            supabaseService.saveRequest(requests[targetIdx]);
          }
        } else {
          const realStudents = mapToRealStudents(requests[idx].students);
          requests[idx].students = realStudents;
          updateGlobalStudents(realStudents);
        }
      }
      saveToStorage(STORAGE_KEYS.REQUESTS, requests);
      supabaseService.saveRequest(requests[idx]);
      resolve(true);
    } else {
      resolve(false);
    }
  });
};

// Attendance Logic

export const getLockedAttendanceMap = (
  studentIds: string[],
): Promise<
  Record<
    string,
    Record<
      string,
      {
        locked: boolean;
        by: string;
        role?: string;
        roleLabel?: string;
        status: string;
        observation?: string;
      }
    >
  >
> => {
  return new Promise((resolve) => {
    const result: Record<
      string,
      Record<
        string,
        {
          locked: boolean;
          by: string;
          role?: string;
          roleLabel?: string;
          status: string;
          observation?: string;
        }
      >
    > = {};
    const studentRecords = records.filter((r) =>
      studentIds.includes(r.studentId),
    );
    studentRecords.forEach((r) => {
      if (!result[r.studentId]) result[r.studentId] = {};

      // Determinar si el registro está bloqueado para el docente.
      // Si fue marcado por un Docente (TEACHER), solo se bloquea a las 3:00 AM del día siguiente (hora de Perú, UTC-5)
      // de haber realizado la última modificación/registro (r.updatedAt).
      // De lo contrario (por ejemplo, si fue marcado por Auxiliar o Admin), se bloquea de inmediato.
      let isLocked = true;
      const marker = users.find((u) => u.id === r.markedBy);
      const isTeacherMarked =
        r.markedByDetails?.role === "TEACHER" ||
        (marker && marker.role === "TEACHER");

      if (isTeacherMarked) {
        let updateTimeMs: number;
        if (r.updatedAt) {
          updateTimeMs = new Date(r.updatedAt).getTime();
        } else {
          // Fallback: considerar la fecha del registro (r.date) a mediodía local de Perú
          const [y, m, d] = r.date.split("-").map(Number);
          updateTimeMs = Date.UTC(y, m - 1, d, 17, 0, 0, 0); // 17:00 UTC es 12:00 PM del mediodía en Perú
        }

        // Calcular la fecha local de la modificación en Perú (UTC-5) restándole 5 horas del epoch
        const dPeru = new Date(updateTimeMs - 5 * 3600 * 1000);
        const yPeru = dPeru.getUTCFullYear();
        const mPeru = dPeru.getUTCMonth();
        const datePeru = dPeru.getUTCDate();

        // El límite es a las 3:00 AM del día siguiente (en Perú UTC-5 es exactamente cutoff + 5 horas en UTC)
        const cutoffMs =
          Date.UTC(yPeru, mPeru, datePeru + 1, 3, 0, 0, 0) + 5 * 3600 * 1000;

        if (Date.now() < cutoffMs) {
          isLocked = false;
        }
      }

      result[r.studentId][r.date] = {
        locked: isLocked,
        by: r.markedByDetails?.name || "Auxiliar",
        role: r.markedByDetails?.role,
        roleLabel: r.markedByDetails?.roleLabel,
        status: r.status,
        observation: r.observation,
      };
    });
    resolve(result);
  });
};

export const submitAttendance = (
  date: string,
  studentId: string,
  status: AttendanceStatus,
  markedBy: string,
  observation?: string,
  type?: AttendanceType,
): Promise<AttendanceRecord> => {
  return new Promise((resolve) => {
    records = loadFromStorage(STORAGE_KEYS.RECORDS, records);
    const marker = users.find((u) => u.id === markedBy);

    // If type is provided, we might want to allow both ENTRY and CLASSROOM records for the same day.
    // For now, let's assume we replace the record if it has the same date, studentId, and type.
    // Or if type is not used previously, we just replace the existing one.
    const existingIdx = records.findIndex(
      (r) =>
        r.date === date &&
        r.studentId === studentId &&
        (type ? r.type === type : true),
    );
    if (existingIdx !== -1) {
      records.splice(existingIdx, 1);
    }

    const newRecord: AttendanceRecord = {
      id: `rec-${date}-${studentId}${type ? "-" + type : ""}`,
      date,
      studentId,
      status,
      markedBy,
      timestamp: new Date().toLocaleTimeString(),
      observation,
      type,
      markedByDetails: marker
        ? { name: marker.name, dni: marker.dni || "", role: marker.role }
        : undefined,
      updatedAt: new Date().toISOString(),
    };

    records.push(newRecord);
    saveToStorage(STORAGE_KEYS.RECORDS, records);

    // Antes de guardar asistencia en Supabase, nos aseguramos que el estudiante esté allí
    const student = students.find((s) => s.id === studentId);
    if (student) {
      supabaseService.saveStudent(student).then(() => {
        supabaseService.saveAttendance(newRecord);
      });
    } else {
      supabaseService.saveAttendance(newRecord);
    }

    resolve(newRecord);
  });
};

export const deleteAttendance = (
  date: string,
  studentId: string,
  type?: AttendanceType,
): Promise<boolean> => {
  return new Promise((resolve) => {
    records = loadFromStorage(STORAGE_KEYS.RECORDS, records);
    const existingIdx = records.findIndex(
      (r) =>
        r.date === date &&
        r.studentId === studentId &&
        (type ? r.type === type : true),
    );
    if (existingIdx !== -1) {
      const recordToDelete = records[existingIdx];
      records.splice(existingIdx, 1);
      saveToStorage(STORAGE_KEYS.RECORDS, records);
      supabaseService.deleteAttendance(recordToDelete.id);
      resolve(true);
    } else {
      resolve(false);
    }
  });
};

export const getDailyAttendance = (
  date: string,
  type?: AttendanceType,
): Promise<AttendanceRecord[]> => {
  return Promise.resolve(
    records.filter((r) => r.date === date && (type ? r.type === type : true)),
  );
};

export const getAttendanceByRange = (
  dates: string[],
  type?: AttendanceType,
): Promise<AttendanceRecord[]> => {
  return Promise.resolve(
    records.filter((r) => dates.includes(r.date) && (!type || r.type === type)),
  );
};

export const getStudentRecords = (
  studentId: string,
): Promise<AttendanceRecord[]> => {
  return Promise.resolve(records.filter((r) => r.studentId === studentId));
};

export const getStudentAttendanceSummary = (
  studentId: string,
  type?: AttendanceType,
  month?: number,
  year?: number
): Promise<any> => {
  return new Promise((resolve) => {
    const studentRecords = records.filter(
      (r) => {
          if (r.studentId !== studentId) return false;
          if (type && r.type !== type) return false;
          if (month !== undefined && year !== undefined && r.date) {
              const rDate = new Date(r.date + 'T12:00:00');
              if (rDate.getMonth() !== month || rDate.getFullYear() !== year) return false;
          }
          return true;
      }
    );
    let present = 0,
      late = 0,
      absent = 0;
    studentRecords.forEach((r) => {
      if (r.status === AttendanceStatus.PRESENT) present++;
      else if (
        r.status === AttendanceStatus.LATE ||
        r.status === AttendanceStatus.JUSTIFIED_LATE
      )
        late++;
      else if (
        r.status === AttendanceStatus.ABSENT ||
        r.status === AttendanceStatus.JUSTIFIED_ABSENCE
      )
        absent++;
    });
    const total = present + late + absent;
    const pct =
      total === 0 ? 0 : Math.round(((present + late * 0.5) / total) * 100);
    resolve({ present, late, absent, pct });
  });
};

export const getAttendanceStats = (period: 'daily' | 'weekly' | 'monthly' | 'yearly' = 'weekly'): Promise<DailyStats[]> => {
  const statsMap: Record<string, DailyStats> = {};
  const sortedRecords = [...records].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  sortedRecords.forEach((r) => {
    let key = r.date;
    const dateObj = new Date(r.date + 'T12:00:00');
    if (period === 'monthly') {
      const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
      key = `${monthNames[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
    } else if (period === 'yearly') {
      key = `${dateObj.getFullYear()}`;
    } else if (period === 'weekly') {
      // Find start of the week (Monday)
      const startOfWeek = new Date(dateObj);
      const day = startOfWeek.getDay() || 7;
      startOfWeek.setDate(startOfWeek.getDate() - day + 1);
      
      // Find end of the week (Friday)
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 4);
      
      const formatNum = (num: number) => num.toString().padStart(2, '0');
      
      key = `Semana ${formatNum(startOfWeek.getDate())}/${formatNum(startOfWeek.getMonth() + 1)} al ${formatNum(endOfWeek.getDate())}/${formatNum(endOfWeek.getMonth() + 1)}`;
    }

    if (!statsMap[key]) {
      statsMap[key] = { name: key, present: 0, absent: 0, late: 0, rawDate: dateObj.getTime() };
    }
    if (r.status === AttendanceStatus.PRESENT) statsMap[key].present++;
    else if (
      r.status === AttendanceStatus.ABSENT ||
      r.status === AttendanceStatus.JUSTIFIED_ABSENCE
    )
      statsMap[key].absent++;
    else if (
      r.status === AttendanceStatus.LATE ||
      r.status === AttendanceStatus.JUSTIFIED_LATE
    )
      statsMap[key].late++;
  });

  let values = Object.values(statsMap);
  values.sort((a, b) => (a as any).rawDate - (b as any).rawDate);

  if (period === 'daily') values = values.slice(-14);
  else if (period === 'weekly') values = values.slice(-12);
  else if (period === 'monthly') values = values.slice(-12);
  else if (period === 'yearly') values = values.slice(-5);
  else values = values.slice(-7);

  return Promise.resolve(values);
};

export const getClassroomRanking = (month?: number, year?: number): Promise<ClassroomStat[]> => {
  const map: Record<
    string,
    {
      total: number;
      present: number;
      grade: string;
      section: string;
      level: EducationLevel;
    }
  > = {};
  const studentMap = new Map(students.map((s) => [s.id, s]));

  records.forEach((r) => {
    if (month !== undefined && year !== undefined && r.date) {
        const rDate = new Date(r.date + 'T12:00:00');
        if (rDate.getMonth() !== month || rDate.getFullYear() !== year) return;
    }

    const student = studentMap.get(r.studentId);
    if (student) {
      const key = `${student.level}-${student.grade}-${student.section}`;
      if (!map[key])
        map[key] = {
          total: 0,
          present: 0,
          grade: student.grade,
          section: student.section,
          level: student.level,
        };

      map[key].total++;
      if (
        r.status === AttendanceStatus.PRESENT ||
        r.status === AttendanceStatus.LATE ||
        r.status === AttendanceStatus.JUSTIFIED_LATE
      ) {
        map[key].present++;
      }
    }
  });

  const stats: ClassroomStat[] = Object.keys(map).map((k) => {
    const item = map[k];
    return {
      id: k,
      grade: item.grade,
      section: item.section,
      level: item.level,
      efficiency: item.total === 0 ? 0 : (item.present / item.total) * 100,
      totalRecords: item.total,
    };
  });

  return Promise.resolve(stats);
};

// Settings

export const getSystemSettings = (): Promise<SystemSettings> =>
  Promise.resolve({ ...settings });

export const toggleRegistrationLock = (allow: boolean): Promise<boolean> => {
  settings.allowRegistration = allow;
  saveToStorage(STORAGE_KEYS.SETTINGS, settings);
  supabaseService.saveSettings(settings);
  return Promise.resolve(true);
};

export const updateRegistrationCode = (newCode: string): Promise<boolean> => {
  settings.registrationCode = newCode;
  saveToStorage(STORAGE_KEYS.SETTINGS, settings);
  supabaseService.saveSettings(settings);
  return Promise.resolve(true);
};

export const toggleDirectorRegistrationLock = (
  allow: boolean,
): Promise<boolean> => {
  settings.allowDirectorRegistration = allow;
  saveToStorage(STORAGE_KEYS.SETTINGS, settings);
  supabaseService.saveSettings(settings);
  return Promise.resolve(true);
};

export const updateDirectorRegistrationCode = (
  newCode: string,
): Promise<boolean> => {
  settings.directorRegistrationCode = newCode;
  saveToStorage(STORAGE_KEYS.SETTINGS, settings);
  supabaseService.saveSettings(settings);
  return Promise.resolve(true);
};

export const factoryReset = async (
  onProgress?: (step: string, progress: number) => void,
  checkCancel?: () => boolean,
): Promise<void> => {
  try {
    console.log("🛡️ Iniciando Factory Reset Seguro...");
    if (onProgress) onProgress("Preparando respaldo...", 5);
    if (checkCancel?.()) {
      console.log("🛑 Cancelado");
      return;
    }

    setBulkOperation(true); // START BULK SYNC - Supress real-time re-fetches during mass deletions

    // Clear locally cached teacher sheets
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith("attendance_sheet_") || key.startsWith("lock_")) {
        localStorage.removeItem(key);
      }
    });
    // 1. Crear Respaldo (Backup) con la data actual para Supabase
    const backupData = {
      users: [...users],
      students: [...students],
      records: [...records],
      requests: [...requests],
      entryStudents: [...entryStudents],
      settings: settings ? { ...settings } : null,
      resetDate: new Date().toISOString(),
    };

    // Intentar guardar en Supabase (si falla, informamos pero seguimos, ya se descargó el local)
    try {
      if (onProgress) onProgress("Subiendo respaldo a la nube...", 20);
      if (checkCancel?.()) {
        console.log("🛑 Cancelado antes de subir respaldo.");
        return;
      }

      // Subimos el backup...
      // OJO: Si demora mucho, clearTable se encargaba de seguir, pero queremos poder cancelar aquí
      const backupId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(2) + Date.now().toString(36);

      const backupPromise = supabaseService.saveBackup(backupData, backupId);

      // Un chequeo periódico por si el usuario cancela durante la subida
      let cancelledDuringUpload = false;
      const checkerInterval = setInterval(() => {
        if (checkCancel?.()) {
          cancelledDuringUpload = true;
          clearInterval(checkerInterval);
        }
      }, 500);

      const backupSuccess = await backupPromise;
      clearInterval(checkerInterval);

      if (cancelledDuringUpload || checkCancel?.()) {
        console.log(
          "🛑 Cancelado durante o justo después de la subida del respaldo. Eliminando rastro...",
        );
        if (backupSuccess) {
          await supabaseService.deleteBackup(backupId);
          console.log(
            "🗑️ Respaldo eliminado exitosamente de la base de datos.",
          );
        }
        return;
      }

      if (!backupSuccess) {
        console.warn(
          "⚠️ No se pudo subir el respaldo a Supabase, pero el reset continuará.",
        );
      }
    } catch (backupErr) {
      console.error("❌ Fallo crítico al intentar subir respaldo:", backupErr);
    }

    if (checkCancel?.()) {
      console.log("🛑 Cancelado");
      return;
    }

    // 2. Filtrar Admins (Local) para preservarlos
    if (onProgress) onProgress("Preservando administradores...", 40);
    console.log("👥 Preservando administradores...");
    const adminUsers = users.filter((u) => u.role === Role.ADMIN);

    // 3. Limpiar Supabase (Remoto)
    if (onProgress) onProgress("Limpiando registros de asistencia...", 50);
    if (checkCancel?.()) return;
    console.log("🔌 Limpiando base de datos remota...");
    await supabaseService.clearTable("attendance_records");

    if (onProgress) onProgress("Limpiando solicitudes...", 60);
    if (checkCancel?.()) return;
    await supabaseService.clearTable("classroom_requests");

    if (onProgress) onProgress("Limpiando registros de entrada...", 70);
    if (checkCancel?.()) return;
    await supabaseService.clearTable("entry_students");

    if (onProgress) onProgress("Limpiando estudiantes...", 80);
    if (checkCancel?.()) return;
    await supabaseService.clearTable("students");

    // Importante: Borrar usuarios excepto Admins
    if (onProgress) onProgress("Limpiando usuarios no administradores...", 90);
    if (checkCancel?.()) return;
    await supabaseService.clearTable("users", true);

    // 4. Actualizar Estado Local
    if (onProgress) onProgress("Finalizando limpieza local...", 95);
    if (checkCancel?.()) return;
    console.log("💽 Limpiando estado local...");
    users = [...adminUsers];
    students = [];
    records = [];
    requests = [];
    entryStudents = [];

    // Reseteamos bloqueos de registro por seguridad
    if (settings) {
      settings.allowRegistration = false;
      settings.allowDirectorRegistration = false;
      await supabaseService.saveSettings(settings);
    }

    // Guardar cambios en el almacenamiento local
    saveToStorage(STORAGE_KEYS.USERS, users);
    saveToStorage(STORAGE_KEYS.STUDENTS, students);
    saveToStorage(STORAGE_KEYS.RECORDS, records);
    saveToStorage(STORAGE_KEYS.REQUESTS, requests);
    saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
    saveToStorage(STORAGE_KEYS.SETTINGS, settings);

    // Notificar a la UI
    setBulkOperation(false);
    window.dispatchEvent(new CustomEvent("fya_data_changed"));

    if (onProgress) onProgress("Completado", 100);
    console.log("✨ Factory Reset completado con éxito. Admins preservados.");
  } catch (e) {
    console.error("❌ Error crítico durante el Factory Reset:", e);
    setBulkOperation(false);
    throw e;
  }
};

export const generateTestEnvironment = async (
  checkCancel?: () => boolean,
): Promise<void> => {
  return Promise.resolve();
};

const _unused_generateTestEnvironment = async (
  checkCancel?: () => boolean,
): Promise<void> => {
  if (checkCancel?.()) return Promise.resolve();

  return new Promise(async (resolve) => {
    setBulkOperation(true); // START BULK SYNC

    // Clear locally cached teacher sheets
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith("attendance_sheet_") || key.startsWith("lock_")) {
        localStorage.removeItem(key);
      }
    });
    // Only generate for PRIMARY level, 16 classrooms total
    // 1A, 1B, 1C, 2A, 2B, 2C, 3A, 3B, 4A, 4B, 4C, 5A, 5B, 5C, 6A, 6B (sum: 3+3+2+3+3+2 = 16)
    const classConfig = [
      { grade: "1", sections: ["A", "B", "C"] },
      { grade: "2", sections: ["A", "B", "C"] },
      { grade: "3", sections: ["A", "B"] },
      { grade: "4", sections: ["A", "B", "C"] },
      { grade: "5", sections: ["A", "B", "C"] },
      { grade: "6", sections: ["A", "B"] },
    ];

    // Ensure we wipe old data except admins/directors?
    // Clear tables in Supabase for a clean slate
    console.log("🧹 Limpiando tablas en Supabase...");
    await supabaseService.clearTable("attendance_records");
    await supabaseService.clearTable("classroom_requests");
    await supabaseService.clearTable("students");
    // keep admins and directors when clearing users
    await supabaseService.clearTable("users", true);
    users = users.filter(
      (u) => u.role === Role.ADMIN || u.role === Role.DIRECTOR,
    );
    students = [];
    requests = []; // Clear classrooms
    records = [];

    let studentIdCounter = 1;

    // Generate dates for the entire current month
    const today = new Date();
    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
    ).getDate();
    const pastDates = Array.from({ length: daysInMonth }, (_, i) => {
      return new Date(today.getFullYear(), today.getMonth(), i + 1);
    });

    const statuses = [
      AttendanceStatus.PRESENT,
      AttendanceStatus.PRESENT,
      AttendanceStatus.PRESENT,
      AttendanceStatus.PRESENT, // 80% Present
      AttendanceStatus.ABSENT,
      AttendanceStatus.LATE,
      AttendanceStatus.JUSTIFIED_ABSENCE,
    ];

    classConfig.forEach((config) => {
      config.sections.forEach((sec) => {
        // 1. Create a Teacher for this classroom
        const teacherName = `Profesor ${config.grade}${sec}`;
        const tDni = `770${config.grade}${sec}000`;
        const teacherUser: User = {
          id: `u-t-${config.grade}${sec}-${Date.now()}`,
          name: teacherName,
          firstName: `Profesor`,
          lastName: `${config.grade}${sec}`,
          role: Role.TEACHER,
          gender: "MALE",
          password: bcrypt.hashSync("123456", 10),
          isActive: true,
          isPending: false,
          avatar: `https://ui-avatars.com/api/?name=Profesor+${config.grade}${sec}&background=random`,
          dni: tDni,
        };
        users.push(teacherUser);

        // 2. Create Classroom Request (approved)
        const classroom: ClassroomRequest = {
          id: `req-${config.grade}${sec}-${Date.now()}`,
          teacherId: teacherUser.id,
          teacherName: teacherUser.name,
          level: EducationLevel.PRIMARY,
          grade: config.grade,
          section: sec,
          students: [],
          status: RequestStatus.APPROVED,
          type: RequestType.CREATE_CLASSROOM,
          createdAt: new Date().toISOString(),
        };

        // 3. Create 30 students for this classroom
        const classroomStudents: Student[] = [];
        for (let i = 1; i <= 30; i++) {
          const padding = String(i).padStart(2, "0");
          const studentId = `s-${config.grade}${sec}-${padding}-${Date.now()}`;
          const parent1Dni = `400${config.grade}${sec}${padding}`
            .slice(0, 8)
            .padEnd(8, "1");
          const parent2Dni = `401${config.grade}${sec}${padding}`
            .slice(0, 8)
            .padEnd(8, "2");

          const parent1Name = `Padre 1 de Estudiante ${padding}`;
          const parent2Name = `Padre 2 de Estudiante ${padding}`;

          const parent1User: User = {
            id: `p1-${config.grade}${sec}-${padding}-${Date.now()}`,
            name: parent1Name,
            firstName: "Padre 1",
            lastName: `de Estudiante ${padding}`,
            role: Role.PARENT,
            gender: "MALE",
            password: bcrypt.hashSync(parent1Dni, 10), // Use DNI as password
            isActive: true,
            isPending: false,
            avatar: `https://ui-avatars.com/api/?name=Padre+1&background=random`,
            dni: parent1Dni,
            childrenIds: [studentId],
            phone: `999${config.grade}${sec}${padding}`
              .slice(0, 9)
              .padEnd(9, "0"),
          };

          const parent2User: User = {
            id: `p2-${config.grade}${sec}-${padding}-${Date.now()}`,
            name: parent2Name,
            firstName: "Padre 2",
            lastName: `de Estudiante ${padding}`,
            role: Role.PARENT,
            gender: "FEMALE",
            password: bcrypt.hashSync(parent2Dni, 10), // Use DNI as password
            isActive: true,
            isPending: false,
            avatar: `https://ui-avatars.com/api/?name=Padre+2&background=random`,
            dni: parent2Dni,
            childrenIds: [studentId],
            phone: `998${config.grade}${sec}${padding}`
              .slice(0, 9)
              .padEnd(9, "0"),
          };

          users.push(parent1User, parent2User);

          const parents = [
            { name: parent1Name, dni: parent1Dni, phone: parent1User.phone! },
            { name: parent2Name, dni: parent2Dni, phone: parent2User.phone! },
          ];

          const newStud: Student = {
            id: studentId,
            name: `Estudiante ${padding} Aula ${config.grade}${sec}`,
            level: EducationLevel.PRIMARY,
            grade: config.grade,
            section: sec,
            dni: `600${config.grade}${sec}${padding}`.slice(0, 8),
            parent: parents[0],
            parents: parents,
          };
          classroomStudents.push(newStud);
          students.push(newStud);

          // 4. Generate 30 attendance records for this student
          pastDates.forEach((dateObj) => {
            // Skip weekends for more realistic data
            if (dateObj.getDay() === 0 || dateObj.getDay() === 6) return;

            const year = dateObj.getFullYear();
            const month = String(dateObj.getMonth() + 1).padStart(2, "0");
            const day = String(dateObj.getDate()).padStart(2, "0");
            const localDateStr = `${year}-${month}-${day}`;

            const status =
              statuses[Math.floor(Math.random() * statuses.length)];
            records.push({
              id: `rec-${newStud.id}-${dateObj.getTime()}`,
              studentId: newStud.id,
              date: localDateStr,
              timestamp: dateObj.toISOString(),
              status: status,
              type: AttendanceType.CLASSROOM,
              markedBy: teacherUser.id,
              markedByDetails: {
                name: teacherUser.name,
                dni: teacherUser.dni || "77889955",
                role: teacherUser.role,
              },
            });
          });
        }

        classroom.students = classroomStudents;
        requests.push(classroom);
      });
    });

    // Save to storage
    saveToStorage(STORAGE_KEYS.USERS, users);
    saveToStorage(STORAGE_KEYS.STUDENTS, students);
    saveToStorage(STORAGE_KEYS.REQUESTS, requests);
    saveToStorage(STORAGE_KEYS.RECORDS, records);

    // Save to Supabase using bulk inserts for speed
    const testUsers = users.filter(
      (u) =>
        u.id.startsWith("u-t-") ||
        u.id.startsWith("p1-") ||
        u.id.startsWith("p2-"),
    );
    await supabaseService.saveUsersBulk(testUsers);

    await supabaseService.saveStudentsBulk(students);
    await supabaseService.saveRequestsBulk(requests);

    console.log("⏳ Sincronizando registros de asistencia...");
    await supabaseService.saveAttendanceBulk(records);

    console.log("✅ Datos de prueba sincronizados masivamente con Supabase");

    setBulkOperation(false);
    window.dispatchEvent(new CustomEvent("fya_data_changed"));

    resolve();
  });
};

export const generateMockData = async (
  checkCancel?: () => boolean,
): Promise<void> => {
  return new Promise(async (resolve) => {
    setBulkOperation(true); // START BULK SYNC
    console.log("Creando datos masivos...");

    // Limpiar datos masivos previos de memoria (si los hubiera)
    const clearMock = (arr: any[]) =>
      arr.filter((item) => !item.id?.includes("-masivo-"));
    users = clearMock(users);
    students = clearMock(students);
    requests = clearMock(requests);
    records = clearMock(records);
    entryStudents = clearMock(entryStudents);

    const newUsers: User[] = [];

    // 1 Auxiliary
    const auxiliar: User = {
      id: `aux-masivo-1`,
      name: "Auxiliar Masivo",
      firstName: "Auxiliar",
      lastName: "Masivo",
      role: Role.AUXILIARY,
      gender: "FEMALE",
      dni: "88800000",
      password: bcrypt.hashSync("123456", 10),
      isActive: true,
      isPending: false,
      avatar: `https://ui-avatars.com/api/?name=Auxiliar+Masivo`,
      assignedLevel: EducationLevel.PRIMARY,
    };
    newUsers.push(auxiliar);

    // Let's use 30 students per classroom.
    const counts = [30, 30, 30, 30];
    // Classrooms: 1A, 2A, 3A, 4A
    const classes = ["1", "2", "3", "4"];

    // Dates for the current month
    const currentDate = new Date();
    const targetYear = currentDate.getFullYear();
    const targetMonth = currentDate.getMonth(); 
    const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();

    const mayDates: Date[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(targetYear, targetMonth, d);
      // only week days
      if (dateObj.getDay() !== 0 && dateObj.getDay() !== 6) {
        mayDates.push(dateObj);
      }
    }

    const newStudents: Student[] = [];
    const newEntryStudents: EntryStudent[] = [];
    const newRequests: ClassroomRequest[] = [];
    const newRecords: AttendanceRecord[] = [];

    for (let i = 0; i < 4; i++) {
      const grade = classes[i];
      const section = "A";
      const cCount = counts[i];

      // Teacher
      const tDni = `7770000${i}`;
      const teacher: User = {
        id: `t-masivo-${i}`,
        name: `Docente ${grade}${section} Masivo`,
        firstName: `Docente`,
        lastName: `${grade}${section}`,
        role: Role.TEACHER,
        gender: "MALE",
        dni: tDni,
        password: bcrypt.hashSync("123456", 10),
        isActive: true,
        isPending: false,
        avatar: `https://ui-avatars.com/api/?name=Docente+Masivo`,
      };
      newUsers.push(teacher);

      // Classroom
      const classroom: ClassroomRequest = {
        id: `req-masivo-${grade}${section}`,
        teacherId: teacher.id,
        teacherName: teacher.name,
        level: EducationLevel.PRIMARY,
        grade: grade,
        section: section,
        students: [],
        status: RequestStatus.APPROVED,
        type: RequestType.CREATE_CLASSROOM,
        createdAt: new Date().toISOString(),
      };

      // Generate Students
      for (let j = 0; j < cCount; j++) {
        const pad = String(j + 1).padStart(3, "0");
        const sDni = `99${i}${pad}`.padEnd(8, "0");
        const studentId = `s-masivo-${grade}${section}-${pad}`;

        // Generate Parents (2 or 3)
        const numParents = Math.random() > 0.5 ? 3 : 2;
        const studentParents = [];

        for (let p = 1; p <= numParents; p++) {
          const pDni = `44${i}${j}${p}`.padEnd(8, "0");
          const parentName = `APODERADO ${p} DE ALUMNO ${pad}`;

          const parentUser: User = {
            id: `p-masivo-${i}-${pad}-${p}`,
            name: parentName,
            firstName: `APODERADO ${p}`,
            lastName: `MASIVO`,
            role: Role.PARENT,
            gender: p === 1 ? "MALE" : "FEMALE",
            dni: pDni,
            password: bcrypt.hashSync(pDni, 10),
            isActive: true,
            isPending: false,
            avatar: `https://ui-avatars.com/api/?name=Apoderado+${p}`,
            childrenIds: [studentId],
          };
          newUsers.push(parentUser);

          studentParents.push({
            name: parentName,
            dni: pDni,
            phone: `999${i}${j}${p}`.slice(0, 9).padEnd(9, "0"),
            hasAccount: true,
          });
        }

        const student: Student = {
          id: studentId,
          name: `ALUMNO ${pad} MASIVO, APELLIDO`,
          level: EducationLevel.PRIMARY,
          grade: grade,
          section: section,
          dni: sDni,
          parent: studentParents[0],
          parents: studentParents,
        };
        newStudents.push(student);
        classroom.students.push(student);

        // Entry Student
        newEntryStudents.push({
          id: `es-masivo-${student.id}`,
          name: student.name,
          parentPhone: studentParents[0].phone || "",
          grade: grade,
          section: section,
          level: EducationLevel.PRIMARY,
        });

        // Attendance for May/June
        const statOptions = [];
        if (i === 0) statOptions.push(AttendanceStatus.PRESENT);
        if (i === 1)
          statOptions.push(
            AttendanceStatus.PRESENT,
            AttendanceStatus.PRESENT,
            AttendanceStatus.LATE,
          );
        if (i === 2)
          statOptions.push(
            AttendanceStatus.PRESENT,
            AttendanceStatus.PRESENT,
            AttendanceStatus.LATE,
            AttendanceStatus.ABSENT,
          );
        if (i === 3)
          statOptions.push(
            AttendanceStatus.PRESENT,
            AttendanceStatus.PRESENT,
            AttendanceStatus.LATE,
            AttendanceStatus.ABSENT,
            AttendanceStatus.JUSTIFIED_ABSENCE,
          );

        for (const dObj of mayDates) {
          const year = dObj.getFullYear();
          const month = String(dObj.getMonth() + 1).padStart(2, "0");
          const day = String(dObj.getDate()).padStart(2, "0");
          const localDateStr = `${year}-${month}-${day}`;

          // Classroom Attendance
          const status =
            statOptions[Math.floor(Math.random() * statOptions.length)];
          newRecords.push({
            id: `rec-cls-${student.id}-${localDateStr}`,
            studentId: student.id,
            date: localDateStr,
            timestamp: dObj.toISOString(),
            status: status,
            type: AttendanceType.CLASSROOM,
            markedBy: teacher.id,
            markedByDetails: {
              name: teacher.name,
              dni: teacher.dni,
              role: teacher.role as Role,
            },
          });

          // Entry Attendance (from Auxiliar)
          let entryStatus = AttendanceStatus.PRESENT;
          if (
            status === AttendanceStatus.ABSENT ||
            status === AttendanceStatus.JUSTIFIED_ABSENCE
          ) {
            entryStatus = AttendanceStatus.ABSENT;
          } else if (status === AttendanceStatus.LATE) {
            entryStatus =
              Math.random() > 0.5
                ? AttendanceStatus.LATE
                : AttendanceStatus.PRESENT;
          }

          newRecords.push({
            id: `rec-ent-${student.id}-${localDateStr}`,
            studentId: student.id,
            date: localDateStr,
            timestamp: dObj.toISOString(),
            status: entryStatus,
            type: AttendanceType.ENTRY,
            markedBy: auxiliar.id,
            markedByDetails: {
              name: auxiliar.name,
              dni: auxiliar.dni,
              role: auxiliar.role as Role,
            },
          });
        }
      }

      newRequests.push(classroom);
    }

    // Push and save
    users.push(...newUsers);
    students.push(...newStudents);
    requests.push(...newRequests);
    records.push(...newRecords);
    entryStudents.push(...newEntryStudents);

    try {
      saveToStorage(STORAGE_KEYS.USERS, users);
      saveToStorage(STORAGE_KEYS.STUDENTS, students);
      saveToStorage(STORAGE_KEYS.REQUESTS, requests);
      saveToStorage(STORAGE_KEYS.RECORDS, records);
      saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
    } catch (e) {
      console.warn("LocalStorage quote exceeded, proceeding with Supabase");
    }

    await supabaseService.saveUsersBulk(newUsers);
    await supabaseService.saveStudentsBulk(newStudents);
    await supabaseService.saveRequestsBulk(newRequests);
    await supabaseService.saveEntryStudentsBulk(newEntryStudents);

    const chunkSize = 2000;
    for (let k = 0; k < newRecords.length; k += chunkSize) {
      await supabaseService.saveAttendanceBulk(
        newRecords.slice(k, k + chunkSize),
      );
    }

    setBulkOperation(false);
    window.dispatchEvent(new CustomEvent("fya_data_changed"));
    resolve();
  });
};

const _unused_generateMockData = async (
  checkCancel?: () => boolean,
): Promise<void> => {
  if (checkCancel?.()) return Promise.resolve();
  return new Promise((resolve) => {
    users = [...INITIAL_USERS];
    students = [...INITIAL_STUDENTS];
    records = [...INITIAL_RECORDS];
    requests = [...INITIAL_REQUESTS];
    settings = { ...INITIAL_SETTINGS };

    saveToStorage(STORAGE_KEYS.USERS, users);
    saveToStorage(STORAGE_KEYS.STUDENTS, students);
    saveToStorage(STORAGE_KEYS.RECORDS, records);
    saveToStorage(STORAGE_KEYS.REQUESTS, requests);
    saveToStorage(STORAGE_KEYS.SETTINGS, settings);
    resolve();
  });
};

export const exportAllData = (): Promise<string> => {
  return new Promise((resolve) => {
    const allData = {
      users: loadFromStorage(STORAGE_KEYS.USERS, users),
      students: loadFromStorage(STORAGE_KEYS.STUDENTS, students),
      records: loadFromStorage(STORAGE_KEYS.RECORDS, records),
      requests: loadFromStorage(STORAGE_KEYS.REQUESTS, requests),
      settings: loadFromStorage(STORAGE_KEYS.SETTINGS, settings),
    };
    resolve(JSON.stringify(allData, null, 2));
  });
};

export const importAllData = async (jsonData: string): Promise<boolean> => {
  try {
    setBulkOperation(true);
    const data = JSON.parse(jsonData);

    if (data.users) {
      users = data.users;
      saveToStorage(STORAGE_KEYS.USERS, users);
      await supabaseService.saveUsersBulk(users);
    }
    if (data.students) {
      students = data.students;
      saveToStorage(STORAGE_KEYS.STUDENTS, students);
      await supabaseService.saveStudentsBulk(students);
    }
    if (data.records) {
      records = data.records;
      saveToStorage(STORAGE_KEYS.RECORDS, records);
      await supabaseService.saveAttendanceBulk(records);
    }
    if (data.requests) {
      requests = data.requests;
      saveToStorage(STORAGE_KEYS.REQUESTS, requests);
      await supabaseService.saveRequestsBulk(requests);
    }
    if (data.entryStudents) {
      entryStudents = data.entryStudents;
      saveToStorage(STORAGE_KEYS.ENTRY_STUDENTS, entryStudents);
      await supabaseService.saveEntryStudentsBulk(entryStudents);
    }
    if (data.settings) {
      settings = data.settings;
      saveToStorage(STORAGE_KEYS.SETTINGS, settings);
      await supabaseService.saveSettings(settings); // Settings are handled individually
    }

    setBulkOperation(false);
    window.dispatchEvent(new CustomEvent("fya_data_changed"));
    return true;
  } catch (error) {
    console.error("Error importing data:", error);
    setBulkOperation(false);
    window.dispatchEvent(new CustomEvent("fya_data_changed"));
    return false;
  }
};

// Admin Email Auth

// NEW: Validate Admin Email strictly for authorized emails
export const validateAdminEmail = (
  email: string,
): Promise<{ isValid: boolean; message?: string }> => {
  console.log("Validating admin email:", email);
  return new Promise((resolve) => {
    const authorizedEmails = [
      "jhosstynn13@gmail.com",
      "desconocidojijas@gmail.com",
    ];
    // Strict hardcoded check as requested by prompt
    if (!email || !authorizedEmails.includes(email.toLowerCase())) {
      console.warn("Unauthorized email attempt:", email);
      resolve({
        isValid: false,
        message: "Correo no autorizado para acceso de desarrollador.",
      });
      return;
    }

    try {
      users = loadFromStorage(STORAGE_KEYS.USERS, users);
      const admin = users.find(
        (u) =>
          u.role === Role.ADMIN &&
          u.email &&
          u.email.toLowerCase() === email.toLowerCase(),
      );

      if (!admin) {
        console.log(
          "Master admin not found in DB. Auto-provisioning...",
          email,
        );
        const isDev = email.toLowerCase() === "jhosstynn13@gmail.com";
        const newAdmin: User = {
          id: isDev
            ? "admin-001"
            : `admin-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: isDev ? "Desarrollador" : "Admin Backup",
          firstName: "Admin",
          lastName: isDev ? "System" : "Backup",
          role: Role.ADMIN,
          email: email.toLowerCase(),
          password: "TEMPORARY_PASSWORD_BYPASS", // OAuth/OTP bypass this
          isActive: true,
          isPending: false,
          gender: "MALE",
          dni: isDev ? "00000000" : "00000001",
        };
        users.push(newAdmin);
        saveToStorage(STORAGE_KEYS.USERS, users);
        supabaseService
          .saveUser(newAdmin)
          .catch((err) =>
            console.error("Error auto-provisioning admin in Supabase:", err),
          );

        console.log("Admin email auto-provisioned correctly:", email);
        resolve({ isValid: true });
        return;
      }

      console.log("Admin email validated successfully:", email);
      resolve({ isValid: true });
    } catch (e) {
      console.error("Error in validateAdminEmail:", e);
      resolve({
        isValid: false,
        message: "Error interno al validar el correo.",
      });
    }
  });
};

// Verify the simple OTP code (Client side logic handles the generation, this is just for consistency if needed, but hook handles it mostly)
export const verifyAdminEmailCode = (
  email: string,
  inputCode: string,
  serverCode: string,
): Promise<{ success: boolean; user?: User; message?: string }> => {
  return new Promise((resolve) => {
    try {
      if (inputCode !== serverCode) {
        resolve({ success: false, message: "Código incorrecto." });
        return;
      }

      users = loadFromStorage(STORAGE_KEYS.USERS, users) || [];
      let admin = users.find(
        (u) =>
          u.role === Role.ADMIN &&
          u.email &&
          u.email.toLowerCase() === email.toLowerCase(),
      );

      // Auto-provisioning as a fallback during verification
      if (!admin) {
        const authorizedEmails = [
          "jhosstynn13@gmail.com",
          "desconocidojijas@gmail.com",
        ];
        if (authorizedEmails.includes(email.toLowerCase())) {
          const isDev = email.toLowerCase() === "jhosstynn13@gmail.com";
          admin = {
            id: isDev
              ? "admin-001"
              : `admin-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            name: isDev ? "Desarrollador" : "Admin Backup",
            firstName: "Admin",
            lastName: isDev ? "System" : "Backup",
            role: Role.ADMIN,
            email: email.toLowerCase(),
            password: "TEMPORARY_PASSWORD_BYPASS", // OAuth/OTP bypass this
            isActive: true,
            isPending: false,
            gender: "MALE",
            dni: isDev ? "00000000" : "00000001",
          };
          users.push(admin);
          saveToStorage(STORAGE_KEYS.USERS, users);
          window.dispatchEvent(new CustomEvent("fya_data_changed"));
          try {
            supabaseService
              .saveUser(admin)
              .catch((err) =>
                console.error(
                  "Error auto-provisioning admin in Supabase:",
                  err,
                ),
              );
          } catch (e) {}
        }
      }

      if (admin) {
        resolve({ success: true, user: admin });
      } else {
        resolve({ success: false, message: "Error al recuperar usuario." });
      }
    } catch (e: any) {
      console.error("Error inside verifyAdminEmailCode:", e);
      resolve({
        success: false,
        message: "Error interno: " + (e.message || "desconocido"),
      });
    }
  });
};

// NEW: Send OTP via EmailJS
export const sendAdminEmailOTP = async (
  adminEmail: string,
  code: string,
): Promise<boolean> => {
  try {
    const isMainDev = adminEmail.toLowerCase() === "jhosstynn13@gmail.com";

    // Custom credentials for developer email
    const serviceId = isMainDev ? "service_w1dy9ev" : EMAILJS_SERVICE_ID;
    const templateId = isMainDev ? "template_hzuygrj" : EMAILJS_TEMPLATE_ID;
    const publicKey = isMainDev ? "pAaTH2sQ94821xz6H" : EMAILJS_PUBLIC_KEY;

    // Check if we have real credentials
    if (publicKey && !publicKey.includes("YOUR_")) {
      console.log(`Attempting to send OTP via EmailJS to ${adminEmail}...`, {
        serviceId,
        templateId,
      });
      // These are the keys the user provided as "functional"
      await emailjs.send(
        serviceId,
        templateId,
        {
          to_email: adminEmail,
          otp_code: code,
          app_name: "Fe y Alegría 52",
        },
        publicKey,
      );
      return true;
    }
    return false;
  } catch (error) {
    console.error("Error sending OTP via EmailJS:", error);
    return false;
  }
};

export const getAllAttendanceRecords = (): Promise<AttendanceRecord[]> => {
  records = loadFromStorage(STORAGE_KEYS.RECORDS, records);
  return Promise.resolve([...records]);
};

// --- SUPABASE CONNECTION TEST ---
const testSupabase = async () => {
  try {
    const { data, error } = await supabase
      .from("users")
      .select("count", { count: "exact", head: true });
    if (error) {
      console.warn("Supabase check:", error.message);
    } else {
      console.log("✅ Supabase conectado exitosamente (Tabla 'users').");
    }
  } catch (e) {
    // Silencio para evitar que un error de red bloquee la app
  }
};
// Ejecutar de forma diferida para no bloquear el hilo principal
setTimeout(testSupabase, 2000);
