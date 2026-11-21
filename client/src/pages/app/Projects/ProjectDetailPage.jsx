import React, { useState, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  FolderKanban,
  Kanban,
  Calendar,
  BarChart3,
  Users,
  User,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Settings,
  Camera,
  Upload,
  AlertTriangle,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  useGetProjectQuery,
  useGetTasksByProjectQuery,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
  useUpdateTaskMutation,
} from '../../../services/api';
import { openModal, openTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { processImageFile } from '../../../utils/imageUtils';
import { isTaskOverdue, isProjectOverdue, DEFAULT_PROJECT_COVER, getTodayDateString } from '../../../utils';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import ConfirmationModal from '../../../components/ui/ConfirmationModal/ConfirmationModal';
import Modal from '../../../components/ui/Modal/Modal';
import Input from '../../../components/ui/Input/Input';

export const ProjectDetailPage = () => {
  const { projectId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector((state) => state.auth.user);
  const { canCreateTask, canDeleteProject, canEditProject, isManagerOrAbove } = useWorkspaceRole();

  const { data: projectData, isLoading: projectLoading } = useGetProjectQuery(projectId);
  const project = projectData?.data;

  const currentUserId = String(currentUser?._id || currentUser?.id || '');
  const projectOwnerId = String(project?.owner?._id || project?.owner || '');
  const isCreator = Boolean(currentUserId) && Boolean(projectOwnerId) && currentUserId === projectOwnerId;

  const { data: tasksData } = useGetTasksByProjectQuery({ projectId });
  const tasks = tasksData?.data || [];

  const isCompleted = project?.status === 'completed';

  const [deleteProjectMutation, { isLoading: isDeletingProject }] = useDeleteProjectMutation();
  const [updateProjectMutation] = useUpdateProjectMutation();
  const [updateTaskMutation] = useUpdateTaskMutation();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showRemoveCoverModal, setShowRemoveCoverModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState('in_progress');
  const [editDueDate, setEditDueDate] = useState('');
  const [editPriority, setEditPriority] = useState('medium');
  const [editError, setEditError] = useState('');
  const [isUpdatingProject, setIsUpdatingProject] = useState(false);
  const [isStatusUpdating, setIsStatusUpdating] = useState(false);
  const coverFileInputRef = useRef(null);

  const handleOpenEditModal = () => {
    if (project) {
      setEditName(project.name || '');
      setEditDescription(project.description || '');
      setEditStatus(project.status || 'in_progress');
      setEditDueDate(project.dueDate ? new Date(project.dueDate).toISOString().split('T')[0] : '');
      setEditPriority(project.priority || 'medium');
      setEditError('');
      setShowEditModal(true);
    }
  };

  const handleSaveProjectEdit = async (e) => {
    e.preventDefault();
    if (!editName.trim()) {
      setEditError('Project name is required');
      return;
    }
    if (editDueDate && editDueDate < getTodayDateString()) {
      setEditError('Target due date cannot be in the past. Please select today or a future date.');
      return;
    }

    setIsUpdatingProject(true);
    setEditError('');
    try {
      await updateProjectMutation({
        projectId,
        name: editName.trim(),
        description: editDescription.trim(),
        status: editStatus,
        dueDate: editDueDate || null,
        priority: editPriority,
      }).unwrap();

      setShowEditModal(false);
      dispatch(addToast({ type: 'success', message: 'Project details updated successfully!' }));
    } catch (err) {
      setEditError(err.data?.message || 'Failed to update project details');
    } finally {
      setIsUpdatingProject(false);
    }
  };

  const handleToggleComplete = async (e, task) => {
    e.stopPropagation();
    if (isCompleted) {
      dispatch(addToast({
        type: 'info',
        message: 'This project is completed and locked. Reopen the project to edit tasks.',
      }));
      return;
    }

    const nextStatus = task.status === 'completed' ? 'todo' : 'completed';
    try {
      await updateTaskMutation({ taskId: task._id, status: nextStatus }).unwrap();
      dispatch(addToast({
        type: 'success',
        message: nextStatus === 'completed' ? 'Task completed! 🎉' : 'Task reopened',
      }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to update task status' }));
    }
  };

  const executeCompleteProject = async () => {
    setIsStatusUpdating(true);
    try {
      await updateProjectMutation({ projectId, status: 'completed' }).unwrap();
      setShowCompleteModal(false);
      dispatch(addToast({
        type: 'success',
        message: 'Project marked as completed! All tasks have been completed and locked.',
      }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to complete project' }));
    } finally {
      setIsStatusUpdating(false);
    }
  };

  const executeReopenProject = async () => {
    setIsStatusUpdating(true);
    try {
      await updateProjectMutation({ projectId, status: 'in_progress' }).unwrap();
      setShowReopenModal(false);
      dispatch(addToast({
        type: 'success',
        message: 'Project reopened! Tasks are unlocked for editing.',
      }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to reopen project' }));
    } finally {
      setIsStatusUpdating(false);
    }
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processImageFile(file, { maxWidth: 1200, maxHeight: 600, quality: 0.88 });
      await updateProjectMutation({ projectId, coverImage: dataUrl }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Project cover photo updated!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.message || 'Failed to update cover' }));
    }
    e.target.value = '';
  };

  const executeRemoveCover = async () => {
    try {
      await updateProjectMutation({ projectId, coverImage: '' }).unwrap();
      setShowRemoveCoverModal(false);
      dispatch(addToast({ type: 'success', message: 'Project cover photo removed.' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.message || 'Failed to remove cover' }));
    }
  };

  const executeDeleteProject = async () => {
    try {
      await deleteProjectMutation(projectId).unwrap();
      setShowDeleteModal(false);
      dispatch(addToast({ type: 'success', message: 'Project deleted' }));
      navigate('/app/projects');
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to delete project' }));
    }
  };

  if (projectLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <Skeleton height="180px" />
        <Skeleton height="300px" />
      </div>
    );
  }

  if (!project) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px' }}>
        <h2>Project not found</h2>
        <Link to="/app/projects"><Button variant="primary" size="sm">Back to Projects</Button></Link>
      </div>
    );
  }

  const stats = project.stats || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Project Banner Card */}
      <div
        style={{
          borderRadius: 'var(--cw-radius-xl)',
          background: 'var(--cw-card-bg)',
          border: '1px solid var(--cw-card-border)',
          overflow: 'hidden',
          boxShadow: 'var(--cw-shadow-sm)',
        }}
      >
        {/* Cover Banner with Default Cover Image Support */}
        <div
          style={{
            height: '180px',
            backgroundImage: `linear-gradient(rgba(0, 0, 0, 0.15), rgba(0, 0, 0, 0.55)), url(${project.coverImage || DEFAULT_PROJECT_COVER})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            position: 'relative',
          }}
        >
          {isCreator && !isCompleted && (
            <div
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                display: 'flex',
                gap: '8px',
                background: 'rgba(0, 0, 0, 0.65)',
                padding: '4px 8px',
                borderRadius: 'var(--cw-radius-md)',
                backdropFilter: 'blur(4px)',
              }}
            >
              <button
                type="button"
                onClick={() => coverFileInputRef.current?.click()}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
                title={project.coverImage ? 'Upload new cover photo' : 'Upload custom cover photo'}
              >
                <Camera size={14} /> {project.coverImage ? 'Change Cover' : 'Upload Cover'}
              </button>
              {project.coverImage && (
                <button
                  type="button"
                  onClick={() => setShowRemoveCoverModal(true)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#ff6b6b',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                  title="Reset to default cover photo"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          )}
        </div>

        <input
          type="file"
          ref={coverFileInputRef}
          onChange={handleCoverUpload}
          accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
          style={{ display: 'none' }}
        />

        <div style={{ padding: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '26px', fontWeight: '800' }}>{project?.name || 'Project'}</h1>
              <Badge variant={project?.status}>{project?.status ? project.status.replace('_', ' ') : 'Active'}</Badge>
              {isCompleted && (
                <span
                  style={{
                    backgroundColor: 'rgba(34, 197, 94, 0.15)',
                    color: 'var(--cw-success)',
                    border: '1px solid rgba(34, 197, 94, 0.4)',
                    fontSize: '12px',
                    fontWeight: '700',
                    padding: '3px 10px',
                    borderRadius: 'var(--cw-radius-full)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <CheckCircle2 size={13} /> Completed & Locked
                </span>
              )}
              <Badge variant={project?.priority}>{project?.priority || 'medium'}</Badge>
            </div>

            {/* Creator Information Badge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  color: 'var(--cw-text-secondary)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  padding: '3px 10px',
                  borderRadius: 'var(--cw-radius-full)',
                  border: '1px solid var(--cw-border-subtle)',
                }}
              >
                {project?.owner?.avatar ? (
                  <img
                    src={project.owner.avatar}
                    alt={project.owner.name || 'Creator'}
                    style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--cw-primary-purple)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '10px',
                      fontWeight: '700',
                    }}
                  >
                    {(project?.owner?.name || 'C').charAt(0).toUpperCase()}
                  </div>
                )}
                <span>
                  Created by <strong style={{ color: 'var(--cw-text-primary)' }}>{project?.owner?.name || 'Creator'}</strong>
                </span>
              </div>
            </div>

            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)', maxWidth: '640px', lineHeight: 1.5 }}>
              {project.description || 'No description provided.'}
            </p>

            {/* Project Metadata Info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '14px', flexWrap: 'wrap' }}>
              {/* Creator Chip */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '13px',
                  color: 'var(--cw-text-secondary)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  padding: '4px 10px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border-subtle)',
                }}
              >
                <User size={14} color="var(--cw-primary-purple)" />
                <span>Creator: <strong style={{ color: 'var(--cw-text-primary)' }}>{project?.owner?.name || 'Creator'}</strong></span>
              </div>

              {/* Target Due Date Info */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '13px',
                  color: isProjectOverdue(project) ? 'var(--cw-danger)' : 'var(--cw-text-secondary)',
                  fontWeight: isProjectOverdue(project) ? '700' : '500',
                  backgroundColor: isProjectOverdue(project) ? 'var(--cw-danger-bg)' : 'var(--cw-bg-surface-secondary)',
                  padding: '4px 10px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: isProjectOverdue(project) ? '1px solid rgba(220, 38, 38, 0.3)' : '1px solid var(--cw-border-subtle)',
                }}
              >
                {isProjectOverdue(project) ? <AlertTriangle size={14} color="var(--cw-danger)" /> : <Calendar size={14} />}
                <span>
                  {project.dueDate ? `Target Due Date: ${format(new Date(project.dueDate), 'MMMM d, yyyy')}` : 'No target due date set'}
                </span>
                {isProjectOverdue(project) && <Badge variant="overdue" withDot>Overdue</Badge>}
              </div>

              {project.startDate && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                  <Clock size={13} />
                  <span>Started: {format(new Date(project.startDate), 'MMM d, yyyy')}</span>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {isCreator && (
              isCompleted ? (
                <Button
                  variant="outline"
                  size="sm"
                  icon={<RotateCcw size={14} />}
                  onClick={() => setShowReopenModal(true)}
                  title="Reopen project and unlock tasks"
                >
                  Reopen Project
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  icon={<CheckCircle2 size={14} style={{ color: 'var(--cw-success)' }} />}
                  onClick={() => setShowCompleteModal(true)}
                  title="Mark project as completed and lock tasks"
                >
                  Mark as Completed
                </Button>
              )
            )}

            <Link to={`/app/projects/${projectId}/board`}>
              <Button variant="primary" size="sm" icon={<Kanban size={15} />}>
                Kanban Board
              </Button>
            </Link>
            {isCreator && (
              <Button
                variant="outline"
                size="sm"
                icon={<Pencil size={14} />}
                onClick={handleOpenEditModal}
                disabled={isCompleted}
                title={isCompleted ? 'Project is completed and locked. Reopen project to edit details.' : 'Edit project name, description, and due date'}
              >
                Edit Project
              </Button>
            )}
            {canCreateTask && !isCompleted && (
              <Button
                variant="outline"
                size="sm"
                icon={<Plus size={15} />}
                onClick={() => dispatch(openModal({ modal: 'createTask', data: { projectId } }))}
              >
                Add Task
              </Button>
            )}
            {canDeleteProject && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowDeleteModal(true)}
                style={{ color: 'var(--cw-danger)' }}
                title="Delete project"
              >
                <Trash2 size={16} />
              </Button>
            )}
          </div>
        </div>

        {/* Quick Stat Counter Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            borderTop: '1px solid var(--cw-border-subtle)',
            backgroundColor: 'var(--cw-bg-surface-secondary)',
            padding: '16px 28px',
            textAlign: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>Total Tasks</div>
            <div style={{ fontSize: '20px', fontWeight: '800' }}>{stats.total || 0}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>To Do</div>
            <div style={{ fontSize: '20px', fontWeight: '800' }}>{stats.todo || 0}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--cw-text-brand)' }}>In Progress</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: 'var(--cw-text-brand)' }}>{stats.inProgress || 0}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#D97706' }}>In Review</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: '#D97706' }}>{stats.inReview || 0}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--cw-success)' }}>Completed</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: 'var(--cw-success)' }}>{stats.completed || 0}</div>
          </div>
        </div>
      </div>

      {/* Completed Project Notification Banner */}
      {isCompleted && (
        <div
          style={{
            padding: '16px 20px',
            borderRadius: 'var(--cw-radius-xl)',
            backgroundColor: 'rgba(34, 197, 94, 0.1)',
            border: '1px solid rgba(34, 197, 94, 0.35)',
            color: 'var(--cw-success)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CheckCircle2 size={24} style={{ color: 'var(--cw-success)', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: '700', fontSize: '15px' }}>Project Completed & Tasks Locked</div>
              <div style={{ fontSize: '13px', opacity: 0.9 }}>
                All tasks are automatically completed. Task editing is locked for all workspace members.
              </div>
            </div>
          </div>
          {isCreator ? (
            <Button
              variant="outline"
              size="sm"
              icon={<RotateCcw size={14} />}
              onClick={() => setShowReopenModal(true)}
            >
              Reopen Project
            </Button>
          ) : (
            <span style={{ fontSize: '12px', fontStyle: 'italic', opacity: 0.85 }}>
              (Only the project creator can reopen this project)
            </span>
          )}
        </div>
      )}

      {/* Task List Table */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: '18px', fontWeight: '700' }}>Project Tasks ({tasks.length})</h3>
          {!isCompleted && canCreateTask && (
            <Button
              variant="ghost"
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => dispatch(openModal({ modal: 'createTask', data: { projectId } }))}
            >
              Create Task
            </Button>
          )}
        </div>

        {tasks.length === 0 ? (
          <div style={{ padding: '36px', textAlign: 'center', background: 'var(--cw-card-bg)', borderRadius: 'var(--cw-radius-lg)', border: '1px dashed var(--cw-border)' }}>
            No tasks in this project yet. Click "Create Task" or open the Kanban Board.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tasks.map((task) => {
              const isOverdue = isTaskOverdue(task);

              return (
                <div
                  key={task._id}
                  onClick={() => dispatch(openTaskDrawer(task._id))}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 18px',
                    borderRadius: 'var(--cw-radius-lg)',
                    backgroundColor: 'var(--cw-card-bg)',
                    border: '1px solid var(--cw-card-border)',
                    borderLeft: isOverdue ? '4px solid var(--cw-danger)' : '1px solid var(--cw-card-border)',
                    cursor: 'pointer',
                    boxShadow: 'var(--cw-shadow-sm)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <button
                      type="button"
                      disabled={isCompleted}
                      onClick={(e) => handleToggleComplete(e, task)}
                      title={isCompleted ? 'Project is completed (locked)' : (task.status === 'completed' ? 'Mark as incomplete' : 'Mark as completed')}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: isCompleted ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        color: task.status === 'completed' ? 'var(--cw-success)' : 'var(--cw-text-tertiary)',
                        opacity: isCompleted ? 0.7 : 1,
                      }}
                    >
                      <CheckCircle2 size={18} />
                    </button>
                    <span style={{
                      fontSize: '14px',
                      fontWeight: '600',
                      textDecoration: task.status === 'completed' ? 'line-through' : 'none',
                      color: task.status === 'completed' ? 'var(--cw-text-secondary)' : 'var(--cw-text-primary)'
                    }}>
                      {task.title}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {isOverdue && (
                      <Badge variant="overdue" withDot>
                        <AlertTriangle size={11} style={{ marginRight: '2px' }} /> Overdue
                      </Badge>
                    )}
                    <Badge variant={task.priority}>{task.priority}</Badge>
                    <Badge variant={task.status}>{task.status ? task.status.replace('_', ' ') : 'todo'}</Badge>
                    {task.dueDate && (
                      <span style={{
                        fontSize: '12px',
                        fontWeight: isOverdue ? '700' : '500',
                        color: isOverdue ? 'var(--cw-danger)' : 'var(--cw-text-secondary)',
                        backgroundColor: isOverdue ? 'var(--cw-danger-bg)' : 'transparent',
                        padding: isOverdue ? '2px 6px' : '0',
                        borderRadius: 'var(--cw-radius-sm)',
                        border: isOverdue ? '1px solid rgba(220, 38, 38, 0.25)' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}>
                        {isOverdue ? <AlertTriangle size={12} color="var(--cw-danger)" /> : <Calendar size={12} />}
                        {format(new Date(task.dueDate), 'MMM d')}
                      </span>
                    )}
                    {task.assignee && (
                      <span
                        style={{
                          fontSize: '12px',
                          color: (task.assignee.isDeleted || task.assignee.isActive === false)
                            ? 'var(--cw-text-tertiary)'
                            : 'var(--cw-text-secondary)',
                          textDecoration: (task.assignee.isDeleted || task.assignee.isActive === false)
                            ? 'line-through'
                            : 'none',
                        }}
                      >
                        {task.assignee?.name || (typeof task.assignee === 'string' ? 'Assigned' : 'Teammate')}
                        {(task.assignee.isDeleted || task.assignee.isActive === false) && ' (Deactivated)'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={executeDeleteProject}
        title="Delete Project"
        description="Are you sure you want to delete this project? All associated tasks, dependencies, and discussion comments will be permanently erased."
        itemName={project?.name}
        confirmText="Delete Project"
        variant="danger"
        isLoading={isDeletingProject}
      />

      <ConfirmationModal
        isOpen={showRemoveCoverModal}
        onClose={() => setShowRemoveCoverModal(false)}
        onConfirm={executeRemoveCover}
        title="Remove Cover Photo"
        description="Are you sure you want to remove the cover photo for this project? The project will revert to a default header."
        itemName={project?.name}
        confirmText="Remove Cover"
        cancelText="Cancel"
        variant="danger"
      />

      <ConfirmationModal
        isOpen={showCompleteModal}
        onClose={() => setShowCompleteModal(false)}
        onConfirm={executeCompleteProject}
        title="Mark Project as Completed"
        description="Are you sure you want to mark this project as completed? All associated tasks will automatically be marked as completed and locked for all workspace members."
        itemName={project?.name}
        confirmText="Complete Project & Lock Tasks"
        variant="primary"
        isLoading={isStatusUpdating}
      />

      <ConfirmationModal
        isOpen={showReopenModal}
        onClose={() => setShowReopenModal(false)}
        onConfirm={executeReopenProject}
        title="Reopen Project"
        description="Are you sure you want to reopen this project? Its status will return to In Progress and tasks will be unlocked for editing."
        itemName={project?.name}
        confirmText="Reopen Project"
        variant="primary"
        isLoading={isStatusUpdating}
      />

      {/* Edit Project Details Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Edit Project Details"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowEditModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={isUpdatingProject} onClick={handleSaveProjectEdit}>
              Save Changes
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveProjectEdit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {editError && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 'var(--cw-radius-md)',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                color: 'var(--cw-danger)',
                fontSize: '13px',
              }}
            >
              {editError}
            </div>
          )}

          <Input
            label="Project Name"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder="e.g. Design System & Component Library"
            autoFocus
          />

          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--cw-text-primary)' }}>
              Description
            </label>
            <textarea
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              placeholder="Describe the project goals, scope, and objectives..."
              rows={4}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-input-bg)',
                color: 'var(--cw-text-primary)',
                fontSize: '14px',
                outline: 'none',
                resize: 'vertical',
                fontFamily: 'inherit',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--cw-text-primary)' }}>
                Status / Stage
              </label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                style={{
                  width: '100%',
                  height: '40px',
                  padding: '0 12px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border)',
                  backgroundColor: 'var(--cw-input-bg)',
                  color: 'var(--cw-text-primary)',
                  fontSize: '14px',
                  outline: 'none',
                }}
              >
                <option value="in_progress">In Progress (Active)</option>
                <option value="planning">Planning (Scoping & Roadmap)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block', color: 'var(--cw-text-primary)' }}>
                Priority
              </label>
              <select
                value={editPriority}
                onChange={(e) => setEditPriority(e.target.value)}
                style={{
                  width: '100%',
                  height: '40px',
                  padding: '0 12px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border)',
                  backgroundColor: 'var(--cw-input-bg)',
                  color: 'var(--cw-text-primary)',
                  fontSize: '14px',
                  outline: 'none',
                }}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <Input
              label="Target Due Date"
              type="date"
              min={getTodayDateString()}
              value={editDueDate}
              onChange={(e) => setEditDueDate(e.target.value)}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ProjectDetailPage;
