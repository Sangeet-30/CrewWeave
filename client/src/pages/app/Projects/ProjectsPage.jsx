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
} from 'lucide-react';
import { format } from 'date-fns';
import { useGetProjectsQuery } from '../../../services/api';
import { openModal, addToast } from '../../../features/ui/uiSlice';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { exportProjectsToCsv } from '../../../utils/exportUtils';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import EmptyState from '../../../components/ui/EmptyState/EmptyState';

export const ProjectsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const { canCreateProject } = useWorkspaceRole();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

  const { data: projectsData, isLoading } = useGetProjectsQuery({
    workspaceId: currentWorkspaceId,
    search: search || undefined,
    status: statusFilter || undefined,
  }, { skip: !currentWorkspaceId });

  const projects = projectsData?.data || [];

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

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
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
              width: '200px',
            }}
          />
        </div>
      </div>

      {/* Projects Grid / List */}
      {isLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
          {projects.map((p) => (
            <div
              key={p._id}
              onClick={() => navigate(`/app/projects/${p._id}`)}
              style={{
                borderRadius: 'var(--cw-radius-xl)',
                background: 'var(--cw-card-bg)',
                border: '1px solid var(--cw-card-border)',
                boxShadow: 'var(--cw-shadow-sm)',
                overflow: 'hidden',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                transition: 'all 0.2s ease',
              }}
            >
              {/* Cover Banner */}
              <div
                style={{
                  height: '120px',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  backgroundImage: p.coverImage ? `url(${p.coverImage})` : 'none',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  padding: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                }}
              >
                <Badge variant={p.status}>{p.status.replace('_', ' ')}</Badge>
                <Badge variant={p.priority}>{p.priority}</Badge>
              </div>

              {/* Card Body */}
              <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: '800' }}>{p.name}</h3>
                  <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', marginTop: '4px', lineHeight: 1.4, minHeight: '36px' }}>
                    {p.description || 'No description provided.'}
                  </p>
                </div>

                {/* Progress bar */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>
                    <span>Progress</span>
                    <span style={{ color: 'var(--cw-text-brand)' }}>{p.progress || 0}%</span>
                  </div>
                  <div style={{ height: '6px', width: '100%', backgroundColor: 'var(--cw-bg-surface-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${p.progress || 0}%`, backgroundColor: 'var(--cw-primary-purple)', borderRadius: '3px' }} />
                  </div>
                </div>

                {/* Footer with Kanban link */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '12px', borderTop: '1px solid var(--cw-border-subtle)', marginTop: 'auto' }}>
                  <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                    {p.totalTasks || 0} tasks
                  </span>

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
          ))}
        </div>
      ) : (
        /* List View */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {projects.map((p) => (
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
                border: '1px solid var(--cw-card-border)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1 }}>
                <FolderKanban size={22} color="var(--cw-primary-purple)" />
                <div>
                  <div style={{ fontSize: '15px', fontWeight: '700' }}>{p.name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>{p.totalTasks || 0} tasks • {p.progress || 0}% completed</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Badge variant={p.status}>{p.status}</Badge>
                <Link to={`/app/projects/${p._id}/board`} onClick={(e) => e.stopPropagation()}>
                  <Button variant="outline" size="sm" icon={<Kanban size={14} />}>
                    Board
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ProjectsPage;
