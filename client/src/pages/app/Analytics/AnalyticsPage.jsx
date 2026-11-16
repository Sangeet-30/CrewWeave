import React from 'react';
import { useSelector } from 'react-redux';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  AlertTriangle,
  TrendingUp,
  Users,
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

const STATUS_COLORS = ['#BCA9FF', '#6847E8', '#F59E0B', '#16A36A'];
const PRIORITY_COLORS = ['#9CA3AF', '#3B82F6', '#F59E0B', '#EF4444'];

export const AnalyticsPage = () => {
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const { data: analyticsData, isLoading } = useGetWorkspaceAnalyticsQuery(
    currentWorkspaceId,
    { skip: !currentWorkspaceId }
  );

  const data = analyticsData?.data || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Page Header */}
      <div>
        <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>Team & Delivery Analytics</h1>
        <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
          Real aggregated throughput, velocity, and delivery distributions across your workspace.
        </p>
      </div>

      {/* KPI Cards */}
      {isLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
          <Skeleton height="86px" />
          <Skeleton height="86px" />
          <Skeleton height="86px" />
          <Skeleton height="86px" />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <div style={{ padding: '20px', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
            <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Total Tasks</div>
            <div style={{ fontSize: '26px', fontWeight: '800', marginTop: '4px' }}>{data.totalTasks || 0}</div>
          </div>
          <div style={{ padding: '20px', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
            <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Completed Tasks</div>
            <div style={{ fontSize: '26px', fontWeight: '800', color: 'var(--cw-success)', marginTop: '4px' }}>
              {data.completedTasks || 0}
            </div>
          </div>
          <div style={{ padding: '20px', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
            <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Pending Tasks</div>
            <div style={{ fontSize: '26px', fontWeight: '800', color: 'var(--cw-text-brand)', marginTop: '4px' }}>
              {data.pendingTasks || 0}
            </div>
          </div>
          <div style={{ padding: '20px', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
            <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Completion Velocity</div>
            <div style={{ fontSize: '26px', fontWeight: '800', color: 'var(--cw-primary-purple)', marginTop: '4px' }}>
              {data.completionRate || 0}%
            </div>
          </div>
        </div>
      )}

      {/* Row 1: Monthly Productivity Area Chart & Task Status Distribution */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
        {/* Monthly Productivity */}
        <div style={{ padding: '24px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px' }}>Monthly Productivity (Tasks Created vs Completed)</h3>
          <div style={{ width: '100%', height: 260 }}>
            {data.monthlyProductivity?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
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
                  <Area type="monotone" dataKey="created" stroke="#BCA9FF" fill="rgba(188, 169, 255, 0.25)" name="Created" />
                  <Area type="monotone" dataKey="completed" stroke="#6847E8" fill="rgba(104, 71, 232, 0.35)" name="Completed" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                Productivity data will chart automatically as tasks are created and completed over time.
              </div>
            )}
          </div>
        </div>

        {/* Status Distribution */}
        <div style={{ padding: '24px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px' }}>Task Status Distribution</h3>
          <div style={{ width: '100%', height: 260 }}>
            {data.statusBreakdown?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.statusBreakdown}
                    nameKey="_id"
                    dataKey="count"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {data.statusBreakdown.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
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
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                No tasks available.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Team Workload Bar Chart & Project Progress comparison */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        {/* Team Workload */}
        <div style={{ padding: '24px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px' }}>Team Workload Distribution</h3>
          <div style={{ width: '100%', height: 260 }}>
            {data.teamWorkload?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.teamWorkload}>
                  <XAxis dataKey="name" stroke="var(--cw-text-secondary)" fontSize={12} />
                  <YAxis stroke="var(--cw-text-secondary)" fontSize={12} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--cw-chart-tooltip-bg)',
                      borderColor: 'var(--cw-border)',
                      borderRadius: '8px',
                      color: 'var(--cw-text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="pendingTasks" name="In Progress" fill="#6847E8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="completedTasks" name="Completed" fill="#16A36A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cw-text-tertiary)', fontSize: '13px' }}>
                Assign tasks to team members to compare individual workload.
              </div>
            )}
          </div>
        </div>

        {/* Project Comparison Progress */}
        <div style={{ padding: '24px', borderRadius: 'var(--cw-radius-xl)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-border)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px' }}>Project Delivery Comparison</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '260px', overflowY: 'auto' }}>
            {(data.projectProgress || []).map((p) => (
              <div key={p._id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '600' }}>
                  <span>{p.name}</span>
                  <span style={{ color: 'var(--cw-text-brand)' }}>{p.progress}% ({p.completedTasks}/{p.totalTasks})</span>
                </div>
                <div style={{ height: '7px', width: '100%', backgroundColor: 'var(--cw-bg-surface-secondary)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${p.progress}%`, backgroundColor: 'var(--cw-primary-purple)', borderRadius: '4px' }} />
                </div>
              </div>
            ))}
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
