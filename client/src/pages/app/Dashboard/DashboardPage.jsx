import React, { useMemo } from 'react';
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
import styles from './DashboardPage.module.css';

const PIE_COLORS = ['#BCA9FF', '#6847E8', '#F59E0B', '#16A36A'];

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
            <span className={styles.cardTitle}>Weekly Task Completion</span>
            <Badge variant="purple"><TrendingUp size={12} /> Live Trend</Badge>
          </div>

          <div style={{ width: '100%', height: 260 }}>
            {data?.weeklyCompletion?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.weeklyCompletion}>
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
                    stroke="#6847E8"
                    strokeWidth={3}
                    dot={{ fill: '#6847E8', r: 4 }}
                    activeDot={{ r: 6, fill: '#9275FF' }}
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
            <span className={styles.cardTitle}>Status Breakdown</span>
          </div>

          <div style={{ width: '100%', height: 220, position: 'relative' }}>
            {data?.statusDistribution?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.statusDistribution}
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {data.statusDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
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
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                No tasks available yet.
              </div>
            )}
          </div>

          {/* Legend */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', fontSize: '12px' }}>
            {(data?.statusDistribution || []).map((s, idx) => (
              <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                {s.name}: {s.value}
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
            <span className={styles.cardTitle}>Active Projects</span>
            <Link to="/app/projects" style={{ fontSize: '12px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
              View all
            </Link>
          </div>

          <div className={styles.listGroup}>
            {(data?.projectProgress || []).map((p) => (
              <div key={p.name} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '600' }}>
                  <span>{p.name}</span>
                  <span style={{ color: 'var(--cw-text-brand)' }}>{p.progress}%</span>
                </div>
                <div style={{ height: '6px', width: '100%', backgroundColor: 'var(--cw-bg-surface-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${p.progress}%`, backgroundColor: 'var(--cw-primary-purple)', borderRadius: '3px' }} />
                </div>
              </div>
            ))}
            {(!data?.projectProgress || data.projectProgress.length === 0) && (
              <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', textAlign: 'center', padding: '16px 0' }}>
                No active projects found.
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className={styles.chartCard}>
          <div className={styles.cardHeader}>
            <span className={styles.cardTitle}>Upcoming Deadlines</span>
            <Link to="/app/calendar" style={{ fontSize: '12px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
              Calendar
            </Link>
          </div>

          <div className={styles.listGroup}>
            {(data?.upcomingDeadlines || []).map((t) => (
              <div
                key={t._id}
                className={styles.listItem}
                onClick={() => dispatch(openTaskDrawer(t._id))}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '600' }}>{t.title}</div>
                  <div style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)' }}>{t.project?.name}</div>
                </div>
                <Badge variant="neutral">
                  {t.dueDate ? format(new Date(t.dueDate), 'MMM d') : 'No date'}
                </Badge>
              </div>
            ))}
            {(!data?.upcomingDeadlines || data.upcomingDeadlines.length === 0) && (
              <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', textAlign: 'center', padding: '16px 0' }}>
                No upcoming deadlines.
              </div>
            )}
          </div>
        </div>

        {/* Team Workload */}
        <div className={styles.chartCard}>
          <div className={styles.cardHeader}>
            <span className={styles.cardTitle}>Team Workload</span>
            <Link to="/app/members" style={{ fontSize: '12px', fontWeight: '600', color: 'var(--cw-text-brand)' }}>
              Members
            </Link>
          </div>

          <div className={styles.listGroup}>
            {(data?.teamWorkload || []).map((m) => (
              <div key={m.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'var(--cw-primary-purple)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: '700' }}>
                    {m.name?.charAt(0).toUpperCase()}
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: '600' }}>{m.name}</span>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <Badge variant="in_progress">{m.pendingTasks} active</Badge>
                  <Badge variant="completed">{m.completedTasks} done</Badge>
                </div>
              </div>
            ))}
            {(!data?.teamWorkload || data.teamWorkload.length === 0) && (
              <div style={{ fontSize: '13px', color: 'var(--cw-text-tertiary)', textAlign: 'center', padding: '16px 0' }}>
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
