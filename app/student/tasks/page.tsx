'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Filter, Briefcase, BookOpen } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import Button from '@/components/ui/Button';

import api from '@/lib/api';
import TaskCard, { marksFromSubmission } from '@/components/student/TaskCard';
import TaskSubmitDialog, { SubmitToast } from '@/components/student/TaskSubmitDialog';
import ShareUpdate from '@/components/hub/ShareUpdate';

interface Task {
    id: string;
    title: string;
    description: string;
    dueDate: string;
    status: 'pending' | 'completed' | 'overdue' | 'in_progress' | 'approved' | 'rejected' | 'not_started';
    difficulty: 'Easy' | 'Medium' | 'Hard';
    points: number;
    source: 'internship' | 'course';
    sourceName: string;
    activityId?: string;
    feedback?: string;
    marks?: number | null;
    projectTitle?: string | null;
}

interface Internship {
    id: string;
    title: string;
    progress: number;
    tasksCompleted: number;
    totalTasks: number;
    deadline: string;
}

export default function TasksPage() {
    const [selectedStatus, setSelectedStatus] = useState<'all' | 'pending' | 'completed' | 'overdue'>('all');
    const [selectedSource, setSelectedSource] = useState<'all' | 'internship' | 'course'>('all');
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [internships, setInternships] = useState<Internship[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [toast, setToast] = useState('');
    const clearToast = React.useCallback(() => setToast(''), []);
    const [shareTask, setShareTask] = useState<{ id: string; title: string } | null>(null);
    const clearShare = React.useCallback(() => setShareTask(null), []);
    const closeSubmit = React.useCallback(() => setSelectedTask(null), []);
    const openSubmit = (task: Task) => setSelectedTask(task);

    React.useEffect(() => {
        const fetchData = async () => {
            try {
                // Fetch tasks
                const tasksRes = await api.get('/student/tasks');
                console.log('Tasks API Response:', tasksRes.data);
                // API returns { tasks: [...] } format
                const tasksData = tasksRes.data.tasks || [];
                console.log('Tasks data parsed:', tasksData.length, 'tasks');
                setTasks(tasksData.map((t: any) => ({
                    id: t.id || t._id,
                    title: t.title,
                    description: t.description || '',
                    dueDate: t.dueDate || new Date().toISOString(),
                    status: t.submissionStatus || t.status || 'not_started',
                    difficulty: t.difficulty || 'Medium',
                    points: t.points || 0,
                    source: t.source || 'internship',
                    sourceName: t.sourceName || t.internshipTitle || t.courseTitle || 'Unknown',
                    activityId: t.activityId,
                    internshipId: t.internshipId,
                    dayNumber: t.dayNumber,
                    feedback: t.feedback || '',
                    marks: marksFromSubmission(t),
                    projectTitle: t.projectTitle || null,
                })));

                // Fetch my internships
                const internshipsRes = await api.get('/student/my-internships');
                console.log('Internships API Response:', internshipsRes.data);
                if (internshipsRes.data.status === 'success') {
                    const internshipsData = internshipsRes.data.data || [];
                    setInternships(internshipsData.map((i: any) => ({
                        id: i.id || i._id || i.internshipId,
                        title: i.title || i.internshipTitle || 'Untitled',
                        progress: i.progress || 0,
                        tasksCompleted: i.tasksCompleted || 0,
                        totalTasks: i.totalTasks || 0,
                        deadline: i.deadline || i.endDate || new Date().toISOString()
                    })));
                }
            } catch (err) {
                console.error('Error fetching data:', err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, []);

    const markStatus = (taskId: string, status: Task['status']) =>
        setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status, feedback: status === 'pending' ? '' : t.feedback } : t)));

    const filteredTasks = tasks.filter(task => {
        // Map not_started to pending for filtering purposes
        const taskStatus = task.status === 'not_started' ? 'pending' : task.status === 'approved' ? 'completed' : task.status;
        const matchesStatus = selectedStatus === 'all' || taskStatus === selectedStatus;
        const matchesSource = selectedSource === 'all' || task.source === selectedSource;
        return matchesStatus && matchesSource;
    });

    const stats = {
        total: tasks.length,
        pending: tasks.filter(t => t.status === 'pending' || t.status === 'not_started').length,
        completed: tasks.filter(t => t.status === 'completed' || t.status === 'approved').length,
        overdue: tasks.filter(t => t.status === 'overdue').length,
        rejected: tasks.filter(t => t.status === 'rejected').length,
        totalPoints: tasks.filter(t => t.status === 'completed' || t.status === 'approved').reduce((sum, t) => sum + (t.marks ?? 0), 0),
    };

    return (
        <div className="p-4 sm:p-6 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-2xl sm:text-4xl font-bold mb-2">Daily Tasks</h1>
                <p className="text-gray-400">Complete tasks from your enrolled internships and courses</p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold gradient-text">{stats.total}</div>
                        <div className="text-sm text-gray-400">Total Tasks</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-yellow-400">{stats.pending}</div>
                        <div className="text-sm text-gray-400">Not Started</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-blue-400">{tasks.filter(t => t.status === 'pending').length}</div>
                        <div className="text-sm text-gray-400">Under Review</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-green-400">{stats.completed}</div>
                        <div className="text-sm text-gray-400">Approved</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-red-400">{stats.rejected}</div>
                        <div className="text-sm text-gray-400">Needs Revision</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold gradient-text">{stats.totalPoints}</div>
                        <div className="text-sm text-gray-400">Points Earned</div>
                    </CardContent>
                </Card>
            </div>

            {/* My Internships Section */}
            <div className="space-y-4">
                <div className="flex flex-wrap gap-3 items-center justify-between">
                    <h2 className="text-2xl font-bold">My Internships</h2>
                    <Link href="/internships">
                        <Button variant="outline">
                            <Briefcase size={16} className="mr-2" />
                            Browse More Internships
                        </Button>
                    </Link>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                    {internships.map((internship) => (
                        <Link key={internship.id} href={`/student/my-internships/${internship.id}`}>
                            <Card hover3d glow className="cursor-pointer">
                                <CardHeader>
                                    <div className="flex items-center gap-2 mb-2">
                                        <Briefcase size={20} className="text-brand-400" />
                                        <CardTitle className="text-lg">{internship.title}</CardTitle>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-gray-400">Progress</span>
                                            <span className="font-semibold">{internship.progress}%</span>
                                        </div>
                                        <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-brand-400 on-neon hover:bg-brand-300"
                                                style={{ width: `${internship.progress}%` }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between text-sm text-gray-400">
                                            <span>{internship.tasksCompleted} / {internship.totalTasks} tasks completed</span>
                                            <span>Due: {new Date(internship.deadline).toLocaleDateString()}</span>
                                        </div>
                                    </div>
                                </CardHeader>
                            </Card>
                        </Link>
                    ))}
                    {internships.length === 0 && !isLoading && (
                        <div className="col-span-2 text-center py-8 text-gray-400">
                            No internships enrolled yet. <Link href="/internships" className="text-brand-400 hover:underline">Browse internships</Link>
                        </div>
                    )}
                </div>
            </div>

            {/* Filters */}
            <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <Filter size={18} className="text-gray-400" />
                    <span className="text-sm text-gray-400">Filter by Status:</span>
                    <div className="flex flex-wrap gap-2">
                        {(['all', 'pending', 'completed', 'overdue'] as const).map((status) => (
                            <button
                                key={status}
                                onClick={() => setSelectedStatus(status)}
                                className={`px-4 py-2 rounded-lg capitalize transition-all ${selectedStatus === status
                                    ? 'bg-brand-400 on-neon hover:bg-brand-300 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                    }`}
                            >
                                {status}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Filter size={18} className="text-gray-400" />
                    <span className="text-sm text-gray-400">Filter by Source:</span>
                    <div className="flex flex-wrap gap-2">
                        {(['all', 'internship', 'course'] as const).map((source) => (
                            <button
                                key={source}
                                onClick={() => setSelectedSource(source)}
                                className={`px-4 py-2 rounded-lg capitalize transition-all ${selectedSource === source
                                    ? 'bg-brand-400 on-neon hover:bg-brand-300 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                    }`}
                            >
                                {source === 'internship' ? (
                                    <><Briefcase size={14} className="inline mr-1" /> Internship</>
                                ) : source === 'course' ? (
                                    <><BookOpen size={14} className="inline mr-1" /> Course</>
                                ) : (
                                    'All'
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Tasks Grid */}
            <div>
                <h2 className="text-2xl font-bold mb-4">All Tasks ({filteredTasks.length} of {tasks.length})</h2>
                <div className="grid md:grid-cols-2 gap-6">
                    {filteredTasks.map((task, index) => (
                        <motion.div
                            key={task.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                        >
                            <TaskCard task={task} onSubmit={() => openSubmit(task)} />
                        </motion.div>
                    ))}
                </div>
            </div>

            {filteredTasks.length === 0 && (
                <div className="text-center py-20">
                    <p className="text-xl text-gray-400">No tasks found</p>
                </div>
            )}

            {selectedTask && (
                <TaskSubmitDialog
                    task={selectedTask}
                    onClose={closeSubmit}
                    onSubmitted={(id, message) => { markStatus(id, 'pending'); setShareTask({ id, title: selectedTask.title }); setSelectedTask(null); setToast(message); }}
                    onStatusKnown={(id, status) => markStatus(id, status)}
                />
            )}
            {shareTask && <ShareUpdate key={shareTask.id} task={shareTask} onDone={clearShare} />}
            <SubmitToast message={toast} onDone={clearToast} />
        </div>
    );
}
