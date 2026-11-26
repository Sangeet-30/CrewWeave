import React, { useState, useRef, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  FolderKanban,
  Kanban,
  Calendar,
  BarChart3,
  Users,
  User,
  UserCheck,
  UserPlus,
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
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  useGetProjectQuery,
  useGetTasksByProjectQuery,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
  useUpdateTaskMutation,
  useGetMembersQuery,
  useUploadFileMutation,
} from '../../../services/api';
import { openModal, openTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import { joinProjectRoom, leaveProjectRoom } from '../../../services/socket';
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
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const { canCreateTask, canDeleteProject, canEditProject, isManagerOrAbove, isViewer, rank } = useWorkspaceRole();

  const { data: projectData, isLoading: projectLoading } = useGetProjectQuery(projectId);
  const project = projectData?.data;
  const projectWorkspaceId = project?.workspace?._id || project?.workspace;
  const isWorkspaceMismatch = Boolean(
    projectWorkspaceId && currentWorkspaceId && String(projectWorkspaceId) !== String(currentWorkspaceId)
  );

  React.useEffect(() => {
    if (isWorkspaceMismatch) {
      navigate('/app/dashboard', { replace: true });
    }
  }, [isWorkspaceMismatch, navigate]);

  React.useEffect(() => {
    if (project?._id && !isWorkspaceMismatch) {
      const idStr = String(project._id);
      joinProjectRoom(idStr);
      return () => {
        leaveProjectRoom(idStr);
      };
    }
  }, [project?._id, isWorkspaceMismatch]);

  const { data: membersData } = useGetMembersQuery(currentWorkspaceId, {
    skip: !currentWorkspaceId,
  });

  const workspaceManagers = (membersData?.data || []).filter(
    (m) => m.role === 'Manager'
  );

  const allProjectManagers = React.useMemo(() => {
    const list = [];
    const seen = new Set();

    if (Array.isArray(project?.managers)) {
      project.managers.forEach((m) => {
        if (m && (m._id || m)) {
          const id = String(m._id || m);
          if (!seen.has(id)) {
            seen.add(id);
            list.push(typeof m === 'object' ? m : { _id: id });
          }
        }
      });
    }

    if (list.length === 0 && project?.manager && (project.manager._id || project.manager)) {
      const id = String(project.manager._id || project.manager);
      if (!seen.has(id)) {
        seen.add(id);
        list.push(typeof project.manager === 'object' ? project.manager : { _id: id });
      }
    }

    return list;
  }, [project]);

  const currentUserId = String(currentUser?._id || currentUser?.id || '');
  const projectOwnerId = String(project?.owner?._id || project?.owner || '');
  const isCreator = Boolean(currentUserId) && Boolean(projectOwnerId) && currentUserId === projectOwnerId;

  const { data: tasksData } = useGetTasksByProjectQuery({ projectId });
  const tasks = tasksData?.data || [];

  const isCompleted = project?.status === 'completed';

  const canUserUpdateTaskStatus = (t) => {
    if (!t || isCompleted || isViewer) return false;
    if (rank >= 5) return true; // Workspace Owner or Admin
    if (!currentUserId) return false;

    const isAssignee = String(t.assignee?._id || t.assignee?.id || t.assignee || '') === currentUserId;
    const isReporter = String(t.reporter?._id || t.reporter?.id || t.reporter || '') === currentUserId;
    if (isAssignee || isReporter) return true;

    // Project Manager check (project owner, designated manager, collaborative managers, or manager role in project.members)
    const isProjectManager = project && (
      String(project.owner?._id || project.owner || '') === currentUserId ||
      String(project.manager?._id || project.manager || '') === currentUserId ||
      allProjectManagers.some((m) => String(m._id || m) === currentUserId) ||
      (rank === 4 && project.members?.some((m) => String(m._id || m) === currentUserId))
    );
    if (isProjectManager) return true;

    // Project Team Leader check
    const isTeamLeaderInProject = rank === 3 && project && (
      project.members?.some((m) => String(m._id || m) === currentUserId)
    );
    if (isTeamLeaderInProject) return true;

    return false;
  };

  const [deleteProjectMutation, { isLoading: isDeletingProject }] = useDeleteProjectMutation();
  const [updateProjectMutation] = useUpdateProjectMutation();
  const [updateTaskMutation] = useUpdateTaskMutation();
  const [uploadFileMutation] = useUploadFileMutation();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showRemoveCoverModal, setShowRemoveCoverModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showManageManagersModal, setShowManageManagersModal] = useState(false);
  const [teamModalTab, setTeamModalTab] = useState('managers'); // 'managers' | 'members'
  const [selectedManagerToAdd, setSelectedManagerToAdd] = useState('');
  const [isUpdatingManagers, setIsUpdatingManagers] = useState(false);
  const [selectedMemberToAdd, setSelectedMemberToAdd] = useState('');
  const [isUpdatingMembers, setIsUpdatingMembers] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState('in_progress');
  const [editDueDate, setEditDueDate] = useState('');
  const [editPriority, setEditPriority] = useState('medium');
  const [editError, setEditError] = useState('');
  const [isUpdatingProject, setIsUpdatingProject] = useState(false);
  const [isStatusUpdating, setIsStatusUpdating] = useState(false);
  const coverFileInputRef = useRef(null);

  const canManageTeam = rank >= 4 || isCreator;

  const workspaceOwnerIds = useMemo(() => {
    return new Set(
      (membersData?.data || [])
        .filter((wm) => wm.role === 'Owner')
        .map((wm) => String(wm.user?._id || wm.user))
    );
  }, [membersData?.data]);

  const projectTeamMembers = useMemo(() => {
    if (!project?.members) return [];
    const excludedIds = new Set(allProjectManagers.map((m) => String(m._id || m)));
    excludedIds.add(projectOwnerId);
    workspaceOwnerIds.forEach((id) => excludedIds.add(id));
    return project.members.filter((m) => !excludedIds.has(String(m._id || m)));
  }, [project?.members, allProjectManagers, projectOwnerId, workspaceOwnerIds]);

  const availableMembersToAdd = useMemo(() => {
    return (membersData?.data || []).filter((wm) => {
      const userId = String(wm.user?._id || wm.user);
      const isDeletedOrInactive = wm.user?.isDeleted || wm.user?.isActive === false;
      const isAlreadyMember = project?.members?.some((m) => String(m._id || m) === userId);
      const isMgr = allProjectManagers.some((m) => String(m._id || m) === userId);
      return (
        wm.role !== 'Owner' &&
        !isDeletedOrInactive &&
        !isAlreadyMember &&
        !isMgr &&
        userId !== projectOwnerId
      );
    });
  }, [membersData?.data, project?.members, allProjectManagers, projectOwnerId]);

  const availableManagersToAdd = workspaceManagers.filter(
    (wm) => !allProjectManagers.some((pm) => String(pm._id || pm) === String(wm.user?._id || wm.user))
  );

  const handleAddMember = async () => {
    if (!selectedMemberToAdd) return;
    setIsUpdatingMembers(true);
    try {
      const currentMemberIds = (project.members || []).map((m) => String(m._id || m));
      if (!currentMemberIds.includes(selectedMemberToAdd)) {
        currentMemberIds.push(selectedMemberToAdd);
      }
      await updateProjectMutation({
        projectId,
        members: currentMemberIds,
      }).unwrap();
      setSelectedMemberToAdd('');
      dispatch(addToast({ type: 'success', message: 'Team member added to project!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to add member' }));
    } finally {
      setIsUpdatingMembers(false);
    }
  };

  const handleRemoveMember = async (memberIdToRemove) => {
    setIsUpdatingMembers(true);
    try {
      const currentMemberIds = (project.members || []).map((m) => String(m._id || m))
        .filter((id) => id !== String(memberIdToRemove));

      await updateProjectMutation({
        projectId,
        members: currentMemberIds,
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Member removed from project.' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to remove member' }));
    } finally {
      setIsUpdatingMembers(false);
    }
  };

  const handleAddManager = async () => {
    if (!selectedManagerToAdd) return;
    setIsUpdatingManagers(true);
    try {
      const currentIds = allProjectManagers.map((m) => String(m._id || m));
      if (!currentIds.includes(selectedManagerToAdd)) {
        currentIds.push(selectedManagerToAdd);
      }
      await updateProjectMutation({
        projectId,
        managers: currentIds,
      }).unwrap();
      setSelectedManagerToAdd('');
      dispatch(addToast({ type: 'success', message: 'Manager added to project!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to add manager' }));
    } finally {
      setIsUpdatingManagers(false);
    }
  };

  const handleRemoveManager = async (managerIdToRemove) => {
    if (String(managerIdToRemove) === projectOwnerId) {
      dispatch(addToast({ type: 'error', message: 'Creator manager cannot be removed from the project.' }));
      return;
    }
    setIsUpdatingManagers(true);
    try {
      const currentIds = allProjectManagers
        .map((m) => String(m._id || m))
        .filter((id) => id !== String(managerIdToRemove));

      await updateProjectMutation({
        projectId,
        managers: currentIds,
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Manager removed from project.' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to remove manager' }));
    } finally {
      setIsUpdatingManagers(false);
    }
  };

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
    if (!canUserUpdateTaskStatus(task)) {
      dispatch(addToast({
        type: 'warning',
        message: 'Only the task assignee, creator, team leader, or manager can change this task status.',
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
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'cover');
      if (currentWorkspaceId) {
        formData.append('workspaceId', currentWorkspaceId);
      }
      if (projectId) {
        formData.append('projectId', projectId);
      }
      const uploadRes = await uploadFileMutation(formData).unwrap();
      if (uploadRes?.data?.url) {
        await updateProjectMutation({ projectId, coverImage: uploadRes.data.url }).unwrap();
        dispatch(addToast({ type: 'success', message: 'Project cover photo uploaded to Cloudinary!' }));
      }
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || err.message || 'Failed to update cover' }));
    } finally {
      e.target.value = '';
    }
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

  if (projectLoading || isWorkspaceMismatch) {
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
          className="cw-grid-5"
          style={{
            borderTop: '1px solid var(--cw-border-subtle)',
            backgroundColor: 'var(--cw-bg-surface-secondary)',
            padding: '16px 20px',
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

      {/* Project Leadership & Managers Section */}
      <div
        style={{
          background: 'var(--cw-card-bg)',
          borderRadius: 'var(--cw-radius-xl)',
          border: '1px solid var(--cw-card-border)',
          padding: '10px 18px',
          boxShadow: 'var(--cw-shadow-sm)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Users size={15} color="var(--cw-primary-purple)" />
            <h3 style={{ fontSize: '13px', fontWeight: '700', margin: 0 }}>
              Leadership & Managers ({allProjectManagers.length}):
            </h3>
          </div>

          {allProjectManagers.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              {allProjectManagers.map((m) => {
                const managerId = String(m._id || m);
                const isCreatorLead = managerId === projectOwnerId;

                return (
                  <div
                    key={managerId}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '4px 10px',
                      borderRadius: 'var(--cw-radius-md)',
                      backgroundColor: 'var(--cw-bg-surface-secondary)',
                      border: '1px solid var(--cw-border-subtle)',
                    }}
                  >
                    {m.avatar ? (
                      <img
                        src={m.avatar}
                        alt={m.name || 'Manager'}
                        style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '22px',
                          height: '22px',
                          borderRadius: '50%',
                          backgroundColor: isCreatorLead ? 'var(--cw-primary-purple)' : '#4B5563',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '11px',
                          fontWeight: '700',
                        }}
                      >
                        {(m.name || 'M').charAt(0).toUpperCase()}
                      </div>
                    )}

                    <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--cw-text-primary)' }}>
                      {m.name || m.email || 'Manager'}
                    </span>

                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: '700',
                        padding: '1px 5px',
                        borderRadius: 'var(--cw-radius-sm)',
                        backgroundColor: isCreatorLead ? 'rgba(104, 71, 232, 0.15)' : 'rgba(59, 130, 246, 0.12)',
                        color: isCreatorLead ? 'var(--cw-primary-purple)' : 'var(--cw-accent-blue)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isCreatorLead ? 'Lead Creator' : 'Co-Manager'}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', fontStyle: 'italic' }}>
              No manager assigned yet
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <Button
            variant="outline"
            size="sm"
            icon={<UserCheck size={13} />}
            onClick={() => setShowManageManagersModal(true)}
            style={{ height: '28px', padding: '0 10px', fontSize: '12px' }}
          >
            {rank >= 5 ? 'Manage Team & Managers' : canManageTeam ? 'Manage Team Members' : 'View Team Details'}
          </Button>
        </div>
      </div>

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
                    {(() => {
                      const canToggle = canUserUpdateTaskStatus(task);
                      return (
                        <button
                          type="button"
                          disabled={isCompleted || !canToggle}
                          onClick={(e) => handleToggleComplete(e, task)}
                          title={
                            isCompleted
                              ? 'Project is completed (locked)'
                              : !canToggle
                              ? "Only the task assignee, creator, team leader, or manager can change this task's status"
                              : (task.status === 'completed' ? 'Mark as incomplete' : 'Mark as completed')
                          }
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            cursor: (isCompleted || !canToggle) ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            color: task.status === 'completed' ? 'var(--cw-success)' : 'var(--cw-text-tertiary)',
                            opacity: (isCompleted || !canToggle) ? 0.35 : 1,
                          }}
                        >
                          <CheckCircle2 size={18} />
                        </button>
                      );
                    })()}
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

          <div className="cw-form-grid-2">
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

      {/* Manage Project Team & Managers Modal */}
      <Modal
        isOpen={showManageManagersModal}
        onClose={() => setShowManageManagersModal(false)}
        title="Project Team & Leadership"
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setShowManageManagersModal(false)}>
            Close
          </Button>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Tab buttons */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--cw-border)', gap: '16px' }}>
            <button
              type="button"
              onClick={() => setTeamModalTab('managers')}
              style={{
                background: 'none',
                border: 'none',
                padding: '8px 4px',
                fontSize: '13px',
                fontWeight: teamModalTab === 'managers' ? '700' : '500',
                color: teamModalTab === 'managers' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
                borderBottom: `2px solid ${teamModalTab === 'managers' ? 'var(--cw-primary-purple)' : 'transparent'}`,
                cursor: 'pointer',
              }}
            >
              Managers ({allProjectManagers.length})
            </button>
            <button
              type="button"
              onClick={() => setTeamModalTab('members')}
              style={{
                background: 'none',
                border: 'none',
                padding: '8px 4px',
                fontSize: '13px',
                fontWeight: teamModalTab === 'members' ? '700' : '500',
                color: teamModalTab === 'members' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
                borderBottom: `2px solid ${teamModalTab === 'members' ? 'var(--cw-primary-purple)' : 'transparent'}`,
                cursor: 'pointer',
              }}
            >
              Team Members ({projectTeamMembers.length})
            </button>
          </div>

          {teamModalTab === 'managers' ? (
            <>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  border: '1px solid var(--cw-border)',
                  fontSize: '13px',
                  color: 'var(--cw-text-secondary)',
                  lineHeight: 1.5,
                }}
              >
                <strong>Collaborative Projects:</strong> Multiple department managers can oversee and lead this project.
                The creator manager is anchored as lead and cannot be removed.
                {rank < 5 && (
                  <div style={{ marginTop: '4px', color: 'var(--cw-text-tertiary)' }}>
                    Only the workspace owner or admin can add or remove project managers.
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
                  Assigned Managers ({allProjectManagers.length})
                </label>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {allProjectManagers.map((m) => {
                    const managerId = String(m._id || m);
                    const isCreatorLead = managerId === projectOwnerId;

                    return (
                      <div
                        key={managerId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 14px',
                          borderRadius: 'var(--cw-radius-md)',
                          backgroundColor: 'var(--cw-bg-surface)',
                          border: '1px solid var(--cw-border)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {m.avatar ? (
                            <img
                              src={m.avatar}
                              alt={m.name || 'Manager'}
                              style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                backgroundColor: 'var(--cw-primary-purple)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '12px',
                                fontWeight: '700',
                              }}
                            >
                              {(m.name || 'M').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--cw-text-primary)' }}>
                              {m.name || m.email || 'Manager'}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                              {m.email}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {isCreatorLead ? (
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: '700',
                                padding: '3px 8px',
                                borderRadius: 'var(--cw-radius-full)',
                                backgroundColor: 'rgba(104, 71, 232, 0.12)',
                                color: 'var(--cw-primary-purple)',
                                border: '1px solid rgba(104, 71, 232, 0.3)',
                              }}
                              title="Creator manager cannot be removed"
                            >
                              Creator Lead
                            </span>
                          ) : (
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: '600',
                                padding: '3px 8px',
                                borderRadius: 'var(--cw-radius-full)',
                                backgroundColor: 'var(--cw-bg-surface-secondary)',
                                color: 'var(--cw-text-secondary)',
                                border: '1px solid var(--cw-border)',
                              }}
                            >
                              Co-Manager
                            </span>
                          )}

                          {rank >= 5 && !isCreatorLead && (
                            <button
                              type="button"
                              disabled={isUpdatingManagers}
                              onClick={() => handleRemoveManager(managerId)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#ff6b6b',
                                cursor: 'pointer',
                                padding: '4px',
                                borderRadius: 'var(--cw-radius-sm)',
                                display: 'flex',
                                alignItems: 'center',
                              }}
                              title="Remove manager from project"
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {allProjectManagers.length === 0 && (
                    <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', padding: '12px 0' }}>
                      No managers assigned to this project yet.
                    </div>
                  )}
                </div>
              </div>

              {rank >= 5 && (
                <div style={{ marginTop: '8px', paddingTop: '16px', borderTop: '1px solid var(--cw-border)' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
                    Add Collaborative Manager
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      value={selectedManagerToAdd}
                      onChange={(e) => setSelectedManagerToAdd(e.target.value)}
                      style={{
                        flex: 1,
                        height: '38px',
                        padding: '0 10px',
                        borderRadius: 'var(--cw-radius-md)',
                        border: '1px solid var(--cw-border)',
                        backgroundColor: 'var(--cw-input-bg)',
                        color: 'var(--cw-text-primary)',
                        fontSize: '13px',
                        outline: 'none',
                      }}
                    >
                      <option value="">Select a Department Manager to add...</option>
                      {availableManagersToAdd.map((m) => (
                        <option key={m.user?._id || m._id} value={m.user?._id || m.user}>
                          {m.user?.name || m.user?.email} ({m.role})
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={isUpdatingManagers}
                      disabled={!selectedManagerToAdd || isUpdatingManagers}
                      onClick={handleAddManager}
                      style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <UserPlus size={14} /> Add Manager
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  border: '1px solid var(--cw-border)',
                  fontSize: '13px',
                  color: 'var(--cw-text-secondary)',
                  lineHeight: 1.5,
                }}
              >
                <strong>Project Team Members:</strong> Members assigned to this project can view project details and collaborate on tasks.
                Adding or removing members sends notifications automatically.
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
                  Assigned Members ({projectTeamMembers.length})
                </label>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {projectTeamMembers.map((m) => {
                    const memberId = String(m._id || m);

                    return (
                      <div
                        key={memberId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 14px',
                          borderRadius: 'var(--cw-radius-md)',
                          backgroundColor: 'var(--cw-bg-surface)',
                          border: '1px solid var(--cw-border)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {m.avatar ? (
                            <img
                              src={m.avatar}
                              alt={m.name || 'Member'}
                              style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                backgroundColor: 'var(--cw-accent-blue)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '12px',
                                fontWeight: '700',
                              }}
                            >
                              {(m.name || 'M').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--cw-text-primary)' }}>
                              {m.name || m.email || 'Member'}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                              {m.email}
                            </div>
                          </div>
                        </div>

                        {canManageTeam && (
                          <button
                            type="button"
                            disabled={isUpdatingMembers}
                            onClick={() => handleRemoveMember(memberId)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#ff6b6b',
                              cursor: 'pointer',
                              padding: '4px',
                              borderRadius: 'var(--cw-radius-sm)',
                              display: 'flex',
                              alignItems: 'center',
                            }}
                            title="Remove member from project"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {projectTeamMembers.length === 0 && (
                    <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', padding: '12px 0' }}>
                      No team members assigned to this project yet.
                    </div>
                  )}
                </div>
              </div>

              {canManageTeam && (
                <div style={{ marginTop: '8px', paddingTop: '16px', borderTop: '1px solid var(--cw-border)' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
                    Add Team Member to Project
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      value={selectedMemberToAdd}
                      onChange={(e) => setSelectedMemberToAdd(e.target.value)}
                      style={{
                        flex: 1,
                        height: '38px',
                        padding: '0 10px',
                        borderRadius: 'var(--cw-radius-md)',
                        border: '1px solid var(--cw-border)',
                        backgroundColor: 'var(--cw-input-bg)',
                        color: 'var(--cw-text-primary)',
                        fontSize: '13px',
                        outline: 'none',
                      }}
                    >
                      <option value="">Select a team member to add...</option>
                      {availableMembersToAdd.map((m) => (
                        <option key={m.user?._id || m._id} value={m.user?._id || m.user}>
                          {m.user?.name || m.user?.email} ({m.role})
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={isUpdatingMembers}
                      disabled={!selectedMemberToAdd || isUpdatingMembers}
                      onClick={handleAddMember}
                      style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <UserPlus size={14} /> Add Member
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default ProjectDetailPage;
