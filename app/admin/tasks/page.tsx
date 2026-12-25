'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Plus, Search, Trash2, CheckCircle, Copy, Send, X, Loader2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import api from '@/lib/api';

interface Task {
    id: string;
    title: string;
    description: string;
    domain?: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    points: number;
    dayNumber: number;
    internshipId?: string;
    projectId?: string | null;
    projectTitle?: string | null;
    courseId?: string;
    source: string;
    isActive: boolean;
}

interface Internship {
    id: string;
    title: string;
    domain: string;
}

export default function AdminTaskLibraryPage() {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [internships, setInternships] = useState<Internship[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'Easy' | 'Medium' | 'Hard'>('all');
    
    // Modals
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showAssignModal, setShowAssignModal] = useState(false);
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    // Phones show the first lines of a long description until "Show more" is tapped.
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
    const toggleExpanded = (id: string) => setExpandedIds(prev => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });
    
    // Form data for creating task
    const [newTaskData, setNewTaskData] = useState({
        title: '',
        description: '',
        difficulty: 'Medium' as 'Easy' | 'Medium' | 'Hard',
        points: 100,
        dayNumber: 1,
        internshipId: '',
        projectId: '',
        requirements: [] as string[],
    });

    // Projects (teams) of the internship chosen in the create form
    const [formProjects, setFormProjects] = useState<{ id: number; title: string; members: unknown[] }[]>([]);
    useEffect(() => {
        setFormProjects([]);
        if (!newTaskData.internshipId) return;
        let cancelled = false;
        api.get(`/admin/internships/${newTaskData.internshipId}/projects`)
            .then((r) => { if (!cancelled) setFormProjects(r.data?.data || []); })
            .catch(() => { if (!cancelled) setFormProjects([]); });
        return () => { cancelled = true; };
    }, [newTaskData.internshipId]);

    // Assignment data
    const [selectedInternshipId, setSelectedInternshipId] = useState('');

    // Bulk select
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [isBulkDeleting, setIsBulkDeleting] = useState(false);

    // Projects of every internship, for the per-task "Team" dropdown
    const [projectsByInternship, setProjectsByInternship] = useState<Record<string, { id: number; title: string }[]>>({});
    const [savingTeamFor, setSavingTeamFor] = useState<string | null>(null);
    useEffect(() => {
        const ids = Array.from(new Set(tasks.map(t => t.internshipId).filter(Boolean))) as string[];
        const missing = ids.filter(id => !(id in projectsByInternship));
        if (missing.length === 0) return;
        Promise.all(missing.map(id =>
            api.get(`/admin/internships/${id}/projects`).then(r => [id, r.data?.data || []] as const).catch(() => [id, []] as const)
        )).then(pairs => setProjectsByInternship(prev => {
            const next = { ...prev };
            for (const [id, list] of pairs) next[id] = list.map((p: any) => ({ id: p.id, title: p.title }));
            return next;
        }));
    }, [tasks, projectsByInternship]);

    const handleChangeTeam = async (task: Task, projectId: string) => {
        setSavingTeamFor(task.id);
        try {
            await api.put(`/admin/tasks/${task.id}`, { projectId: projectId || null });
            const title = projectId ? projectsByInternship[task.internshipId || '']?.find(p => String(p.id) === projectId)?.title || null : null;
            setTasks(prev => prev.map(t => (t.id === task.id ? { ...t, projectId: projectId || null, projectTitle: title } : t)));
        } catch (error: any) {
            alert('Could not change the team: ' + (error.response?.data?.message || error.message));
        } finally {
            setSavingTeamFor(null);
        }
    };

    // Fetch tasks and internships
    useEffect(() => {
        const fetchData = async () => {
            try {
                const [tasksRes, internshipsRes] = await Promise.all([
                    api.get('/admin/tasks'),
                    api.get('/admin/internships'),
                ]);
                
                if (tasksRes.data.status === 'success') {
                    setTasks(tasksRes.data.data);
                }
                if (internshipsRes.data.status === 'success') {
                    setInternships(internshipsRes.data.data);
                }
            } catch (error) {
                console.error('Failed to fetch data', error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, []);

    const filteredTasks = tasks.filter(task => {
        const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            task.description.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesDifficulty = difficultyFilter === 'all' || task.difficulty === difficultyFilter;
        return matchesSearch && matchesDifficulty;
    });

    const stats = {
        total: tasks.length,
        active: tasks.filter(t => t.isActive).length,
        draft: tasks.filter(t => !t.isActive).length,
        totalPoints: tasks.reduce((sum, t) => sum + (t.points || 0), 0),
    };

    const getDifficultyColor = (difficulty: string) => {
        switch (difficulty) {
            case 'Easy': return 'text-green-400 bg-green-500/20';
            case 'Medium': return 'text-yellow-400 bg-yellow-500/20';
            case 'Hard': return 'text-red-400 bg-red-500/20';
            default: return 'text-gray-400 bg-gray-500/20';
        }
    };

    const getInternshipTitle = (internshipId?: string) => {
        if (!internshipId) return 'Unassigned';
        const internship = internships.find(i => i.id === internshipId);
        return internship?.title || 'Unknown';
    };

    // Create Task Handler
    const handleCreateTask = async () => {
        if (!newTaskData.title.trim()) {
            alert('Please enter a task title');
            return;
        }
        if (!newTaskData.description.trim()) {
            alert('Please enter a task description');
            return;
        }
        if (!newTaskData.internshipId) {
            alert('Please select an internship to assign this task to');
            return;
        }

        setIsCreating(true);
        try {
            console.log('Creating task with data:', newTaskData);
            const response = await api.post('/admin/tasks', {
                title: newTaskData.title.trim(),
                description: newTaskData.description.trim(),
                difficulty: newTaskData.difficulty,
                points: newTaskData.points,
                dayNumber: newTaskData.dayNumber,
                internshipId: newTaskData.internshipId,
                projectId: newTaskData.projectId || null,
                requirements: newTaskData.requirements,
            });

            console.log('Task creation response:', response.data);
            if (response.data.status === 'success') {
                alert('Task created successfully!');
                // Refresh the entire task list to get the latest data
                const tasksRes = await api.get('/admin/tasks');
                if (tasksRes.data.status === 'success') {
                    setTasks(tasksRes.data.data);
                }
                setShowCreateModal(false);
                setNewTaskData({
                    title: '',
                    description: '',
                    difficulty: 'Medium',
                    points: 100,
                    dayNumber: 1,
                    internshipId: '',
                    projectId: '',
                    requirements: [],
                });
            } else {
                alert('Failed to create task: ' + (response.data.message || 'Unknown error'));
            }
        } catch (error: any) {
            console.error('Failed to create task', error);
            const message = error.response?.data?.message || 
                           error.response?.data?.errors ? JSON.stringify(error.response.data.errors) : 
                           error.message;
            alert('Failed to create task: ' + message);
        } finally {
            setIsCreating(false);
        }
    };

    // Assign Task to Different Internship
    const handleAssignTask = async () => {
        if (!selectedTask || !selectedInternshipId) {
            alert('Please select an internship');
            return;
        }

        try {
            // Create a copy of the task for the new internship
            const response = await api.post('/admin/tasks', {
                title: selectedTask.title,
                description: selectedTask.description,
                difficulty: selectedTask.difficulty,
                points: selectedTask.points,
                dayNumber: selectedTask.dayNumber,
                internshipId: selectedInternshipId,
                requirements: [],
            });

            if (response.data.status === 'success') {
                alert('Task assigned to internship successfully!');
                setTasks([...tasks, response.data.data]);
                setShowAssignModal(false);
                setSelectedTask(null);
                setSelectedInternshipId('');
            }
        } catch (error: any) {
            console.error('Failed to assign task', error);
            alert('Failed to assign task: ' + (error.response?.data?.message || error.message));
        }
    };

    // Duplicate Task
    const handleDuplicateTask = async (task: Task) => {
        try {
            const response = await api.post('/admin/tasks', {
                title: task.title + ' (Copy)',
                description: task.description,
                difficulty: task.difficulty,
                points: task.points,
                dayNumber: task.dayNumber,
                internshipId: task.internshipId,
                projectId: task.projectId || null,
                requirements: [],
            });

            if (response.data.status === 'success') {
                alert('Task duplicated successfully!');
                setTasks([...tasks, response.data.data]);
            }
        } catch (error: any) {
            console.error('Failed to duplicate task', error);
            alert('Failed to duplicate task: ' + (error.response?.data?.message || error.message));
        }
    };

    // Delete Task
    const handleDeleteTask = async (taskId: string) => {
        if (!confirm('Are you sure you want to delete this task?')) return;

        try {
            const response = await api.delete(`/admin/tasks/${taskId}`);
            if (response.data.status === 'success') {
                setTasks(tasks.filter(t => t.id !== taskId));
                alert('Task deleted successfully!');
            }
        } catch (error: any) {
            console.error('Failed to delete task', error);
            alert('Failed to delete task: ' + (error.response?.data?.message || error.message));
        }
    };

    const handleBulkDelete = async (deleteAll = false) => {
        const count = deleteAll ? tasks.length : selectedIds.size;
        if (!confirm(`Are you sure you want to delete ${deleteAll ? 'ALL' : count} task(s)? This cannot be undone.`)) return;
        setIsBulkDeleting(true);
        try {
            await api.delete('/admin/tasks/bulk-delete', {
                data: deleteAll ? { deleteAll: true } : { ids: Array.from(selectedIds) },
            });
            if (deleteAll) {
                setTasks([]);
            } else {
                setTasks(prev => prev.filter(t => !selectedIds.has(t.id)));
            }
            setSelectedIds(new Set());
        } catch (error: any) {
            alert(error.response?.data?.message || 'Failed to delete tasks');
        } finally {
            setIsBulkDeleting(false);
        }
    };

    const toggleSelect = (id: string) => {
        setSelectedIds(prev => {
            const n = new Set(prev);
            n.has(id) ? n.delete(id) : n.add(id);
            return n;
        });
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === filteredTasks.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(filteredTasks.map(t => t.id)));
        }
    };

    // Open assign modal
    const openAssignModal = (task: Task) => {
        setSelectedTask(task);
        setSelectedInternshipId('');
        setShowAssignModal(true);
    };

    if (isLoading) {
        return <div className="p-6 text-center text-gray-400">Loading tasks...</div>;
    }

    return (
        <div className="p-4 sm:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-4xl font-bold mb-2">Task Library</h1>
                    <p className="text-gray-400">Create reusable tasks and assign them to internships</p>
                </div>
                <Button variant="primary" onClick={() => setShowCreateModal(true)}>
                    <Plus size={18} className="mr-2" />
                    Create Task Template
                </Button>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold gradient-text">{stats.total}</div>
                        <div className="text-sm text-gray-400">Task Templates</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-green-400">{stats.active}</div>
                        <div className="text-sm text-gray-400">Active</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-yellow-400">{stats.draft}</div>
                        <div className="text-sm text-gray-400">Draft</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-brand-400">{stats.totalPoints}</div>
                        <div className="text-sm text-gray-400">Total Points</div>
                    </CardContent>
                </Card>
            </div>

            {/* Search and Filters */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-col md:flex-row gap-4">
                        <div className="flex-1 relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                            <input
                                type="text"
                                placeholder="Search task templates..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-brand-500"
                            />
                        </div>
                        <div className="flex flex-wrap gap-1.5 sm:gap-2">
                            {(['all', 'Easy', 'Medium', 'Hard'] as const).map((difficulty) => (
                                <button
                                    key={difficulty}
                                    onClick={() => setDifficultyFilter(difficulty)}
                                    className={`flex-auto px-2 py-2.5 text-[13px] rounded-lg capitalize transition-all sm:flex-none sm:px-4 sm:py-2 sm:text-base ${difficultyFilter === difficulty
                                            ? 'bg-brand-400 on-neon hover:bg-brand-300 text-white'
                                            : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                        }`}
                                >
                                    {difficulty}
                                </button>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Bulk Action Toolbar */}
            {tasks.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white/5 border border-white/10 rounded-xl">
                    <div className="flex items-center gap-3">
                        <input
                            type="checkbox"
                            checked={filteredTasks.length > 0 && selectedIds.size === filteredTasks.length}
                            onChange={toggleSelectAll}
                            className="w-4 h-4 accent-brand-400 cursor-pointer"
                        />
                        <span className="text-sm text-gray-400">
                            {selectedIds.size > 0 ? `${selectedIds.size} selected` : 'Select all'}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        {selectedIds.size > 0 && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/30"
                                onClick={() => handleBulkDelete(false)}
                                disabled={isBulkDeleting}
                            >
                                {isBulkDeleting ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Trash2 size={14} className="mr-2" />}
                                Delete Selected ({selectedIds.size})
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-500 hover:text-red-400 hover:bg-red-500/10 border border-red-500/40"
                            onClick={() => handleBulkDelete(true)}
                            disabled={isBulkDeleting || tasks.length === 0}
                        >
                            {isBulkDeleting ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Trash2 size={14} className="mr-2" />}
                            Delete All ({tasks.length})
                        </Button>
                    </div>
                </div>
            )}

            {/* Tasks List */}
            <div className="space-y-4">
                {filteredTasks.map((task, index) => (
                    <motion.div
                        key={task.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(index, 8) * 0.05 }}
                    >
                        <Card hover3d glow className={`transition-all ${selectedIds.has(task.id) ? 'ring-1 ring-brand-400/50' : ''}`}>
                            <CardContent className="p-6">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="flex items-start gap-3 sm:flex-1">
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.has(task.id)}
                                            onChange={() => toggleSelect(task.id)}
                                            className="w-4 h-4 mt-1 accent-brand-400 cursor-pointer flex-shrink-0"
                                        />
                                    <div className="flex-1">
                                        <div className="flex flex-wrap items-center gap-2 mb-2 sm:gap-3">
                                            <h3 className="w-full text-lg font-bold sm:w-auto sm:text-xl">{task.title}</h3>
                                            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getDifficultyColor(task.difficulty)}`}>
                                                {task.difficulty}
                                            </span>
                                            <Badge variant={task.isActive ? 'success' : 'warning'}>
                                                {task.isActive ? 'active' : 'draft'}
                                            </Badge>
                                        </div>
                                        <div className="mb-4">
                                            <p className={`text-sm text-gray-400 sm:text-base ${expandedIds.has(task.id) ? '' : 'line-clamp-3 sm:line-clamp-none'}`}>{task.description}</p>
                                            {(task.description?.length ?? 0) > 110 && (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleExpanded(task.id)}
                                                    aria-expanded={expandedIds.has(task.id)}
                                                    className="-mb-2 min-h-10 pr-4 text-sm font-semibold text-brand-400 sm:hidden"
                                                >
                                                    {expandedIds.has(task.id) ? 'Show less' : 'Show more'}
                                                </button>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-[auto_auto_1fr] gap-x-5 gap-y-3 md:grid-cols-4 md:gap-4 sm:mb-3">
                                            <div>
                                                <div className="text-sm text-gray-400">Day</div>
                                                <div className="font-semibold">Day {task.dayNumber}</div>
                                            </div>
                                            <div>
                                                <div className="text-sm text-gray-400">Points</div>
                                                <div className="font-semibold text-brand-400">{task.points}</div>
                                            </div>
                                            <div>
                                                <div className="text-sm text-gray-400">Domain</div>
                                                <div className="font-semibold">{task.domain || 'N/A'}</div>
                                            </div>
                                            <div className="col-span-3 md:col-span-1">
                                                <div className="text-sm text-gray-400">Internship</div>
                                                <div className="font-semibold text-xs">{getInternshipTitle(task.internshipId)}</div>
                                                {(projectsByInternship[task.internshipId || '']?.length ?? 0) > 0 ? (
                                                    <select
                                                        className={`mt-1 min-h-11 w-full rounded sm:min-h-0 sm:max-w-[220px] border border-white/10 bg-[#141414] px-1.5 py-1 text-xs ${task.projectId ? 'text-sky-300' : 'text-gray-300'}`}
                                                        value={task.projectId || ''}
                                                        disabled={savingTeamFor === task.id}
                                                        onChange={e => handleChangeTeam(task, e.target.value)}
                                                        title="Who gets this task"
                                                    >
                                                        <option value="">Everyone in internship</option>
                                                        {projectsByInternship[task.internshipId || ''].map(p => (
                                                            <option key={p.id} value={String(p.id)}>Team: {p.title}</option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <div className="mt-0.5 text-xs text-gray-500">Everyone</div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    </div>
                                    <div className="flex gap-2 sm:ml-4 sm:flex-wrap">
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            className="flex-1 sm:flex-none"
                                            onClick={() => openAssignModal(task)}
                                            title="Assign to another internship"
                                        >
                                            <Send size={14} className="mr-1" />
                                            Assign
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleDuplicateTask(task)}
                                            title="Duplicate task"
                                        >
                                            <Copy size={14} />
                                        </Button>
                                        <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="text-red-400 hover:text-red-300"
                                            onClick={() => handleDeleteTask(task.id)}
                                            title="Delete task"
                                        >
                                            <Trash2 size={14} />
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                ))}
            </div>

            {filteredTasks.length === 0 && (
                <div className="text-center py-20">
                    <CheckCircle size={64} className="mx-auto mb-4 text-gray-600" />
                    <h3 className="text-2xl font-bold mb-2">No Task Templates Found</h3>
                    <p className="text-gray-400 mb-6">Create your first reusable task template</p>
                    <Button variant="primary" onClick={() => setShowCreateModal(true)}>
                        <Plus size={18} className="mr-2" />
                        Create Task Template
                    </Button>
                </div>
            )}

            {/* Create Task Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="max-w-lg w-full bg-[#0f0f13] border border-white/10 rounded-xl p-6"
                    >
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-2xl font-bold">Create Task Template</h2>
                            <button onClick={() => setShowCreateModal(false)} className="text-gray-400 hover:text-white">
                                <X size={24} />
                            </button>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">Task Title *</label>
                                <input
                                    className="w-full bg-white/5 border border-white/10 rounded p-2 text-white"
                                    value={newTaskData.title}
                                    onChange={e => setNewTaskData({ ...newTaskData, title: e.target.value })}
                                    placeholder="e.g. Build a REST API"
                                />
                            </div>
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">Description *</label>
                                <textarea
                                    className="w-full bg-white/5 border border-white/10 rounded p-2 text-white"
                                    value={newTaskData.description}
                                    onChange={e => setNewTaskData({ ...newTaskData, description: e.target.value })}
                                    rows={3}
                                    placeholder="Describe what the student needs to do..."
                                />
                            </div>
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">Assign to Internship *</label>
                                <select
                                    className="w-full bg-[#141414] border border-white/10 rounded p-2 text-white appearance-none cursor-pointer"
                                    style={{ color: 'white', backgroundColor: '#141414' }}
                                    value={newTaskData.internshipId}
                                    onChange={e => setNewTaskData({ ...newTaskData, internshipId: e.target.value, projectId: '' })}
                                >
                                    <option value="" style={{ backgroundColor: '#141414', color: 'white' }}>Select an internship</option>
                                    {internships.map(internship => (
                                        <option key={internship.id} value={internship.id} style={{ backgroundColor: '#141414', color: 'white' }}>
                                            {internship.title}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {newTaskData.internshipId && (
                                <div>
                                    <label className="block text-sm text-gray-400 mb-1">Who gets this task?</label>
                                    <select
                                        className="w-full bg-[#141414] border border-white/10 rounded p-2 text-white appearance-none cursor-pointer"
                                        style={{ backgroundColor: '#141414', color: 'white' }}
                                        value={newTaskData.projectId}
                                        onChange={e => setNewTaskData({ ...newTaskData, projectId: e.target.value })}
                                    >
                                        <option value="" style={{ backgroundColor: '#141414', color: 'white' }}>Everyone in this internship</option>
                                        {formProjects.map(p => (
                                            <option key={p.id} value={String(p.id)} style={{ backgroundColor: '#141414', color: 'white' }}>
                                                Only project team: {p.title} ({p.members.length} member{p.members.length === 1 ? '' : 's'})
                                            </option>
                                        ))}
                                    </select>
                                    <p className="mt-1 text-xs text-gray-500">
                                        {formProjects.length === 0
                                            ? 'This internship has no projects yet. Create projects and add team members in the internship workspace.'
                                            : 'A project task is shown only to that project\'s team members.'}
                                    </p>
                                </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm text-gray-400 mb-1">Difficulty</label>
                                    <select
                                        className="w-full bg-[#141414] border border-white/10 rounded p-2 text-white appearance-none cursor-pointer"
                                        style={{ color: 'white', backgroundColor: '#141414' }}
                                        value={newTaskData.difficulty}
                                        onChange={e => setNewTaskData({ ...newTaskData, difficulty: e.target.value as any })}
                                    >
                                        <option value="Easy" style={{ backgroundColor: '#141414', color: 'white' }}>Easy</option>
                                        <option value="Medium" style={{ backgroundColor: '#141414', color: 'white' }}>Medium</option>
                                        <option value="Hard" style={{ backgroundColor: '#141414', color: 'white' }}>Hard</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm text-gray-400 mb-1">Points</label>
                                    <input
                                        type="number"
                                        className="w-full bg-white/5 border border-white/10 rounded p-2 text-white"
                                        value={newTaskData.points}
                                        onChange={e => setNewTaskData({ ...newTaskData, points: parseInt(e.target.value) || 0 })}
                                        min={0}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm text-gray-400 mb-1">Day Number</label>
                                    <input
                                        type="number"
                                        className="w-full bg-white/5 border border-white/10 rounded p-2 text-white"
                                        value={newTaskData.dayNumber}
                                        onChange={e => setNewTaskData({ ...newTaskData, dayNumber: parseInt(e.target.value) || 1 })}
                                        min={1}
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-3 mt-6">
                                <Button 
                                    variant="primary" 
                                    className="flex-1" 
                                    onClick={handleCreateTask}
                                    disabled={isCreating}
                                >
                                    {isCreating ? (
                                        <>
                                            <Loader2 size={18} className="mr-2 animate-spin" />
                                            Creating...
                                        </>
                                    ) : (
                                        'Create Task'
                                    )}
                                </Button>
                                <Button variant="outline" className="flex-1" onClick={() => setShowCreateModal(false)} disabled={isCreating}>
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Assign Task Modal */}
            {showAssignModal && selectedTask && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="max-w-md w-full"
                    >
                        <Card>
                            <CardHeader>
                                <CardTitle>Assign Task to Internship</CardTitle>
                                <CardDescription>"{selectedTask.title}"</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="mb-4">
                                    <p className="text-sm text-gray-400 mb-3">
                                        This will create a copy of this task and assign it to the selected internship.
                                    </p>
                                    <label className="block text-sm text-gray-400 mb-2">Select Internship *</label>
                                    <select
                                        className="w-full bg-[#141414] border border-white/10 rounded p-3 text-white appearance-none cursor-pointer"
                                        style={{ color: 'white', backgroundColor: '#141414' }}
                                        value={selectedInternshipId}
                                        onChange={e => setSelectedInternshipId(e.target.value)}
                                    >
                                        <option value="" style={{ backgroundColor: '#141414', color: 'white' }}>Select an internship</option>
                                        {internships.filter(i => i.id !== selectedTask.internshipId).map(internship => (
                                            <option key={internship.id} value={internship.id} style={{ backgroundColor: '#141414', color: 'white' }}>
                                                {internship.title}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="flex flex-wrap gap-3">
                                    <Button variant="primary" className="flex-1" onClick={handleAssignTask}>
                                        Assign Task
                                    </Button>
                                    <Button variant="outline" onClick={() => setShowAssignModal(false)}>
                                        Cancel
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                </div>
            )}
        </div>
    );
}
