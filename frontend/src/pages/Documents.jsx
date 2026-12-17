import { useEffect, useState } from 'react';
import { FileText, Search, Trash2, UploadCloud } from 'lucide-react';
import { api } from '../services/api';

export default function Documents() {
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');

  async function load() {
    setLoading(true);
    try {
      setDocuments(await api('/documents'));
      setLoadError('');
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function upload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    try {
      await api('/documents/upload', { method: 'POST', body: form });
      await load();
    } catch (error) {
      alert(error.message);
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  }

  async function ask(event) {
    event.preventDefault();
    if (!selected || !question.trim()) return;
    try {
      setAnswer('Searching document...');
      const data = await api(`/documents/${selected.id}/query`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      });
      setAnswer(data.answer);
    } catch (error) {
      setAnswer(error.message);
    }
  }

  async function remove(document) {
    if (!confirm('Delete this document?')) return;
    try {
      await api(`/documents/${document.id}`, { method: 'DELETE' });
      await load();
      if (selected?.id === document.id) setSelected(null);
    } catch (error) {
      alert(error.message);
    }
  }

  const normalizedQuery = query.toLowerCase();
  const filtered = documents.filter((document) =>
    (document.title || document.file_name || '').toLowerCase().includes(normalizedQuery),
  );

  return (
    <div className="mx-auto max-w-7xl p-4 lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">Knowledge base</p>
          <h1 className="mt-1 text-2xl font-bold lg:text-3xl">Documents</h1>
        </div>
        <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">
          <UploadCloud className="h-4 w-4" />
          {uploading ? 'Processing...' : 'Upload document'}
          <input type="file" accept=".pdf,.docx,.txt" onChange={upload} className="hidden" />
        </label>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_380px]">
        <section>
          <div className="relative mb-3">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search documents"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400"
            />
          </div>
          <div className="space-y-2">
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-400">Loading documents...</div>
            ) : loadError ? (
              <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <p>Could not load documents: {loadError}</p>
                <button onClick={load} className="mt-3 font-semibold underline">Retry</button>
              </div>
            ) : (
              filtered.map((document) => (
                <button
                  key={document.id}
                  onClick={() => {
                    setSelected(document);
                    setAnswer('');
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left ${
                    selected?.id === document.id ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-red-50 text-red-600">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{document.title || document.file_name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {document.file_type?.replace('application/', '') || 'document'} • {document.processing_status}
                    </p>
                  </div>
                  <span
                    onClick={(event) => {
                      event.stopPropagation();
                      void remove(document);
                    }}
                    role="button"
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </span>
                </button>
              ))
            )}
            {!loading && !loadError && !filtered.length && (
              <div className="rounded-2xl border border-dashed border-slate-200 py-16 text-center text-sm text-slate-400">
                No documents yet
              </div>
            )}
          </div>
        </section>

        <aside className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Ask a document</h2>
          {selected ? (
            <>
              <p className="mt-2 truncate text-xs text-slate-500">Source: {selected.file_name}</p>
              <form onSubmit={ask} className="mt-4">
                <textarea
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="Ask about this document..."
                  className="h-28 w-full resize-none rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-400"
                />
                <button className="mt-2 h-10 w-full rounded-xl bg-blue-600 text-sm font-semibold text-white">
                  Ask AI
                </button>
              </form>
              {answer && (
                <div className="mt-4 max-h-72 overflow-y-auto rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">
                  {answer}
                </div>
              )}
            </>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-400">
              Select a document to ask questions
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
