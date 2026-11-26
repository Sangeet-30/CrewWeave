import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  FolderKanban,
  Search,
  Plus,
  LayoutGrid,
  List,
  Calendar,
  Users,
  Kanban,
  Download,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { format } from 'date-fns';
import { useGetProjectsQuery, useUpdateProjectMutation } from '../../../services/api';
import { openModal, addToast } from '../../../features/ui/uiSlice';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { exportProjectsToCsv } from '../../../utils/exportUtils';
import { DEFAULT_PROJECT_COVER, isProjectOverdue } from '../../../utils';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import EmptyState from '../../../components/ui/EmptyState/EmptyState';
import ConfirmationModal from '../../../components/ui/ConfirmationModal/ConfirmationModal';

export const ProjectsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const currentUser = useSelector((state) => state.auth.user);
  const { canCreateProject } = useWorkspaceRole();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [projectToComplete, setProjectToComplete] = useState(null);
  const [projectToReopen, setProjectToReopen] = useState(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [updateProjectMutation] = useUpdateProjectMutation();

  const { data: projectsData, isLoading } = useGetProjectsQuery({
    workspaceId: currentWorkspaceId,
    search: search || undefined,
    status: statusFilter || undefined,
  }, { skip: !currentWorkspaceId });

  const projects = projectsData?.data || [];

  const handleConfirmComplete = async () => {
    if (!projectToComplete) return;
    setIsUpdatingStatus(true);
    try {
      await updateProjectMutation({
        projectId: projectToComplete._id,
        status: 'completed',
      }).unwrap();
      dispatch(addToast({
        type: 'success',
        message: `Project "${projectToComplete.name}" marked as completed! All tasks are completed and locked.`,
      }));
      setProjectToComplete(null);
    } catch (err) {
      dispatch(addToast({
        type: 'error',
        message: err?.data?.message || 'Failed to mark project as completed',
      }));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleConfirmReopen = async () => {
    if (!projectToReopen) return;
    setIsUpdatingStatus(true);
    try {
      await updateProjectMutation({
        projectId: projectToReopen._id,
        status: 'in_progress',
      }).unwrap();
      dispatch(addToast({
        type: 'success',
        message: `Project "${projectToReopen.name}" reopened! Tasks are unlocked for editing.`,
      }));
      setProjectToReopen(null);
    } catch (err) {
      dispatch(addToast({
        type: 'error',
        message: err?.data?.message || 'Failed to reopen project',
      }));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>Projects</h1>
          <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
            Plan, orchestrate, and track deliveries across your workspace.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <div style={{ display: 'flex', border: '1px solid var(--cw-border)', borderRadius: 'var(--cw-radius-md)', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              style={{
                padding: '8px 12px',
                background: viewMode === 'grid' ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
                color: viewMode === 'grid' ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                border: 'none',
                cursor: 'pointer',
              }}
              title="Grid view"
            >
              <LayoutGrid size={16} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              style={{
                padding: '8px 12px',
                background: viewMode === 'list' ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
                color: viewMode === 'list' ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                border: 'none',
                cursor: 'pointer',
              }}
              title="List view"
            >
              <List size={16} />
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={<Download size={14} />}
            onClick={() => {
              const ok = exportProjectsToCsv(projects, 'CrewWeave');
              if (ok) {
                dispatch(addToast({ type: 'success', message: 'Projects exported to CSV.' }));
              } else {
                dispatch(addToast({ type: 'info', message: 'No projects to export.' }));
              }
            }}
            title="Export projects to CSV spreadsheet"
          >
            Export CSV
          </Button>

          {canCreateProject && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => dispatch(openModal({ modal: 'createProject' }))}
            >
              New Project
            </Button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { id: '', label: 'All Projects' },
            { id: 'in_progress', label: 'In Progress' },
            { id: 'planning', label: 'Planning' },
            { id: 'completed', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--cw-radius-full)',
                fontSize: '13px',
                fontWeight: '600',
                border: '1px solid',
                cursor: 'pointer',
                borderColor: statusFilter === tab.id ? 'var(--cw-border-focus)' : 'var(--cw-border)',
                backgroundColor: statusFilter === tab.id ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
                color: statusFilter === tab.id ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%', maxWidth: '240px', flex: '1 1 180px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', color: 'var(--cw-text-tertiary)' }} />
          <input
            type="text"
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              height: '36px',
              paddingLeft: '32px',
              paddingRight: '12px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border)',
              backgroundColor: 'var(--cw-bg-surface)',
              color: 'var(--cw-text-primary)',
              fontSize: '13px',
              outline: 'none',
              width: '100%',
            }}
          />
        </div>
      </div>

      {/* Projects Grid / List */}
      {isLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>
          <Skeleton height="240px" />
          <Skeleton height="240px" />
          <Skeleton height="240px" />
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          illustration="projects"
          title="No projects found"
          description={canCreateProject ? "Create your first project to start organizing team tasks and Kanban workflows." : "No projects have been created in this workspace yet."}
          actionLabel={canCreateProject ? "Create Project" : null}
          onAction={canCreateProject ? () => dispatch(openModal({ modal: 'createProject' })) : undefined}
        />
      ) : viewMode === 'grid' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>
          {projects.map((p) => {
            const coverUrl = p.coverImage || DEFAULT_PROJECT_COVER;
            const isOverdue = isProjectOverdue(p);
            const isCompleted = p.status === 'completed';
            const currentUserId = String(currentUser?._id || currentUser?.id || '');
            const projectOwnerId = String(p.owner?._id || p.owner || '');
            const isCreator = Boolean(currentUserId) && Boolean(projectOwnerId) && currentUserId === projectOwnerId;

            return (
              <div
                key={p._id}
                onClick={() => navigate(`/app/projects/${p._id}`)}
                style={{
                  borderRadius: 'var(--cw-radius-xl)',
                  background: 'var(--cw-card-bg)',
                  border: isCompleted
                    ? '1px solid rgba(34, 197, 94, 0.4)'
                    : isOverdue
                    ? '1px solid rgba(239, 68, 68, 0.35)'
                    : '1px solid var(--cw-card-border)',
                  boxShadow: 'var(--cw-shadow-sm)',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'all 0.2s ease',
                  position: 'relative',
                }}
              >
                {/* Cover Banner with Default Image Fallback */}
                <div
                  style={{
                    height: '130px',
                    backgroundColor: 'var(--cw-bg-surface-secondary)',
                    backgroundImage: `linear-gradient(rgba(0, 0, 0, 0.15), rgba(0, 0, 0, 0.5)), url(${coverUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    padding: '12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                  }}
                >
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <Badge variant={p.status}>{p.status ? p.status.replace('_', ' ') : 'Active'}</Badge>
                    {isCompleted && (
                      <span
                        style={{
                          backgroundColor: 'rgba(34, 197, 94, 0.95)',
                          color: '#ffffff',
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '2px 8px',
                          borderRadius: 'var(--cw-radius-full)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                        }}
                      >
                        <CheckCircle2 size={11} /> Completed
                      </span>
                    )}
                  </div>
                  <Badge variant={p.priority}>{p.priority || 'medium'}</Badge>
                </div>

                {/* Card Body */}
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>
                  <div>
                    <h3 style={{ fontSize: '17px', fontWeight: '800' }}>{p.name}</h3>
                    <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', marginTop: '4px', lineHeight: 1.4, minHeight: '36px' }}>
                      {p.description || 'No description provided.'}
                    </p>
                  </div>

                  {/* Target Due Date Display */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '12px',
                      backgroundColor: isOverdue ? 'var(--cw-danger-bg)' : 'var(--cw-bg-surface-secondary)',
                      padding: '6px 10px',
                      borderRadius: 'var(--cw-radius-md)',
                      border: isOverdue ? '1px solid rgba(220, 38, 38, 0.3)' : '1px solid var(--cw-border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {isOverdue ? (
                        <AlertTriangle size={13} style={{ color: 'var(--cw-danger)' }} />
                      ) : (
                        <Calendar size={13} style={{ color: 'var(--cw-text-tertiary)' }} />
                      )}
                      <span style={{
                        color: isOverdue ? 'var(--cw-danger)' : 'var(--cw-text-secondary)',
                        fontWeight: isOverdue ? '700' : '500',
                      }}>
                        {p.dueDate ? `Target: ${format(new Date(p.dueDate), 'MMM d, yyyy')}` : 'No target due date'}
                      </span>
                    </div>
                    {isOverdue && <Badge variant="overdue" withDot>Overdue</Badge>}
                  </div>

                  {/* Progress bar */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>
                      <span>Progress</span>
                      <span style={{ color: isCompleted ? 'var(--cw-success)' : 'var(--cw-text-brand)' }}>
                        {isCompleted ? 100 : (p.progress || 0)}%
                      </span>
                    </div>
                    <div style={{ height: '6px', width: '100%', backgroundColor: 'var(--cw-bg-surface-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${isCompleted ? 100 : (p.progress || 0)}%`,
                          backgroundColor: isCompleted ? 'var(--cw-success)' : 'var(--cw-primary-purple)',
                          borderRadius: '3px',
                          transition: 'width 0.3s ease',
                        }}
                      />
                    </div>
                  </div>

                  {/* Footer with Kanban link and Complete/Reopen Actions */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '12px', borderTop: '1px solid var(--cw-border-subtle)', marginTop: 'auto', gap: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                        {p.totalTasks || 0} tasks
                      </span>
                      {p.owner?.name && (
                        <span style={{ fontSize: '11px', color: 'var(--cw-text-secondary)', fontWeight: '500' }}>
                          by <strong style={{ color: 'var(--cw-text-primary)' }}>{p.owner.name}</strong>
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {isCreator && (
                        isCompleted ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<RotateCcw size={13} />}
                            onClick={(e) => {
                              e.stopPropagation();
                              setProjectToReopen(p);
                            }}
                            title="Reopen project"
                          >
                            Reopen
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<CheckCircle2 size={13} style={{ color: 'var(--cw-success)' }} />}
                            onClick={(e) => {
                              e.stopPropagation();
                              setProjectToComplete(p);
                            }}
                            title="Mark project as completed and lock tasks"
                          >
                            Complete
                          </Button>
                        )
                      )}

                      <Link
                        to={`/app/projects/${p._id}/board`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button variant="ghost" size="sm" icon={<Kanban size={14} />}>
                          Board
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List View */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {projects.map((p) => {
            const isOverdue = isProjectOverdue(p);
            const isCompleted = p.status === 'completed';
            const currentUserId = String(currentUser?._id || currentUser?.id || '');
            const projectOwnerId = String(p.owner?._id || p.owner || '');
            const isCreator = Boolean(currentUserId) && Boolean(projectOwnerId) && currentUserId === projectOwnerId;

            return (
              <div
                key={p._id}
                onClick={() => navigate(`/app/projects/${p._id}`)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '16px 20px',
                  borderRadius: 'var(--cw-radius-lg)',
                  backgroundColor: 'var(--cw-card-bg)',
                  border: isCompleted
                    ? '1px solid rgba(34, 197, 94, 0.4)'
                    : isOverdue
                    ? '1px solid rgba(239, 68, 68, 0.35)'
                    : '1px solid var(--cw-card-border)',
                  cursor: 'pointer',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: '240px' }}>
                  <FolderKanban size={22} color={isCompleted ? 'var(--cw-success)' : 'var(--cw-primary-purple)'} />
                  <div>
                    <div style={{ fontSize: '15px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {p.name}
                      {isCompleted && (
                        <span style={{ fontSize: '11px', color: 'var(--cw-success)', fontWeight: '700' }}>
                          ✓ Completed
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                      {p.totalTasks || 0} tasks • {isCompleted ? 100 : (p.progress || 0)}% completed
                      {p.owner?.name && (
                        <span> • by <strong style={{ color: 'var(--cw-text-secondary)' }}>{p.owner.name}</strong></span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Target Due Date in List View */}
                {p.dueDate && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '12px',
                      color: isOverdue ? 'var(--cw-danger)' : 'var(--cw-text-secondary)',
                      fontWeight: isOverdue ? '700' : '500',
                      backgroundColor: isOverdue ? 'var(--cw-danger-bg)' : 'transparent',
                      padding: isOverdue ? '3px 8px' : '0',
                      borderRadius: 'var(--cw-radius-sm)',
                    }}
                  >
                    {isOverdue ? <AlertTriangle size={13} color="var(--cw-danger)" /> : <Calendar size={13} />}
                    <span>Target: {format(new Date(p.dueDate), 'MMM d, yyyy')}</span>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Badge variant={p.status}>{p.status}</Badge>

                  {isCreator && (
                    isCompleted ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<RotateCcw size={13} />}
                        onClick={(e) => {
                          e.stopPropagation();
                          setProjectToReopen(p);
                        }}
                      >
                        Reopen
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<CheckCircle2 size={13} style={{ color: 'var(--cw-success)' }} />}
                        onClick={(e) => {
                          e.stopPropagation();
                          setProjectToComplete(p);
                        }}
                      >
                        Complete
                      </Button>
                    )
                  )}

                  <Link to={`/app/projects/${p._id}/board`} onClick={(e) => e.stopPropagation()}>
                    <Button variant="outline" size="sm" icon={<Kanban size={14} />}>
                      Board
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modals for Project Completion & Reopening */}
      <ConfirmationModal
        isOpen={Boolean(projectToComplete)}
        onClose={() => setProjectToComplete(null)}
        onConfirm={handleConfirmComplete}
        title="Mark Project as Completed"
        description="Are you sure you want to mark this project as completed? All associated tasks will automatically be marked as completed and locked for all workspace members."
        itemName={projectToComplete?.name}
        confirmText="Complete Project & Lock Tasks"
        variant="primary"
        isLoading={isUpdatingStatus}
      />

      <ConfirmationModal
        isOpen={Boolean(projectToReopen)}
        onClose={() => setProjectToReopen(null)}
        onConfirm={handleConfirmReopen}
        title="Reopen Project"
        description="Are you sure you want to reopen this project? Its status will return to In Progress and tasks will be unlocked for editing."
        itemName={projectToReopen?.name}
        confirmText="Reopen Project"
        variant="primary"
        isLoading={isUpdatingStatus}
      />
    </div>
  );
};

export default ProjectsPage;
