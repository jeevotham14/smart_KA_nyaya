import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Check, CheckCheck, Download, Loader2, Lock, MessageSquare, Send, Shield, AlertCircle
} from 'lucide-react';
import { consultationApi, getApiError } from '../services/api.js';

const POLL_INTERVAL_MS = 5000;
const MAX_MESSAGE_LENGTH = 4000;

export default function ConsultationChat({
  appointmentId,
  currentUserId,
  allowsChat,
  isKn = false,
  counterpartName = '',
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const bottomRef = useRef(null);
  const prevCountRef = useRef(0);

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
    if (messages.length > prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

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

  const handleExport = async () => {
    try {
      setExporting(true);
      setError('');
      await consultationApi.exportChatTranscript(appointmentId);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setExporting(false);
    }
  };

  const formatTimestamp = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString(isKn ? 'kn-IN' : 'en-IN', {
        day: '2-digit',
        month: 'short',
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-line dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-legalGold/10 flex items-center justify-center text-legalGold">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-navy-900 dark:text-white">
              {isKn ? 'ವಕೀಲರೊಂದಿಗೆ ಖಾಸಗಿ ಚಾಟ್' : 'Private Consultation Chat'}
            </h2>
            <p className="text-xs text-ink-subtle">
              {isKn
                ? 'ಎಲ್ಲಾ ಸಂದೇಶಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಸುರಕ್ಷಿತವಾಗಿ ಸಂಗ್ರಹಿಸಲಾಗುತ್ತದೆ'
                : 'All messages are permanently recorded and accessible only to you and your advocate'}
            </p>
          </div>
        </div>

        {allowsChat && (
          <button
            type="button"
            id="export-chat-btn"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-xl border border-line-strong dark:border-slate-700 bg-paper dark:bg-navy-800 px-3.5 py-2 text-xs font-bold text-ink dark:text-slate-200 hover:bg-paper-alt dark:hover:bg-navy-700 transition-all disabled:opacity-50"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {isKn ? 'ಚಾಟ್ ದಾಖಲೆ ಡೌನ್‌ಲೋಡ್' : 'Download Chat Record'}
          </button>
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
                ? 'ವಕೀಲರು ನಿಮ್ಮ ಸಮಾಲೋಚನೆ ವಿನಂತಿಯನ್ನು ದೃಢೀಕರಿಸಿದ (CONFIRMED) ನಂತರ ಇಲ್ಲಿ ನೇರವಾಗಿ ಚಾಟ್ ಮಾಡಬಹುದು ಮತ್ತು ಎಲ್ಲಾ ದಾಖಲೆಗಳನ್ನು ಇಟ್ಟುಕೊಳ್ಳಬಹುದು.'
                : 'Direct messaging with your advocate opens once this consultation is CONFIRMED. Your complete chat history will be preserved here for reference.'}
            </p>
          </div>
        </div>
      )}

      {/* Active Chat */}
      {allowsChat && (
        <div className="mt-5">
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
                ? 'ಗೌಪ್ಯತಾ ಸೂಚನೆ: ಈ ಸಂಭಾಷಣೆ ದಾಖಲೆಗಾಗಿ ಉಳಿಸಲ್ಪಡುತ್ತದೆ. ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಅಥವಾ ಬ್ಯಾಂಕ್ PIN ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.'
                : 'Permanent Record: Messages sent here are saved with timestamps. Do not share passwords, OTPs, or bank PINs.'}
            </span>
          </div>

          {/* Messages Container */}
          <div
            id="consultation-chat-messages"
            className="h-80 overflow-y-auto rounded-xl border border-line dark:border-slate-800 bg-paper dark:bg-navy-950/60 p-4 space-y-3"
          >
            {loading ? (
              <div className="h-full flex items-center justify-center text-ink-subtle text-sm gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-legalGold" />
                {isKn ? 'ಸಂದೇಶಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…' : 'Loading chat record…'}
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <MessageSquare className="h-9 w-9 text-ink-subtle/70" />
                <p className="mt-2 text-sm font-semibold text-navy-900 dark:text-white">
                  {isKn ? 'ಇನ್ನೂ ಯಾವುದೇ ಸಂದೇಶಗಳಿಲ್ಲ' : 'No messages yet'}
                </p>
                <p className="mt-1 text-xs text-ink-subtle max-w-sm">
                  {isKn
                    ? 'ನಿಮ್ಮ ಪ್ರಶ್ನೆಗಳು ಅಥವಾ ವಿವರಗಳನ್ನು ಇಲ್ಲಿ ಕಳುಹಿಸಿ ಸಂಭಾಷಣೆಯನ್ನು ಪ್ರಾರಂಭಿಸಿ.'
                    : `Start the conversation${counterpartName ? ` with ${counterpartName}` : ''}. Every message will stay saved in this consultation record.`}
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = currentUserId && msg.sender_user_id === currentUserId;
                return (
                  <div
                    key={msg.id}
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
