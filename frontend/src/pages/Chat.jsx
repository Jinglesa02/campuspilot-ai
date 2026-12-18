import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, FileText, Plus, RotateCcw, Send, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api, streamApi } from '../services/api';

const QUICK_ACTIONS = [
  'What is my next class?',
  'Am I free Thursday afternoon?',
  'When is my next lab?',
  'When is my next exam?',
  'Where is my 2 PM class?',
  'Summarize an uploaded notice',
  'What deadlines are coming up?',
];

export default function Chat() {
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [agent, setAgent] = useState('general');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const bottom = useRef(null);
  const navigate = useNavigate();

  async function loadHistory() {
    try {
      setConversations(await api('/chat/conversations'));
    } catch (loadError) {
      setError(`Conversation history could not be loaded: ${loadError.message}`);
    }
  }

  useEffect(() => {
    let active = true;
    api('/chat/conversations')
      .then((data) => { if (active) setConversations(data); })
      .catch((loadError) => { if (active) setError(`Conversation history could not be loaded: ${loadError.message}`); });
    return () => { active = false; };
  }, []);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);

  function newChat() {
    setConversationId(null);
    setMessages([]);
    setError('');
    setStatus('');
  }

  async function openChat(id) {
    setConversationId(id);
    setError('');
    try {
      const data = await api(`/chat/conversations/${id}`);
      setMessages((data.messages || []).map((message) => ({
        role: message.sender === 'assistant' ? 'assistant' : 'user',
        content: message.content,
        messageId: message.id,
        citations: message.metadata?.citations || [],
        feedback: message.feedback?.rating,
      })));
    } catch (loadError) {
      setError(`This conversation could not be opened: ${loadError.message}`);
    }
  }

  async function send(event, suggestedText) {
    event?.preventDefault?.();
    const text = (typeof suggestedText === 'string' ? suggestedText : input).trim();
    if (!text || busy) return;
    if (text.length > 6000) {
      setError('Messages must be 6000 characters or fewer.');
      return;
    }
    const existingConversationId = conversationId;
    setInput('');
    setError('');
    setStatus('');
    setMessages((current) => [...current, { role: 'user', content: text }, { role: 'assistant', content: '', streaming: true }]);
    setBusy(true);
    const streamPath = existingConversationId
      ? `/chat/conversations/${existingConversationId}/messages/stream`
      : '/chat/stream';
    try {
      const result = await streamApi(streamPath, {
        method: 'POST',
        body: JSON.stringify({ message: text, agentType: agent }),
      }, (chunk) => {
        setMessages((current) => current.map((message, index) => index === current.length - 1
          ? { ...message, content: message.content + chunk }
          : message));
      });
      setConversationId(result.conversationId || existingConversationId);
      setMessages((current) => current.map((message, index) => index === current.length - 1
        ? { ...message, streaming: false, messageId: result.messageId, citations: result.citations || [] }
        : message));
      await loadHistory();
    } catch (sendError) {
      setError(`The answer could not be completed: ${sendError.message}`);
      setMessages((current) => current.map((message, index) => index === current.length - 1
        ? { ...message, streaming: false, content: message.content || 'I could not complete that answer. Please try again.' }
        : message));
    } finally {
      setBusy(false);
    }
  }

  async function submitAnswerFeedback(messageId, rating) {
    if (!messageId) return;
    setError('');
    try {
      await api('/chat/feedback', { method: 'POST', body: JSON.stringify({ messageId, rating }) });
      setMessages((current) => current.map((message) => message.messageId === messageId ? { ...message, feedback: rating } : message));
      setStatus('Thanks for your feedback.');
    } catch (feedbackError) {
      setError(`Feedback could not be saved: ${feedbackError.message}`);
    }
  }

  async function copyAnswer(text) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Answer copied.');
    } catch {
      setError('The browser could not copy this answer. Select the text and copy it manually.');
    }
  }

  const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user')?.content;

  return (
    <div className="flex h-[calc(100vh-64px)] min-h-[480px]">
      <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-white md:flex md:flex-col">
        <div className="p-3"><button type="button" onClick={newChat} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50"><Plus className="h-4 w-4" />New conversation</button></div>
        <div className="scrollbar flex-1 space-y-1 overflow-y-auto px-3 pb-3">
          {conversations.map((conversation) => <button key={conversation.id} type="button" onClick={() => openChat(conversation.id)} className={`w-full rounded-xl px-3 py-3 text-left ${conversationId === conversation.id ? 'bg-blue-50 text-blue-900' : 'text-slate-800 hover:bg-slate-50'}`}><p className="truncate text-sm font-medium">{conversation.title}</p><p className="mt-1 text-[11px] text-slate-600">{new Date(conversation.updated_at).toLocaleDateString()}</p></button>)}
          {!conversations.length && <p className="px-3 py-4 text-xs text-slate-600">Saved conversations will appear here.</p>}
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col bg-slate-50">
        <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2"><Sparkles className="h-4 w-4 shrink-0 text-violet-600" /><label htmlFor="assistant-mode" className="sr-only">Assistant mode</label><select id="assistant-mode" value={agent} onChange={(event) => setAgent(event.target.value)} className="max-w-[72vw] rounded-lg border-0 text-sm font-semibold outline-none"><option value="general">General Assistant</option><option value="academic-tutor">Academic Tutor</option><option value="coding">Coding Assistant</option><option value="exam-preparation">Exam Preparation</option><option value="college-information">College Information</option><option value="career">Career Guidance</option><option value="research">Research Assistant</option></select></div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label="Open documents" onClick={() => navigate('/documents')} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><FileText className="h-4 w-4" /></button>
            <button type="button" aria-label="Regenerate last answer" disabled={!lastUserMessage || busy} onClick={() => send(null, lastUserMessage)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><RotateCcw className="h-4 w-4" /></button>
          </div>
        </div>
        {error && <div role="alert" className="mx-3 mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:mx-5">{error}</div>}
        {status && <div role="status" className="mx-3 mt-3 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800 sm:mx-5">{status}</div>}
        <div className="scrollbar flex-1 overflow-y-auto px-3 py-5 sm:px-4 sm:py-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {!messages.length && <div className="mx-auto max-w-xl pt-6 text-center sm:pt-12"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-200"><Sparkles /></div><h1 className="mt-5 text-2xl font-bold text-slate-900">How can I help you today?</h1><p className="mt-2 text-sm text-slate-600">Ask about your personal timetable, campus records, exams, documents, or academic subjects.</p><div className="mt-6 grid gap-2 sm:grid-cols-2">{QUICK_ACTIONS.map((prompt) => <button key={prompt} type="button" onClick={() => send(null, prompt)} className="min-h-11 rounded-xl border border-slate-200 bg-white p-3 text-left text-sm text-slate-700 hover:border-blue-300 hover:text-blue-800">{prompt}</button>)}</div></div>}
            {messages.map((message, index) => <div key={message.messageId || `${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}><div className={`group relative min-w-0 max-w-[94%] rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm sm:max-w-[85%] ${message.role === 'user' ? 'rounded-tr-sm bg-blue-600 text-white' : 'rounded-tl-sm border border-slate-200 bg-white text-slate-900'}`}>
              {message.role === 'assistant' ? <div className="prose prose-sm max-w-none break-words text-slate-900"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content || (message.streaming ? 'Thinking...' : '')}</ReactMarkdown></div> : <p className="whitespace-pre-wrap break-words">{message.content}</p>}
              {message.role === 'assistant' && message.citations?.length > 0 && <div className="mt-3 border-t border-slate-200 pt-2"><p className="text-xs font-semibold text-slate-700">Sources</p>{message.citations.map((citation) => <p key={`${citation.documentId}-${citation.index}`} className="mt-1 text-xs text-slate-600"><b>[Source {citation.index}]</b> {citation.fileName}{citation.excerpt ? ` — ${citation.excerpt}` : ''}</p>)}</div>}
              {message.role === 'assistant' && !message.streaming && <div className="mt-2 flex items-center gap-2 print:hidden">
                <button type="button" onClick={() => copyAnswer(message.content)} aria-label="Copy answer" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs text-slate-600 hover:bg-slate-100"><Copy className="h-3 w-3" />Copy</button>
                {message.messageId && <><button type="button" aria-label="Helpful answer" aria-pressed={message.feedback === 'up'} onClick={() => submitAnswerFeedback(message.messageId, 'up')} className={`rounded-lg p-2 hover:bg-green-50 ${message.feedback === 'up' ? 'text-green-700' : 'text-slate-600'}`}><ThumbsUp className="h-4 w-4" /></button><button type="button" aria-label="Not helpful answer" aria-pressed={message.feedback === 'down'} onClick={() => submitAnswerFeedback(message.messageId, 'down')} className={`rounded-lg p-2 hover:bg-red-50 ${message.feedback === 'down' ? 'text-red-700' : 'text-slate-600'}`}><ThumbsDown className="h-4 w-4" /></button></>}
              </div>}
            </div></div>)}
            {busy && messages.at(-1)?.content && <p role="status" className="text-xs text-slate-600">CampusPilot is responding...</p>}
            <div ref={bottom} />
          </div>
        </div>
        <form onSubmit={send} className="border-t border-slate-200 bg-white p-3">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
            <textarea aria-label="Message CampusPilot" maxLength={6000} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } }} rows={1} placeholder="Message CampusPilot..." className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-slate-900 outline-none" />
            <span className="pb-2 text-[10px] text-slate-600">{input.length}/6000</span>
            <button type="submit" disabled={!input.trim() || busy} aria-label="Send message" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white disabled:bg-slate-400"><Send className="h-4 w-4" /></button>
          </div>
        </form>
      </main>
    </div>
  );
}
