-- SQL Schema for Supabase (English Version - Original)

-- 1. Users Table
CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    first_name TEXT,
    middle_name TEXT,
    last_name TEXT,
    second_surname TEXT,
    role TEXT NOT NULL,
    gender TEXT,
    dni TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE,
    phone TEXT,
    password TEXT NOT NULL,
    avatar TEXT,
    is_active BOOLEAN DEFAULT false,
    is_pending BOOLEAN DEFAULT true,
    registration_code TEXT,
    assigned_level TEXT,
    two_factor_secret TEXT,
    children_ids TEXT[], 
    cv JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Students Table
CREATE TABLE IF NOT EXISTS public.students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    dni TEXT UNIQUE,
    level TEXT NOT NULL,
    grade TEXT NOT NULL,
    section TEXT NOT NULL,
    parent JSONB, 
    parents JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Attendance Table
CREATE TABLE IF NOT EXISTS public.attendance_records (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    student_id TEXT REFERENCES public.students(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    marked_by TEXT REFERENCES public.users(id),
    timestamp TEXT,
    observation TEXT,
    type TEXT,
    marked_by_details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Requests Table
CREATE TABLE IF NOT EXISTS public.classroom_requests (
    id TEXT PRIMARY KEY,
    teacher_id TEXT REFERENCES public.users(id),
    teacher_name TEXT,
    level TEXT NOT NULL,
    grade TEXT NOT NULL,
    section TEXT NOT NULL,
    course TEXT,
    status TEXT NOT NULL,
    type TEXT,
    target_classroom_id TEXT,
    students JSONB, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. System Settings Table
CREATE TABLE IF NOT EXISTS public.system_settings (
    id SERIAL PRIMARY KEY,
    allow_registration BOOLEAN DEFAULT true,
    registration_code TEXT DEFAULT 'FYA2025',
    allow_director_registration BOOLEAN DEFAULT false,
    director_registration_code TEXT DEFAULT 'DIRECTOR2025'
);

-- 6. Entry Students Table
CREATE TABLE IF NOT EXISTS public.entry_students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    parent_phone TEXT,
    grade TEXT,
    section TEXT,
    level TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. Approval Logs Table
CREATE TABLE IF NOT EXISTS public.approval_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    user_name TEXT,
    user_role TEXT,
    user_dni TEXT,
    responsable_name TEXT,
    responsable_role TEXT,
    responsable_dni TEXT,
    status TEXT,
    is_modification BOOLEAN,
    notes TEXT
);

-- Insert initial settings
INSERT INTO public.system_settings (id, allow_registration, registration_code, allow_director_registration, director_registration_code)
VALUES (1, true, 'FYA2025', false, 'DIRECTOR2025')
ON CONFLICT (id) DO NOTHING;

-- Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classroom_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entry_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_logs ENABLE ROW LEVEL SECURITY;

-- Policies for anonymous access
-- We drop them first to avoid "already exists" errors when re-running the script
DROP POLICY IF EXISTS "Allow all to anon" ON public.users;
CREATE POLICY "Allow all to anon" ON public.users FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all to anon" ON public.students;
CREATE POLICY "Allow all to anon" ON public.students FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all to anon" ON public.attendance_records;
CREATE POLICY "Allow all to anon" ON public.attendance_records FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all to anon" ON public.classroom_requests;
CREATE POLICY "Allow all to anon" ON public.classroom_requests FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all to anon" ON public.system_settings;
CREATE POLICY "Allow all to anon" ON public.system_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all to anon" ON public.entry_students;
CREATE POLICY "Allow all to anon" ON public.entry_students FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all to anon" ON public.approval_logs;
CREATE POLICY "Allow all to anon" ON public.approval_logs FOR ALL USING (true) WITH CHECK (true);
