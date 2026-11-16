import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  CheckSquare,
  Search,
  Filter,
  Plus,
  LayoutList,
  Kanban,
  Calendar,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { format } from 'date-fns';
import { useGetMyTasksQuery, useUpdateTaskMutation } from '../../../services/api';
import { openModal, openTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import EmptyState from '../../../components/ui/EmptyState/EmptyState';

export const MyTasksPage = () => {
  const dispatch = useDispatch();
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const [filterType, setFilterType] = useState('assigned'); // 'assigned' | 'created' | 'overdue' | 'completed'
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'board'

  const { data: tasksData, isLoading } = useGetMyTasksQuery({
    workspaceId: currentWorkspaceId,
    filter: filterType === 'created' ? 'created' : 'assigned',
    priority: priorityFilter || undefined,
    search: search || undefined,
  }, { skip: !currentWorkspaceId });

  const [updateTaskMutation] = useUpdateTaskMutation();

  let tasks = tasksData?.data || [];

  if (filterType === 'overdue') {
    const now = new Date();
    tasks = tasks.filter((t) => t.dueDate && new Date(t.dueDate) < now && t.status !== 'completed');
  } else if (filterType === 'completed') {
    tasks = tasks.filter((t) => t.status === 'completed');
  }

  const handleToggleComplete = async (e, task) => {
    e.stopPropagation();
    const nextStatus = task.status === 'completed' ? 'todo' : 'completed';
    try {
      await updateTaskMutation({ taskId: task._id, status: nextStatus }).unwrap();
      dispatch(addToast({
        type: 'success',
        message: nextStatus === 'completed' ? 'Task completed! 🎉' : 'Task reopened',
      }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: 'Failed to update task' }));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>My Tasks</h1>
          <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
            Review and complete your responsibilities across all projects.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <div style={{ display: 'flex', border: '1px solid var(--cw-border)', borderRadius: 'var(--cw-radius-md)', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              style={{
                padding: '8px 12px',
                background: viewMode === 'list' ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
                color: viewMode === 'list' ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
              }}
              title="List view"
            >
              <LayoutList size={16} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              style={{
                padding: '8px 12px',
                background: viewMode === 'board' ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
                color: viewMode === 'board' ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
              }}
              title="Board view"
            >
              <Kanban size={16} />
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
            onClick={() => dispatch(openModal({ modal: 'createTask' }))}
          >
            Create Task
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        {/* Filter Pills */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { id: 'assigned', label: 'Assigned to Me' },
            { id: 'created', label: 'Created by Me' },
            { id: 'overdue', label: 'Overdue' },
            { id: 'completed', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--cw-radius-full)',
                fontSize: '13px',
                fontWeight: '600',
                border: '1px solid',
                cursor: 'pointer',
                borderColor: filterType === tab.id ? 'var(--cw-border-focus)' : 'var(--cw-border)',
                backgroundColor: filterType === tab.id ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
                color: filterType === tab.id ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Priority & Search inputs */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            style={{
              height: '36px',
              padding: '0 10px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border)',
              backgroundColor: 'var(--cw-bg-surface)',
              color: 'var(--cw-text-primary)',
              fontSize: '13px',
              outline: 'none',
            }}
          >
            <option value="">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>

          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', color: 'var(--cw-text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search tasks..."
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
                width: '180px',
              }}
            />
          </div>
        </div>
      </div>

      {/* Task List or Board Display */}
      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Skeleton height="54px" />
          <Skeleton height="54px" />
          <Skeleton height="54px" />
          <Skeleton height="54px" />
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          illustration="tasks"
          title="No tasks match your filters"
          description="You are caught up! Create a new task or adjust your filters above."
          actionLabel="Create Task"
          onAction={() => dispatch(openModal({ modal: 'createTask' }))}
        />
      ) : viewMode === 'list' ? (
        /* List View */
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
                boxShadow: 'var(--cw-shadow-sm)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1 }}>
                <input
                  type="checkbox"
                  checked={task.status === 'completed'}
                  onChange={(e) => handleToggleComplete(e, task)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--cw-primary-purple)' }}
                />
                <div>
                  <div style={{
                    fontSize: '14px',
                    fontWeight: '600',
                    color: 'var(--cw-text-primary)',
                    textDecoration: task.status === 'completed' ? 'line-through' : 'none',
                    opacity: task.status === 'completed' ? 0.7 : 1,
                  }}>
                    {task.title}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: '2px' }}>
                    {task.project?.name || 'Project Task'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Badge variant={task.priority}>{task.priority}</Badge>
                <Badge variant={task.status}>{task.status.replace('_', ' ')}</Badge>
                {task.dueDate && (
                  <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={13} /> {format(new Date(task.dueDate), 'MMM d')}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Compact Board View */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          {tasks.map((task) => (
            <div
              key={task._id}
              onClick={() => dispatch(openTaskDrawer(task._id))}
              style={{
                padding: '16px',
                borderRadius: 'var(--cw-radius-lg)',
                backgroundColor: 'var(--cw-card-bg)',
                border: '1px solid var(--cw-card-border)',
                boxShadow: 'var(--cw-shadow-sm)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Badge variant={task.priority}>{task.priority}</Badge>
                <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)' }}>{task.project?.name}</span>
              </div>
              <div style={{
                fontSize: '14px',
                fontWeight: '600',
                color: 'var(--cw-text-primary)',
                textDecoration: task.status === 'completed' ? 'line-through' : 'none',
              }}>
                {task.title}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--cw-border-subtle)' }}>
                <Badge variant={task.status}>{task.status}</Badge>
                {task.dueDate && (
                  <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    {format(new Date(task.dueDate), 'MMM d')}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyTasksPage;
