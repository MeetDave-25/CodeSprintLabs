'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Search, Filter, UserCheck, UserX, Mail, Phone, Calendar, Award, Eye, X, Loader2, Trash2, BarChart2, Plus, Pencil, Ban, FileSpreadsheet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import { adminService } from '@/lib/services';
import StudentFormModal from '@/components/admin/StudentFormModal';
import StudentInternships from '@/components/admin/StudentInternships';
import StudentMarks from '@/components/admin/StudentMarks';
import IndustryMappingModal from '@/components/admin/IndustryMappingModal';

interface Student {
    id: string;
    _id?: string;
    name: string;
    email: string;
    phone?: string;
    createdAt?: string;
    created_at?: string;
    enrolledInternships?: string[];
    coursesEnrolled?: number;
    coursesCompleted?: number;
    tasksCompleted?: number;
    totalPoints?: number;
    status: 'active' | 'inactive' | 'blocked';
}

function formatJoined(s: Student): string {
    const raw = s.createdAt || s.created_at;
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Stats {
    total: number;
    active: number;
    inactive: number;
    blocked: number;
    avgPoints: number;
}

const EMPTY_STATS: Stats = { total: 0, active: 0, inactive: 0, blocked: 0, avgPoints: 0 };

function StatusBadge({ status }: { status: Student['status'] }) {
    if (status === 'active') return <Badge variant="success"><UserCheck size={12} className="mr-1" /> Active</Badge>;
    if (status === 'blocked') return <Badge variant="danger"><Ban size={12} className="mr-1" /> Blocked</Badge>;
    return <Badge variant="default"><UserX size={12} className="mr-1" /> Inactive</Badge>;
}

export default function AdminStudentsPage() {
    const router = useRouter();
    const [students, setStudents] = useState<Student[]>([]);
    const [stats, setStats] = useState<Stats>(EMPTY_STATS);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'blocked'>('all');
    const [internshipFilter, setInternshipFilter] = useState<string>('all');
    const [showFilters, setShowFilters] = useState(false);
    const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
    const [availableInternships, setAvailableInternships] = useState<string[]>([]);
    // null = closed; { id: undefined } = add new; { id } = edit that student
    const [form, setForm] = useState<{ id?: string } | null>(null);

    const [showMapping, setShowMapping] = useState(false);
    const closeMapping = useCallback(() => setShowMapping(false), []);

    // Fetch students and stats from API
    useEffect(() => {
        fetchStudents();
        fetchStats();
    }, [statusFilter, internshipFilter, searchQuery]);

    // Lock background scroll and allow Escape to close while the detail sheet is open.
    useEffect(() => {
        if (!selectedStudent) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectedStudent(null); };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener('keydown', onKey);
        };
    }, [selectedStudent]);

    const fetchStudents = async () => {
        try {
            setIsLoading(true);
            const params: any = {};
            if (statusFilter !== 'all') params.status = statusFilter;
            if (internshipFilter !== 'all') params.internship = internshipFilter;
            if (searchQuery) params.search = searchQuery;

            const response = await adminService.getStudents(params);
            const studentsData = response.data.students || [];
            setStudents(studentsData);
            // Keep the open detail panel in step with the refreshed list.
            setSelectedStudent((open) => open && (studentsData.find((s: Student) => getStudentId(s) === getStudentId(open)) || open));

            // Extract unique internships from students
            const internships = new Set<string>();
            studentsData.forEach((student: Student) => {
                student.enrolledInternships?.forEach(i => internships.add(i));
            });
            setAvailableInternships(Array.from(internships));
        } catch (error) {
            console.error('Failed to fetch students:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchStats = async () => {
        try {
            const response = await adminService.getStudentStats();
            const d = response.data.data || response.data.stats || {};
            setStats({
                total: Number(d.total) || 0,
                active: Number(d.active) || 0,
                inactive: Number(d.inactive) || 0,
                blocked: Number(d.blocked) || 0,
                avgPoints: Number(d.avgPoints) || 0,
            });
        } catch (error) {
            console.error('Failed to fetch stats:', error);
        }
    };

    const handleStatusChange = async (studentId: string, newStatus: string) => {
        try {
            await adminService.updateStudentStatus(studentId, newStatus);
            fetchStudents();
            fetchStats();
            setSelectedStudent(null);
        } catch (error: any) {
            console.error('Failed to update student status:', error);
            alert(error?.response?.data?.message || 'Failed to update status');
        }
    };

    const handleDelete = async (studentId: string, studentName: string) => {
        if (window.confirm(`Delete ${studentName}?\n\nThis permanently removes their account, enrollments, submissions and uploaded files. Issued certificates and payment records are kept.\n\nThis cannot be undone.`)) {
            try {
                await adminService.deleteStudent(studentId);
                fetchStudents();
                fetchStats();
                if (selectedStudent && (selectedStudent.id === studentId || selectedStudent._id === studentId)) {
                    setSelectedStudent(null);
                }
            } catch (error) {
                console.error('Failed to delete student:', error);
                alert('Failed to delete student');
            }
        }
    };

    const getStudentId = (student: Student) => student._id || student.id;

    // Count students per internship
    const internshipCounts = availableInternships.map(internship => ({
        name: internship,
        count: students.filter(s => s.enrolledInternships?.includes(internship)).length
    }));

    return (
        <div className="p-4 sm:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-4xl font-bold mb-2">Student Management</h1>
                    <p className="text-gray-400">View and manage all enrolled students</p>
                </div>
                <div className="flex flex-wrap gap-3">
                <Button variant="primary" onClick={() => setForm({})}>
                    <Plus size={18} className="mr-2" />
                    Add Student
                </Button>
                <Button variant="outline" onClick={() => setShowMapping(true)}>
                    <FileSpreadsheet size={18} className="mr-2" />
                    Industry Mapping
                </Button>
                <Button variant="outline" onClick={() => router.push('/admin/students/analytics')}>
                    <BarChart2 size={18} className="mr-2" />
                    Analytics
                </Button>
                <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
                    <Filter size={18} className="mr-2" />
                    {showFilters ? 'Hide Filters' : 'Show Filters'}
                </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold gradient-text">{stats.total}</div>
                        <div className="text-sm text-gray-400">Total Students</div>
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
                        <div className="text-2xl font-bold text-red-400">{stats.inactive} · {stats.blocked}</div>
                        <div className="text-sm text-gray-400">Inactive · Blocked</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-brand-400">{stats.avgPoints}</div>
                        <div className="text-sm text-gray-400">Avg Points</div>
                    </CardContent>
                </Card>
            </div>

            {/* Advanced Filters */}
            {showFilters && (
                <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                >
                    <Card>
                        <CardHeader>
                            <CardTitle>Advanced Filters</CardTitle>
                            <CardDescription>Filter students by internship enrollment</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium mb-2">Filter by Internship</label>
                                    <select
                                        value={internshipFilter}
                                        onChange={(e) => setInternshipFilter(e.target.value)}
                                        className="w-full px-4 py-3 bg-[#141414] border border-white/10 rounded-lg text-white focus:outline-none focus:border-brand-500 [&>option]:bg-[#141414] [&>option]:text-white"
                                    >
                                        <option value="all">All Internships</option>
                                        {availableInternships.map((internship) => (
                                            <option key={internship} value={internship}>
                                                {internship} ({internshipCounts.find(i => i.name === internship)?.count || 0} students)
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {internshipFilter !== 'all' && (
                                    <div className="flex items-center gap-2 p-3 bg-brand-500/20 rounded-lg">
                                        <span className="text-sm">
                                            Showing <span className="font-bold">{students.length}</span> student(s) enrolled in <span className="font-bold">{internshipFilter}</span>
                                        </span>
                                        <button
                                            onClick={() => setInternshipFilter('all')}
                                            className="ml-auto text-gray-400 hover:text-white"
                                        >
                                            <X size={16} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            )}

            {/* Search and Status Filters */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-col md:flex-row gap-4">
                        <div className="flex-1 relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                            <input
                                type="text"
                                placeholder="Search by name or email..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-brand-500"
                            />
                        </div>
                        <div className="flex flex-wrap gap-1.5 sm:gap-2">
                            {(['all', 'active', 'inactive', 'blocked'] as const).map((status) => (
                                <button
                                    key={status}
                                    onClick={() => setStatusFilter(status)}
                                    className={`flex-auto px-2 py-2.5 text-[13px] rounded-lg capitalize transition-all sm:flex-none sm:px-4 sm:py-2 sm:text-base ${statusFilter === status
                                        ? 'bg-brand-400 on-neon hover:bg-brand-300 text-white'
                                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                        }`}
                                >
                                    {status}
                                </button>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Students Table */}
            <Card glow>
                <CardHeader>
                    <CardTitle>Students ({students.length})</CardTitle>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
                        </div>
                    ) : (
                        <>
                        {/* Phones: one card per student */}
                        <ul className="space-y-3 md:hidden">
                            {students.map((student) => (
                                <li key={getStudentId(student)} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-semibold [overflow-wrap:anywhere]">{student.name}</div>
                                            <div className="break-all text-sm text-gray-400">{student.email}</div>
                                        </div>
                                        <span className="shrink-0"><StatusBadge status={student.status} /></span>
                                    </div>
                                    <div className="mt-2 text-sm text-gray-300">
                                        {student.enrolledInternships?.length ? student.enrolledInternships.join(', ') : 'No internships'}
                                    </div>
                                    <div className="mt-1 text-xs text-gray-400">
                                        {student.tasksCompleted || 0} tasks done · {student.totalPoints || 0} points
                                    </div>
                                    <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
                                        <Button variant="outline" size="sm" onClick={() => setSelectedStudent(student)}>
                                            <Eye size={14} className="mr-1" /> View
                                        </Button>
                                        <Button variant="outline" size="sm" onClick={() => setForm({ id: getStudentId(student) })}>
                                            <Pencil size={14} className="mr-1" /> Edit
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-red-400 hover:bg-red-400/10 hover:text-red-300"
                                            onClick={() => handleDelete(getStudentId(student), student.name)}
                                            aria-label={`Delete ${student.name}`}
                                        >
                                            <Trash2 size={16} />
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[640px]">
                                <thead>
                                    <tr className="border-b border-white/10">
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Student</th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Enrolled Internships</th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Progress</th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Points</th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Status</th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {students.map((student, index) => (
                                        <motion.tr
                                            key={getStudentId(student)}
                                            initial={{ opacity: 0, y: 20 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: Math.min(index, 8) * 0.05 }}
                                            className="border-b border-white/5 hover:bg-white/5 transition-colors"
                                        >
                                            <td className="py-4 px-4">
                                                <div>
                                                    <div className="font-semibold">{student.name}</div>
                                                    <div className="text-sm text-gray-400">{student.email}</div>
                                                </div>
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="flex flex-wrap gap-1">
                                                    {student.enrolledInternships?.length ? (
                                                        student.enrolledInternships.map((internship, idx) => (
                                                            <Badge key={idx} variant="default" className="text-xs">
                                                                {internship}
                                                            </Badge>
                                                        ))
                                                    ) : (
                                                        <span className="text-gray-500 text-sm">No internships</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="text-sm">
                                                    <div>{student.coursesCompleted || 0}/{student.coursesEnrolled || 0} Courses</div>
                                                    <div className="text-gray-400">{student.tasksCompleted || 0} Tasks</div>
                                                </div>
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="flex items-center gap-1 text-brand-400 font-semibold">
                                                    <Award size={16} />
                                                    {student.totalPoints || 0}
                                                </div>
                                            </td>
                                            <td className="py-4 px-4">
                                                <StatusBadge status={student.status} />
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="flex items-center gap-2">
                                                    <Button variant="ghost" size="sm" onClick={() => setSelectedStudent(student)} aria-label="View">
                                                        <Eye size={14} />
                                                    </Button>
                                                    <Button variant="ghost" size="sm" onClick={() => setForm({ id: getStudentId(student) })} aria-label="Edit">
                                                        <Pencil size={14} />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-red-400 hover:text-red-300 hover:bg-red-400/10"
                                                        onClick={() => handleDelete(getStudentId(student), student.name)}
                                                    >
                                                        <Trash2 size={14} />
                                                    </Button>
                                                </div>
                                            </td>
                                        </motion.tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                            {students.length === 0 && (
                                <div className="text-center py-12 text-gray-400">
                                    {searchQuery || statusFilter !== 'all' || internshipFilter !== 'all'
                                        ? 'No students found matching your filters'
                                        : 'No students registered yet'}
                                </div>
                            )}
                        </>
                    )}
                </CardContent>
            </Card>

            {/* Student Detail Modal */}
            {selectedStudent && (
                <div
                    className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4"
                    onClick={() => setSelectedStudent(null)}
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${selectedStudent.name} details`}
                >
                    <motion.div
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        onClick={(e) => e.stopPropagation()}
                        data-lenis-prevent
                        className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border border-white/10 bg-[#111111] shadow-2xl"
                    >
                        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-white/10 bg-[#111111] px-5 py-4 sm:px-6">
                            <div className="min-w-0">
                                <h3 className="text-lg font-semibold text-white break-words">{selectedStudent.name}</h3>
                                <p className="text-sm text-gray-400 break-all">{selectedStudent.email}</p>
                            </div>
                            <button
                                onClick={() => setSelectedStudent(null)}
                                className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"
                                aria-label="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="space-y-5 px-5 py-5 sm:px-6">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="min-w-0">
                                        <div className="text-sm text-gray-400 mb-1">Email</div>
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Mail size={16} className="shrink-0 text-brand-400" />
                                            <span className="break-all">{selectedStudent.email}</span>
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-sm text-gray-400 mb-1">Phone</div>
                                        <div className="flex items-center gap-2">
                                            <Phone size={16} className="shrink-0 text-brand-400" />
                                            {selectedStudent.phone ? (
                                                <a href={`tel:${selectedStudent.phone}`} className="hover:text-brand-300">{selectedStudent.phone}</a>
                                            ) : (
                                                <span className="text-gray-500">Not provided</span>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-sm text-gray-400 mb-1">Joined Date</div>
                                        <div className="flex items-center gap-2">
                                            <Calendar size={16} className="shrink-0 text-brand-400" />
                                            {formatJoined(selectedStudent)}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-sm text-gray-400 mb-1">Total Points</div>
                                        <div className="flex items-center gap-2">
                                            <Award size={16} className="shrink-0 text-brand-400" />
                                            {selectedStudent.totalPoints || 0}
                                        </div>
                                    </div>
                                </div>

                                <StudentInternships
                                    key={getStudentId(selectedStudent)}
                                    studentId={getStudentId(selectedStudent)}
                                    studentName={selectedStudent.name}
                                    onChanged={() => { fetchStudents(); fetchStats(); }}
                                />

                                <StudentMarks
                                    key={`marks-${getStudentId(selectedStudent)}`}
                                    studentId={getStudentId(selectedStudent)}
                                    onChanged={() => { fetchStudents(); fetchStats(); }}
                                />

                                <div className="grid grid-cols-3 gap-2 sm:gap-4 pt-4 border-t border-white/10">
                                    <div className="text-center">
                                        <div className="text-xl sm:text-2xl font-bold text-brand-400">{selectedStudent.coursesEnrolled || 0}</div>
                                        <div className="text-xs sm:text-sm text-gray-400">Courses Enrolled</div>
                                    </div>
                                    <div className="text-center">
                                        <div className="text-xl sm:text-2xl font-bold text-green-400">{selectedStudent.coursesCompleted || 0}</div>
                                        <div className="text-xs sm:text-sm text-gray-400">Courses Completed</div>
                                    </div>
                                    <div className="text-center">
                                        <div className="text-xl sm:text-2xl font-bold text-yellow-400">{selectedStudent.tasksCompleted || 0}</div>
                                        <div className="text-xs sm:text-sm text-gray-400">Tasks Completed</div>
                                    </div>
                                </div>

                                {/* Status Management */}
                                <div className="pt-4 border-t border-white/10">
                                    <div className="text-sm text-gray-400 mb-2">Change Status</div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            variant={selectedStudent.status === 'active' ? 'primary' : 'outline'}
                                            size="sm"
                                            onClick={() => handleStatusChange(getStudentId(selectedStudent), 'active')}
                                        >
                                            Active
                                        </Button>
                                        <Button
                                            variant={selectedStudent.status === 'inactive' ? 'primary' : 'outline'}
                                            size="sm"
                                            onClick={() => handleStatusChange(getStudentId(selectedStudent), 'inactive')}
                                        >
                                            Inactive
                                        </Button>
                                        <Button
                                            variant={selectedStudent.status === 'blocked' ? 'danger' : 'outline'}
                                            size="sm"
                                            onClick={() => handleStatusChange(getStudentId(selectedStudent), 'blocked')}
                                        >
                                            <Ban size={14} className="mr-1" /> Blocked
                                        </Button>
                                    </div>
                                    <p className="mt-2 text-xs text-gray-500">Blocked students are signed out and cannot log in.</p>
                                </div>

                                <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-white/10">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-red-400 hover:text-red-300 hover:bg-red-400/10"
                                        onClick={() => handleDelete(getStudentId(selectedStudent), selectedStudent.name)}
                                    >
                                        <Trash2 size={14} className="mr-1" /> Delete
                                    </Button>
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() => { const id = getStudentId(selectedStudent); setSelectedStudent(null); setForm({ id }); }}
                                    >
                                        <Pencil size={14} className="mr-1" /> Edit details
                                    </Button>
                                </div>
                        </div>
                    </motion.div>
                </div>
            )}

            {showMapping && <IndustryMappingModal onClose={closeMapping} />}

            {form && (
                <StudentFormModal
                    studentId={form.id}
                    onClose={() => setForm(null)}
                    onSaved={() => { fetchStudents(); fetchStats(); }}
                />
            )}
        </div>
    );
}
