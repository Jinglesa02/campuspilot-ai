alter table profiles enable row level security;
alter table departments enable row level security;
alter table courses enable row level security;
alter table enrollments enable row level security;
alter table subjects enable row level security;
alter table attendance enable row level security;
alter table timetable enable row level security;
alter table personal_timetable enable row level security;
alter table exams enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
alter table answer_feedback enable row level security;
alter table user_feedback enable row level security;
alter table reminders enable row level security;
alter table documents enable row level security;
alter table document_chunks enable row level security;
alter table announcements enable row level security;
alter table notifications enable row level security;
alter table quizzes enable row level security;
alter table quiz_questions enable row level security;
alter table quiz_attempts enable row level security;
alter table audit_logs enable row level security;

drop policy if exists "Users read own profile" on profiles;
drop policy if exists "Users update own profile" on profiles;
drop policy if exists "Admins manage profiles" on profiles;
drop policy if exists "Authenticated read academic tables" on departments;
drop policy if exists "Authenticated read courses" on courses;
drop policy if exists "Authenticated read subjects" on subjects;
drop policy if exists "Authenticated read timetable" on timetable;
drop policy if exists "Users manage own personal timetable" on personal_timetable;
drop policy if exists "Authenticated read exams" on exams;
drop policy if exists "Students read own attendance" on attendance;
drop policy if exists "Faculty mark attendance" on attendance;
drop policy if exists "Faculty update attendance" on attendance;
drop policy if exists "Own conversations" on conversations;
drop policy if exists "Own messages" on messages;
drop policy if exists "Own answer feedback" on answer_feedback;
drop policy if exists "Create own feedback" on user_feedback;
drop policy if exists "Admins read user feedback" on user_feedback;
drop policy if exists "Users manage own reminders" on reminders;
drop policy if exists "Own or college documents" on documents;
drop policy if exists "Own document mutations" on documents;
drop policy if exists "Document chunk access" on document_chunks;
drop policy if exists "Read announcements" on announcements;
drop policy if exists "Create announcements" on announcements;
drop policy if exists "Read own notifications" on notifications;
drop policy if exists "Read quizzes" on quizzes;
drop policy if exists "Read quiz questions" on quiz_questions;
drop policy if exists "Own quiz attempts" on quiz_attempts;

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$ select coalesce((select role from public.profiles where id = auth.uid()), 'student'); $$;

create policy "Users read own profile" on profiles for select using (id = auth.uid() or public.current_app_role() = 'admin');
create policy "Users update own profile" on profiles for update using (id = auth.uid());
create policy "Admins manage profiles" on profiles for all using (public.current_app_role() = 'admin');
revoke update (role) on public.profiles from authenticated;

create policy "Authenticated read academic tables" on departments for select using (auth.role() = 'authenticated');
create policy "Authenticated read courses" on courses for select using (auth.role() = 'authenticated');
create policy "Authenticated read subjects" on subjects for select using (auth.role() = 'authenticated');
create policy "Authenticated read timetable" on timetable for select using (auth.role() = 'authenticated');
create policy "Users manage own personal timetable" on personal_timetable for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Authenticated read exams" on exams for select using (auth.role() = 'authenticated');

create policy "Students read own attendance" on attendance for select using (student_id = auth.uid() or marked_by = auth.uid() or public.current_app_role() = 'admin');
create policy "Faculty mark attendance" on attendance for insert with check (public.current_app_role() in ('faculty','admin'));
create policy "Faculty update attendance" on attendance for update using (marked_by = auth.uid() or public.current_app_role() = 'admin');

create policy "Own conversations" on conversations for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Own messages" on messages for all using (conversation_id in (select id from conversations where user_id = auth.uid())) with check (conversation_id in (select id from conversations where user_id = auth.uid()));
create policy "Own answer feedback" on answer_feedback for all
  using (user_id = auth.uid() and message_id in (
    select message.id from messages message
    join conversations conversation on conversation.id = message.conversation_id
    where conversation.user_id = auth.uid() and message.sender = 'assistant'
  ))
  with check (user_id = auth.uid() and message_id in (
    select message.id from messages message
    join conversations conversation on conversation.id = message.conversation_id
    where conversation.user_id = auth.uid() and message.sender = 'assistant'
  ));
create policy "Create own feedback" on user_feedback for insert with check (user_id = auth.uid());
create policy "Admins read user feedback" on user_feedback for select using (public.current_app_role() = 'admin');
create policy "Users manage own reminders" on reminders for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Own or college documents" on documents for select using (uploaded_by = auth.uid() or visibility = 'college' or public.current_app_role() = 'admin');
create policy "Own document mutations" on documents for all using (uploaded_by = auth.uid() or public.current_app_role() = 'admin') with check (uploaded_by = auth.uid() or public.current_app_role() = 'admin');
create policy "Document chunk access" on document_chunks for select using (document_id in (select id from documents where uploaded_by = auth.uid() or visibility = 'college' or public.current_app_role() = 'admin'));

create policy "Read announcements" on announcements for select using (target_role = 'all' or target_role = public.current_app_role());
create policy "Create announcements" on announcements for insert with check (created_by = auth.uid() and public.current_app_role() in ('faculty','admin'));
create policy "Read own notifications" on notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Read quizzes" on quizzes for select using (auth.role() = 'authenticated');
create policy "Read quiz questions" on quiz_questions for select using (auth.role() = 'authenticated');
create policy "Own quiz attempts" on quiz_attempts for all using (student_id = auth.uid()) with check (student_id = auth.uid());

notify pgrst, 'reload schema';
