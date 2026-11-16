import React, { useState, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  FolderKanban,
  Kanban,
  Calendar,
  BarChart3,
  Users,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Settings,
  Camera,
  Upload,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  useGetProjectQuery,
  useGetTasksByProjectQuery,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
} from '../../../services/api';
import { openModal, openTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { processImageFile } from '../../../utils/imageUtils';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import ConfirmationModal from '../../../components/ui/ConfirmationModal/ConfirmationModal';

export const ProjectDetailPage = () => {
  const { projectId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { canCreateTask, canDeleteProject, canEditProject } = useWorkspaceRole();

  const { data: projectData, isLoading: projectLoading } = useGetProjectQuery(projectId);
  const project = projectData?.data;

  const { data: tasksData } = useGetTasksByProjectQuery({ projectId });
  const tasks = tasksData?.data || [];

  const [deleteProjectMutation, { isLoading: isDeletingProject }] = useDeleteProjectMutation();
  const [updateProjectMutation] = useUpdateProjectMutation();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showRemoveCoverModal, setShowRemoveCoverModal] = useState(false);
  const coverFileInputRef = useRef(null);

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
        {project.coverImage ? (
          <div
            style={{
              height: '180px',
              backgroundImage: `url(${project.coverImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              position: 'relative',
            }}
          >
            {canEditProject && (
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
                  title="Upload new cover photo"
                >
                  <Camera size={14} /> Change Cover
                </button>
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
                  title="Remove cover photo"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        ) : canEditProject ? (
          <div
            style={{
              padding: '10px 28px',
              borderBottom: '1px solid var(--cw-border-subtle)',
              backgroundColor: 'var(--cw-bg-surface-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
            }}
          >
            <button
              type="button"
              onClick={() => coverFileInputRef.current?.click()}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--cw-text-secondary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
              title="Add a banner cover photo to this project"
            >
              <Upload size={13} /> Add Cover Photo
            </button>
          </div>
        ) : null}
        <input
          type="file"
          ref={coverFileInputRef}
          onChange={handleCoverUpload}
          accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
          style={{ display: 'none' }}
        />
        <div style={{ padding: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <h1 style={{ fontSize: '26px', fontWeight: '800' }}>{project.name}</h1>
              <Badge variant={project.status}>{project.status.replace('_', ' ')}</Badge>
              <Badge variant={project.priority}>{project.priority}</Badge>
            </div>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)', maxWidth: '640px', lineHeight: 1.5 }}>
              {project.description || 'No description provided.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <Link to={`/app/projects/${projectId}/board`}>
              <Button variant="primary" size="sm" icon={<Kanban size={15} />}>
                Kanban Board
              </Button>
            </Link>
            {canCreateTask && (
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

      {/* Task List Table */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: '18px', fontWeight: '700' }}>Project Tasks ({tasks.length})</h3>
          <Button
            variant="ghost"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => dispatch(openModal({ modal: 'createTask', data: { projectId } }))}
          >
            Create Task
          </Button>
        </div>

        {tasks.length === 0 ? (
          <div style={{ padding: '36px', textAlign: 'center', background: 'var(--cw-card-bg)', borderRadius: 'var(--cw-radius-lg)', border: '1px dashed var(--cw-border)' }}>
            No tasks in this project yet. Click "Create Task" or open the Kanban Board.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tasks.map((task) => (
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
                  cursor: 'pointer',
                  boxShadow: 'var(--cw-shadow-sm)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <CheckCircle2
                    size={18}
                    color={task.status === 'completed' ? 'var(--cw-success)' : 'var(--cw-text-tertiary)'}
                  />
                  <span style={{ fontSize: '14px', fontWeight: '600' }}>{task.title}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Badge variant={task.priority}>{task.priority}</Badge>
                  <Badge variant={task.status}>{task.status.replace('_', ' ')}</Badge>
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
                      {task.assignee.name}
                      {(task.assignee.isDeleted || task.assignee.isActive === false) && ' (Deactivated)'}
                    </span>
                  )}
                </div>
              </div>
            ))}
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
    </div>
  );
};

export default ProjectDetailPage;
