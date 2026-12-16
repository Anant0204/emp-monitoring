import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Bell,
    Search,
    CheckCheck,
    Trash2,
    CheckCircle2,
    AlertTriangle,
    Info,
    XCircle,
    Clock,
    RefreshCw
} from 'lucide-react';
import { useRealTime } from '../hooks/RealTimeContext';
import notificationService from '../services/notificationService';
import { cn } from '../utils/cn';

const TYPE_STYLES = {
    success: {
        icon: CheckCircle2,
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800',
        iconColor: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
    },
    warning: {
        icon: AlertTriangle,
        badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800',
        iconColor: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
    },
    error: {
        icon: XCircle,
        badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800',
        iconColor: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40',
    },
    info: {
        icon: Info,
        badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800',
        iconColor: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40',
    },
};

export function Notifications() {
    const {
        notifications: contextNotifications = [],
        markAllNotificationsRead,
        markNotificationAsRead,
        deleteNotification,
        deleteAllNotifications,
        syncNotifications,
    } = useRealTime();

    const [historyList, setHistoryList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterMode, setFilterMode] = useState('all'); // all | unread | read | warning | success

    const loadFullHistory = useCallback(async () => {
        setLoading(true);
        try {
            const res = await notificationService.getNotifications({ limit: 200 });
            const list = res?.notifications || (Array.isArray(res?.data) ? res.data : null);
            if (Array.isArray(list)) {
                setHistoryList(list);
            } else {
                setHistoryList(contextNotifications);
            }
        } catch {
            setHistoryList(contextNotifications);
        } finally {
            setLoading(false);
        }
    }, [contextNotifications]);

    useEffect(() => {
        loadFullHistory();
    }, []);

    // Keep history in sync with real-time context updates
    const items = useMemo(() => {
        if (historyList.length === 0) return contextNotifications;
        const byId = new Map(historyList.map((n) => [n.id, n]));
        contextNotifications.forEach((n) => {
            if (n.id) byId.set(n.id, n);
        });
        return Array.from(byId.values()).sort((a, b) => {
            const tA = new Date(a.createdAt || a.time || 0).getTime();
            const tB = new Date(b.createdAt || b.time || 0).getTime();
            return tB - tA;
        });
    }, [historyList, contextNotifications]);

    const isNotifRead = (n) => (typeof n.unread === 'boolean' ? !n.unread : Boolean(n.read || n.isRead));

    const unreadCount = useMemo(() => items.filter((n) => !isNotifRead(n)).length, [items]);

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return items.filter((n) => {
            const isRead = isNotifRead(n);
            const type = (n.type || 'info').toLowerCase();
            if (filterMode === 'unread' && isRead) return false;
            if (filterMode === 'read' && !isRead) return false;
            if (filterMode === 'warning' && type !== 'warning' && type !== 'error' && type !== 'alert') return false;
            if (filterMode === 'success' && type !== 'success') return false;

            if (!q) return true;
            const bodyText = n.description || n.message || '';
            return (
                (n.title || '').toLowerCase().includes(q) ||
                bodyText.toLowerCase().includes(q) ||
                type.includes(q)
            );
        });
    }, [items, searchQuery, filterMode]);

    const handleMarkRead = async (id) => {
        setHistoryList((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false, read: true, isRead: true } : n)));
        await markNotificationAsRead?.(id);
    };

    const handleMarkAllRead = async () => {
        setHistoryList((prev) => prev.map((n) => ({ ...n, unread: false, read: true, isRead: true })));
        await markAllNotificationsRead?.();
    };

    const handleDeleteOne = async (id) => {
        setHistoryList((prev) => prev.filter((n) => n.id !== id));
        await deleteNotification?.(id);
    };

    const handleClearAll = async () => {
        if (!window.confirm('Clear all notification history?')) return;
        setHistoryList([]);
        await deleteAllNotifications?.();
    };

    const handleRefresh = async () => {
        await Promise.all([loadFullHistory(), syncNotifications?.()]);
    };

    const formatTimestamp = (n) => {
        const raw = n.createdAt || n.time;
        if (!raw) return 'Just now';
        const d = new Date(raw);
        if (isNaN(d.getTime())) return String(raw);
        return d.toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="w-full space-y-6 animate-fade-in pb-16">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#D6CDBC] dark:border-[#384232] pb-5">
                <div>
                    <div className="flex items-center gap-3">
                        <h1 className="font-serif text-2xl sm:text-3xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">
                            Notification History
                        </h1>
                        {unreadCount > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#A84B4B] text-white">
                                {unreadCount} Unread
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-[#777367] dark:text-[#A8A295] mt-1 font-medium">
                        View and manage all system notifications, work session updates, and task alerts.
                    </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        onClick={handleRefresh}
                        className="h-9 px-3.5 rounded-xl bg-[#EEE8DD] hover:bg-[#E5DED2] dark:bg-[#252B20] dark:hover:bg-[#2E362A] border border-[#D6CDBC] dark:border-[#384232] text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                        <span>Refresh</span>
                    </button>
                    {unreadCount > 0 && (
                        <button
                            onClick={handleMarkAllRead}
                            className="h-9 px-3.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                            <CheckCheck size={14} />
                            <span>Mark All Read</span>
                        </button>
                    )}
                    {items.length > 0 && (
                        <button
                            onClick={handleClearAll}
                            className="h-9 px-3.5 rounded-xl bg-[#FAF3F2] hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs font-bold text-[#A84B4B] dark:text-rose-400 flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                            <Trash2 size={13} />
                            <span>Clear All</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777367]" />
                    <input
                        type="text"
                        placeholder="Search notifications..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-10 pl-9 pr-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none focus:border-[#B9955B]"
                    />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                        { id: 'all', label: `All (${items.length})` },
                        { id: 'unread', label: `Unread (${unreadCount})` },
                        { id: 'read', label: 'Read' },
                        { id: 'warning', label: 'Alerts' },
                        { id: 'success', label: 'Success' },
                    ].map((pill) => (
                        <button
                            key={pill.id}
                            onClick={() => setFilterMode(pill.id)}
                            className={cn(
                                'px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                                filterMode === pill.id
                                    ? 'bg-[#30382B] dark:bg-[#B9955B] text-white border-transparent'
                                    : 'bg-[#EEE8DD] dark:bg-[#252B20] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232] hover:border-[#B9955B]'
                            )}
                        >
                            {pill.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Notifications List */}
            <div className="bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden divide-y divide-[#E5DED2] dark:divide-[#384232]">
                {loading && items.length === 0 ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2 text-[#777367]">
                        <Clock size={24} className="animate-spin text-[#B9955B]" />
                        <span className="text-xs font-semibold">Loading notification history...</span>
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="py-16 flex flex-col items-center justify-center text-center px-4">
                        <div className="h-12 w-12 rounded-2xl bg-[#EEE8DD] dark:bg-[#1E2419] flex items-center justify-center text-[#B9955B] mb-3">
                            <Bell size={22} />
                        </div>
                        <p className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">No Notifications Found</p>
                        <p className="text-xs text-[#777367] dark:text-[#A8A295] mt-1">
                            {searchQuery || filterMode !== 'all' ? 'Try adjusting your search or filter.' : 'You are all caught up!'}
                        </p>
                    </div>
                ) : (
                    filteredItems.map((n) => {
                        const isRead = isNotifRead(n);
                        const typeKey = (n.type || 'info').toLowerCase();
                        const style = TYPE_STYLES[typeKey] || TYPE_STYLES.info;
                        const Icon = style.icon;
                        const bodyText = n.description || n.message || '';

                        return (
                            <div
                                key={n.id}
                                className={cn(
                                    'p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors',
                                    !isRead ? 'bg-[#B9955B]/5 dark:bg-[#B9955B]/10' : 'hover:bg-[#EEE8DD]/40 dark:hover:bg-[#1E2419]/40'
                                )}
                            >
                                <div className="flex items-start gap-3.5 min-w-0">
                                    <div className={cn('h-10 w-10 rounded-xl flex items-center justify-center shrink-0', style.iconColor)}>
                                        <Icon size={18} />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h4 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                {n.title || 'Notification'}
                                            </h4>
                                            {!isRead && (
                                                <span className="h-2 w-2 rounded-full bg-[#B9955B]" title="Unread" />
                                            )}
                                            <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border', style.badge)}>
                                                {typeKey}
                                            </span>
                                        </div>
                                        {bodyText && (
                                            <p className="text-xs text-[#777367] dark:text-[#B8B3A7] mt-1 leading-relaxed">
                                                {bodyText}
                                            </p>
                                        )}
                                        <p className="text-[11px] font-medium text-[#777367]/80 dark:text-[#A8A295]/80 mt-1.5 flex items-center gap-1">
                                            <Clock size={11} />
                                            <span>{formatTimestamp(n)}</span>
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    {!isRead && (
                                        <button
                                            onClick={() => handleMarkRead(n.id)}
                                            title="Mark as read"
                                            className="px-2.5 py-1.5 rounded-lg bg-[#EEE8DD] hover:bg-[#E5DED2] dark:bg-[#1E2419] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer transition-colors"
                                        >
                                            Mark Read
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleDeleteOne(n.id)}
                                        title="Delete notification"
                                        className="p-2 rounded-lg text-[#777367] hover:text-[#A84B4B] hover:bg-[#FAF3F2] dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
