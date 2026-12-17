import { useEffect, useRef, useState } from 'react';
import { Copy, Paperclip, Plus, RotateCcw, Send, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../services/api';

export default function Chat() {
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [agent, setAgent] = useState('general');
  const [busy, setBusy] = useState(false);
  const bottom = useRef(null);
  async function loadHistory() { try { setConversations(await api('/chat/conversations')); } catch {} }
  useEffect(()=>{ loadHistory(); },[]);
  useEffect(()=>{ bottom.current?.scrollIntoView({behavior:'smooth'}); },[messages,busy]);
  async function newChat() { setConversationId(null); setMessages([]); }
  async function openChat(id) {
    setConversationId(id);
    try { const data=await api(`/chat/conversations/${id}`); setMessages((data.messages||[]).map(m=>({role:m.sender==='assistant'?'assistant':'user',content:m.content,meta:m.metadata}))); } catch {}
  }
  async function send(e) {
    e?.preventDefault?.();
    if (!input.trim() || busy) return;
    const text=input.trim(); setInput('');
    setMessages(m=>[...m,{role:'user',content:text}]); setBusy(true);
    try {
      const data=await api('/chat',{method:'POST',body:JSON.stringify({message:text,conversationId,agentType:agent})});
      setConversationId(data.conversationId);
      setMessages(m=>[...m,{role:'assistant',content:data.message,citations:data.citations}]);
      await loadHistory();
    } catch (e) { setMessages(m=>[...m,{role:'assistant',content:`I couldn’t complete that request: ${e.message}`}]);}
    finally { setBusy(false); }
  }
  return (
    <div className="flex h-[calc(100vh-64px)]">
      <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-white md:flex md:flex-col"><div className="p-3"><button onClick={newChat} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50"><Plus className="h-4 w-4"/>New conversation</button></div><div className="scrollbar flex-1 space-y-1 overflow-y-auto px-3 pb-3">{conversations.map(c=><button key={c.id} onClick={()=>openChat(c.id)} className={`w-full rounded-xl px-3 py-3 text-left ${conversationId===c.id?'bg-blue-50':'hover:bg-slate-50'}`}><p className="truncate text-sm font-medium">{c.title}</p><p className="mt-1 text-[11px] text-slate-400">{new Date(c.updated_at).toLocaleDateString()}</p></button>)}</div></aside>
      <main className="flex min-w-0 flex-1 flex-col bg-slate-50">
        <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4"><div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-violet-600"/><select value={agent} onChange={e=>setAgent(e.target.value)} className="rounded-lg border-0 text-sm font-semibold outline-none"><option value="general">General Assistant</option><option value="academic-tutor">Academic Tutor</option><option value="coding">Coding Assistant</option><option value="exam-preparation">Exam Preparation</option><option value="college-information">College Information</option><option value="career">Career Guidance</option><option value="research">Research Assistant</option></select></div><button aria-label="Regenerate" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><RotateCcw className="h-4 w-4"/></button></div>
        <div className="scrollbar flex-1 overflow-y-auto px-4 py-6"><div className="mx-auto max-w-3xl space-y-5">
          {!messages.length && <div className="mx-auto max-w-xl pt-16 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-200"><Sparkles/></div><h1 className="mt-5 text-2xl font-bold">How can I help you today?</h1><p className="mt-2 text-sm text-slate-500">Ask about classes, attendance, exams, documents, or academic subjects.</p><div className="mt-6 grid gap-2 sm:grid-cols-2">{['What is my attendance?','What classes do I have today?','Explain operating system deadlocks','Generate DBMS practice questions'].map(q=><button key={q} onClick={()=>setInput(q)} className="rounded-xl border border-slate-200 bg-white p-3 text-left text-sm text-slate-600 hover:border-blue-300">{q}</button>)}</div></div>}
          {messages.map((m,i)=><div key={i} className={`flex ${m.role==='user'?'justify-end':'justify-start'}`}><div className={`group relative max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm ${m.role==='user'?'rounded-tr-sm bg-blue-600 text-white':'rounded-tl-sm border border-slate-200 bg-white text-slate-800'}`}>{m.role==='assistant' ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown> : m.content}{m.role==='assistant' && <button onClick={()=>navigator.clipboard.writeText(m.content)} className="mt-2 hidden items-center gap-1 text-xs text-slate-400 group-hover:flex"><Copy className="h-3 w-3"/>Copy</button>}</div></div>)}
          {busy && <div className="flex"><div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-400">Thinking<span className="animate-pulse">...</span></div></div>}<div ref={bottom}/>
        </div></div>
        <form onSubmit={send} className="border-t border-slate-200 bg-white p-3"><div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100"><button type="button" aria-label="Attach file" className="rounded-xl p-2 text-slate-400 hover:bg-white"><Paperclip className="h-5 w-5"/></button><textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}} rows={1} placeholder="Message CampusPilot..." className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 outline-none"/><button disabled={!input.trim()||busy} className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-white disabled:bg-slate-300"><Send className="h-4 w-4"/></button></div></form>
      </main>
    </div>
  );
}
