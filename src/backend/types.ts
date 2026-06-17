
export enum Role {
  ADMIN = 'ADMIN', // Super Admin / Developer
  DIRECTOR = 'DIRECTOR',
  AUXILIARY = 'AUXILIARY',
  PARENT = 'PARENT',
  TEACHER = 'TEACHER'
}

export interface User {
  id: string;
  name: string; // Display name (concatenated)
  firstName: string;
  middleName?: string;
  lastName: string;
  secondSurname?: string;
  role: Role;
  gender: 'MALE' | 'FEMALE'; 
  avatar?: string;
  childrenIds?: string[];
  dni?: string;
  phone?: string;
  email?: string; // Added for Admin Auth
  password?: string; // Added for authentication
  // Account Status
  isActive: boolean; // Can login?
  isPending: boolean; // Needs director approval?
  registrationCode?: string; // The code they used to register
  assignedLevel?: EducationLevel; // NEW: Specific level for Auxiliary
  cv?: {
    degree?: string; // Grado de instrucción
    specialty?: string; // Especialidad
    summary?: string; // Resumen profesional
  };
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  LATE = 'LATE',
  JUSTIFIED_LATE = 'JUSTIFIED_LATE',
  JUSTIFIED_ABSENCE = 'JUSTIFIED_ABSENCE'
}

export enum AttendanceType {
  ENTRY = 'ENTRY', // Marked at the school entrance
  CLASSROOM = 'CLASSROOM' // Reported by teacher/auxiliary in the classroom
}

export enum EducationLevel {
  PRIMARY = 'PRIMARY',
}

export interface ParentInfo {
  name: string;
  dni?: string; // Optional
  phone: string;
}

export interface Student {
  id: string;
  name: string;
  dni?: string; // Optional
  level: EducationLevel;
  grade: string;
  section: string;
  parent?: ParentInfo; // Keep for backward compatibility
  parents?: ParentInfo[]; // NEW: Support for multiple parents
}

export interface EntryStudent {
  id: string;
  name: string;
  parentPhone: string;
  grade?: string;
  section?: string;
  level?: EducationLevel; // NEW: Level assigned by the auxiliary
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  date: string;
  timestamp: string;
  status: AttendanceStatus;
  type?: AttendanceType; // NEW: Distinguish between entry and classroom attendance
  observation?: string;
  markedBy: string;
  markedByDetails?: {
    name: string;
    dni: string;
    role?: Role;
    roleLabel?: string;
  };
  updatedAt?: string;
}

export interface StaffAttendanceRecord {
  id: string;
  userId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: AttendanceStatus;
  observation?: string;
}

// Request System Types
export enum RequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED'
}

export enum RequestType {
  CREATE_CLASSROOM = 'CREATE_CLASSROOM',
  ADD_STUDENTS = 'ADD_STUDENTS'
}

export interface ClassroomRequest {
  id: string;
  teacherId: string;
  teacherName: string;
  level: EducationLevel;
  grade: string;
  section: string;
  course?: string;
  status: RequestStatus;
  students: Student[];
  createdAt: string;
  type?: RequestType; // Optional for backward compatibility
  targetClassroomId?: string; // ID of the existing classroom/request being modified
}

export interface DailyStats {
  name: string;
  present: number;
  absent: number;
  late: number;
  rawDate?: number;
}

export interface ClassroomStat {
  id: string;
  level: EducationLevel;
  grade: string;
  section: string;
  efficiency: number;
  totalRecords: number;
}

export interface SystemSettings {
  allowRegistration: boolean; // Teachers
  registrationCode: string; // Teachers
  
  allowDirectorRegistration: boolean; // NEW: Directors
  directorRegistrationCode: string; // NEW: Code for Directors
}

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
  status: 'Aceptado' | 'Rechazado' | 'Pendiente';
  isModification?: boolean;
  notes?: string;
}
