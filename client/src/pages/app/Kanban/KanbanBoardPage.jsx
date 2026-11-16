import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Plus,
  Search,
  ArrowLeft,
  Calendar,
  MessageSquare,
  Link2,
  Download,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  useGetProjectQuery,
  useGetTasksByProjectQuery,
  useMoveTaskMutation,
} from '../../../services/api';
import { openModal, openTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { exportTasksToCsv } from '../../../utils/exportUtils';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import styles from './KanbanBoardPage.module.css';

const COLUMNS = [
  { id: 'todo', label: 'To Do', color: '#BCA9FF' },
  { id: 'in_progress', label: 'In Progress', color: '#6847E8' },
  { id: 'in_review', label: 'In Review', color: '#F59E0B' },
  { id: 'completed', label: 'Completed', color: '#16A36A' },
];

const SortableTaskCard = ({ task, onTaskClick, canMove = true }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task._id,
    disabled: !canMove,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`${styles.taskCard} ${isDragging ? styles.dragging : ''}`}
      onClick={() => onTaskClick(task._id)}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Badge variant={task.priority}>{task.priority}</Badge>
        {task.dueDate && (
          <span style={{ fontSize: '11px', color: 'var(--cw-text-secondary)', display: 'flex', alignItems: 'center', gap: '3px' }}>
            <Calendar size={12} /> {format(new Date(task.dueDate), 'MMM d')}
          </span>
        )}
      </div>

      <div className={styles.taskTitle}>{task.title}</div>

      <div className={styles.cardFooter}>
        <div className={styles.indicators}>
          {task.commentCount > 0 && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <MessageSquare size={13} /> {task.commentCount}
            </span>
          )}
          {task.hasDependencies && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px', color: 'var(--cw-warning)' }} title="Has dependencies">
              <Link2 size={13} />
            </span>
          )}
        </div>

        {task.assignee && (
          <div className={styles.avatarMini} title={`Assigned to ${task.assignee.name}`}>
            {task.assignee.name?.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );
};

export const KanbanBoardPage = () => {
  const { projectId } = useParams();
  const dispatch = useDispatch();
  const { canCreateTask, canMoveTask, isViewer } = useWorkspaceRole();

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const { data: projectData } = useGetProjectQuery(projectId);
  const project = projectData?.data;

  const { data: tasksData, isLoading } = useGetTasksByProjectQuery({
    projectId,
    search: search || undefined,
    priority: priorityFilter || undefined,
  });

  const [moveTaskMutation] = useMoveTaskMutation();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const tasks = tasksData?.data || [];

  const handleDragEnd = async (event) => {
    if (!canMoveTask) return;
    const { active, over } = event;
    if (!over) return;

    const activeTaskId = active.id;
    const overId = over.id;

    const activeTask = tasks.find((t) => t._id === activeTaskId);
    if (!activeTask) return;

    // Check if dropped directly over a column ID
    let destinationStatus = COLUMNS.some((col) => col.id === overId) ? overId : null;

    // Or dropped over another task
    if (!destinationStatus) {
      const overTask = tasks.find((t) => t._id === overId);
      if (overTask) {
        destinationStatus = overTask.status;
      }
    }

    if (destinationStatus) {
      const columnTasks = tasks.filter((t) => t.status === destinationStatus);
      const newOrder = columnTasks.length;

      try {
        await moveTaskMutation({
          taskId: activeTaskId,
          status: destinationStatus,
          order: newOrder,
        }).unwrap();
      } catch (err) {
        dispatch(addToast({ type: 'error', message: 'Failed to persist task movement' }));
      }
    }
  };

  return (
    <div className={styles.kanbanPage}>
      {/* Board Top Header */}
      <div className={styles.boardHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <Link to={`/app/projects/${projectId}`} style={{ color: 'var(--cw-text-secondary)', display: 'flex', alignItems: 'center' }}>
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 style={{ fontSize: '22px', fontWeight: '800' }}>{project?.name || 'Kanban Board'}</h1>
            <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              Drag and drop cards across columns to update task progress
            </span>
          </div>
        </div>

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
              placeholder="Search board..."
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

          <Button
            variant="outline"
            size="sm"
            icon={<Download size={14} />}
            onClick={() => {
              const ok = exportTasksToCsv(tasks, project?.name || 'Project');
              if (ok) {
                dispatch(addToast({ type: 'success', message: 'Tasks exported to CSV.' }));
              } else {
                dispatch(addToast({ type: 'info', message: 'No tasks to export.' }));
              }
            }}
            title="Export tasks to CSV spreadsheet"
          >
            Export CSV
          </Button>

          {isViewer && (
            <Badge variant="purple">Viewer Mode (Read-only)</Badge>
          )}

          {canCreateTask && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => dispatch(openModal({ modal: 'createTask', data: { projectId } }))}
            >
              New Task
            </Button>
          )}
        </div>
      </div>

      {/* Dnd-kit Kanban Board Columns */}
      {isLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', flex: 1 }}>
          <Skeleton height="100%" />
          <Skeleton height="100%" />
          <Skeleton height="100%" />
          <Skeleton height="100%" />
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={handleDragEnd}
        >
          <div className={styles.boardContainer}>
            {COLUMNS.map((column) => {
              const columnTasks = tasks.filter((t) => t.status === column.id);

              return (
                <div key={column.id} id={column.id} className={styles.column}>
                  <div className={styles.columnHeader}>
                    <div className={styles.columnTitle}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: column.color }} />
                      <span>{column.label}</span>
                      <Badge variant="neutral">{columnTasks.length}</Badge>
                    </div>

                    {canCreateTask && (
                      <button
                        type="button"
                        onClick={() => dispatch(openModal({ modal: 'createTask', data: { projectId, status: column.id } }))}
                        style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-text-secondary)', padding: '4px' }}
                        title={`Add task to ${column.label}`}
                      >
                        <Plus size={16} />
                      </button>
                    )}
                  </div>

                  <SortableContext
                    id={column.id}
                    items={columnTasks.map((t) => t._id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className={styles.columnBody}>
                      {columnTasks.map((task) => (
                        <SortableTaskCard
                          key={task._id}
                          task={task}
                          canMove={canMoveTask}
                          onTaskClick={(id) => dispatch(openTaskDrawer(id))}
                        />
                      ))}
                      {columnTasks.length === 0 && (
                        <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px', border: '1px dashed var(--cw-border)', borderRadius: '8px' }}>
                          Drag tasks here
                        </div>
                      )}
                    </div>
                  </SortableContext>
                </div>
              );
            })}
          </div>
        </DndContext>
      )}
    </div>
  );
};

export default KanbanBoardPage;
