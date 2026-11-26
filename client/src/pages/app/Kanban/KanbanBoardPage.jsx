import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  useDroppable,
  DragOverlay,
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
  AlertTriangle,
  CheckCircle2,
  UserCheck,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  useGetProjectQuery,
  useGetTasksByProjectQuery,
  useMoveTaskMutation,
} from '../../../services/api';
import { openModal, openTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import { joinProjectRoom, leaveProjectRoom } from '../../../services/socket';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { exportTasksToCsv } from '../../../utils/exportUtils';
import { isTaskOverdue } from '../../../utils';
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

const SortableTaskCard = ({ task, onTaskClick, canMove = true, isOverlay = false }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task._id,
    disabled: !canMove || isOverlay,
  });

  const isOverdue = isTaskOverdue(task);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    borderLeft: isOverdue ? '4px solid var(--cw-danger)' : undefined,
    opacity: isDragging ? 0.35 : 1,
    cursor: canMove ? 'grab' : 'pointer',
    ...(isOverlay
      ? {
          boxShadow: '0 12px 28px rgba(0, 0, 0, 0.22)',
          borderColor: 'var(--cw-primary-purple)',
          cursor: 'grabbing',
          transform: 'rotate(2deg)',
        }
      : {}),
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(isOverlay ? {} : attributes)}
      {...(isOverlay ? {} : listeners)}
      className={`${styles.taskCard} ${isDragging ? styles.dragging : ''}`}
      onClick={() => {
        if (!isOverlay && onTaskClick) {
          onTaskClick(task._id);
        }
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Badge variant={task.priority}>{task.priority}</Badge>
          {isOverdue && (
            <Badge variant="overdue" withDot>
              <AlertTriangle size={10} style={{ marginRight: '2px' }} />
              Overdue
            </Badge>
          )}
        </div>
        {task.dueDate && (
          <span style={{
            fontSize: '11px',
            fontWeight: isOverdue ? '700' : '500',
            color: isOverdue ? 'var(--cw-danger)' : 'var(--cw-text-secondary)',
            backgroundColor: isOverdue ? 'var(--cw-danger-bg)' : 'transparent',
            padding: isOverdue ? '2px 5px' : '0',
            borderRadius: 'var(--cw-radius-sm)',
            border: isOverdue ? '1px solid rgba(220, 38, 38, 0.25)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '3px'
          }}>
            {isOverdue ? <AlertTriangle size={11} color="var(--cw-danger)" /> : <Calendar size={12} />}
            {format(new Date(task.dueDate), 'MMM d')}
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
          <div className={styles.avatarMini} title={`Assigned to ${task.assignee?.name || 'Assignee'}`}>
            {(task.assignee?.name || 'U').charAt(0).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );
};

const KanbanColumn = ({
  column,
  columnTasks,
  canUserMoveTask,
  onTaskClick,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: {
      type: 'Column',
      column,
    },
  });

  return (
    <div key={column.id} id={column.id} className={styles.column}>
      <div className={styles.columnHeader}>
        <div className={styles.columnTitle}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: column.color }} />
          <span>{column.label}</span>
          <Badge variant="neutral">{columnTasks.length}</Badge>
        </div>
      </div>

      <SortableContext
        id={column.id}
        items={columnTasks.map((t) => t._id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          ref={setNodeRef}
          className={styles.columnBody}
          style={{
            minHeight: '220px',
            backgroundColor: isOver ? 'rgba(104, 71, 232, 0.06)' : undefined,
            transition: 'background-color 0.15s ease',
          }}
        >
          {columnTasks.map((task) => (
            <SortableTaskCard
              key={task._id}
              task={task}
              canMove={canUserMoveTask ? canUserMoveTask(task) : false}
              onTaskClick={onTaskClick}
            />
          ))}
          {columnTasks.length === 0 && (
            <div
              style={{
                padding: '36px 12px',
                textAlign: 'center',
                color: isOver ? 'var(--cw-primary-purple)' : 'var(--cw-text-tertiary)',
                fontSize: '13px',
                border: isOver ? '1px dashed var(--cw-primary-purple)' : '1px dashed var(--cw-border)',
                borderRadius: '8px',
                backgroundColor: isOver ? 'rgba(104, 71, 232, 0.08)' : 'transparent',
                transition: 'all 0.15s ease',
              }}
            >
              {isOver ? 'Drop task here' : 'Drag tasks here'}
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
};

export const KanbanBoardPage = () => {
  const { projectId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector((state) => state.auth.user);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const { canCreateTask, canMoveTask, isViewer, rank } = useWorkspaceRole();

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);
  const [activeTask, setActiveTask] = useState(null);

  const { data: projectData } = useGetProjectQuery(projectId);
  const project = projectData?.data;
  const projectWorkspaceId = project?.workspace?._id || project?.workspace;
  const isWorkspaceMismatch = Boolean(
    projectWorkspaceId && currentWorkspaceId && String(projectWorkspaceId) !== String(currentWorkspaceId)
  );

  useEffect(() => {
    if (isWorkspaceMismatch) {
      navigate('/app/dashboard', { replace: true });
    }
  }, [isWorkspaceMismatch, navigate]);

  useEffect(() => {
    if (project?._id && !isWorkspaceMismatch) {
      const idStr = String(project._id);
      joinProjectRoom(idStr);
      return () => {
        leaveProjectRoom(idStr);
      };
    }
  }, [project?._id, isWorkspaceMismatch]);
  const isProjectCompleted = project?.status === 'completed';

  const canUserMoveSpecificTask = (t) => {
    if (!t || isProjectCompleted || isViewer) return false;
    if (rank >= 5) return true; // Workspace Owner or Admin
    const userId = String(currentUser?._id || currentUser?.id || '');
    if (!userId) return false;

    const isAssignee = String(t.assignee?._id || t.assignee?.id || t.assignee || '') === userId;
    const isReporter = String(t.reporter?._id || t.reporter?.id || t.reporter || '') === userId;
    if (isAssignee || isReporter) return true;

    // Project Manager check (project owner, designated manager, collaborative managers, or manager role in project.members)
    const isProjectManager = project && (
      String(project.owner?._id || project.owner || '') === userId ||
      String(project.manager?._id || project.manager || '') === userId ||
      (project.managers && project.managers.some((m) => String(m._id || m) === userId)) ||
      (rank === 4 && project.members?.some((m) => String(m._id || m) === userId))
    );
    if (isProjectManager) return true;

    // Project Team Leader check
    const isTeamLeaderInProject = rank === 3 && project && (
      project.members?.some((m) => String(m._id || m) === userId)
    );
    if (isTeamLeaderInProject) return true;

    return false;
  };

  const { data: tasksData, isLoading } = useGetTasksByProjectQuery({
    projectId,
    search: search || undefined,
    priority: priorityFilter || undefined,
  });

  const [moveTaskMutation] = useMoveTaskMutation();

  // Optimistic local tasks state for smooth, instant drag and drop
  const [localTasks, setLocalTasks] = useState([]);

  useEffect(() => {
    if (tasksData?.data) {
      setLocalTasks(tasksData.data);
    }
  }, [tasksData]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const collisionDetectionStrategy = (args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      return pointerCollisions;
    }
    return closestCorners(args);
  };

  const handleDragStart = (event) => {
    const { active } = event;
    const task = localTasks.find((t) => t._id === active.id);
    if (task && canUserMoveSpecificTask(task)) {
      setActiveTask(task);
    }
  };

  const handleDragEnd = async (event) => {
    setActiveTask(null);
    if (!canMoveTask || isProjectCompleted) return;
    const { active, over } = event;
    if (!over) return;

    const activeTaskId = active.id;
    const overId = over.id;

    const draggingTask = localTasks.find((t) => t._id === activeTaskId);
    if (!draggingTask || !canUserMoveSpecificTask(draggingTask)) {
      if (draggingTask && !canUserMoveSpecificTask(draggingTask)) {
        dispatch(addToast({
          type: 'warning',
          message: 'Only the task assignee, creator, team leader, or manager can move this task.',
        }));
      }
      return;
    }

    // Check if dropped directly over a column ID or over another task
    let destinationStatus = COLUMNS.some((col) => col.id === overId) ? overId : null;
    if (!destinationStatus) {
      const overTask = localTasks.find((t) => t._id === overId);
      if (overTask) {
        destinationStatus = overTask.status;
      }
    }

    if (!destinationStatus || destinationStatus === draggingTask.status) {
      return;
    }

    const previousTasks = [...localTasks];
    const destinationColumnTasks = localTasks.filter((t) => t.status === destinationStatus);
    const newOrder = destinationColumnTasks.length;

    // Optimistically update local task status
    setLocalTasks((prev) =>
      prev.map((t) => (t._id === activeTaskId ? { ...t, status: destinationStatus } : t))
    );

    try {
      await moveTaskMutation({
        taskId: activeTaskId,
        status: destinationStatus,
        order: newOrder,
      }).unwrap();
    } catch (err) {
      // Revert on failure
      setLocalTasks(previousTasks);
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to move task' }));
    }
  };

  if (isWorkspaceMismatch) {
    return (
      <div className={styles.kanbanPage}>
        <Skeleton height="64px" />
        <Skeleton height="420px" />
      </div>
    );
  }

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

          <Button
            type="button"
            variant={assignedToMeOnly ? 'primary' : 'outline'}
            size="sm"
            icon={<UserCheck size={14} />}
            onClick={() => setAssignedToMeOnly(!assignedToMeOnly)}
            title="Filter tasks assigned to you in this project"
          >
            {assignedToMeOnly ? 'Assigned to Me' : 'All Assignees'}
          </Button>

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

          {isProjectCompleted && (
            <Badge variant="completed" withDot>
              <CheckCircle2 size={12} style={{ marginRight: '2px' }} />
              Project Completed (Locked)
            </Badge>
          )}

          {canCreateTask && !isProjectCompleted && (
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

      {/* Completed Banner */}
      {isProjectCompleted && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: 'var(--cw-radius-lg)',
            backgroundColor: 'rgba(34, 197, 94, 0.1)',
            border: '1px solid rgba(34, 197, 94, 0.3)',
            color: 'var(--cw-success)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '16px',
            fontSize: '13px',
            fontWeight: '600',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={18} />
            <span>This project is marked as Completed. All tasks are closed and locked.</span>
          </div>
          <Link to={`/app/projects/${projectId}`}>
            <Button variant="outline" size="sm">View Project Details</Button>
          </Link>
        </div>
      )}

      {/* Dnd-kit Kanban Board Columns */}
      {isLoading ? (
        <div className="cw-grid-4" style={{ flex: 1 }}>
          <Skeleton height="220px" />
          <Skeleton height="220px" />
          <Skeleton height="220px" />
          <Skeleton height="220px" />
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetectionStrategy}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className={styles.boardContainer}>
            {COLUMNS.map((column) => {
              const currentUserId = String(currentUser?._id || currentUser?.id || '');
              const columnTasks = localTasks.filter((t) => {
                if (t.status !== column.id) return false;
                if (assignedToMeOnly) {
                  const taskAssigneeId = String(t.assignee?._id || t.assignee?.id || t.assignee || '');
                  return taskAssigneeId === currentUserId;
                }
                return true;
              });

              return (
                <KanbanColumn
                  key={column.id}
                  column={column}
                  columnTasks={columnTasks}
                  canUserMoveTask={canUserMoveSpecificTask}
                  onTaskClick={(id) => dispatch(openTaskDrawer(id))}
                />
              );
            })}
          </div>

          <DragOverlay>
            {activeTask ? (
              <SortableTaskCard
                task={activeTask}
                canMove={false}
                isOverlay
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
    </div>
  );
};

export default KanbanBoardPage;
