import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  FolderKanban,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  Users,
  Kanban,
  UserPlus,
  TrendingUp,
  TrendingDown,
  Zap,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { format } from 'date-fns';
import { useGetDashboardMetricsQuery } from '../../../services/api';
import { openModal, openTaskDrawer } from '../../../features/ui/uiSlice';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import EmptyState from '../../../components/ui/EmptyState/EmptyState';
import { isTaskOverdue } from '../../../utils';
import styles from './DashboardPage.module.css';

const STATUS_CONFIG = {
  todo: { label: 'To Do', color: '#BCA9FF' },
  in_progress: { label: 'In Progress', color: '#6847E8' },
  in_review: { label: 'In Review', color: '#F59E0B' },
  completed: { label: 'Completed', color: '#16A36A' },
};

const getStatusColor = (raw) => {
  if (!raw) return '#94A3B8';
  const key = String(raw).toLowerCase().replace(/[\s-]+/g, '_');
  return STATUS_CONFIG[key]?.color || '#94A3B8';
};

const getStatusLabel = (raw) => {
  if (!raw) return 'Unknown';
  const key = String(raw).toLowerCase().replace(/[\s-]+/g, '_');
  return STATUS_CONFIG[key]?.label || raw;
};

export const DashboardPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const { canCreateProject, canCreateTask, canInviteMembers } = useWorkspaceRole();

  const { data: metricsData, isLoading, error } = useGetDashboardMetricsQuery(
    currentWorkspaceId,
    { skip: !currentWorkspaceId }
  );

  const data = metricsData?.data;
  const summary = data?.summary || {};

  const [deadlinesFilter, setDeadlinesFilter] = useState('all'); // 'all' | 'urgent'
  const [isDeadlinesExpanded, setIsDeadlinesExpanded] = useState(false);

  const rawDeadlines = data?.upcomingDeadlines || [];

  const urgentDeadlinesCount = useMemo(() => {
    return rawDeadlines.filter(
      (t) => t.priority === 'urgent' || t.priority === 'high' || isTaskOverdue(t)
    ).length;
  }, [rawDeadlines]);

  const filteredDeadlines = useMemo(() => {
    if (deadlinesFilter === 'urgent') {
      return rawDeadlines.filter(
        (t) => t.priority === 'urgent' || t.priority === 'high' || isTaskOverdue(t)
      );
    }
    return rawDeadlines;
  }, [rawDeadlines, deadlinesFilter]);

  const visibleDeadlines = useMemo(() => {
    if (isDeadlinesExpanded) return filteredDeadlines;
    return filteredDeadlines.slice(0, 3);
  }, [filteredDeadlines, isDeadlinesExpanded]);

  const sortedStatusDistribution = useMemo(() => {
    if (!data?.statusDistribution) return [];
    const CANONICAL_ORDER = ['todo', 'in_progress', 'in_review', 'completed'];

    return [...data.statusDistribution]
      .sort((a, b) => {
        const keyA = String(a.status || a.name || a._id || '').toLowerCase().replace(/[\s-]+/g, '_');
        const keyB = String(b.status || b.name || b._id || '').toLowerCase().replace(/[\s-]+/g, '_');
        const idxA = CANONICAL_ORDER.indexOf(keyA);
        const idxB = CANONICAL_ORDER.indexOf(keyB);
        return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
      })
      .map((item) => {
        const rawStatus = String(item.status || item.name || item._id || '').toLowerCase().replace(/[\s-]+/g, '_');
        return {
          ...item,
          value: item.value ?? item.count ?? 0,
          name: getStatusLabel(rawStatus),
          status: rawStatus,
          color: getStatusColor(rawStatus),
        };
      });
  }, [data?.statusDistribution]);

  // Time-based greeting
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  return (
    <div className={styles.dashboard}>
      {/* Welcome header */}
      <div className={styles.welcomeRow}>
        <div>
          <h1 className={styles.greeting}>
            {greeting}, {user?.name?.split(' ')[0] || 'there'} 👋
          </h1>
          <p className={styles.subGreeting}>
            Here is your workspace overview and sprint delivery status.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {canCreateProject && (
            <Button
              variant="outline"
              size="sm"
              icon={<FolderKanban size={15} />}
              onClick={() => dispatch(openModal({ modal: 'createProject' }))}
            >
              New Project
            </Button>
          )}
          {canCreateTask && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => dispatch(openModal({ modal: 'createTask' }))}
            >
              New Task
            </Button>
          )}
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className={styles.quickActions}>
        <div className={styles.quickActionsHeader}>
          <span className={styles.quickActionsLabel}>
            <Zap size={14} className={styles.quickActionsIcon} />
            Quick Actions
          </span>
        </div>
        <div className={styles.quickActionsRow}>
          {canCreateTask && (
            <button
              type="button"
              className={styles.quickBtn}
              onClick={() => dispatch(openModal({ modal: 'createTask' }))}
            >
              <span className={styles.quickBtnIconWrapper} style={{ backgroundColor: 'rgba(104, 71, 232, 0.12)', color: 'var(--cw-primary-purple)' }}>
                <Plus size={16} />
              </span>
              <span>New Task</span>
            </button>
          )}
          {canCreateProject && (
            <button
              type="button"
              className={styles.quickBtn}
              onClick={() => dispatch(openModal({ modal: 'createProject' }))}
            >
              <span className={styles.quickBtnIconWrapper} style={{ backgroundColor: 'rgba(59, 130, 246, 0.12)', color: '#3B82F6' }}>
                <FolderKanban size={16} />
              </span>
              <span>New Project</span>
            </button>
          )}
          {canInviteMembers && (
            <button
              type="button"
              className={styles.quickBtn}
              onClick={() => dispatch(openModal({ modal: 'inviteMember' }))}
            >
              <span className={styles.quickBtnIconWrapper} style={{ backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#10B981' }}>
                <UserPlus size={16} />
              </span>
              <span>Invite Member</span>
            </button>
          )}
          <button
            type="button"
            className={`${styles.quickBtn} ${styles.quickBtnPrimary}`}
            onClick={() => navigate('/app/projects')}
          >
            <span className={styles.quickBtnIconWrapper} style={{ backgroundColor: 'rgba(245, 158, 11, 0.12)', color: '#F59E0B' }}>
              <Kanban size={16} />
            </span>
            <span>View Kanban</span>
          </button>
        </div>
      </div>

      {/* Metrics 4-Card Summary */}
      {isLoading ? (
        <div className={styles.metricsGrid}>
          <Skeleton height="86px" />
          <Skeleton height="86px" />
          <Skeleton height="86px" />
          <Skeleton height="86px" />
        </div>
      ) : (
        <div className={styles.metricsGrid}>
          <div className={styles.metricCard}>
            <div className={styles.metricIcon} style={{ backgroundColor: 'rgba(104, 71, 232, 0.12)', color: 'var(--cw-primary-purple)' }}>
              <FolderKanban size={24} />
            </div>
            <div style={{ flex: 1 }}>
              <div className={styles.metricValue}>{summary.totalProjects || 0}</div>
              <div className={styles.metricLabel}>Total Projects</div>
            </div>
            <span className={styles.trendUp}>
              <TrendingUp size={14} /> {summary.activeProjects || 0} active
            </span>
          </div>

          <div className={styles.metricCard}>
            <div className={styles.metricIcon} style={{ backgroundColor: 'var(--cw-success-bg)', color: 'var(--cw-success)' }}>
              <CheckCircle2 size={24} />
            </div>
            <div style={{ flex: 1 }}>
              <div className={styles.metricValue}>{summary.completedTasks || 0} / {summary.totalTasks || 0}</div>
              <div className={styles.metricLabel}>Completed Tasks</div>
            </div>
            <span className={styles.trendUp}>
              <TrendingUp size={14} /> {summary.completionRate || 0}%
            </span>
          </div>

          <div className={styles.metricCard}>
            <div className={styles.metricIcon} style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)', color: 'var(--cw-danger)' }}>
              <AlertTriangle size={24} />
            </div>
            <div style={{ flex: 1 }}>
              <div className={styles.metricValue}>{summary.overdueTasks || 0}</div>
              <div className={styles.metricLabel}>Overdue Tasks</div>
            </div>
            {summary.overdueTasks > 0 && (
              <span className={styles.trendDown}>
                <TrendingDown size={14} /> needs attention
              </span>
            )}
          </div>

          <div className={styles.metricCard}>
            <div className={styles.metricIcon} style={{ backgroundColor: 'rgba(59, 130, 246, 0.12)', color: 'var(--cw-info)' }}>
              <Clock size={24} />
            </div>
            <div style={{ flex: 1 }}>
              <div className={styles.metricValue}>{summary.myAssignedTasks || 0}</div>
              <div className={styles.metricLabel}>My Assigned Tasks</div>
            </div>
          </div>
        </div>
      )}

      {/* Charts Section */}
      <div className={styles.chartsGrid}>
        {/* Weekly Completion Line Chart */}
        <div className={styles.chartCard}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={16} color="var(--cw-primary-purple)" />
              <span className={styles.cardTitle}>Weekly Task Completion</span>
            </div>
            <Badge variant="purple"><TrendingUp size={12} style={{ marginRight: '3px' }} /> Live Trend</Badge>
          </div>

          <div style={{ width: '100%', minWidth: 0, height: 230 }}>
            {data?.weeklyCompletion?.length > 0 ? (
              <ResponsiveContainer width="100%" height={230} minWidth={0}>
                <LineChart data={data.weeklyCompletion} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="_id" stroke="var(--cw-text-secondary)" fontSize={12} />
                  <YAxis stroke="var(--cw-text-secondary)" fontSize={12} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--cw-chart-tooltip-bg)',
                      borderColor: 'var(--cw-border)',
                      borderRadius: '8px',
                      color: 'var(--cw-text-primary)',
                      fontSize: '13px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    stroke="#16A36A"
                    strokeWidth={3}
                    dot={{ fill: '#16A36A', r: 4 }}
                    activeDot={{ r: 6, fill: '#16A36A' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                Complete tasks this week to render the live velocity curve.
              </div>
            )}
          </div>
        </div>

        {/* Task Status Distribution Donut */}
        <div className={styles.chartCard}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FolderKanban size={16} color="var(--cw-primary-purple)" />
              <span className={styles.cardTitle}>Status Breakdown</span>
            </div>
            <Badge variant="neutral">{summary.totalTasks || 0} Total</Badge>
          </div>

          <div style={{ width: '100%', minWidth: 0, height: 180, position: 'relative' }}>
            {sortedStatusDistribution.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={180} minWidth={0}>
                  <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                    <Pie
                      data={sortedStatusDistribution}
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={4}
                      dataKey="value"
                      cx="50%"
                      cy="50%"
                    >
                      {sortedStatusDistribution.map((entry, idx) => (
                        <Cell key={`cell-${entry.status || idx}-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val, name) => [`${val} tasks`, name]}
                      contentStyle={{
                        backgroundColor: 'var(--cw-chart-tooltip-bg)',
                        borderColor: 'var(--cw-border)',
                        borderRadius: '8px',
                        color: 'var(--cw-text-primary)',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    textAlign: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <div style={{ fontSize: '18px', fontWeight: '800', lineHeight: 1 }}>{summary.totalTasks || 0}</div>
                  <div style={{ fontSize: '10px', color: 'var(--cw-text-tertiary)', marginTop: '2px' }}>Tasks</div>
                </div>
              </>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                No tasks available yet.
              </div>
            )}
          </div>

          {/* Legend */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 12px', justifyContent: 'center', fontSize: '12px', marginTop: 'auto', paddingTop: '6px' }}>
            {sortedStatusDistribution.map((s, idx) => (
              <span key={`${s.status || s.name}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: s.color }} />
                <span style={{ color: 'var(--cw-text-secondary)' }}>{s.name}:</span>
                <strong style={{ color: 'var(--cw-text-primary)' }}>{s.value}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Project Progress, Upcoming Deadlines, Team Workload */}
      <div className={styles.bottomGrid}>
        {/* Project Progress */}
        <div className={styles.chartCard}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FolderKanban size={16} color="var(--cw-primary-purple)" />
              <span className={styles.cardTitle}>Active Projects</span>
            </div>
            <Link to="/app/projects" style={{ fontSize: '12px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
              View all →
            </Link>
          </div>

          <div className={styles.listGroup}>
            {(data?.projectProgress || []).map((p) => {
              const isDone = p.progress === 100;
              return (
                <Link
                  to={`/app/projects/${p._id || ''}`}
                  key={p._id || p.name}
                  className={styles.projectItem}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--cw-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {p.name}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: isDone ? 'var(--cw-success)' : 'var(--cw-text-brand)', flexShrink: 0 }}>
                      {p.totalTasks > 0 ? (
                        <span style={{ fontSize: '11px', fontWeight: '500', color: 'var(--cw-text-tertiary)', marginRight: '4px' }}>
                          {p.completedTasks}/{p.totalTasks} •
                        </span>
                      ) : null}
                      {p.progress}%
                    </span>
                  </div>
                  <div className={styles.progressTrack}>
                    <div
                      className={styles.progressBar}
                      style={{
                        width: `${p.progress}%`,
                        backgroundColor: isDone ? 'var(--cw-success)' : 'var(--cw-primary-purple)',
                      }}
                    />
                  </div>
                </Link>
              );
            })}
            {(!data?.projectProgress || data.projectProgress.length === 0) && (
              <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', textAlign: 'center', padding: '24px 0' }}>
                No active projects found.
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className={styles.chartCard}>
          <div className={styles.cardHeader} style={{ flexDirection: 'column', alignItems: 'stretch', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} color="var(--cw-primary-purple)" />
                <span className={styles.cardTitle}>Upcoming Deadlines</span>
              </div>
              <Link to="/app/calendar" style={{ fontSize: '12px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
                Calendar →
              </Link>
            </div>

            {/* Filter Pills: All vs Main Urgent */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setDeadlinesFilter('all')}
                style={{
                  padding: '3px 10px',
                  fontSize: '11px',
                  fontWeight: deadlinesFilter === 'all' ? '700' : '500',
                  borderRadius: 'var(--cw-radius-full)',
                  border: '1px solid',
                  borderColor: deadlinesFilter === 'all' ? 'var(--cw-primary-purple)' : 'var(--cw-border)',
                  backgroundColor: deadlinesFilter === 'all' ? 'rgba(104, 71, 232, 0.12)' : 'var(--cw-bg-surface-secondary)',
                  color: deadlinesFilter === 'all' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                All ({rawDeadlines.length})
              </button>
              <button
                type="button"
                onClick={() => setDeadlinesFilter('urgent')}
                style={{
                  padding: '3px 10px',
                  fontSize: '11px',
                  fontWeight: deadlinesFilter === 'urgent' ? '700' : '500',
                  borderRadius: 'var(--cw-radius-full)',
                  border: '1px solid',
                  borderColor: deadlinesFilter === 'urgent' ? 'var(--cw-danger)' : 'var(--cw-border)',
                  backgroundColor: deadlinesFilter === 'urgent' ? 'rgba(239, 68, 68, 0.12)' : 'var(--cw-bg-surface-secondary)',
                  color: deadlinesFilter === 'urgent' ? 'var(--cw-danger)' : 'var(--cw-text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease',
                }}
                title="Show only Urgent & High priority tasks"
              >
                <AlertTriangle size={11} />
                Urgent ({urgentDeadlinesCount})
              </button>
            </div>
          </div>

          <div className={styles.listGroup}>
            {visibleDeadlines.map((t) => {
              const isOverdue = isTaskOverdue(t);

              return (
                <div
                  key={t._id}
                  className={styles.listItem}
                  onClick={() => dispatch(openTaskDrawer(t._id))}
                  style={{ borderLeft: isOverdue ? '3px solid var(--cw-danger)' : undefined }}
                >
                  <div style={{ minWidth: 0, flex: 1, paddingRight: '8px' }}>
                    <div style={{ fontSize: '13px', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {t.title}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                      {t.project?.name || 'Project'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    {t.priority && (t.priority === 'urgent' || t.priority === 'high') && (
                      <Badge variant={t.priority}>{t.priority}</Badge>
                    )}
                    {isOverdue && (
                      <Badge variant="overdue" withDot>
                        <AlertTriangle size={10} style={{ marginRight: '2px' }} /> Overdue
                      </Badge>
                    )}
                    <Badge variant={isOverdue ? 'overdue' : 'neutral'}>
                      {t.dueDate ? format(new Date(t.dueDate), 'MMM d') : 'No date'}
                    </Badge>
                  </div>
                </div>
              );
            })}

            {visibleDeadlines.length === 0 && (
              <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', textAlign: 'center', padding: '24px 0' }}>
                {deadlinesFilter === 'urgent' ? 'No urgent deadlines right now.' : 'No upcoming deadlines.'}
              </div>
            )}
          </div>

          {/* Expand / Collapse Toggle if more than 3 tasks */}
          {filteredDeadlines.length > 3 && (
            <button
              type="button"
              onClick={() => setIsDeadlinesExpanded(!isDeadlinesExpanded)}
              style={{
                marginTop: 'auto',
                padding: '6px 12px',
                background: 'transparent',
                border: '1px solid var(--cw-border)',
                borderRadius: 'var(--cw-radius-md)',
                color: 'var(--cw-text-secondary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                width: '100%',
                flexShrink: 0,
                transition: 'all var(--cw-transition-fast)',
              }}
            >
              {isDeadlinesExpanded ? (
                <>
                  <span>Show Top 3</span>
                  <ChevronUp size={14} />
                </>
              ) : (
                <>
                  <span>Show All ({filteredDeadlines.length - 3} more)</span>
                  <ChevronDown size={14} />
                </>
              )}
            </button>
          )}
        </div>

        {/* Team Workload */}
        <div className={styles.chartCard}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={16} color="var(--cw-primary-purple)" />
              <span className={styles.cardTitle}>Team Workload</span>
            </div>
            <Link to="/app/members" style={{ fontSize: '12px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
              Members →
            </Link>
          </div>

          <div className={styles.listGroup}>
            {(data?.teamWorkload || []).map((m, idx) => (
              <div
                key={m.userId || m._id || `${m.name}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  border: '1px solid var(--cw-border-subtle)',
                  minWidth: 0,
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1, paddingRight: '4px' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--cw-primary-purple)',
                      color: '#FFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '12px',
                      fontWeight: '700',
                      flexShrink: 0,
                    }}
                  >
                    {m.name?.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '13px', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.2 }}>
                      {m.name}
                    </span>
                    {m.role && (
                      <span style={{ fontSize: '10px', fontWeight: '500', color: 'var(--cw-text-tertiary)', textTransform: 'capitalize', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '1px' }}>
                        {m.role}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                  <Badge variant="in_progress">{m.pendingTasks} active</Badge>
                  <Badge variant="completed">{m.completedTasks} done</Badge>
                </div>
              </div>
            ))}
            {(!data?.teamWorkload || data.teamWorkload.length === 0) && (
              <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', textAlign: 'center', padding: '24px 0' }}>
                No assigned tasks yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
