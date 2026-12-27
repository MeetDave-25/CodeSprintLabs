'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Bell, Check, X } from 'lucide-react';
import api from '@/lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { PushToggleRow } from '@/components/ui/PushToggle';

interface Notification {
    _id: string; // MongoDB ID often comes as _id or id depending on collection setup, usually Eloquent maps to id, but let's be safe
    id?: string;
    title: string;
    message: string;
    type: string;
    read: boolean;
    link?: string;
    createdAt: string;
}

/** Each check is a paid server call for every open tab, so keep it slow. Phone alerts are instant anyway. */
const REFRESH_MS = 3 * 60_000;

export default function NotificationDropdown() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const router = useRouter();

    const fetchNotifications = async () => {
        try {
            const res = await api.get('/notifications');
            setNotifications(res.data.notifications ?? []);
            setUnreadCount(res.data.unread ?? 0);
        } catch (error) {
            console.error("Failed to fetch notifications", error);
        }
    };

    // Only while the tab is on screen; coming back to it checks again if the last check is old.
    useEffect(() => {
        let last = 0;
        const refresh = () => {
            if (document.visibilityState !== 'visible' || Date.now() - last < REFRESH_MS - 1000) return;
            last = Date.now();
            fetchNotifications();
        };
        refresh();
        const interval = setInterval(refresh, REFRESH_MS);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);

    // Close on click outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleMarkAsRead = async (id: string, link?: string) => {
        try {
            await api.put(`/notifications/${id}/read`);
            setNotifications(prev => prev.map(n => (n.id === id || n._id === id) ? { ...n, read: true } : n));
            if (notifications.some(n => (n.id === id || n._id === id) && !n.read)) setUnreadCount(prev => Math.max(0, prev - 1));

            if (link) {
                setIsOpen(false);
                router.push(link);
            }
        } catch (error) {
            console.error("Failed to mark as read", error);
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await api.put('/notifications/read-all');
            setNotifications(prev => prev.map(n => ({ ...n, read: true })));
            setUnreadCount(0);
        } catch (error) {
            console.error("Failed to mark all read", error);
        }
    };

    const getIcon = (type: string) => {
        switch (type) {
            case 'success': return <Check size={16} className="text-green-500" />;
            case 'error': return <X size={16} className="text-red-500" />;
            default: return <Bell size={16} className="text-blue-500" />;
        }
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={() => { if (!isOpen) fetchNotifications(); setIsOpen(!isOpen); }}
                className="relative rounded-lg p-2 text-gray-400 transition-colors hover:bg-white/[0.06] hover:text-white" aria-label="Notifications"
            >
                <Bell size={20} />
                {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-400 px-1 text-[10px] font-bold text-ink-950 ring-2 ring-ink-950">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-xl border border-white/10 bg-[#121412] shadow-elevated sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[22rem]"
                    >
                        <div className="flex items-center justify-between p-4 border-b border-white/5">
                            <h3 className="font-semibold text-white">Notifications</h3>
                            {unreadCount > 0 && (
                                <button
                                    onClick={handleMarkAllRead}
                                    className="text-xs font-medium text-brand-300 hover:text-brand-200 transition-colors"
                                >
                                    Mark all read
                                </button>
                            )}
                        </div>

                        <PushToggleRow />

                        <div className="max-h-96 overflow-y-auto" data-lenis-prevent>
                            {notifications.length === 0 ? (
                                <div className="px-6 py-12 text-center text-gray-500 text-sm"><Bell size={22} className="mx-auto mb-3 text-gray-600" />
                                    No notifications yet
                                </div>
                            ) : (
                                notifications.map((notification) => (
                                    <div
                                        key={notification.id || notification._id}
                                        onClick={() => handleMarkAsRead(notification.id || notification._id, notification.link)}
                                        className={`p-4 border-b border-white/5 cursor-pointer hover:bg-white/5 transition-colors ${!notification.read ? 'bg-brand-500/[0.04]' : ''}`}
                                    >
                                        <div className="flex gap-3">
                                            <div className={`mt-1 min-w-[32px] h-8 rounded-full flex items-center justify-center bg-white/5`}>
                                                {getIcon(notification.type)}
                                            </div>
                                            <div>
                                                <h4 className={`text-sm ${!notification.read ? 'font-semibold text-white' : 'text-gray-300'}`}>
                                                    {notification.title}
                                                </h4>
                                                <p className="text-xs text-gray-400 mt-1 line-clamp-2">
                                                    {notification.message}
                                                </p>
                                                <span className="text-[10px] text-gray-500 mt-2 block">
                                                    {new Date(notification.createdAt).toLocaleString()}
                                                </span>
                                            </div>
                                            {!notification.read && (
                                                <div className="mt-2 w-2 h-2 rounded-full bg-brand-400 shrink-0" />
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
