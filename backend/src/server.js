require('dotenv').config();
const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const { authenticate, requireRole } = require('./middleware/auth');
const { getSupabaseAdmin } = require('./config/supabase');
const { orchestrateChat } = require('./ai/orchestrator');
const { extractText, chunkText } = require('./rag/documentParser');
const { embedTexts } = require('./rag/embeddings');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL?.split(',') || true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/v1', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7' }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const ok = (res, data, message = 'Request completed successfully', status = 200) =>
  res.status(status).json({ success: true, message, data });
const error = (res, status, message, code) =>
  res.status(status).json({ success: false, message, error: { code } });

app.get('/api/health', (_req, res) => ok(res, { status: 'healthy' }));
app.get('/api/v1/config/status', (_req, res) => ok(res, {
  supabase: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
  gemini: Boolean(process.env.GEMINI_API_KEY),
}));
app.get('/api/v1/auth/profile', authenticate, (req, res) => ok(res, req.profile));

app.post('/api/v1/auth/register', async (req, res) => {
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return error(res, 503, 'Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to backend/.env.', 'CONFIGURATION_REQUIRED');
    }
    const { email, password, fullName } = req.body;
    const role = 'student';
    if (!email || !password || password.length < 8) return error(res, 400, 'Valid email and password (minimum 8 characters) are required', 'VALIDATION_ERROR');
    const supabase = getSupabaseAdmin();
    const { data, error: authError } = await supabase.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName, role },
    });
    if (authError) return error(res, 400, authError.message, 'AUTH_ERROR');
    await supabase.from('profiles').upsert({ id: data.user.id, email, full_name: fullName || '', role });
    return ok(res, { id: data.user.id, email, role }, 'Registration completed', 201);
  } catch (e) { return error(res, 500, e.message, 'INTERNAL_ERROR'); }
});

app.post('/api/v1/chat', authenticate, async (req, res) => {
  try {
    const { message, conversationId, agentType = 'general' } = req.body;
    if (!message?.trim()) return error(res, 400, 'Message is required', 'VALIDATION_ERROR');
    const supabase = getSupabaseAdmin();
    let conversationIdToUse = conversationId;
    if (!conversationIdToUse) {
      const { data, error: createError } = await supabase.from('conversations').insert({
        user_id: req.profile.id, title: message.slice(0, 60), agent_type: agentType,
      }).select().single();
      if (createError) throw createError;
      conversationIdToUse = data.id;
    }
    await supabase.from('messages').insert({ conversation_id: conversationIdToUse, sender: 'user', content: message });
    const result = await orchestrateChat({ profile: req.profile, message, agentType });
    await supabase.from('messages').insert({ conversation_id: conversationIdToUse, sender: 'assistant', content: result.text, metadata: { intent: result.intent, citations: result.citations } });
    await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationIdToUse);
    return ok(res, { conversationId: conversationIdToUse, message: result.text, intent: result.intent, citations: result.citations });
  } catch (e) { return error(res, 500, e.message, 'AI_ERROR'); }
});

app.post('/api/v1/chat/conversations/:id/messages', authenticate, async (req, res) => {
  try {
    const { message, agentType = 'general' } = req.body;
    if (!message?.trim()) return error(res, 400, 'Message is required', 'VALIDATION_ERROR');
    const supabase = getSupabaseAdmin();
    const { data: conversation } = await supabase.from('conversations').select('*').eq('id', req.params.id).eq('user_id', req.profile.id).maybeSingle();
    if (!conversation) return error(res, 404, 'Conversation not found', 'NOT_FOUND');
    await supabase.from('messages').insert({ conversation_id: req.params.id, sender: 'user', content: message });
    const result = await orchestrateChat({ profile: req.profile, message, agentType: agentType || conversation.agent_type });
    await supabase.from('messages').insert({ conversation_id: req.params.id, sender: 'assistant', content: result.text, metadata: { intent: result.intent, citations: result.citations } });
    await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', req.params.id);
    return ok(res, { message: result.text, intent: result.intent, citations: result.citations }, 'Message completed', 201);
  } catch (e) { return error(res, 500, e.message, 'AI_ERROR'); }
});

app.get('/api/v1/chat/conversations', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error: dbError } = await supabase.from('conversations').select('*').eq('user_id', req.profile.id).order('updated_at', { ascending: false });
  if (dbError) return error(res, 500, dbError.message, 'DATABASE_ERROR');
  return ok(res, data || []);
});

app.get('/api/v1/chat/conversations/:id', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: conversation, error: conversationError } = await supabase.from('conversations').select('*').eq('id', req.params.id).eq('user_id', req.profile.id).maybeSingle();
  if (conversationError || !conversation) return error(res, 404, 'Conversation not found', 'NOT_FOUND');
  const { data: messages } = await supabase.from('messages').select('*').eq('conversation_id', req.params.id).order('created_at');
  return ok(res, { ...conversation, messages: messages || [] });
});

app.delete('/api/v1/chat/conversations/:id', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  await supabase.from('conversations').delete().eq('id', req.params.id).eq('user_id', req.profile.id);
  return ok(res, null, 'Conversation deleted');
});

app.get('/api/v1/attendance', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  let query = supabase.from('attendance').select('id,status,class_date,subjects(subject_name,subject_code)').order('class_date', { ascending: false });
  if (req.profile.role === 'student') query = query.eq('student_id', req.profile.id);
  const { data, error: dbError } = await query.limit(500);
  if (dbError) return error(res, 500, dbError.message, 'DATABASE_ERROR');
  return ok(res, data || []);
});

app.get('/api/v1/attendance/summary', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  let query = supabase.from('attendance').select('status').eq('student_id', req.profile.id);
  if (req.profile.role !== 'student') return ok(res, { attended: 0, total: 0, percentage: 0 });
  const { data } = await query;
  const records = data || [];
  const attended = records.filter((row) => row.status === 'present').length;
  return ok(res, { attended, total: records.length, percentage: records.length ? Number(((attended / records.length) * 100).toFixed(1)) : 0 });
});

app.get('/api/v1/attendance/target-calculation', authenticate, (req, res) => {
  const attended = Number(req.query.attended || 0);
  const total = Number(req.query.total || 0);
  const target = Number(req.query.target || 75) / 100;
  if (attended < 0 || total < attended || target < 0 || target >= 1) return error(res, 400, 'Invalid attendance values', 'VALIDATION_ERROR');
  const required = Math.max(0, Math.ceil((target * total - attended) / (1 - target)));
  return ok(res, { attended, total, targetPercentage: target * 100, additionalClassesRequired: required, assumptions: 'Assumes every future class is attended.' });
});

app.get('/api/v1/timetable', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  let query = supabase.from('timetable').select('*,subjects(subject_name,subject_code),profiles(full_name)').order('day_of_week').order('start_time');
  if (req.profile.role === 'faculty') query = query.eq('faculty_id', req.profile.id);
  const { data } = await query.limit(100);
  return ok(res, data || []);
});

app.get('/api/v1/timetable/today', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const day = new Date().getDay();
  const { data } = await supabase.from('timetable').select('*,subjects(subject_name,subject_code),profiles(full_name)').eq('day_of_week', day).order('start_time');
  return ok(res, data || []);
});

app.get('/api/v1/exams', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('exams').select('*,subjects(subject_name,subject_code)').order('exam_date').order('start_time');
  return ok(res, data || []);
});

app.get('/api/v1/exams/upcoming', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('exams').select('*,subjects(subject_name,subject_code)').gte('exam_date', new Date().toISOString().slice(0, 10)).order('exam_date').limit(20);
  return ok(res, data || []);
});

app.post('/api/v1/exams/practice-questions', authenticate, async (req, res) => {
  const { subject, topic, difficulty = 'medium', count = 10 } = req.body;
  if (!subject) return error(res, 400, 'Subject is required', 'VALIDATION_ERROR');
  const safeCount = Math.min(Math.max(Number(count), 1), 20);
  const result = await orchestrateChat({ profile: req.profile, agentType: 'exam-preparation', message: `Generate ${safeCount} ${difficulty} multiple-choice questions for ${subject}${topic ? ` on ${topic}` : ''}. Return valid JSON with an array of questions, each containing question, options, correctAnswer, and explanation.` });
  return ok(res, { content: result.text });
});

app.get('/api/v1/academic/announcements', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('announcements').select('*').or(`target_role.eq.all,target_role.eq.${req.profile.role}`).order('published_at', { ascending: false });
  return ok(res, data || []);
});

app.get('/api/v1/academic/subjects', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('subjects').select('*').order('subject_name');
  return ok(res, data || []);
});

app.get('/api/v1/academic/courses', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('courses').select('*').order('course_name');
  return ok(res, data || []);
});

app.get('/api/v1/notifications', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('notifications').select('*').eq('user_id', req.profile.id).order('created_at', { ascending: false });
  return ok(res, data || []);
});

app.put('/api/v1/notifications/:id/read', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  await supabase.from('notifications').update({ is_read: true }).eq('id', req.params.id).eq('user_id', req.profile.id);
  return ok(res, null, 'Notification marked as read');
});

app.post('/api/v1/notifications/read-all', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  await supabase.from('notifications').update({ is_read: true }).eq('user_id', req.profile.id);
  return ok(res, null, 'Notifications marked as read');
});

app.post('/api/v1/documents/upload', authenticate, upload.single('file'), async (req, res) => {
  let supabase;
  let uploadedToStorage = false;
  let documentCreated = false;
  let id;
  let path;
  try {
    if (!req.file) return error(res, 400, 'File is required', 'VALIDATION_ERROR');
    const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
    if (!allowed.includes(req.file.mimetype) && !/\.(pdf|docx|txt)$/i.test(req.file.originalname)) return error(res, 400, 'Only PDF, DOCX, and TXT files are supported', 'VALIDATION_ERROR');
    supabase = getSupabaseAdmin();
    id = crypto.randomUUID();
    path = `${req.profile.id}/${id}-${req.file.originalname}`;
    const { error: storageError } = await supabase.storage.from('campus-documents').upload(path, req.file.buffer, { contentType: req.file.mimetype, upsert: false });
    if (storageError) throw storageError;
    uploadedToStorage = true;
    const { data: document, error: dbError } = await supabase.from('documents').insert({
      id, uploaded_by: req.profile.id, title: req.file.originalname.replace(/\.[^.]+$/, ''), file_name: req.file.originalname,
      file_path: path, file_type: req.file.mimetype, file_size: req.file.size, visibility: req.body.visibility || 'private', processing_status: 'processing',
    }).select().single();
    if (dbError) throw dbError;
    documentCreated = true;
    const text = await extractText(req.file.buffer, req.file.mimetype, req.file.originalname);
    const chunks = chunkText(text);
    if (chunks.length) {
      const embeddings = await embedTexts(chunks, 'RETRIEVAL_DOCUMENT');
      const rows = chunks.map((chunk, index) => ({ document_id: id, chunk_text: chunk, chunk_index: index, embedding: embeddings[index], metadata: { fileName: req.file.originalname } }));
      const { error: chunkError } = await supabase.from('document_chunks').insert(rows);
      if (chunkError) throw chunkError;
    }
    const { error: updateError } = await supabase.from('documents').update({ processing_status: 'completed', updated_at: new Date().toISOString() }).eq('id', id);
    if (updateError) throw updateError;
    return ok(res, { ...document, processing_status: 'completed' }, 'Document uploaded and processed', 201);
  } catch (e) {
    const cleanupErrors = [];
    if (documentCreated) {
      try {
        const { error: cleanupError } = await supabase.from('documents').delete().eq('id', id);
        if (cleanupError) cleanupErrors.push(cleanupError.message);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError.message);
      }
    }
    if (uploadedToStorage) {
      try {
        const { error: cleanupError } = await supabase.storage.from('campus-documents').remove([path]);
        if (cleanupError) cleanupErrors.push(cleanupError.message);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError.message);
      }
    }
    const message = cleanupErrors.length
      ? `${e.message}; upload cleanup failed: ${cleanupErrors.join('; ')}`
      : e.message;
    return error(res, 500, message, 'DOCUMENT_PROCESSING_ERROR');
  }
});

app.get('/api/v1/documents', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('documents').select('*').or(`uploaded_by.eq.${req.profile.id},visibility.eq.college`).order('created_at', { ascending: false });
  return ok(res, data || []);
});

app.delete('/api/v1/documents/:id', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: document } = await supabase.from('documents').select('*').eq('id', req.params.id).maybeSingle();
  if (!document || (document.uploaded_by !== req.profile.id && req.profile.role !== 'admin')) return error(res, 403, 'Document access denied', 'FORBIDDEN');
  await supabase.storage.from('campus-documents').remove([document.file_path]);
  await supabase.from('documents').delete().eq('id', document.id);
  return ok(res, null, 'Document deleted');
});

app.post('/api/v1/documents/:id/query', authenticate, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question?.trim()) return error(res, 400, 'Question is required', 'VALIDATION_ERROR');
    const supabase = getSupabaseAdmin();
    const { data: document } = await supabase.from('documents').select('*').eq('id', req.params.id).maybeSingle();
    if (!document || (document.visibility === 'private' && document.uploaded_by !== req.profile.id && req.profile.role !== 'admin')) return error(res, 403, 'Document access denied', 'FORBIDDEN');
    const [queryEmbedding] = await embedTexts([question], 'RETRIEVAL_QUERY');
    const { data: chunks } = await supabase.rpc('match_document_chunks', { query_embedding: queryEmbedding, match_count: 5, document_id_filter: document.id });
    const context = (chunks || []).map((chunk, index) => `[Source ${index + 1}: ${document.file_name}]\n${chunk.chunk_text}`).join('\n\n');
    const result = await orchestrateChat({ profile: req.profile, message: question, documentContext: context });
    return ok(res, { answer: result.text, citations: (chunks || []).map((chunk, index) => ({ index: index + 1, documentId: document.id, fileName: document.file_name, excerpt: chunk.chunk_text.slice(0, 220) })) });
  } catch (e) { return error(res, 500, e.message, 'RAG_ERROR'); }
});

app.get('/api/v1/admin/users', authenticate, requireRole('admin'), async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
  return ok(res, data || []);
});

app.put('/api/v1/admin/users/:id', authenticate, requireRole('admin'), async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { role, full_name, department_id } = req.body;
  if (role && !['student', 'faculty', 'admin'].includes(role)) return error(res, 400, 'Invalid role', 'VALIDATION_ERROR');
  const { data } = await supabase.from('profiles').update({ role, full_name, department_id, updated_at: new Date().toISOString() }).eq('id', req.params.id).select().single();
  return ok(res, data);
});

app.post('/api/v1/admin/announcements', authenticate, requireRole('admin', 'faculty'), async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { title, content, target_role = 'all', department_id, expires_at } = req.body;
  if (!title || !content) return error(res, 400, 'Title and content are required', 'VALIDATION_ERROR');
  const { data } = await supabase.from('announcements').insert({ title, content, created_by: req.profile.id, target_role, department_id, published_at: new Date().toISOString(), expires_at }).select().single();
  return ok(res, data, 'Announcement created', 201);
});

app.use((req, res) => error(res, 404, 'Route not found', 'NOT_FOUND'));

const port = process.env.PORT || 4000;
if (require.main === module) app.listen(port, () => console.log(`CampusPilot API listening on port ${port}`));
module.exports = app;
