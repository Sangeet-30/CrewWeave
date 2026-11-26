import React, { useMemo } from 'react';
import { useSelector } from 'react-redux';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  AlertTriangle,
  TrendingUp,
  Users,
  FolderKanban,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { useGetWorkspaceAnalyticsQuery } from '../../../services/api';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';

const STATUS_CONFIG = {
  todo: { label: 'To Do', color: '#BCA9FF' },
  in_progress: { label: 'In Progress', color: '#6847E8' },
  in_review: { label: 'In Review', color: '#F59E0B' },
  completed: { label: 'Completed', color: '#16A36A' },
};

const PRIORITY_CONFIG = {
  urgent: { label: 'Urgent', color: '#EF4444' },
  high: { label: 'High', color: '#F59E0B' },
  medium: { label: 'Medium', color: '#3B82F6' },
  low: { label: 'Low', color: '#9CA3AF' },
};

export const AnalyticsPage = () => {
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const { data: analyticsData, isLoading } = useGetWorkspaceAnalyticsQuery(
    currentWorkspaceId,
    { skip: !currentWorkspaceId }
  );

  const data = analyticsData?.data || {};

  // Formatted & canonically sorted status breakdown (completed = #16A36A emerald green)
  const formattedStatusBreakdown = useMemo(() => {
    if (!data?.statusBreakdown || data.statusBreakdown.length === 0) return [];
    const CANONICAL_ORDER = ['todo', 'in_progress', 'in_review', 'completed'];
    const total = data.statusBreakdown.reduce((sum, item) => sum + (item.count || 0), 0);

    return [...data.statusBreakdown]
      .sort((a, b) => {
        const keyA = (a.status || a._id || '').toLowerCase().replace(/[\s-]+/g, '_');
        const keyB = (b.status || b._id || '').toLowerCase().replace(/[\s-]+/g, '_');
        const idxA = CANONICAL_ORDER.indexOf(keyA);
        const idxB = CANONICAL_ORDER.indexOf(keyB);
        return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
      })
      .map((item) => {
        const rawKey = (item.status || item._id || '').toLowerCase().replace(/[\s-]+/g, '_');
        const label = STATUS_CONFIG[rawKey]?.label || item.name || rawKey;
        const color = STATUS_CONFIG[rawKey]?.color || '#94A3B8';
        const count = item.count || 0;
        const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
        return {
          ...item,
          status: rawKey,
          name: label,
          count,
          percentage,
          color,
        };
      });
  }, [data?.statusBreakdown]);

  // Formatted & sorted priority breakdown
  const formattedPriorityBreakdown = useMemo(() => {
    if (!data?.priorityBreakdown || data.priorityBreakdown.length === 0) return [];
    const CANONICAL_PRIORITIES = ['urgent', 'high', 'medium', 'low'];
    const total = data.priorityBreakdown.reduce((sum, item) => sum + (item.count || 0), 0);

    return [...data.priorityBreakdown]
      .sort((a, b) => {
        const keyA = (a.priority || a._id || '').toLowerCase();
        const keyB = (b.priority || b._id || '').toLowerCase();
        const idxA = CANONICAL_PRIORITIES.indexOf(keyA);
        const idxB = CANONICAL_PRIORITIES.indexOf(keyB);
        return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
      })
      .map((item) => {
        const key = (item.priority || item._id || '').toLowerCase();
        const label = PRIORITY_CONFIG[key]?.label || item.name || key;
        const color = PRIORITY_CONFIG[key]?.color || '#9CA3AF';
        const count = item.count || 0;
        const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
        return {
          ...item,
          priority: key,
          name: label,
          count,
          percentage,
          color,
        };
      });
  }, [data?.priorityBreakdown]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', paddingBottom: '48px' }}>
      {/* Page Header */}
      <div>
        <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>Team & Delivery Analytics</h1>
        <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)', marginTop: '4px' }}>
          Real aggregated throughput, velocity, and delivery distributions across your workspace.
        </p>
      </div>

      {/* KPI Summary Cards */}
      {isLoading ? (
        <div className="cw-grid-4" style={{ gap: '18px' }}>
          <Skeleton height="92px" />
          <Skeleton height="92px" />
          <Skeleton height="92px" />
          <Skeleton height="92px" />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '18px' }}>
          <div style={{ padding: '22px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)' }}>
            <div style={{ fontSize: '13px', fontWeight: '500', color: 'var(--cw-text-secondary)' }}>Total Tasks</div>
            <div style={{ fontSize: '28px', fontWeight: '800', marginTop: '6px', color: 'var(--cw-text-primary)' }}>{data.totalTasks || 0}</div>
          </div>
          <div style={{ padding: '22px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)' }}>
            <div style={{ fontSize: '13px', fontWeight: '500', color: 'var(--cw-text-secondary)' }}>Completed Tasks</div>
            <div style={{ fontSize: '28px', fontWeight: '800', color: 'var(--cw-success)', marginTop: '6px' }}>
              {data.completedTasks || 0}
            </div>
          </div>
          <div style={{ padding: '22px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)' }}>
            <div style={{ fontSize: '13px', fontWeight: '500', color: 'var(--cw-text-secondary)' }}>Pending Tasks</div>
            <div style={{ fontSize: '28px', fontWeight: '800', color: 'var(--cw-primary-purple)', marginTop: '6px' }}>
              {data.pendingTasks || 0}
            </div>
          </div>
          <div style={{ padding: '22px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)' }}>
            <div style={{ fontSize: '13px', fontWeight: '500', color: 'var(--cw-text-secondary)' }}>Completion Velocity</div>
            <div style={{ fontSize: '28px', fontWeight: '800', color: 'var(--cw-violet)', marginTop: '6px' }}>
              {data.completionRate || 0}%
            </div>
          </div>
        </div>
      )}

      {/* Section 1: Productivity Trends & Status Breakdown */}
      <div className="cw-analytics-split">
        {/* Monthly Productivity (Spacious Area Chart) */}
        <div style={{ minWidth: 0, padding: '26px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Monthly Productivity</h3>
              <p style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>Created vs Completed task volume over time</p>
            </div>
            <Badge variant="purple"><TrendingUp size={12} style={{ marginRight: '3px' }} /> Throughput</Badge>
          </div>

          <div style={{ width: '100%', minWidth: 0, height: 280 }}>
            {data.monthlyProductivity?.length > 0 ? (
              <ResponsiveContainer width="100%" height={280} minWidth={0}>
                <AreaChart data={data.monthlyProductivity}>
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
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="created"
                    stroke="#BCA9FF"
                    fill="rgba(188, 169, 255, 0.2)"
                    name="Created"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    stroke="#16A36A"
                    fill="rgba(22, 163, 106, 0.25)"
                    name="Completed"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                Productivity data will chart automatically as tasks are created and completed over time.
              </div>
            )}
          </div>
        </div>

        {/* Status Distribution (Donut Chart with Green Completed) */}
        <div style={{ minWidth: 0, padding: '26px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Task Status Distribution</h3>
              <p style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>Current distribution across lifecycle stages</p>
            </div>
            <Badge variant="neutral">{data.totalTasks || 0} Total</Badge>
          </div>

          <div style={{ width: '100%', minWidth: 0, height: 210, position: 'relative' }}>
            {formattedStatusBreakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <PieChart>
                  <Pie
                    data={formattedStatusBreakdown}
                    nameKey="name"
                    dataKey="count"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={4}
                  >
                    {formattedStatusBreakdown.map((entry, idx) => (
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
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                No tasks available.
              </div>
            )}
          </div>

          {/* Clean Status Legend with Counts & Percentages */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid var(--cw-border-subtle)' }}>
            {formattedStatusBreakdown.map((item, idx) => (
              <div key={`${item.status || item.name}-${idx}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: item.color }} />
                  <span style={{ color: 'var(--cw-text-secondary)' }}>{item.name}</span>
                </span>
                <span style={{ fontWeight: '700', color: 'var(--cw-text-primary)' }}>
                  {item.count} <span style={{ fontWeight: '400', color: 'var(--cw-text-tertiary)', fontSize: '11px' }}>({item.percentage}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section 2: Team Workload (Full Width for Generous Spacing) */}
      <div style={{ padding: '26px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Team Workload Distribution</h3>
            <p style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>
              In-progress versus completed assignments per member
            </p>
          </div>
          <Badge variant="purple"><Users size={12} style={{ marginRight: '3px' }} /> Capacity</Badge>
        </div>

        <div style={{ width: '100%', minWidth: 0, height: 300 }}>
          {data.teamWorkload?.length > 0 ? (
            <ResponsiveContainer width="100%" height={300} minWidth={0}>
              <BarChart data={data.teamWorkload} margin={{ top: 10, right: 20, left: 0, bottom: 30 }}>
                <XAxis
                  dataKey="name"
                  stroke="var(--cw-text-secondary)"
                  fontSize={12}
                  interval={0}
                  tick={({ x, y, payload }) => {
                    const member = data.teamWorkload?.find((m) => m.name === payload.value);
                    return (
                      <g transform={`translate(${x},${y})`}>
                        <text x={0} y={0} dy={12} textAnchor="middle" fill="var(--cw-text-primary)" fontSize={12} fontWeight={600}>
                          {payload.value}
                        </text>
                        {member?.role && (
                          <text x={0} y={0} dy={25} textAnchor="middle" fill="var(--cw-text-tertiary)" fontSize={10} fontWeight={500}>
                            {member.role}
                          </text>
                        )}
                      </g>
                    );
                  }}
                />
                <YAxis stroke="var(--cw-text-secondary)" fontSize={12} allowDecimals={false} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const member = data.teamWorkload?.find((m) => m.name === label);
                      return (
                        <div
                          style={{
                            backgroundColor: 'var(--cw-chart-tooltip-bg)',
                            border: '1px solid var(--cw-border)',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            color: 'var(--cw-text-primary)',
                            fontSize: '12px',
                            boxShadow: 'var(--cw-shadow-md)',
                          }}
                        >
                          <div style={{ fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span>{label}</span>
                            {member?.role && (
                              <span style={{ fontSize: '10px', color: 'var(--cw-text-tertiary)', fontWeight: '500' }}>
                                ({member.role})
                              </span>
                            )}
                          </div>
                          <div style={{ marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ color: '#6847E8' }}>
                              In Progress: <strong>{payload[0]?.value || 0}</strong>
                            </span>
                            <span style={{ color: '#16A36A' }}>
                              Completed: <strong>{payload[1]?.value || 0}</strong>
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Legend />
                <Bar dataKey="pendingTasks" name="In Progress" fill="#6847E8" radius={[4, 4, 0, 0]} maxBarSize={45} />
                <Bar dataKey="completedTasks" name="Completed" fill="#16A36A" radius={[4, 4, 0, 0]} maxBarSize={45} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
              Assign tasks to team members to compare individual workload.
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Task Priority Breakdown & Project Delivery Comparison */}
      <div className="cw-grid-2-lg">
        {/* Task Priority Distribution */}
        <div style={{ padding: '26px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Task Priority Breakdown</h3>
              <p style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>Urgency categorization across active tasks</p>
            </div>
            <Badge variant="neutral"><AlertTriangle size={12} style={{ marginRight: '3px' }} /> Severity</Badge>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, justifyContent: 'center' }}>
            {formattedPriorityBreakdown.map((p, idx) => (
              <div key={`${p.priority || p.name}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '600' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: p.color }} />
                    <span>{p.name}</span>
                  </span>
                  <span>{p.count} tasks ({p.percentage}%)</span>
                </div>
                <div style={{ height: '8px', width: '100%', backgroundColor: 'var(--cw-bg-surface-secondary)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${p.percentage}%`,
                      backgroundColor: p.color,
                      borderRadius: '4px',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>
            ))}
            {formattedPriorityBreakdown.length === 0 && (
              <div style={{ textAlign: 'center', color: 'var(--cw-text-tertiary)', padding: '30px 0', fontSize: '13px' }}>
                No task priority data available.
              </div>
            )}
          </div>
        </div>

        {/* Project Comparison Progress */}
        <div style={{ padding: '26px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)', boxShadow: 'var(--cw-shadow-sm)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Project Delivery Comparison</h3>
              <p style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>Completion milestones across active projects</p>
            </div>
            <Badge variant="neutral"><FolderKanban size={12} style={{ marginRight: '3px' }} /> Delivery</Badge>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '280px', overflowY: 'auto', paddingRight: '4px' }}>
            {(data.projectProgress || []).map((p) => {
              const isFinished = p.progress === 100;
              return (
                <div key={p._id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '600' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      {isFinished && <CheckCircle2 size={14} color="var(--cw-success)" />}
                      <span>{p.name}</span>
                    </span>
                    <span style={{ color: isFinished ? 'var(--cw-success)' : 'var(--cw-text-brand)', fontWeight: '700' }}>
                      {p.progress}% ({p.completedTasks}/{p.totalTasks})
                    </span>
                  </div>
                  <div style={{ height: '8px', width: '100%', backgroundColor: 'var(--cw-bg-surface-secondary)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${p.progress}%`,
                        backgroundColor: isFinished ? 'var(--cw-success)' : 'var(--cw-primary-purple)',
                        borderRadius: '4px',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {(!data.projectProgress || data.projectProgress.length === 0) && (
              <div style={{ textAlign: 'center', color: 'var(--cw-text-tertiary)', padding: '30px 0', fontSize: '13px' }}>
                No active projects to compare.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsPage;
