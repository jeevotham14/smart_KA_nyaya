import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  AlertCircle, ArrowDown, Check, CheckCheck, ClipboardList, Copy, Download,
  FileText, Loader2, Lock, MessageSquare, Search, Send, Shield, Sparkles, X
} from 'lucide-react';
import { consultationApi, getApiError } from '../services/api.js';

const POLL_INTERVAL_MS = 5000;
const MAX_MESSAGE_LENGTH = 4000;

function dayKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function formatDayLabel(iso, isKn) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const dk = d.toDateString();
  if (dk === today.toDateString()) return isKn ? 'ಇಂದು' : 'Today';
  if (dk === yesterday.toDateString()) return isKn ? 'ನಿನ್ನೆ' : 'Yesterday';
  return d.toLocaleDateString(isKn ? 'kn-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function ConsultationChat({
  appointmentId,
  currentUserId,
  isAdvocateViewer = false,
  allowsChat,
  isKn = false,
  counterpartName = '',
  legalCategory = '',
  appointmentStatus = '',
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [exportingTxt, setExportingTxt] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Plan A UX states
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  // Plan C AI Co-Pilot states
  const [aiLoading, setAiLoading] = useState(''); // '', 'summary', 'tasks', 'replies'
  const [summaryData, setSummaryData] = useState(null);
  const [tasksData, setTasksData] = useState(null);
  const [replySuggestions, setReplySuggestions] = useState([]);
  const [copiedTasks, setCopiedTasks] = useState(false);

  const scrollContainerRef = useRef(null);
  const bottomRef = useRef(null);
  const prevCountRef = useRef(0);

  const languageName = isKn ? 'Kannada' : 'English';

  const quickChips = useMemo(() => {
    if (isAdvocateViewer) {
      return isKn
        ? [
            'ದಯವಿಟ್ಟು ಸಂಬಂಧಿತ ದಾಖಲೆಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
            'ನಾನು ನಿಮ್ಮ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿದ್ದೇನೆ.',
            'ಸಮಾಲೋಚನೆಯ ಸಮಯವನ್ನು ದೃಢೀಕರಿಸುತ್ತೇನೆ.',
          ]
        : [
            'Please upload the supporting documents for review.',
            'I have reviewed your case summary.',
            'Let us confirm the notice timeline during our slot.',
          ];
    }
    return isKn
      ? [
          'ನಾನು ದಾಖಲೆಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ್ದೇನೆ.',
          'ಮುಂದಿನ ಕಾನೂನು ಕ್ರಮಗಳು ಯಾವುವು?',
          'ಯಾವ ಪುರಾವೆಗಳನ್ನು ಸಿದ್ಧವಾಗಿಟ್ಟುಕೊಳ್ಳಬೇಕು?',
        ]
      : [
          'I uploaded the supporting document.',
          'What proof do you need next?',
          'Can we confirm our appointment time?',
        ];
  }, [isAdvocateViewer, isKn]);

  const fetchMessages = useCallback(async ({ silent = false } = {}) => {
    if (!allowsChat || !appointmentId) return;
    try {
      if (!silent) setLoading(true);
      const data = await consultationApi.listMessages(appointmentId);
      setMessages(Array.isArray(data) ? data : []);
      if (!silent) setError('');
    } catch (err) {
      if (!silent) setError(getApiError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [appointmentId, allowsChat]);

  useEffect(() => {
    if (!allowsChat) {
      setMessages([]);
      return;
    }
    fetchMessages();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchMessages({ silent: true });
      }
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [allowsChat, fetchMessages]);

  useEffect(() => {
    if (messages.length > prevCountRef.current && !searchQuery.trim()) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevCountRef.current = messages.length;
  }, [messages.length, searchQuery]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowJumpToLatest(distanceFromBottom > 120);
  };

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    setShowJumpToLatest(false);
  };

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        (m.message_text || '').toLowerCase().includes(q) ||
        (m.sender_name || '').toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  const groupedItems = useMemo(() => {
    const items = [];
    let lastDay = '';
    for (const msg of filteredMessages) {
      const dk = dayKey(msg.created_at);
      if (dk && dk !== lastDay) {
        items.push({ type: 'day', key: `day-${dk}`, label: formatDayLabel(msg.created_at, isKn) });
        lastDay = dk;
      }
      items.push({ type: 'msg', key: msg.id, msg });
    }
    return items;
  }, [filteredMessages, isKn]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    try {
      setSending(true);
      setError('');
      const created = await consultationApi.sendMessage(appointmentId, text);
      setMessages((prev) => [...prev, created]);
      setDraft('');
      setReplySuggestions([]);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleExportTxt = async () => {
    try {
      setExportingTxt(true);
      setError('');
      await consultationApi.exportChatTranscript(appointmentId);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setExportingTxt(false);
    }
  };

  const handleExportPdf = async () => {
    try {
      setExportingPdf(true);
      setError('');
      await consultationApi.exportChatPdf(appointmentId);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSummarize = async () => {
    try {
      setAiLoading('summary');
      setError('');
      const res = await consultationApi.summarizeChat(appointmentId, languageName);
      setSummaryData(res);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setAiLoading('');
    }
  };

  const handleExtractTasks = async () => {
    try {
      setAiLoading('tasks');
      setError('');
      const res = await consultationApi.extractChatTasks(appointmentId, languageName);
      setTasksData(res);
      setCopiedTasks(false);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setAiLoading('');
    }
  };

  const handleSuggestReplies = async () => {
    try {
      setAiLoading('replies');
      setError('');
      const res = await consultationApi.suggestChatReplies(appointmentId, languageName);
      setReplySuggestions(res?.suggestions || []);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setAiLoading('');
    }
  };

  const handleCopyTasks = async () => {
    if (!tasksData?.tasks?.length) return;
    const text = tasksData.tasks
      .map((t, i) => `${i + 1}. [${t.owner}] ${t.title}${t.due_hint ? ` (${t.due_hint})` : ''}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTasks(true);
      setTimeout(() => setCopiedTasks(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const formatTimestamp = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString(isKn ? 'kn-IN' : 'en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="mb-8 rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-line dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-legalGold/10 flex items-center justify-center text-legalGold shrink-0">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-navy-900 dark:text-white">
                {isKn ? 'ವಕೀಲರೊಂದಿಗೆ ಖಾಸಗಿ ಚಾಟ್' : 'Private Consultation Chat'}
              </h2>
              {legalCategory && (
                <span className="rounded-full bg-paper-alt dark:bg-navy-800 border border-line dark:border-slate-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink-muted dark:text-slate-300">
                  {legalCategory}
                </span>
              )}
              {appointmentStatus && (
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  {appointmentStatus}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-subtle mt-0.5">
              {isKn
                ? 'ಎಲ್ಲಾ ಸಂದೇಶಗಳು ಶಾಶ್ವತವಾಗಿ ಸುರಕ್ಷಿತವಾಗಿ ಸಂಗ್ರಹಿಸಲಾಗುತ್ತದೆ • AI Co-Pilot ಲಭ್ಯವಿದೆ'
                : 'Permanent encrypted-access record • Gemini & Groq AI Co-Pilot built in'}
            </p>
          </div>
        </div>

        {allowsChat && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="toggle-chat-search-btn"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong dark:border-slate-700 bg-paper dark:bg-navy-800 px-3 py-2 text-xs font-semibold text-ink dark:text-slate-200 hover:bg-paper-alt dark:hover:bg-navy-700 transition-all"
              title="Search messages"
            >
              <Search className="h-3.5 w-3.5" />
              {isKn ? 'ಹುಡುಕಿ' : 'Search'}
            </button>

            <button
              type="button"
              id="export-chat-pdf-btn"
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-xs font-bold text-paper hover:bg-navy-800 transition-all disabled:opacity-50"
            >
              {exportingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
              {isKn ? 'PDF ದಾಖಲೆ' : 'PDF Record'}
            </button>

            <button
              type="button"
              id="export-chat-btn"
              onClick={handleExportTxt}
              disabled={exportingTxt}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong dark:border-slate-700 bg-paper dark:bg-navy-800 px-3 py-2 text-xs font-bold text-ink dark:text-slate-200 hover:bg-paper-alt dark:hover:bg-navy-700 transition-all disabled:opacity-50"
            >
              {exportingTxt ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              TXT
            </button>
          </div>
        )}
      </div>

      {/* Locked State */}
      {!allowsChat && (
        <div className="my-6 rounded-xl bg-amber-500/10 border border-amber-500/30 p-5 flex items-start gap-4">
          <Lock className="h-6 w-6 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-sm text-amber-900 dark:text-amber-200">
              {isKn ? 'ಚಾಟ್ ಲಾಕ್ ಆಗಿದೆ' : 'Advocate Chat Unlocks After Confirmation'}
            </h4>
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
              {isKn
                ? 'ವಕೀಲರು ನಿಮ್ಮ ಸಮಾಲೋಚನೆ ವಿನಂತಿಯನ್ನು ದೃಢೀಕರಿಸಿದ (CONFIRMED) ನಂತರ ಇಲ್ಲಿ ನೇರವಾಗಿ ಚಾಟ್ ಮಾಡಬಹುದು.'
                : 'Direct messaging with your advocate opens once this consultation is CONFIRMED. Your complete chat history, AI summaries, and PDF record will be preserved here.'}
            </p>
          </div>
        </div>
      )}

      {/* Active Chat */}
      {allowsChat && (
        <div className="mt-4">
          {/* AI Co-Pilot Toolbar (Plan C) */}
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-legalGold/30 bg-legalGold/5 px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-legalGold mr-1">
              <Sparkles className="h-3.5 w-3.5" />
              AI Co-Pilot
            </span>
            <button
              type="button"
              id="ai-summarize-chat-btn"
              onClick={handleSummarize}
              disabled={aiLoading !== '' || messages.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-navy-800 border border-line dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-navy-900 dark:text-white hover:border-legalGold transition-all disabled:opacity-50"
            >
              {aiLoading === 'summary' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-legalGold" /> : <Sparkles className="h-3.5 w-3.5 text-legalGold" />}
              {isKn ? 'ಸಾರಾಂಶ (Gemini)' : 'Summarize Chat'}
            </button>
            <button
              type="button"
              id="ai-extract-tasks-btn"
              onClick={handleExtractTasks}
              disabled={aiLoading !== '' || messages.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-navy-800 border border-line dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-navy-900 dark:text-white hover:border-legalGold transition-all disabled:opacity-50"
            >
              {aiLoading === 'tasks' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-legalGold" /> : <ClipboardList className="h-3.5 w-3.5 text-legalGold" />}
              {isKn ? 'ಕಾರ್ಯಗಳನ್ನು ಪಟ್ಟಿ ಮಾಡಿ (Groq)' : 'Extract Tasks'}
            </button>
            <button
              type="button"
              id="ai-suggest-replies-btn"
              onClick={handleSuggestReplies}
              disabled={aiLoading !== ''}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-navy-800 border border-line dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-navy-900 dark:text-white hover:border-legalGold transition-all disabled:opacity-50"
            >
              {aiLoading === 'replies' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-legalGold" /> : <MessageSquare className="h-3.5 w-3.5 text-legalGold" />}
              {isKn ? 'ಸ್ಮಾರ್ಟ್ ಉತ್ತರಗಳು' : 'Smart Replies'}
            </button>
          </div>

          {/* AI Summary Panel */}
          {summaryData && (
            <div className="mb-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 text-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 font-bold text-navy-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-sky-600" />
                  {isKn ? 'AI ಚಾಟ್ ಸಾರಾಂಶ' : 'AI Case Notes Summary'}
                  <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    {summaryData.provider}
                  </span>
                </div>
                <button onClick={() => setSummaryData(null)} className="text-ink-subtle hover:text-ink">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-ink dark:text-slate-200 leading-relaxed mb-2">{summaryData.summary}</p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {summaryData.key_facts?.length > 0 && (
                  <div>
                    <p className="font-bold text-[10px] uppercase tracking-wider text-ink-subtle mb-1">Key Facts</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-ink-muted dark:text-slate-300">
                      {summaryData.key_facts.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
                {summaryData.advice_given?.length > 0 && (
                  <div>
                    <p className="font-bold text-[10px] uppercase tracking-wider text-ink-subtle mb-1">Advice Given</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-ink-muted dark:text-slate-300">
                      {summaryData.advice_given.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
                {summaryData.pending_documents?.length > 0 && (
                  <div>
                    <p className="font-bold text-[10px] uppercase tracking-wider text-ink-subtle mb-1">Pending Documents</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-ink-muted dark:text-slate-300">
                      {summaryData.pending_documents.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
                {summaryData.deadlines?.length > 0 && (
                  <div>
                    <p className="font-bold text-[10px] uppercase tracking-wider text-ink-subtle mb-1">Deadlines / Timelines</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-ink-muted dark:text-slate-300">
                      {summaryData.deadlines.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AI Action Tasks Panel */}
          {tasksData && (
            <div className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 font-bold text-navy-900 dark:text-white">
                  <ClipboardList className="h-4 w-4 text-emerald-600" />
                  {isKn ? 'ಗುರುತಿಸಲಾದ ಕಾರ್ಯಗಳು' : 'Extracted Follow-Up Tasks'}
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {tasksData.provider}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyTasks}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-white dark:bg-navy-800 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedTasks ? 'Copied!' : 'Copy'}
                  </button>
                  <button onClick={() => setTasksData(null)} className="text-ink-subtle hover:text-ink">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <ul className="space-y-1.5">
                {(tasksData.tasks || []).map((task, idx) => (
                  <li
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-navy-800 border border-line dark:border-slate-700 px-3 py-2"
                  >
                    <span className="font-medium text-ink dark:text-slate-100">{task.title}</span>
                    <div className="flex items-center gap-1.5 text-[10px] font-bold">
                      <span className="rounded bg-legalGold/15 text-legalGold px-1.5 py-0.5 uppercase">
                        {task.owner}
                      </span>
                      {task.due_hint && (
                        <span className="rounded bg-navy-100 dark:bg-navy-700 text-ink-muted dark:text-slate-300 px-1.5 py-0.5">
                          {task.due_hint}
                        </span>
                      )}
                      {task.priority && (
                        <span className={`rounded px-1.5 py-0.5 uppercase ${
                          task.priority === 'high'
                            ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                            : 'bg-slate-200/70 dark:bg-slate-700 text-ink-muted dark:text-slate-300'
                        }`}>
                          {task.priority}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* In-chat Search Bar (Plan A) */}
          {searchOpen && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-line-strong dark:border-slate-700 bg-paper dark:bg-navy-800 px-3 py-2">
              <Search className="h-4 w-4 text-ink-subtle shrink-0" />
              <input
                type="text"
                id="consultation-chat-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isKn ? 'ಸಂದೇಶಗಳಲ್ಲಿ ಹುಡುಕಿ...' : 'Search messages or sender...'}
                className="flex-1 bg-transparent text-sm text-ink dark:text-white focus:outline-none"
                autoFocus
              />
              {searchQuery && (
                <span className="text-[11px] text-ink-subtle">
                  {filteredMessages.length} match{filteredMessages.length === 1 ? '' : 'es'}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                className="text-ink-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {error && (
            <div className="mb-3 rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Privacy Banner */}
          <div className="mb-3 rounded-lg bg-navy-50 dark:bg-navy-800/70 border border-line dark:border-slate-700 px-3 py-2 text-[11px] text-ink-muted dark:text-slate-300 flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-legalGold shrink-0" />
            <span>
              {isKn
                ? 'ಗೌಪ್ಯತಾ ಸೂಚನೆ: ಈ ಸಂಭಾಷಣೆ ದಾಖಲೆಗಾಗಿ ಉಳಿಸಲ್ಪಡುತ್ತದೆ. ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಅಥವಾ OTP ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.'
                : 'Permanent Record: Messages are timestamped and saved. Never share passwords, OTPs, or bank PINs.'}
            </span>
          </div>

          {/* Messages Container */}
          <div className="relative">
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              id="consultation-chat-messages"
              className="h-80 overflow-y-auto rounded-xl border border-line dark:border-slate-800 bg-paper dark:bg-navy-950/60 p-4 space-y-3"
            >
              {loading ? (
                <div className="h-full flex items-center justify-center text-ink-subtle text-sm gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-legalGold" />
                  {isKn ? 'ಸಂದೇಶಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…' : 'Loading chat record…'}
                </div>
              ) : groupedItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <MessageSquare className="h-9 w-9 text-ink-subtle/70" />
                  <p className="mt-2 text-sm font-semibold text-navy-900 dark:text-white">
                    {searchQuery
                      ? (isKn ? 'ಹೊಂದಾಣಿಕೆಯ ಸಂದೇಶಗಳಿಲ್ಲ' : 'No matching messages')
                      : (isKn ? 'ಇನ್ನೂ ಯಾವುದೇ ಸಂದೇಶಗಳಿಲ್ಲ' : 'No messages yet')}
                  </p>
                  {!searchQuery && (
                    <p className="mt-1 text-xs text-ink-subtle max-w-sm">
                      {isKn
                        ? 'ಕೆಳಗಿನ ತ್ವರಿತ ಬಟನ್‌ಗಳನ್ನು ಬಳಸಿ ಅಥವಾ ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಬರೆಯಿರಿ.'
                        : `Start the conversation${counterpartName ? ` with ${counterpartName}` : ''} or tap a quick starter below.`}
                    </p>
                  )}
                </div>
              ) : (
                groupedItems.map((item) => {
                  if (item.type === 'day') {
                    return (
                      <div key={item.key} className="flex items-center justify-center my-2">
                        <span className="rounded-full bg-white dark:bg-navy-800 border border-line dark:border-slate-700 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                          {item.label}
                        </span>
                      </div>
                    );
                  }
                  const { msg } = item;
                  const isMine = currentUserId && msg.sender_user_id === currentUserId;
                  return (
                    <div
                      key={item.key}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-ink-subtle">
                        <span className="font-semibold text-ink-muted dark:text-slate-300">
                          {msg.sender_name || (msg.sender_role === 'ADVOCATE' ? 'Advocate' : 'Citizen')}
                        </span>
                        <span className="rounded bg-legalGold/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-legalGold">
                          {msg.sender_role}
                        </span>
                      </div>

                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
                          isMine
                            ? 'bg-ink text-paper rounded-br-sm'
                            : 'bg-white dark:bg-navy-800 text-ink dark:text-slate-100 border border-line dark:border-slate-700 rounded-bl-sm'
                        }`}
                      >
                        {msg.message_text}
                      </div>

                      <div className="mt-1 px-1 flex items-center gap-1 text-[10px] text-ink-subtle">
                        <span>{formatTimestamp(msg.created_at)}</span>
                        {isMine && (
                          msg.read_at ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400" title="Read">
                              <CheckCheck className="h-3 w-3" /> {isKn ? 'ಓದಲಾಗಿದೆ' : 'Read'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5" title="Sent">
                              <Check className="h-3 w-3" /> {isKn ? 'ಕಳುಹಿಸಲಾಗಿದೆ' : 'Sent'}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {showJumpToLatest && (
              <button
                type="button"
                onClick={scrollToBottom}
                className="absolute bottom-3 right-4 inline-flex items-center gap-1 rounded-full bg-ink text-paper px-3 py-1.5 text-[11px] font-bold shadow-md hover:bg-navy-800"
              >
                <ArrowDown className="h-3 w-3" />
                {isKn ? 'ಹೊಸ ಸಂದೇಶ' : 'Latest'}
              </button>
            )}
          </div>

          {/* AI Smart Reply Pills */}
          {replySuggestions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {replySuggestions.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setDraft(s)}
                  className="text-left rounded-xl border border-legalGold/40 bg-legalGold/10 px-3 py-1.5 text-xs text-navy-900 dark:text-white hover:bg-legalGold/20 transition-all"
                >
                  <Sparkles className="h-3 w-3 text-legalGold inline mr-1" />
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Quick Legal Starter Chips (Plan A) */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {quickChips.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setDraft(chip)}
                className="rounded-full border border-line dark:border-slate-700 bg-paper dark:bg-navy-800 px-3 py-1 text-[11px] text-ink-muted dark:text-slate-300 hover:border-legalGold hover:text-navy-900 dark:hover:text-white transition-all"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form onSubmit={handleSend} className="mt-3 flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <textarea
                id="consultation-chat-input"
                rows={2}
                maxLength={MAX_MESSAGE_LENGTH}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isKn
                    ? 'ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಬರೆಯಿರಿ… (ಕಳುಹಿಸಲು Enter ಒತ್ತಿ)'
                    : 'Write a message… (Enter to send, Shift+Enter for new line)'
                }
                className="flex-1 resize-none rounded-xl border border-line-strong dark:border-slate-700 bg-paper dark:bg-navy-800 px-3.5 py-2.5 text-sm text-ink dark:text-white placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-legalGold/50"
              />
              <button
                type="submit"
                id="consultation-chat-send-btn"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink px-4 py-3 text-sm font-bold text-paper hover:bg-navy-800 transition-all disabled:opacity-50 shrink-0"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>{isKn ? 'ಕಳುಹಿಸಿ' : 'Send'}</span>
              </button>
            </div>
            {draft.length > 3500 && (
              <p className="text-[11px] text-ink-subtle text-right">
                {draft.length} / {MAX_MESSAGE_LENGTH}
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
