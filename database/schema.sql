create extension if not exists "pgcrypto";
create extension if not exists vector;

create table if not exists departments (
  id uuid primary key default gen_random_uuid(), name text not null, code text unique not null,
  description text, created_at timestamptz not null default now()
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade, full_name text not null default '',
  email text, role text not null default 'student' check (role in ('student','faculty','admin')),
  department_id uuid references departments(id), roll_number text, profile_image text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists courses (
  id uuid primary key default gen_random_uuid(), course_name text not null, course_code text unique not null,
  department_id uuid references departments(id), semester integer, academic_year text,
  created_at timestamptz not null default now()
);

create table if not exists enrollments (
  id uuid primary key default gen_random_uuid(), student_id uuid references profiles(id) on delete cascade,
  course_id uuid references courses(id) on delete cascade, academic_year text, semester integer,
  created_at timestamptz not null default now(), unique(student_id, course_id, academic_year, semester)
);

create table if not exists subjects (
  id uuid primary key default gen_random_uuid(), subject_name text not null, subject_code text not null,
  course_id uuid references courses(id), faculty_id uuid references profiles(id), semester integer,
  created_at timestamptz not null default now(), unique(subject_code, course_id)
);

create table if not exists attendance (
  id uuid primary key default gen_random_uuid(), student_id uuid references profiles(id) on delete cascade,
  subject_id uuid references subjects(id) on delete cascade, class_date date not null,
  status text not null check (status in ('present','absent','excused')), marked_by uuid references profiles(id),
  created_at timestamptz not null default now(), unique(student_id, subject_id, class_date)
);

create table if not exists timetable (
  id uuid primary key default gen_random_uuid(), subject_id uuid references subjects(id) on delete cascade,
  faculty_id uuid references profiles(id), day_of_week integer not null check (day_of_week between 0 and 6),
  start_time time not null, end_time time not null, room_number text, academic_year text, semester integer,
  created_at timestamptz not null default now()
);

create table if not exists personal_timetable (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  subject text not null, day_of_week integer not null check (day_of_week between 0 and 6),
  start_time time not null, end_time time not null check (end_time > start_time),
  room text not null default '', faculty text not null default '',
  class_type text not null default 'lecture' check (class_type in ('lecture','lab','tutorial')),
  color text not null default '#3b82f6' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  notes text not null default '', created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists exams (
  id uuid primary key default gen_random_uuid(), subject_id uuid references subjects(id) on delete cascade,
  exam_name text not null, exam_date date not null, start_time time, end_time time, room_number text,
  exam_type text, created_at timestamptz not null default now()
);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id) on delete cascade,
  title text, agent_type text not null default 'general', created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(), conversation_id uuid references conversations(id) on delete cascade,
  sender text not null check (sender in ('user','assistant','system')), content text not null,
  metadata jsonb not null default '{}', created_at timestamptz not null default now()
);

create table if not exists answer_feedback (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  message_id uuid not null references messages(id) on delete cascade,
  rating text not null check (rating in ('up','down')), comment text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(user_id, message_id)
);

create table if not exists user_feedback (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  category text not null default 'general', message text not null,
  status text not null default 'new' check (status in ('new','reviewed','resolved')),
  created_at timestamptz not null default now()
);

create table if not exists reminders (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  title text not null, details text not null default '',
  category text not null default 'custom' check (category in ('deadline','event','exam','custom')),
  remind_at timestamptz not null, notified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists documents (
  id uuid primary key default gen_random_uuid(), uploaded_by uuid references profiles(id) on delete cascade,
  title text not null, file_name text not null, file_path text not null, file_type text,
  file_size bigint, visibility text not null default 'private', department_id uuid references departments(id),
  processing_status text not null default 'processing', created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists document_chunks (
  id uuid primary key default gen_random_uuid(), document_id uuid references documents(id) on delete cascade,
  chunk_text text not null, chunk_index integer not null, embedding vector(768),
  metadata jsonb not null default '{}', created_at timestamptz not null default now(),
  unique(document_id, chunk_index)
);

create table if not exists announcements (
  id uuid primary key default gen_random_uuid(), title text not null, content text not null,
  created_by uuid references profiles(id), target_role text not null default 'all',
  department_id uuid references departments(id), published_at timestamptz,
  expires_at timestamptz, created_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id) on delete cascade,
  title text not null, message text not null, notification_type text,
  is_read boolean not null default false, created_at timestamptz not null default now()
);

create table if not exists quizzes (
  id uuid primary key default gen_random_uuid(), created_by uuid references profiles(id),
  subject_id uuid references subjects(id), title text not null, difficulty text,
  question_count integer, created_at timestamptz not null default now()
);

create table if not exists quiz_questions (
  id uuid primary key default gen_random_uuid(), quiz_id uuid references quizzes(id) on delete cascade,
  question_text text not null, options jsonb not null, correct_answer text not null,
  explanation text, created_at timestamptz not null default now()
);

create table if not exists quiz_attempts (
  id uuid primary key default gen_random_uuid(), quiz_id uuid references quizzes(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade, score numeric, total_marks numeric,
  answers jsonb not null default '{}', started_at timestamptz, submitted_at timestamptz
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references profiles(id),
  action text not null, resource_type text, resource_id uuid,
  metadata jsonb not null default '{}', created_at timestamptz not null default now()
);

create index if not exists attendance_student_subject_idx on attendance(student_id, subject_id);
create index if not exists attendance_date_idx on attendance(class_date);
create index if not exists timetable_lookup_idx on timetable(day_of_week, start_time);
create index if not exists personal_timetable_user_day_idx on personal_timetable(user_id, day_of_week, start_time);
create index if not exists exams_date_idx on exams(exam_date);
create index if not exists messages_conversation_idx on messages(conversation_id, created_at);
create index if not exists answer_feedback_user_idx on answer_feedback(user_id, created_at);
create index if not exists user_feedback_user_idx on user_feedback(user_id, created_at);
create index if not exists reminders_due_idx on reminders(user_id, remind_at) where notified_at is null;
create index if not exists announcements_role_idx on announcements(target_role, published_at);
create index if not exists document_chunks_document_idx on document_chunks(document_id);
create index if not exists document_chunks_embedding_idx on document_chunks using hnsw (embedding vector_cosine_ops);

create or replace function public.replace_personal_timetable(p_user_id uuid, p_entries jsonb)
returns setof public.personal_timetable
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'service_role' then
    raise exception 'Only the application service can replace a personal timetable';
  end if;
  delete from public.personal_timetable where user_id = p_user_id;
  insert into public.personal_timetable (
    user_id, subject, day_of_week, start_time, end_time, room, faculty, class_type, color, notes
  )
  select p_user_id, entry.subject, entry.day_of_week, entry.start_time::time, entry.end_time::time,
    entry.room, entry.faculty, entry.class_type, entry.color, entry.notes
  from jsonb_to_recordset(p_entries) as entry(
    subject text, day_of_week integer, start_time text, end_time text, room text,
    faculty text, class_type text, color text, notes text
  );
  return query select * from public.personal_timetable where user_id = p_user_id order by day_of_week, start_time;
end;
$$;

revoke all on function public.replace_personal_timetable(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_personal_timetable(uuid, jsonb) to service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.email, ''),
    'student'
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    email = excluded.email,
    role = excluded.role,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function match_document_chunks(query_embedding vector(768), match_count integer default 5, document_id_filter uuid default null)
returns table(id uuid, document_id uuid, chunk_text text, chunk_index integer, metadata jsonb, similarity float)
language sql stable as $$
  select dc.id, dc.document_id, dc.chunk_text, dc.chunk_index, dc.metadata,
         1 - (dc.embedding <=> query_embedding) as similarity
  from document_chunks dc
  where (document_id_filter is null or dc.document_id = document_id_filter)
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

create or replace function match_accessible_document_chunks(
  query_embedding vector(768), match_count integer, request_user_id uuid, request_role text
)
returns table(id uuid, document_id uuid, file_name text, chunk_text text, similarity float)
language sql stable security definer set search_path = public as $$
  select dc.id, d.id, d.file_name, dc.chunk_text, 1 - (dc.embedding <=> query_embedding) as similarity
  from document_chunks dc
  join documents d on d.id = dc.document_id
  where d.processing_status = 'completed'
    and (d.uploaded_by = request_user_id or d.visibility = 'college' or request_role = 'admin')
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

revoke all on function public.match_accessible_document_chunks(vector, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.match_accessible_document_chunks(vector, integer, uuid, text) to service_role;
