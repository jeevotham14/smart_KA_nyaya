import React, { useEffect, useState, useRef } from 'react';
import { Bell, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { notificationApi } from '../services/api.js';

export default function NotificationBell() {
  const { i18n } = useTranslation();
  const isKn = i18n.language === 'kn';

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef(null);

  const token = localStorage.getItem('smartNyayaToken');

  const loadNotifications = async () => {
    if (!token) return;
    try {
      const [notifs, countData] = await Promise.all([
        notificationApi.getNotifications(20),
        notificationApi.getUnreadCount(),
      ]);
      const safeNotifs = Array.isArray(notifs) ? notifs : [];
      setNotifications(safeNotifs);
      setUnreadCount(
        typeof countData?.unread_count === 'number'
          ? countData.unread_count
          : safeNotifs.filter((n) => !n.read_status).length
      );
    } catch {
      // Fallback silently if unauthenticated or network hiccup
    }
  };

  useEffect(() => {
    if (!token) return;
    loadNotifications();

    const interval = setInterval(loadNotifications, 45000);
    const onFocus = () => loadNotifications();
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [token]);

  useEffect(() => {
    const handler = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleMarkOne = async (id) => {
    try {
      await notificationApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.notification_id === id ? { ...n, read_status: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error('Failed to mark notification read', err);
    }
  };

  const handleMarkAll = async () => {
    setLoading(true);
    try {
      await notificationApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read_status: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Failed to mark all notifications read', err);
    } finally {
      setLoading(false);
    }
  };

  if (!token) return null;

  return (
    <div className="relative inline-block" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            id="notification-badge"
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-alertRed px-1 text-[10px] font-semibold text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-line bg-white shadow-premium z-50 overflow-hidden text-ink animate-scale-in">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 bg-paper">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-ink">
                {isKn ? 'ಅಧಿಸೂಚನೆಗಳು' : 'Notifications'}
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-paper-alt border border-line px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                  {unreadCount} {isKn ? 'ಹೊಸ' : 'new'}
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                disabled={loading}
                className="text-xs font-medium text-stoneAccent hover:text-ink transition-colors"
              >
                {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : (isKn ? 'ಎಲ್ಲವನ್ನೂ ಓದಿದೆ ಎಂದು ಗುರುತಿಸಿ' : 'Mark all read')}
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-line">
            {(!Array.isArray(notifications) || notifications.length === 0) ? (
              <div className="p-8 text-center text-sm text-ink-subtle">
                {isKn ? 'ಯಾವುದೇ ಅಧಿಸೂಚನೆಗಳಿಲ್ಲ' : 'No notifications yet'}
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.notification_id}
                  onClick={() => !notif.read_status && handleMarkOne(notif.notification_id)}
                  className={`p-4 transition-colors cursor-pointer hover:bg-paper ${
                    !notif.read_status ? 'bg-paper-alt/60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {!notif.read_status && (
                        <span className="h-1.5 w-1.5 rounded-full bg-stoneAccent shrink-0" />
                      )}
                      <p className="text-xs font-semibold text-ink">
                        {notif.title}
                      </p>
                    </div>
                    <span className="text-[11px] text-ink-subtle whitespace-nowrap">
                      {notif.created_at ? new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                    {notif.message}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
