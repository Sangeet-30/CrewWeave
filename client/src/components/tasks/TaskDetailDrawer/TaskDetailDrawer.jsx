import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  X,
  Trash2,
  Calendar,
  User,
  Flag,
  Tag,
  MessageSquare,
  Link2,
  CheckCircle2,
  Send,
  Plus,
} from 'lucide-react';
import { format } from 'date-fns';
import { closeTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import useWorkspaceRole, { ROLE_RANKS } from '../../../hooks/useWorkspaceRole';
import {
  useGetTaskQuery,
  useUpdateTaskMutation,
  useDeleteTaskMutation,
  useAddCommentMutation,
  useDeleteCommentMutation,
  useAddDependencyMutation,
  useDeleteDependencyMutation,
  useGetMembersQuery,
  useGetTasksByProjectQuery,
} from '../../../services/api';
import Button from '../../ui/Button/Button';
import Badge from '../../ui/Badge/Badge';
import Skeleton from '../../ui/Skeleton/Skeleton';
import ConfirmationModal from '../../ui/ConfirmationModal/ConfirmationModal';
import styles from './TaskDetailDrawer.module.css';

export const TaskDetailDrawer = () => {
  const dispatch = useDispatch();
  const { canDeleteTask, canEditTask, canUpdateTaskStatus, canManageDependencies, canComment, rank } = useWorkspaceRole();
  const taskId = useSelector((state) => state.ui.selectedTaskId);
  const isOpen = useSelector((state) => state.ui.isTaskDrawerOpen);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const { data: taskData, isLoading } = useGetTaskQuery(taskId, { skip: !taskId || !isOpen });
  const task = taskData?.data;

  const { data: membersData } = useGetMembersQuery(currentWorkspaceId, {
    skip: !currentWorkspaceId || !isOpen,
  });

  const { data: projectTasksData } = useGetTasksByProjectQuery(
    { projectId: task?.project?._id },
    { skip: !task?.project?._id || !isOpen }
  );

  const [updateTaskMutation] = useUpdateTaskMutation();
  const [deleteTaskMutation, { isLoading: isDeletingTask }] = useDeleteTaskMutation();
  const [addCommentMutation] = useAddCommentMutation();
  const [deleteCommentMutation] = useDeleteCommentMutation();
  const [addDependencyMutation] = useAddDependencyMutation();
  const [deleteDependencyMutation] = useDeleteDependencyMutation();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [commentText, setCommentText] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [selectedDepTaskId, setSelectedDepTaskId] = useState('');
  const [depType, setDepType] = useState('blocks');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  useEffect(() => {
    if (task) {
      setTitle(task.title || '');
      setDescription(task.description || '');
    }
  }, [task]);

  if (!isOpen) return null;

  const handleUpdate = async (fields) => {
    try {
      await updateTaskMutation({ taskId, ...fields }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Task updated' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to update task' }));
    }
  };

  const executeDeleteTask = async () => {
    try {
      await deleteTaskMutation(taskId).unwrap();
      setShowDeleteModal(false);
      dispatch(addToast({ type: 'success', message: 'Task deleted' }));
      dispatch(closeTaskDrawer());
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to delete task' }));
    }
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      await addCommentMutation({ taskId, content: commentText }).unwrap();
      setCommentText('');
    } catch (err) {
      dispatch(addToast({ type: 'error', message: 'Failed to post comment' }));
    }
  };

  const handleAddDependency = async (e) => {
    e.preventDefault();
    if (!selectedDepTaskId) return;
    try {
      await addDependencyMutation({
        taskId,
        dependsOnTaskId: selectedDepTaskId,
        dependencyType: depType,
      }).unwrap();
      setSelectedDepTaskId('');
      dispatch(addToast({ type: 'success', message: 'Dependency added' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to add dependency' }));
    }
  };

  const handleAddLabel = () => {
    if (!newLabel.trim()) return;
    const updated = Array.from(new Set([...(task.labels || []), newLabel.trim()]));
    handleUpdate({ labels: updated });
    setNewLabel('');
  };

  const handleRemoveLabel = (labelToRemove) => {
    const updated = (task.labels || []).filter((l) => l !== labelToRemove);
    handleUpdate({ labels: updated });
  };

  const candidateDepTasks = (projectTasksData?.data || []).filter((t) => t._id !== taskId);

  return (
    <div className={styles.overlay} onClick={() => dispatch(closeTaskDrawer())}>
      <aside className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
              {task?.project?.name || 'Project Task'}
            </span>
            {task?.completedAt && (
              <Badge variant="completed" withDot>
                Completed {format(new Date(task.completedAt), 'MMM d')}
              </Badge>
            )}
          </div>
          <div className={styles.headerActions}>
            {canDeleteTask && (
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setShowDeleteModal(true)}
                title="Delete task"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-danger)', padding: '6px' }}
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => dispatch(closeTaskDrawer())}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-text-secondary)', padding: '6px' }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {isLoading ? (
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Skeleton height="36px" />
            <Skeleton height="100px" />
            <Skeleton height="120px" />
          </div>
        ) : task ? (
          <div className={styles.body}>
            {/* Title */}
            <input
              type="text"
              className={styles.titleInput}
              value={title}
              readOnly={!canEditTask}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                if (canEditTask && title.trim() && title !== task.title) {
                  handleUpdate({ title });
                }
              }}
              placeholder="Task title..."
            />

            {/* Meta Properties Grid */}
            <div className={styles.metaGrid}>
              {/* Status */}
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}><CheckCircle2 size={13} /> Status</span>
                <select
                  className={styles.metaSelect}
                  value={task.status}
                  disabled={!canUpdateTaskStatus}
                  onChange={(e) => handleUpdate({ status: e.target.value })}
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="in_review">In Review</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              {/* Priority */}
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}><Flag size={13} /> Priority</span>
                <select
                  className={styles.metaSelect}
                  value={task.priority}
                  disabled={!canEditTask}
                  onChange={(e) => handleUpdate({ priority: e.target.value })}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              {/* Assignee */}
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}><User size={13} /> Assignee</span>
                <select
                  className={styles.metaSelect}
                  value={task.assignee?._id || ''}
                  disabled={!canEditTask}
                  onChange={(e) => {
                    const newAssigneeId = e.target.value || null;
                    if (newAssigneeId) {
                      const targetMember = (membersData?.data || []).find((m) => m.user?._id === newAssigneeId);
                      const targetRank = targetMember?.role ? (ROLE_RANKS[targetMember.role] || 2) : 2;
                      if (targetRank > rank) {
                        dispatch(addToast({ type: 'error', message: `Cannot assign task to someone with a higher post (${targetMember.role})` }));
                        return;
                      }
                    }
                    handleUpdate({ assignee: newAssigneeId });
                  }}
                >
                  <option value="">Unassigned</option>
                  {(membersData?.data || []).map((m) => {
                    const memberRank = ROLE_RANKS[m.role] || 2;
                    const isHigherPost = memberRank > rank;
                    return (
                      <option
                        key={m.user?._id}
                        value={m.user?._id}
                        disabled={isHigherPost}
                      >
                        {m.user?.name} ({m.role}){isHigherPost ? ' — Higher post' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Due Date */}
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}><Calendar size={13} /> Due Date</span>
                <input
                  type="date"
                  className={styles.metaSelect}
                  value={task.dueDate ? task.dueDate.substring(0, 10) : ''}
                  disabled={!canEditTask}
                  onChange={(e) => handleUpdate({ dueDate: e.target.value || null })}
                />
              </div>
            </div>

            {/* Labels */}
            <div className={styles.section}>
              <div className={styles.sectionHeading}>
                <span><Tag size={15} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Labels</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                {(task.labels || []).map((label) => (
                  <span
                    key={label}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 8px',
                      borderRadius: 'var(--cw-radius-full)',
                      backgroundColor: 'var(--cw-bg-active-nav)',
                      color: 'var(--cw-text-brand)',
                      fontSize: '12px',
                      fontWeight: '600',
                    }}
                  >
                    {label}
                    {canEditTask && (
                      <X
                        size={12}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleRemoveLabel(label)}
                      />
                    )}
                  </span>
                ))}
                {canEditTask && (
                  <div style={{ display: 'inline-flex', gap: '4px' }}>
                    <input
                      type="text"
                      placeholder="Add label..."
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddLabel())}
                      style={{
                        height: '26px',
                        fontSize: '12px',
                        padding: '0 8px',
                        borderRadius: 'var(--cw-radius-sm)',
                        border: '1px solid var(--cw-border)',
                        backgroundColor: 'var(--cw-bg-surface)',
                        color: 'var(--cw-text-primary)',
                        outline: 'none',
                      }}
                    />
                    <Button variant="secondary" size="sm" onClick={handleAddLabel} style={{ height: '26px', padding: '0 8px' }}>
                      +
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Description */}
            <div className={styles.section}>
              <div className={styles.sectionHeading}>Description</div>
              <textarea
                className={styles.descTextarea}
                value={description}
                readOnly={!canEditTask}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={() => {
                  if (canEditTask && description !== task.description) {
                    handleUpdate({ description });
                  }
                }}
                placeholder={canEditTask ? "Add a detailed description for this task..." : "No description provided."}
              />
            </div>

            {/* Dependencies */}
            <div className={styles.section}>
              <div className={styles.sectionHeading}>
                <span><Link2 size={15} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Dependencies</span>
              </div>

              {task.dependencies?.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {task.dependencies.map((dep) => (
                    <div
                      key={dep._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: 'var(--cw-radius-md)',
                        backgroundColor: 'var(--cw-bg-surface-secondary)',
                        fontSize: '13px',
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: '600', color: 'var(--cw-text-brand)' }}>
                          {dep.dependencyType === 'blocks' ? 'Blocks' : 'Blocked by'}:
                        </span>{' '}
                        <span>
                          {dep.task?._id === taskId ? dep.dependsOnTask?.title : dep.task?.title}
                        </span>
                      </div>
                      {canManageDependencies && (
                        <button
                          type="button"
                          onClick={() => deleteDependencyMutation(dep._id)}
                          style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-text-tertiary)' }}
                          title="Remove dependency"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)' }}>No dependencies.</div>
              )}

              {/* Add dependency row */}
              {canManageDependencies && (
                <form onSubmit={handleAddDependency} style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                  <select
                    value={depType}
                    onChange={(e) => setDepType(e.target.value)}
                    style={{
                      padding: '6px',
                      borderRadius: 'var(--cw-radius-md)',
                      border: '1px solid var(--cw-border)',
                      backgroundColor: 'var(--cw-bg-surface)',
                      color: 'var(--cw-text-primary)',
                      fontSize: '12px',
                    }}
                  >
                    <option value="blocks">Blocks</option>
                    <option value="blocked_by">Blocked by</option>
                  </select>
                  <select
                    value={selectedDepTaskId}
                    onChange={(e) => setSelectedDepTaskId(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '6px',
                      borderRadius: 'var(--cw-radius-md)',
                      border: '1px solid var(--cw-border)',
                      backgroundColor: 'var(--cw-bg-surface)',
                      color: 'var(--cw-text-primary)',
                      fontSize: '12px',
                    }}
                  >
                    <option value="">Select target task...</option>
                    {candidateDepTasks.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <Button type="submit" variant="secondary" size="sm">
                    Add
                  </Button>
                </form>
              )}
            </div>

            {/* Comments & Discussion */}
            <div className={styles.section}>
              <div className={styles.sectionHeading}>
                <span><MessageSquare size={15} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Discussion ({task.comments?.length || 0})</span>
              </div>

              <div className={styles.commentsList}>
                {(task.comments || []).map((c) => (
                  <div key={c._id} className={styles.commentCard}>
                    <div className={styles.commentHeader}>
                      <div className={styles.commentAuthor}>
                        <div style={{ width: '22px', height: '22px', borderRadius: '50%', backgroundColor: 'var(--cw-primary-purple)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: '700' }}>
                          {c.author?.name?.charAt(0).toUpperCase()}
                        </div>
                        <span>{c.author?.name}</span>
                      </div>
                      <span className={styles.commentTime}>
                        {format(new Date(c.createdAt), 'MMM d, h:mm a')}
                      </span>
                    </div>
                    <div className={styles.commentText}>{c.content}</div>
                  </div>
                ))}
              </div>

              {canComment ? (
                <form onSubmit={handlePostComment} className={styles.commentForm}>
                  <textarea
                    placeholder="Leave a comment or feedback..."
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    rows={3}
                    style={{
                      padding: '10px',
                      borderRadius: 'var(--cw-radius-md)',
                      border: '1px solid var(--cw-border)',
                      backgroundColor: 'var(--cw-input-bg)',
                      color: 'var(--cw-text-primary)',
                      fontSize: '13px',
                      fontFamily: 'inherit',
                      resize: 'none',
                      outline: 'none',
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button type="submit" variant="primary" size="sm" icon={<Send size={14} />}>
                      Post Comment
                    </Button>
                  </div>
                </form>
              ) : (
                <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)', border: '1px solid var(--cw-border)', fontSize: '13px', color: 'var(--cw-text-secondary)', textAlign: 'center', fontStyle: 'italic', marginTop: '12px' }}>
                  Viewer Mode — Comments are read-only
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--cw-text-secondary)' }}>
            Task not found.
          </div>
        )}
      </aside>

      <ConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={executeDeleteTask}
        title="Delete Task"
        description="Are you sure you want to delete this task? All comments, checklists, and dependency relations will be permanently removed."
        itemName={task?.title}
        confirmText="Delete Task"
        variant="danger"
        isLoading={isDeletingTask}
      />
    </div>
  );
};

export default TaskDetailDrawer;
