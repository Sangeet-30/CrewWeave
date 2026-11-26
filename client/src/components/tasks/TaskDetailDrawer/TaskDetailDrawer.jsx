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
  AlertTriangle,
  Paperclip,
  Download,
} from 'lucide-react';
import { format } from 'date-fns';
import { closeTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import { joinProjectRoom, leaveProjectRoom } from '../../../services/socket';
import useWorkspaceRole, { ROLE_RANKS } from '../../../hooks/useWorkspaceRole';
import { isTaskOverdue, getTodayDateString } from '../../../utils';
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
  useUploadFileMutation,
} from '../../../services/api';
import Button from '../../ui/Button/Button';
import Badge from '../../ui/Badge/Badge';
import Skeleton from '../../ui/Skeleton/Skeleton';
import ConfirmationModal from '../../ui/ConfirmationModal/ConfirmationModal';
import styles from './TaskDetailDrawer.module.css';

export const TaskDetailDrawer = () => {
  const dispatch = useDispatch();
  const { canDeleteTask, canEditTask, canUpdateTaskStatus, canManageDependencies, canComment, rank } = useWorkspaceRole();
  const currentUser = useSelector((state) => state.auth.user);
  const taskId = useSelector((state) => state.ui.selectedTaskId);
  const isOpen = useSelector((state) => state.ui.isTaskDrawerOpen);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const { data: taskData, isLoading } = useGetTaskQuery(taskId, { skip: !taskId || !isOpen });
  const task = taskData?.data;

  const currentUserId = String(currentUser?._id || currentUser?.id || '');
  const taskReporterId = String(task?.reporter?._id || task?.reporter?.id || task?.reporter || '');
  const taskAssigneeId = String(task?.assignee?._id || task?.assignee?.id || task?.assignee || '');

  const isCreator = Boolean(currentUserId) && Boolean(taskReporterId) && (currentUserId === taskReporterId);
  const isCurrentAssignee = Boolean(currentUserId) && Boolean(taskAssigneeId) && (currentUserId === taskAssigneeId);
  const isProjectCompleted = task?.project?.status === 'completed';
  const canReassign = !isProjectCompleted && (isCreator || (rank >= 5 && !isCurrentAssignee));
  const canDeleteThisTask = !isProjectCompleted && (isCreator || (rank >= 5 && !isCurrentAssignee));

  const isProjectManager = task?.project && (
    String(task.project.owner?._id || task.project.owner || '') === currentUserId ||
    String(task.project.manager?._id || task.project.manager || '') === currentUserId ||
    (task.project.managers && task.project.managers.some((m) => String(m._id || m) === currentUserId)) ||
    (rank === 4 && task.project.members?.some((m) => String(m._id || m) === currentUserId))
  );
  const isTeamLeaderInProject = rank === 3 && task?.project && (
    task.project.members?.some((m) => String(m._id || m) === currentUserId) ||
    isCurrentAssignee || isCreator
  );
  const canChangeStatus = !isProjectCompleted && (
    rank >= 5 ||
    isProjectManager ||
    isTeamLeaderInProject ||
    isCurrentAssignee ||
    isCreator
  );
  const canChangePriority = !isProjectCompleted && (isCreator || (rank >= 5 && !isCurrentAssignee));
  const canChangeDueDate = !isProjectCompleted && (isCreator || (rank >= 5 && !isCurrentAssignee));
  const canEditSpecs = !isProjectCompleted && (isCreator || (rank >= 5 && !isCurrentAssignee));
  const canEditLabels = !isProjectCompleted && (isCreator || isCurrentAssignee || rank >= 3);
  const canEditDependencies = !isProjectCompleted && (isCreator || isCurrentAssignee || canManageDependencies || rank >= 3);

  const { data: membersData } = useGetMembersQuery(currentWorkspaceId, {
    skip: !currentWorkspaceId || !isOpen,
  });

  const effectiveProjectId = task?.project?._id || task?.project;
  const { data: projectTasksData } = useGetTasksByProjectQuery(
    { projectId: effectiveProjectId },
    { skip: !effectiveProjectId || !isOpen }
  );

  const [updateTaskMutation] = useUpdateTaskMutation();
  const [deleteTaskMutation, { isLoading: isDeletingTask }] = useDeleteTaskMutation();
  const [addCommentMutation] = useAddCommentMutation();
  const [deleteCommentMutation] = useDeleteCommentMutation();
  const [addDependencyMutation] = useAddDependencyMutation();
  const [deleteDependencyMutation] = useDeleteDependencyMutation();
  const [uploadFileMutation, { isLoading: isUploadingAttachment }] = useUploadFileMutation();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [commentText, setCommentText] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [selectedDepTaskId, setSelectedDepTaskId] = useState('');
  const [depType, setDepType] = useState('blocks');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const attachmentInputRef = React.useRef(null);

  useEffect(() => {
    if (task) {
      setTitle(task.title || '');
      setDescription(task.description || '');
    }
  }, [task]);

  useEffect(() => {
    if (isOpen && effectiveProjectId) {
      const idStr = String(effectiveProjectId);
      joinProjectRoom(idStr);
      return () => {
        leaveProjectRoom(idStr);
      };
    }
  }, [isOpen, effectiveProjectId]);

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

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      dispatch(addToast({ type: 'error', message: 'Attachment must be less than 10MB.' }));
      return;
    }

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'attachment');
      if (currentWorkspaceId) {
        formData.append('workspaceId', currentWorkspaceId);
      }
      if (effectiveProjectId) {
        formData.append('projectId', effectiveProjectId);
      }
      if (taskId) {
        formData.append('taskId', taskId);
      }

      const res = await uploadFileMutation(formData).unwrap();
      if (res?.data?.url) {
        const newAttachment = {
          name: res.data.name || file.name,
          url: res.data.url,
          publicId: res.data.publicId || '',
          size: res.data.size || file.size,
          mimeType: res.data.mimeType || file.type,
          uploadedAt: new Date().toISOString(),
        };

        const updated = [...(task.attachments || []), newAttachment];
        await handleUpdate({ attachments: updated });
        dispatch(addToast({ type: 'success', message: 'Attachment uploaded to Cloudinary!' }));
      }
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || err.message || 'Failed to upload attachment' }));
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = async (attachmentIndex) => {
    const updated = (task.attachments || []).filter((_, i) => i !== attachmentIndex);
    await handleUpdate({ attachments: updated });
    dispatch(addToast({ type: 'success', message: 'Attachment removed.' }));
  };

  const candidateDepTasks = (projectTasksData?.data || []).filter((t) => t._id !== taskId);

  return (
    <div className={styles.overlay} onClick={() => dispatch(closeTaskDrawer())}>
      <aside className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
              {task?.project?.name || 'Project Task'}
            </span>
            {task?.completedAt && (
              <Badge variant="completed" withDot>
                Completed {format(new Date(task.completedAt), 'MMM d')}
              </Badge>
            )}
            {isTaskOverdue(task) && (
              <Badge variant="overdue" withDot>
                <AlertTriangle size={11} style={{ marginRight: '2px' }} />
                Overdue
              </Badge>
            )}
            {isProjectCompleted && (
              <Badge variant="completed" withDot>
                <CheckCircle2 size={11} style={{ marginRight: '2px' }} />
                Project Completed (Locked)
              </Badge>
            )}
          </div>
          <div className={styles.headerActions}>
            {canDeleteThisTask && (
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

        {isProjectCompleted && (
          <div
            style={{
              margin: '12px 24px 0',
              padding: '10px 14px',
              borderRadius: 'var(--cw-radius-md)',
              backgroundColor: 'rgba(34, 197, 94, 0.1)',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              color: 'var(--cw-success)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '13px',
              fontWeight: '600',
            }}
          >
            <CheckCircle2 size={16} />
            <span>This project is marked as Completed. All tasks are closed and locked.</span>
          </div>
        )}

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
              readOnly={!canEditSpecs}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                if (canEditSpecs && title.trim() && title !== task.title) {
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
                  disabled={!canChangeStatus}
                  title={!canChangeStatus ? "Only the task assignee, creator, team leader, or manager can change this task's status" : undefined}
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
                  disabled={!canChangePriority}
                  title={!canChangePriority ? 'Priority can only be changed by the task creator' : 'Change priority'}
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
                <span className={styles.metaLabel}>
                  <User size={13} /> Assignee
                  {(task.assignee?.isDeleted || task.assignee?.isActive === false) && (
                    <span style={{ fontSize: '11px', color: 'var(--cw-danger)', fontWeight: '700', marginLeft: '6px', textDecoration: 'line-through' }}>
                      (Deleted Account)
                    </span>
                  )}
                </span>
                <select
                  className={styles.metaSelect}
                  value={task.assignee?._id || task.assignee || ''}
                  disabled={!canReassign}
                  title={!canReassign ? 'Only the task creator can reassign this task' : 'Reassign task'}
                  onChange={(e) => {
                    const newAssigneeId = e.target.value;
                    if (!newAssigneeId) return;

                    const targetMember = (membersData?.data || []).find((m) => m.user?._id === newAssigneeId);
                    if (!targetMember) return;

                    if (targetMember.user?.isDeleted || targetMember.user?.isActive === false) {
                      dispatch(addToast({
                        type: 'error',
                        message: 'Cannot assign tasks to a deactivated or deleted user account.'
                      }));
                      return;
                    }

                    const targetRank = targetMember.role ? (ROLE_RANKS[targetMember.role] || 2) : 2;
                    const isSelf = String(newAssigneeId) === currentUserId;

                    // Creator assigning: cannot assign to someone with the same or higher post (unless self)
                    if (!isSelf && targetRank >= rank) {
                      dispatch(addToast({
                        type: 'error',
                        message: `Cannot assign task to someone with the same or higher post (${targetMember.role}). Tasks can only be assigned to members with a lower post.`
                      }));
                      return;
                    }

                    handleUpdate({ assignee: newAssigneeId });
                  }}
                >
                  {(membersData?.data || []).map((m) => {
                    const isUserDeleted = m.user?.isDeleted || m.user?.isActive === false;
                    const memberRank = ROLE_RANKS[m.role] || 2;
                    const isSelf = String(m.user?._id || '') === currentUserId;
                    const isAllowed = isSelf || memberRank < rank;

                    if (isUserDeleted) {
                      return (
                        <option
                          key={m.user?._id || m._id}
                          value={m.user?._id}
                          disabled
                          style={{ color: 'var(--cw-text-tertiary)', textDecoration: 'line-through' }}
                        >
                          ❌ {m.user?.name || 'Deleted User'} (Deleted Account)
                        </option>
                      );
                    }

                    return (
                      <option
                        key={m.user?._id || m._id}
                        value={m.user?._id}
                        disabled={!isAllowed}
                      >
                        {m.user?.name || 'Teammate'} ({m.role || 'Member'}){!isAllowed ? ' — Same or Higher Post' : ''}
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
                  min={getTodayDateString()}
                  disabled={!canChangeDueDate}
                  title={
                    isProjectCompleted
                      ? 'Project is completed - task cannot be edited'
                      : !canChangeDueDate
                      ? 'Due date can only be changed by the task creator'
                      : 'Change due date'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val && val < getTodayDateString()) {
                      dispatch(addToast({ type: 'error', message: 'Due date cannot be in the past.' }));
                      return;
                    }
                    handleUpdate({ dueDate: val || null });
                  }}
                />
                {isTaskOverdue(task) && (
                  <span style={{
                    fontSize: '11px',
                    color: 'var(--cw-danger)',
                    fontWeight: '700',
                    marginTop: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}>
                    <AlertTriangle size={12} />
                    This task is past due date ({format(new Date(task.dueDate), 'MMM d, yyyy')})!
                  </span>
                )}
              </div>

              {/* Created By / Reporter */}
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}><User size={13} /> Created By</span>
                <div className={styles.metaSelect} style={{ display: 'flex', alignItems: 'center', cursor: 'default' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {task.reporter?.name || 'Creator'}
                  </span>
                </div>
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
                    {canEditLabels && (
                      <X
                        size={12}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleRemoveLabel(label)}
                      />
                    )}
                  </span>
                ))}
                {canEditLabels && (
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
                readOnly={!canEditSpecs}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={() => {
                  if (canEditSpecs && description !== task.description) {
                    handleUpdate({ description });
                  }
                }}
                placeholder={canEditSpecs ? "Add a detailed description for this task..." : "No description provided."}
              />
            </div>

            {/* Attachments */}
            <div className={styles.section}>
              <div className={styles.sectionHeading}>
                <span><Paperclip size={15} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Attachments ({task.attachments?.length || 0})</span>
                {canEditSpecs && (
                  <>
                    <input
                      type="file"
                      ref={attachmentInputRef}
                      onChange={handleUploadAttachment}
                      style={{ display: 'none' }}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => attachmentInputRef.current?.click()}
                      disabled={isUploadingAttachment}
                      style={{ height: '26px', fontSize: '12px' }}
                    >
                      <Plus size={12} style={{ marginRight: '4px' }} />
                      {isUploadingAttachment ? 'Uploading...' : 'Add File'}
                    </Button>
                  </>
                )}
              </div>

              {task.attachments?.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {task.attachments.map((att, idx) => (
                    <div
                      key={att._id || idx}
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
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          color: 'var(--cw-text-brand)',
                          textDecoration: 'none',
                          fontWeight: '500',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          flex: 1,
                        }}
                      >
                        <Paperclip size={14} style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{att.name}</span>
                        {att.size ? (
                          <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)' }}>
                            ({Math.round(att.size / 1024)} KB)
                          </span>
                        ) : null}
                      </a>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '12px' }}>
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={att.name}
                          style={{ color: 'var(--cw-text-tertiary)' }}
                          title="Download"
                        >
                          <Download size={14} />
                        </a>
                        {canEditSpecs && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(idx)}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-text-tertiary)' }}
                            title="Remove attachment"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)' }}>No files attached.</div>
              )}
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
                      {canEditDependencies && (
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
              {canEditDependencies && (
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
                {(task.comments || []).map((c) => {
                  if (c.isSystem) {
                    return (
                      <div
                        key={c._id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 12px',
                          borderRadius: 'var(--cw-radius-md)',
                          backgroundColor: 'var(--cw-bg-surface-secondary)',
                          border: '1px solid var(--cw-border-subtle)',
                          fontSize: '12px',
                          color: 'var(--cw-text-secondary)',
                          margin: '4px 0',
                        }}
                      >
                        <div
                          style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: 'var(--cw-primary-purple)',
                            color: '#FFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '10px',
                            fontWeight: '700',
                            flexShrink: 0,
                          }}
                        >
                          {c.author?.name?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
                          <strong style={{ color: 'var(--cw-text-primary)' }}>{c.author?.name || 'System'}</strong>{' '}
                          <span>{c.content}</span>
                        </div>
                        <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)', flexShrink: 0 }}>
                          {c.createdAt ? format(new Date(c.createdAt), 'MMM d, h:mm a') : ''}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div key={c._id} className={styles.commentCard}>
                      <div className={styles.commentHeader}>
                        <div className={styles.commentAuthor}>
                          <div style={{ width: '22px', height: '22px', borderRadius: '50%', backgroundColor: 'var(--cw-primary-purple)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: '700' }}>
                            {c.author?.name?.charAt(0).toUpperCase() || 'U'}
                          </div>
                          <span>{c.author?.name || 'Teammate'}</span>
                        </div>
                        <span className={styles.commentTime}>
                          {c.createdAt ? format(new Date(c.createdAt), 'MMM d, h:mm a') : ''}
                        </span>
                      </div>
                      <div className={styles.commentText}>{c.content}</div>
                    </div>
                  );
                })}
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
