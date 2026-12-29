import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Trash2, Check, Undo2 } from 'lucide-react';
import taskService from '../../services/taskService';
import { useAuthStore } from '../../store/authStore';

const STATUS_LABELS = {
    BACKLOG: 'Backlog',
    IN_OPERATIONS: 'In Operations',
    QUALITY_ASSURANCE: 'Quality Assurance',
    FINALIZED: 'Finalized'
};

const heading = 'text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7] mb-2';
const field = 'w-full px-3.5 py-2.5 rounded-xl bg-[#EEE8DD]/70 dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]';
const button = 'px-4 py-2.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer';

export function TaskDetailModal({ taskId, onClose }) {
    const { role } = useAuthStore();
    const isLead = ['ADMIN', 'MANAGER'].includes(role?.toUpperCase());
    const [task, setTask] = useState(null);
    const [subtaskTitle, setSubtaskTitle] = useState('');
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);

    // Every request returns the latest task; apiClient already shows error messages
    const run = useCallback(async (request) => {
        setBusy(true);
        try {
            const res = await request();
            setTask(res.data);
            return true;
        } catch (err) {
            console.warn('[TaskDetail]', err.message);
            return false;
        } finally {
            setBusy(false);
        }
    }, []);

    useEffect(() => {
        setTask(null);
        setSubtaskTitle('');
        setComment('');
        if (taskId) run(() => taskService.getDetails(taskId));
    }, [taskId, run]);

    if (!taskId) return null;

    const locked = task?.status === 'FINALIZED';
    const done = task?.subtasks.filter(s => s.isDone).length || 0;

    const addSubtask = async (e) => {
        e.preventDefault();
        if (!subtaskTitle.trim()) return;
        if (await run(() => taskService.addSubtask(taskId, subtaskTitle))) setSubtaskTitle('');
    };

    const addComment = async (e) => {
        e.preventDefault();
        if (!comment.trim()) return;
        if (await run(() => taskService.addComment(taskId, comment))) setComment('');
    };

    const review = async (decision) => {
        if (await run(() => taskService.review(taskId, decision, comment))) setComment('');
    };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4" onClick={onClose}>
            <div
                className="bg-[#FBF9F5] dark:bg-[#1C2419] rounded-[2rem] p-6 sm:p-7 w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl border border-[#D6CDBC] dark:border-[#384232] text-left"
                onClick={e => e.stopPropagation()}
            >
                <div className="flex justify-between items-start gap-3 mb-4 pb-3 border-b border-[#D6CDBC]/60 dark:border-[#384232]">
                    <div className="min-w-0">
                        <h3 className="text-lg font-bold font-serif text-[#29291F] dark:text-[#F5F1E9] break-words">{task?.title || 'Loading...'}</h3>
                        {task && (
                            <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-1">
                                {[
                                    task.project,
                                    task.phase,
                                    STATUS_LABELS[task.status],
                                    task.assignee ? `Assigned to ${task.assignee}` : 'Unassigned',
                                    task.createdBy ? `Created by ${task.createdBy}` : null,
                                    task.dueDate ? `Due ${task.dueDate.slice(0, 10)}` : null,
                                    task.estimatedHours ? `Estimate ${task.estimatedHours}h` : null
                                ].filter(Boolean).join(' · ')}
                            </p>
                        )}
                    </div>
                    <button onClick={onClose} title="Close" className="p-1.5 rounded-xl text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] cursor-pointer">
                        <X size={18} />
                    </button>
                </div>

                {task && (
                    <div className="space-y-5">
                        <div>
                            <h4 className={heading}>Description</h4>
                            <p className="text-xs text-[#29291F] dark:text-[#F5F1E9] whitespace-pre-wrap break-words">
                                {task.description || 'No description.'}
                            </p>
                        </div>

                        <div>
                            <h4 className={heading}>Subtasks ({done}/{task.subtasks.length})</h4>
                            <ul className="space-y-1.5">
                                {task.subtasks.map(s => (
                                    <li key={s.id} className="flex items-center gap-2 text-xs text-[#29291F] dark:text-[#F5F1E9]">
                                        <input
                                            type="checkbox"
                                            checked={s.isDone}
                                            disabled={busy || locked}
                                            onChange={() => run(() => taskService.setSubtaskDone(taskId, s.id, !s.isDone))}
                                        />
                                        <span className={s.isDone ? 'flex-1 line-through opacity-60 break-words' : 'flex-1 break-words'}>{s.title}</span>
                                        {isLead && !locked && (
                                            <button disabled={busy} onClick={() => run(() => taskService.deleteSubtask(taskId, s.id))} title="Delete subtask" className="text-[#A84B4B] cursor-pointer">
                                                <Trash2 size={13} />
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                            {task.subtasks.length === 0 && <p className="text-xs text-[#777367] italic">No subtasks.</p>}
                            {isLead && !locked && (
                                <form onSubmit={addSubtask} className="flex gap-2 mt-2">
                                    <input className={field} maxLength={150} placeholder="New subtask" value={subtaskTitle} onChange={e => setSubtaskTitle(e.target.value)} />
                                    <button type="submit" disabled={busy || !subtaskTitle.trim()} className={button}>Add</button>
                                </form>
                            )}
                        </div>

                        <div>
                            <h4 className={heading}>Comments ({task.comments.length})</h4>
                            <ul className="space-y-2 mb-2">
                                {task.comments.map(c => (
                                    <li key={c.id} className="rounded-xl bg-[#EEE8DD]/70 dark:bg-[#252B20] px-3 py-2">
                                        <span className="block text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7]">
                                            {c.author} · {new Date(c.createdAt).toLocaleString()}
                                        </span>
                                        <span className="block text-xs text-[#29291F] dark:text-[#F5F1E9] whitespace-pre-wrap break-words">{c.message}</span>
                                    </li>
                                ))}
                            </ul>
                            <form onSubmit={addComment} className="flex gap-2 items-end">
                                <textarea className={`${field} resize-none`} rows={2} maxLength={2000} placeholder="Write a comment" value={comment} onChange={e => setComment(e.target.value)} />
                                <button type="submit" disabled={busy || !comment.trim()} className={button}>Send</button>
                            </form>
                        </div>

                        {isLead && task.status === 'QUALITY_ASSURANCE' && (
                            <div className="pt-3 border-t border-[#D6CDBC]/60 dark:border-[#384232]">
                                <h4 className={heading}>Review</h4>
                                <p className="text-[11px] text-[#777367] mb-2">To send the task back, write what needs to change in the comment box first.</p>
                                <div className="flex gap-2">
                                    <button disabled={busy} onClick={() => review('approve')} className={`${button} flex-1 flex items-center justify-center gap-1.5`}>
                                        <Check size={13} /> Approve
                                    </button>
                                    <button disabled={busy || !comment.trim()} onClick={() => review('reject')} className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#A84B4B] text-[#A84B4B] text-[11px] font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer">
                                        <Undo2 size={13} /> Send Back
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}

export default TaskDetailModal;
