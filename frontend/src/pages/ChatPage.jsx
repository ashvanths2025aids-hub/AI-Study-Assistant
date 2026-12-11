import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  FileText,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { aiApi, documentsApi } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorState from '../components/ErrorState';

export default function ChatPage() {
  const [searchParams] = useSearchParams();
  const initialDocId = searchParams.get('documentId') || '';

  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(initialDocId);
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const bottomRef = useRef(null);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docsRes, historyRes] = await Promise.all([
        documentsApi.list(),
        aiApi.getHistory(),
      ]);
      setDocuments((docsRes.data.documents || []).filter((d) => d.processingStatus === 'completed'));
      const historyList = historyRes.data.conversations || [];
      setConversations(historyList);
      if (historyList.length > 0 && !activeChatId) {
        setActiveChatId(historyList[0]._id);
        setMessages(historyList[0].messages || []);
        if (historyList[0].documentId?._id) {
          setSelectedDocId(historyList[0].documentId._id);
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load AI Study Chat.');
    } finally {
      setLoading(false);
    }
  }, [activeChatId]);

  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleStartNewChat = () => {
    setActiveChatId(null);
    setMessages([]);
  };

  const handleSelectConversation = (conv) => {
    setActiveChatId(conv._id);
    setMessages(conv.messages || []);
    setSelectedDocId(conv.documentId?._id || conv.documentId || '');
  };

  const handleDeleteConversation = async (e, convId) => {
    e.stopPropagation();
    try {
      await aiApi.deleteHistory(convId);
      const next = conversations.filter((c) => c._id !== convId);
      setConversations(next);
      if (activeChatId === convId) {
        setActiveChatId(null);
        setMessages([]);
      }
      toast.success('Conversation deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete conversation');
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || sending) return;

    const optimisticUserMsg = {
      role: 'user',
      content: trimmed,
      sources: [],
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setQuestion('');
    setSending(true);

    try {
      const { data } = await aiApi.chat({
        question: trimmed,
        documentId: selectedDocId || undefined,
        chatId: activeChatId || undefined,
        newChat: !activeChatId,
      });

      setActiveChatId(data.chatId);
      setMessages(data.chat?.messages || [...messages, optimisticUserMsg, { role: 'assistant', content: data.answer, sources: data.sources || [] }]);

      const historyRes = await aiApi.getHistory();
      setConversations(historyRes.data.conversations || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'AI chat request failed');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Preparing AI Study Chat..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadInitialData} />;
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 h-[calc(100vh-8.5rem)] min-h-[540px]">
      {/* Conversations Sidebar */}
      <aside className="card lg:col-span-4 xl:col-span-3 flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Conversations</h2>
          <button
            type="button"
            onClick={handleStartNewChat}
            className="btn-secondary py-1.5 px-2.5 text-xs"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New Chat
          </button>
        </div>

        <div className="p-3 border-b border-slate-100">
          <label className="block text-xs font-medium text-slate-500 mb-1">
            Study Material Scope
          </label>
          <select
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            className="input-field text-xs py-1.5"
          >
            <option value="">All Uploaded Documents</option>
            {documents.map((doc) => (
              <option key={doc._id} value={doc._id}>
                {doc.fileName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-400">
              No previous conversations yet. Ask a question to start!
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv._id}
                onClick={() => handleSelectConversation(conv)}
                className={`group flex items-center justify-between gap-2 rounded-lg px-3 py-2 cursor-pointer text-sm transition ${
                  activeChatId === conv._id
                    ? 'bg-indigo-50 text-indigo-700 font-medium'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate text-xs">{conv.title || 'Study Chat'}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(e, conv._id)}
                  className="opacity-0 group-hover:opacity-100 rounded p-1 text-slate-400 hover:text-rose-600 transition"
                  title="Delete chat"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="card lg:col-span-8 xl:col-span-9 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>
              RAG Grounded Mode — Answers are retrieved strictly from your uploaded documents.
            </span>
          </div>
          {documents.length === 0 ? (
            <Link to="/documents" className="text-xs font-medium text-indigo-600 hover:underline">
              Upload a document →
            </Link>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/40">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <BookOpen className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                Ask questions about your study materials
              </h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                AI Study Assistant searches your vector-indexed document chunks and cites exact
                sources for every answer.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {msg.role === 'assistant' && msg.sources?.length > 0 ? (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Retrieved Sources
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src, sIdx) => (
                          <div
                            key={sIdx}
                            title={src.snippet}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700"
                          >
                            <FileText className="h-3 w-3 text-indigo-500" />
                            <span className="font-medium">{src.fileName}</span>
                            <span className="text-slate-400">#{src.chunkIndex}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ))
          )}

          {sending ? (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl bg-white border border-slate-200 px-4 py-3 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Searching study materials & generating grounded answer...
              </div>
            </div>
          ) : null}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="border-t border-slate-100 bg-white p-4 flex gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question grounded in your uploaded documents..."
            className="input-field flex-1"
            disabled={sending}
          />
          <button
            type="submit"
            disabled={sending || !question.trim()}
            className="btn-primary shrink-0"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </section>
    </div>
  );
}

