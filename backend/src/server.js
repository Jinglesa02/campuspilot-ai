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
const { findScheduleConflict, validatePersonalClass } = require('./timetable/validation');
const campusKnowledge = require('./data/campus-knowledge.json');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL?.split(',') || true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/v1', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7' }));
app.use('/api/v1/chat', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  handler: (_req, res) => error(res, 429, 'Too many chat requests. Please wait a few minutes and try again.', 'RATE_LIMITED'),
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const ok = (res, data, message = 'Request completed successfully', status = 200) =>
  res.status(status).json({ success: true, message, data });
const error = (res, status, message, code) =>
  res.status(status).json({ success: false, message, error: { code } });

const CHAT_AGENTS = new Set(['general', 'academic-tutor', 'coding', 'exam-preparation', 'college-information', 'career', 'research']);
const MAX_CHAT_LENGTH = 6000;

function validateChatInput(message, agentType) {
  if (typeof message !== 'string' || !message.trim()) return 'Message is required';
  if (message.length > MAX_CHAT_LENGTH) return `Message must be ${MAX_CHAT_LENGTH} characters or fewer`;
  if (agentType && !CHAT_AGENTS.has(agentType)) return 'Invalid assistant mode';
  return null;
}

async function streamChat(req, res, conversationId) {
  const { message, agentType = 'general' } = req.body;
  const validationError = validateChatInput(message, agentType);
  if (validationError) return error(res, 400, validationError, 'VALIDATION_ERROR');
  const supabase = getSupabaseAdmin();
  let targetConversationId = conversationId || req.body.conversationId;
  let targetAgent = agentType;

  if (targetConversationId) {
    const { data: conversation, error: conversationError } = await supabase.from('conversations')
      .select('id,user_id,agent_type').eq('id', targetConversationId).eq('user_id', req.profile.id).maybeSingle();
    if (conversationError) return error(res, 500, conversationError.message, 'DATABASE_ERROR');
    if (!conversation) return error(res, 404, 'Conversation not found', 'NOT_FOUND');
    if (!req.body.agentType) targetAgent = conversation.agent_type || 'general';
  } else {
    const { data: conversation, error: createError } = await supabase.from('conversations').insert({
      user_id: req.profile.id, title: message.trim().slice(0, 60), agent_type: targetAgent,
    }).select('id').single();
    if (createError) return error(res, 500, createError.message, 'DATABASE_ERROR');
    targetConversationId = conversation.id;
  }

  const { error: userMessageError } = await supabase.from('messages').insert({
    conversation_id: targetConversationId, sender: 'user', content: message.trim(),
  });
  if (userMessageError) return error(res, 500, userMessageError.message, 'DATABASE_ERROR');

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  try {
    const result = await orchestrateChat({
      profile: req.profile,
      message: message.trim(),
      agentType: targetAgent,
      timeZone: req.get('x-timezone') || 'UTC',
      signal: controller.signal,
      onToken: (text) => {
        if (!res.destroyed) res.write(`event: token\ndata: ${JSON.stringify({ text })}\n\n`);
      },
    });
    const { data: assistantMessage, error: assistantError } = await supabase.from('messages').insert({
      conversation_id: targetConversationId,
      sender: 'assistant',
      content: result.text,
      metadata: { intent: result.intent, citations: result.citations },
    }).select('id').single();
    if (assistantError) throw assistantError;
    const { error: updateError } = await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', targetConversationId);
    if (updateError) throw updateError;
    if (!res.destroyed) res.write(`event: done\ndata: ${JSON.stringify({
      conversationId: targetConversationId,
      messageId: assistantMessage.id,
      intent: result.intent,
      citations: result.citations,
    })}\n\n`);
  } catch (e) {
    console.error('Streaming chat failed:', e.message);
    if (!res.destroyed) res.write(`event: error\ndata: ${JSON.stringify({ message: 'CampusPilot could not complete this answer. Please try again.' })}\n\n`);
  } finally {
    if (!res.destroyed) res.end();
  }
}

app.get('/api/health', (_req, res) => ok(res, { status: 'healthy' }));
app.get('/api/v1/config/status', (_req, res) => ok(res, {
  supabase: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
  gemini: Boolean(process.env.GEMINI_API_KEY),
}));
app.get('/api/v1/public/campus-knowledge', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  return ok(res, campusKnowledge);
});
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
    const validationError = validateChatInput(message, agentType);
    if (validationError) return error(res, 400, validationError, 'VALIDATION_ERROR');
    const supabase = getSupabaseAdmin();
    let conversationIdToUse = conversationId;
    if (conversationIdToUse) {
      const { data: conversation, error: conversationError } = await supabase.from('conversations').select('id')
        .eq('id', conversationIdToUse).eq('user_id', req.profile.id).maybeSingle();
      if (conversationError) throw conversationError;
      if (!conversation) return error(res, 404, 'Conversation not found', 'NOT_FOUND');
    } else {
      const { data, error: createError } = await supabase.from('conversations').insert({
        user_id: req.profile.id, title: message.trim().slice(0, 60), agent_type: agentType,
      }).select().single();
      if (createError) throw createError;
      conversationIdToUse = data.id;
    }
    const { error: userMessageError } = await supabase.from('messages').insert({ conversation_id: conversationIdToUse, sender: 'user', content: message.trim() });
    if (userMessageError) throw userMessageError;
    const result = await orchestrateChat({ profile: req.profile, message: message.trim(), agentType, timeZone: req.get('x-timezone') || 'UTC' });
    const { data: assistantMessage, error: assistantError } = await supabase.from('messages').insert({
      conversation_id: conversationIdToUse, sender: 'assistant', content: result.text,
      metadata: { intent: result.intent, citations: result.citations },
    }).select('id').single();
    if (assistantError) throw assistantError;
    const { error: updateError } = await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationIdToUse);
    if (updateError) throw updateError;
    return ok(res, { conversationId: conversationIdToUse, messageId: assistantMessage.id, message: result.text, intent: result.intent, citations: result.citations });
  } catch (e) { return error(res, 500, e.message, 'AI_ERROR'); }
});

app.post('/api/v1/chat/stream', authenticate, async (req, res) => streamChat(req, res));
app.post('/api/v1/chat/conversations/:id/messages/stream', authenticate, async (req, res) => streamChat(req, res, req.params.id));

app.post('/api/v1/chat/conversations/:id/messages', authenticate, async (req, res) => {
  try {
    const { message, agentType = 'general' } = req.body;
    const validationError = validateChatInput(message, agentType);
    if (validationError) return error(res, 400, validationError, 'VALIDATION_ERROR');
    const supabase = getSupabaseAdmin();
    const { data: conversation, error: conversationError } = await supabase.from('conversations').select('*').eq('id', req.params.id).eq('user_id', req.profile.id).maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return error(res, 404, 'Conversation not found', 'NOT_FOUND');
    const { error: userMessageError } = await supabase.from('messages').insert({ conversation_id: req.params.id, sender: 'user', content: message.trim() });
    if (userMessageError) throw userMessageError;
    const result = await orchestrateChat({ profile: req.profile, message: message.trim(), agentType: agentType || conversation.agent_type, timeZone: req.get('x-timezone') || 'UTC' });
    const { data: assistantMessage, error: assistantError } = await supabase.from('messages').insert({
      conversation_id: req.params.id, sender: 'assistant', content: result.text,
      metadata: { intent: result.intent, citations: result.citations },
    }).select('id').single();
    if (assistantError) throw assistantError;
    const { error: updateError } = await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', req.params.id);
    if (updateError) throw updateError;
    return ok(res, { messageId: assistantMessage.id, message: result.text, intent: result.intent, citations: result.citations }, 'Message completed', 201);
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
  if (conversationError) return error(res, 500, conversationError.message, 'DATABASE_ERROR');
  if (!conversation) return error(res, 404, 'Conversation not found', 'NOT_FOUND');
  const { data: messages, error: messagesError } = await supabase.from('messages').select('*').eq('conversation_id', req.params.id).order('created_at');
  if (messagesError) return error(res, 500, messagesError.message, 'DATABASE_ERROR');
  const assistantIds = (messages || []).filter((message) => message.sender === 'assistant').map((message) => message.id);
  let feedbackByMessage = new Map();
  if (assistantIds.length) {
    const { data: feedback, error: feedbackError } = await supabase.from('answer_feedback').select('message_id,rating')
      .eq('user_id', req.profile.id).in('message_id', assistantIds);
    if (feedbackError) return error(res, 500, feedbackError.message, 'DATABASE_ERROR');
    feedbackByMessage = new Map((feedback || []).map((item) => [item.message_id, item]));
  }
  return ok(res, { ...conversation, messages: (messages || []).map((message) => ({ ...message, feedback: feedbackByMessage.get(message.id) || null })) });
});

app.post('/api/v1/chat/feedback', authenticate, async (req, res) => {
  const { messageId, rating } = req.body;
  const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
  if (!messageId || !['up', 'down'].includes(rating) || comment.length > 1000) {
    return error(res, 400, 'An answer and a thumbs-up/down rating are required; comments may be at most 1000 characters', 'VALIDATION_ERROR');
  }
  const supabase = getSupabaseAdmin();
  const { data: message, error: messageError } = await supabase.from('messages').select('id,conversation_id,sender')
    .eq('id', messageId).maybeSingle();
  if (messageError) return error(res, 500, messageError.message, 'DATABASE_ERROR');
  if (!message || message.sender !== 'assistant') return error(res, 404, 'Assistant answer not found', 'NOT_FOUND');
  const { data: conversation, error: conversationError } = await supabase.from('conversations').select('id')
    .eq('id', message.conversation_id).eq('user_id', req.profile.id).maybeSingle();
  if (conversationError) return error(res, 500, conversationError.message, 'DATABASE_ERROR');
  if (!conversation) return error(res, 404, 'Assistant answer not found', 'NOT_FOUND');
  const { data, error: feedbackError } = await supabase.from('answer_feedback').upsert({
    user_id: req.profile.id, message_id: message.id, rating, comment, updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,message_id' }).select().single();
  if (feedbackError) return error(res, 500, feedbackError.message, 'DATABASE_ERROR');
  return ok(res, data, 'Feedback saved');
});

app.post('/api/v1/feedback', authenticate, async (req, res) => {
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  const category = req.body.category || 'general';
  if (!message || message.length > 2000 || !['general', 'bug', 'feature', 'accessibility'].includes(category)) {
    return error(res, 400, 'Enter a message (up to 2000 characters) and choose a valid feedback category', 'VALIDATION_ERROR');
  }
  const supabase = getSupabaseAdmin();
  const { data, error: feedbackError } = await supabase.from('user_feedback')
    .insert({ user_id: req.profile.id, category, message }).select('id,category,created_at').single();
  if (feedbackError) return error(res, 500, feedbackError.message, 'DATABASE_ERROR');
  return ok(res, data, 'Feedback sent to your campus administrator', 201);
});

app.get('/api/v1/reminders', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error: remindersError } = await supabase.from('reminders').select('*')
    .eq('user_id', req.profile.id).order('remind_at').limit(100);
  if (remindersError) return error(res, 500, remindersError.message, 'DATABASE_ERROR');
  return ok(res, data || []);
});

app.post('/api/v1/reminders', authenticate, async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const details = typeof req.body.details === 'string' ? req.body.details.trim() : '';
  const category = req.body.category || 'custom';
  const remindAt = new Date(req.body.remind_at);
  if (!title || title.length > 120 || details.length > 500 || !['deadline', 'event', 'exam', 'custom'].includes(category)
    || !Number.isFinite(remindAt.getTime()) || remindAt.getTime() <= Date.now()) {
    return error(res, 400, 'Enter a reminder title, valid category, optional details, and a future date and time', 'VALIDATION_ERROR');
  }
  const supabase = getSupabaseAdmin();
  const { data, error: insertError } = await supabase.from('reminders').insert({
    user_id: req.profile.id, title, details, category, remind_at: remindAt.toISOString(),
  }).select().single();
  if (insertError) return error(res, 500, insertError.message, 'DATABASE_ERROR');
  return ok(res, data, 'Reminder created', 201);
});

app.post('/api/v1/reminders/:id/acknowledge', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error: updateError } = await supabase.from('reminders').update({ notified_at: new Date().toISOString() })
    .eq('id', req.params.id).eq('user_id', req.profile.id).is('notified_at', null).select().maybeSingle();
  if (updateError) return error(res, 500, updateError.message, 'DATABASE_ERROR');
  return ok(res, data, 'Reminder acknowledged');
});

app.delete('/api/v1/reminders/:id', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error: deleteError } = await supabase.from('reminders').delete()
    .eq('id', req.params.id).eq('user_id', req.profile.id).select().maybeSingle();
  if (deleteError) return error(res, 500, deleteError.message, 'DATABASE_ERROR');
  if (!data) return error(res, 404, 'Reminder not found', 'NOT_FOUND');
  return ok(res, null, 'Reminder deleted');
});

app.get('/api/v1/admin/feedback', authenticate, requireRole('admin'), async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const [general, answers] = await Promise.all([
    supabase.from('user_feedback').select('id,user_id,category,message,status,created_at,profiles(full_name,email)')
      .order('created_at', { ascending: false }).limit(200),
    supabase.from('answer_feedback').select('id,user_id,message_id,rating,comment,created_at,profiles(full_name,email),messages(content)')
      .order('created_at', { ascending: false }).limit(200),
  ]);
  if (general.error) return error(res, 500, general.error.message, 'DATABASE_ERROR');
  if (answers.error) return error(res, 500, answers.error.message, 'DATABASE_ERROR');
  const data = [
    ...(general.data || []),
    ...(answers.data || []).map((item) => ({
      ...item,
      category: 'AI answer',
      message: item.comment || `User rated an AI answer as ${item.rating === 'up' ? 'helpful' : 'not helpful'}.`,
      answerText: item.messages?.content || '',
      status: 'new',
    })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return ok(res, data);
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

app.get('/api/v1/timetable/personal', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error: dbError } = await supabase.from('personal_timetable').select('*')
    .eq('user_id', req.profile.id).order('day_of_week').order('start_time');
  if (dbError) return error(res, 500, dbError.message, 'DATABASE_ERROR');
  return ok(res, data || []);
});

app.post('/api/v1/timetable/personal', authenticate, async (req, res) => {
  const validated = validatePersonalClass(req.body);
  if (validated.error) return error(res, 400, validated.error, 'VALIDATION_ERROR');
  const supabase = getSupabaseAdmin();
  const { data: existing, error: listError } = await supabase.from('personal_timetable').select('*').eq('user_id', req.profile.id);
  if (listError) return error(res, 500, listError.message, 'DATABASE_ERROR');
  const conflict = findScheduleConflict(validated.value, existing || []);
  if (conflict) return error(res, 409, `This overlaps with ${conflict.subject} (${conflict.start_time.slice(0, 5)}–${conflict.end_time.slice(0, 5)}).`, 'SCHEDULE_CONFLICT');
  const { data, error: insertError } = await supabase.from('personal_timetable').insert({
    ...validated.value, user_id: req.profile.id,
  }).select().single();
  if (insertError) return error(res, 500, insertError.message, 'DATABASE_ERROR');
  return ok(res, data, 'Class added', 201);
});

app.post('/api/v1/timetable/personal/import', authenticate, async (req, res) => {
  const { entries } = req.body;
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 300) {
    return error(res, 400, 'Import must contain between 1 and 300 classes', 'VALIDATION_ERROR');
  }
  const normalized = [];
  for (const [index, entry] of entries.entries()) {
    const validated = validatePersonalClass(entry);
    if (validated.error) return error(res, 400, `Row ${index + 1}: ${validated.error}`, 'VALIDATION_ERROR');
    const conflict = findScheduleConflict(validated.value, normalized);
    if (conflict) return error(res, 409, `Rows ${index + 1} and ${normalized.indexOf(conflict) + 1} overlap`, 'SCHEDULE_CONFLICT');
    normalized.push(validated.value);
  }

  const supabase = getSupabaseAdmin();
  const { data: existing, error: listError } = await supabase.from('personal_timetable').select('*').eq('user_id', req.profile.id);
  if (listError) return error(res, 500, listError.message, 'DATABASE_ERROR');
  const conflict = normalized.find((entry) => findScheduleConflict(entry, existing || []));
  if (conflict) return error(res, 409, `Imported class ${conflict.subject} overlaps with an existing class`, 'SCHEDULE_CONFLICT');

  const { data, error: insertError } = await supabase.from('personal_timetable')
    .insert(normalized.map((entry) => ({ ...entry, user_id: req.profile.id }))).select();
  if (insertError) return error(res, 500, insertError.message, 'DATABASE_ERROR');
  return ok(res, data || [], 'Classes imported', 201);
});

app.delete('/api/v1/timetable/personal', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error: deleteError } = await supabase.from('personal_timetable').delete().eq('user_id', req.profile.id);
  if (deleteError) return error(res, 500, deleteError.message, 'DATABASE_ERROR');
  return ok(res, null, 'Personal timetable cleared');
});

app.put('/api/v1/timetable/personal/reset', authenticate, async (req, res) => {
  const { entries } = req.body;
  if (!Array.isArray(entries) || entries.length > 300) return error(res, 400, 'Reset data must contain at most 300 classes', 'VALIDATION_ERROR');
  const normalized = [];
  for (const [index, entry] of entries.entries()) {
    const validated = validatePersonalClass(entry);
    if (validated.error) return error(res, 400, `Row ${index + 1}: ${validated.error}`, 'VALIDATION_ERROR');
    const conflict = findScheduleConflict(validated.value, normalized);
    if (conflict) return error(res, 409, `Rows ${index + 1} and ${normalized.indexOf(conflict) + 1} overlap`, 'SCHEDULE_CONFLICT');
    normalized.push(validated.value);
  }
  const supabase = getSupabaseAdmin();
  const { data, error: resetError } = await supabase.rpc('replace_personal_timetable', {
    p_user_id: req.profile.id, p_entries: normalized,
  });
  if (resetError) return error(res, 500, resetError.message, 'DATABASE_ERROR');
  return ok(res, data || [], 'Personal timetable reset');
});

app.put('/api/v1/timetable/personal/:id', authenticate, async (req, res) => {
  const validated = validatePersonalClass(req.body);
  if (validated.error) return error(res, 400, validated.error, 'VALIDATION_ERROR');
  const supabase = getSupabaseAdmin();
  const { data: existing, error: listError } = await supabase.from('personal_timetable').select('*').eq('user_id', req.profile.id);
  if (listError) return error(res, 500, listError.message, 'DATABASE_ERROR');
  const conflict = findScheduleConflict(validated.value, existing || [], req.params.id);
  if (conflict) return error(res, 409, `This overlaps with ${conflict.subject} (${conflict.start_time.slice(0, 5)}–${conflict.end_time.slice(0, 5)}).`, 'SCHEDULE_CONFLICT');
  const { data, error: updateError } = await supabase.from('personal_timetable').update({
    ...validated.value, updated_at: new Date().toISOString(),
  }).eq('id', req.params.id).eq('user_id', req.profile.id).select().maybeSingle();
  if (updateError) return error(res, 500, updateError.message, 'DATABASE_ERROR');
  if (!data) return error(res, 404, 'Class not found', 'NOT_FOUND');
  return ok(res, data, 'Class updated');
});

app.delete('/api/v1/timetable/personal/:id', authenticate, async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error: deleteError } = await supabase.from('personal_timetable').delete()
    .eq('id', req.params.id).eq('user_id', req.profile.id).select().maybeSingle();
  if (deleteError) return error(res, 500, deleteError.message, 'DATABASE_ERROR');
  if (!data) return error(res, 404, 'Class not found', 'NOT_FOUND');
  return ok(res, null, 'Class deleted');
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
