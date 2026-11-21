import React from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  CheckCircle2,
  Users,
  BarChart3,
  ShieldCheck,
  Zap,
  ArrowRight,
  Clock,
  Sparkles,
  Layers,
  Calendar as CalendarIcon,
  UserPlus,
  FolderPlus,
  TrendingUp,
  PieChart,
} from 'lucide-react';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import { Symbol } from '../../../components/brand/Symbol';
import styles from './LandingPage.module.css';

export const LandingPage = () => {
  return (
    <div className={styles.landing}>
      {/* 1. Hero Section */}
      <section className={styles.hero}>
        <div className={styles.taglineBadge}>
          <Sparkles size={14} />
          <span>Work Together. Move Forward.</span>
        </div>

        <h1 className={styles.headline}>
          Bring Your Team's <span className={styles.headlineGradient}>Work Together</span>.
        </h1>

        <p className={styles.description}>
          CrewWeave is the unified collaborative workspace where modern engineering and product teams plan projects, orchestrate Kanban workflows, collaborate in real time, and deliver with confidence.
        </p>

        <div className={styles.ctaGroup}>
          <Link to="/register">
            <Button variant="primary" size="lg" icon={<ArrowRight size={18} />}>
              Get Started Free
            </Button>
          </Link>
          <a href="#features">
            <Button variant="outline" size="lg">
              Explore Features
            </Button>
          </a>
        </div>

        {/* Trusted by teams strip */}
        <div className={styles.trustedStrip}>
          <span className={styles.trustedLabel}>Trusted by teams at</span>
          <div className={styles.trustedLogos}>
            <span className={styles.trustedBrand}>Linear</span>
            <span className={styles.trustedDivider}>·</span>
            <span className={styles.trustedBrand}>Vercel</span>
            <span className={styles.trustedDivider}>·</span>
            <span className={styles.trustedBrand}>Figma</span>
            <span className={styles.trustedDivider}>·</span>
            <span className={styles.trustedBrand}>Notion</span>
            <span className={styles.trustedDivider}>·</span>
            <span className={styles.trustedBrand}>Stripe</span>
          </div>
        </div>

        {/* 2. Interactive Mockup / Product Preview */}
        <div className={styles.mockupContainer}>
          <div className={styles.mockupHeader}>
            <div className={styles.windowDot} style={{ backgroundColor: '#EF4444' }} />
            <div className={styles.windowDot} style={{ backgroundColor: '#F59E0B' }} />
            <div className={styles.windowDot} style={{ backgroundColor: '#16A36A' }} />
            <div className={styles.windowTitle}>CrewWeave — Workspace Dashboard</div>
          </div>
          <div className={styles.mockupBody}>
            {/* Dashboard top bar mockup */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--cw-border-subtle)', paddingBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: '800' }}>CrewWeave Web Platform</h3>
                <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>CrewWeave HQ • 6 active tasks</span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Badge variant="in_progress">In Progress</Badge>
                <Badge variant="completed">29% Completion</Badge>
              </div>
            </div>

            {/* Micro Kanban columns mockup */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
              <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', marginBottom: '8px', color: 'var(--cw-text-secondary)' }}>TO DO (2)</div>
                <div style={{ padding: '8px 10px', borderRadius: '6px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', fontSize: '13px', fontWeight: '600' }}>
                  Mobile touch gesture drag
                </div>
              </div>

              <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', marginBottom: '8px', color: 'var(--cw-text-brand)' }}>IN PROGRESS (2)</div>
                <div style={{ padding: '8px 10px', borderRadius: '6px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-hover-border)', fontSize: '13px', fontWeight: '600' }}>
                  Socket.IO workspace broadcast
                </div>
              </div>

              <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', marginBottom: '8px', color: '#D97706' }}>IN REVIEW (2)</div>
                <div style={{ padding: '8px 10px', borderRadius: '6px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', fontSize: '13px', fontWeight: '600' }}>
                  Circular dependency validation
                </div>
              </div>

              <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', marginBottom: '8px', color: 'var(--cw-success)' }}>COMPLETED (2)</div>
                <div style={{ padding: '8px 10px', borderRadius: '6px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid rgba(22, 163, 106, 0.3)', fontSize: '13px', fontWeight: '600' }}>
                  Role-based access control
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Core Features Section */}
      <section id="features" className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionPill}>Features</span>
          <h2 className={styles.sectionTitle}>Everything your team needs to stay aligned.</h2>
          <p className={styles.sectionSubtitle}>
            CrewWeave combines project governance, task execution, real-time collaboration, and delivery analytics into one cohesive experience.
          </p>
        </div>

        <div className={styles.featuresGrid}>
          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><FolderKanban size={24} /></div>
            <h3 className={styles.featureTitle}>Fluid Drag-and-Drop Kanban</h3>
            <p className={styles.featureDesc}>
              Move work forward effortlessly. Reorder tasks, manage columns across To Do, In Progress, In Review, and Completed with smooth drag-and-drop powered by dnd-kit.
            </p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><FolderPlus size={24} /></div>
            <h3 className={styles.featureTitle}>Project Stages & Governance</h3>
            <p className={styles.featureDesc}>
              Track initiatives through Planning, In Progress, and Completed stages. Project creators can edit details and dates, track completion progress, and export data to CSV.
            </p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><ShieldCheck size={24} /></div>
            <h3 className={styles.featureTitle}>Role-Based Team Workload</h3>
            <p className={styles.featureDesc}>
              Enforce granular permissions for Owner, Admin, Manager, Team Leader, Member, and Viewer roles. Monitor balanced member capacity with roles visible on dashboards.
            </p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><Layers size={24} /></div>
            <h3 className={styles.featureTitle}>Task Dependency Engine</h3>
            <p className={styles.featureDesc}>
              Map blocking and blocked-by dependencies with built-in graph cycle detection algorithms to prevent circular dependency deadlocks before they happen.
            </p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><BarChart3 size={24} /></div>
            <h3 className={styles.featureTitle}>Aggregated Analytics & Recharts</h3>
            <p className={styles.featureDesc}>
              Gain live visibility into workflow status distributions, sprint velocity curves, and workload distribution powered by MongoDB aggregation pipelines.
            </p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIcon}><CalendarIcon size={24} /></div>
            <h3 className={styles.featureTitle}>Deadlines, Calendar & Alerts</h3>
            <p className={styles.featureDesc}>
              Visualize delivery milestones across month, week, and day views. Filter upcoming deadlines by urgency and receive automated deadline reminders.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Kanban Showcase Section */}
      <section id="kanban" className={styles.section} style={{ paddingTop: '0' }}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionPill}>Kanban Workflow</span>
          <h2 className={styles.sectionTitle}>Visual task management with zero friction.</h2>
          <p className={styles.sectionSubtitle}>
            Organize complex sprints into structured columns: To Do, In Progress, In Review, and Completed.
          </p>
        </div>

        <div className={styles.kanbanShowcase}>
          <div className={styles.kanbanColumn}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '13px' }}>
              <span>To Do</span>
              <Badge variant="neutral">2</Badge>
            </div>
            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Badge variant="high">High</Badge>
              <span style={{ fontWeight: '600', fontSize: '14px' }}>Setup Cloudinary avatar upload</span>
              <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Due in 3 days</span>
            </div>
            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Badge variant="medium">Medium</Badge>
              <span style={{ fontWeight: '600', fontSize: '14px' }}>Draft onboarding walkthrough</span>
              <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Due next week</span>
            </div>
          </div>

          <div className={styles.kanbanColumn}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '13px', color: 'var(--cw-text-brand)' }}>
              <span>In Progress</span>
              <Badge variant="in_progress">2</Badge>
            </div>
            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-card-hover-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Badge variant="urgent">Urgent</Badge>
              <span style={{ fontWeight: '600', fontSize: '14px' }}>Socket.IO real-time event sync</span>
              <span style={{ fontSize: '12px', color: 'var(--cw-text-brand)' }}>Assigned to Marcus</span>
            </div>
            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Badge variant="high">High</Badge>
              <span style={{ fontWeight: '600', fontSize: '14px' }}>Implement dark/light themes</span>
              <span style={{ fontSize: '12px', color: 'var(--cw-text-brand)' }}>Assigned to Elena</span>
            </div>
          </div>

          <div className={styles.kanbanColumn}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '13px', color: '#D97706' }}>
              <span>In Review</span>
              <Badge variant="in_review">1</Badge>
            </div>
            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Badge variant="high">High</Badge>
              <span style={{ fontWeight: '600', fontSize: '14px' }}>Task dependency cycle detection</span>
              <span style={{ fontSize: '12px', color: '#D97706' }}>Pending review by Alex</span>
            </div>
          </div>

          <div className={styles.kanbanColumn}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '13px', color: 'var(--cw-success)' }}>
              <span>Completed</span>
              <Badge variant="completed">4</Badge>
            </div>
            <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-card-bg)', border: '1px solid rgba(22, 163, 106, 0.25)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Badge variant="completed" withDot>Verified</Badge>
              <span style={{ fontWeight: '600', fontSize: '14px', textDecoration: 'line-through', color: 'var(--cw-text-secondary)' }}>JWT Refresh rotation</span>
              <span style={{ fontSize: '12px', color: 'var(--cw-success)' }}>Completed yesterday</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Team Collaboration & Analytics */}
      <section id="collaboration" className={styles.section}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '48px', alignItems: 'center' }}>
          <div>
            <span className={styles.sectionPill}>Collaboration</span>
            <h2 className={styles.sectionTitle}>Collaborate in context, without the noise.</h2>
            <p className={styles.sectionSubtitle} style={{ marginBottom: '24px' }}>
              Keep discussions right where the work happens. Leave comments, @mention teammates, attach files, and inspect activity logs without switching apps.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '15px', fontWeight: '600' }}>
                <CheckCircle2 size={20} color="var(--cw-success)" />
                Direct user mentions with instant in-app alerts
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '15px', fontWeight: '600' }}>
                <CheckCircle2 size={20} color="var(--cw-success)" />
                Workspace audit logs tracking every status change
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '15px', fontWeight: '600' }}>
                <CheckCircle2 size={20} color="var(--cw-success)" />
                Multi-workspace support with isolated permissions
              </div>
            </div>
          </div>

          <div style={{ padding: '32px', borderRadius: 'var(--cw-radius-xl)', backgroundColor: 'var(--cw-bg-surface)', border: '1px solid var(--cw-border)', boxShadow: 'var(--cw-shadow-md)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
              <Symbol size={32} />
              <div>
                <div style={{ fontSize: '15px', fontWeight: '700' }}>Live Team Updates</div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>CrewWeave HQ Broadcast</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)', fontSize: '13px' }}>
                <strong>Alex Rivera</strong> <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)' }}>(Owner)</span> assigned you to <em>CrewWeave Web Platform</em>
              </div>
              <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)', fontSize: '13px' }}>
                <strong>Sarah Chen</strong> <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)' }}>(Admin)</span> commented on <em>WebSocket presence</em>
              </div>
              <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-surface-secondary)', fontSize: '13px' }}>
                <strong>Elena Rostova</strong> <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)' }}>(Manager)</span> completed <em>Brand Token Architecture</em>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Real-time Project & Team Delivery Analytics */}
      <section id="analytics" className={styles.section} style={{ paddingTop: '0' }}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionPill}>Analytics</span>
          <h2 className={styles.sectionTitle}>Real-time metrics to drive team delivery.</h2>
          <p className={styles.sectionSubtitle}>
            Gain actionable visibility into sprint velocity curves, bottleneck detection, task breakdown, and member capacity without complex configuration.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px', marginBottom: '36px' }}>
          <div className={styles.featureCard}>
            <div className={styles.featureIcon} style={{ backgroundColor: 'rgba(104, 71, 232, 0.12)', color: 'var(--cw-text-brand)' }}>
              <TrendingUp size={24} />
            </div>
            <h3 className={styles.featureTitle}>Sprint Velocity Trends</h3>
            <p className={styles.featureDesc}>
              Track completed story points and tasks over consecutive weeks with live velocity curves to forecast shipping dates accurately.
            </p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIcon} style={{ backgroundColor: 'rgba(34, 197, 94, 0.12)', color: 'var(--cw-success)' }}>
              <PieChart size={24} />
            </div>
            <h3 className={styles.featureTitle}>Workflow Status Breakdown</h3>
            <p className={styles.featureDesc}>
              Monitor distribution across To Do, In Progress, In Review, and Done to identify bottlenecks before they impact release schedules.
            </p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIcon} style={{ backgroundColor: 'rgba(245, 158, 11, 0.12)', color: 'var(--cw-warning)' }}>
              <Users size={24} />
            </div>
            <h3 className={styles.featureTitle}>Balanced Team Workload</h3>
            <p className={styles.featureDesc}>
              Visualize member workload distribution to prevent burnout and ensure equitable task distribution across engineers and designers.
            </p>
          </div>
        </div>

        {/* Analytics Showcase Preview */}
        <div className={styles.analyticsShowcase}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <Badge variant="purple">Live Aggregation Feed</Badge>
              <Badge variant="completed" withDot>94.2% On-Time Delivery</Badge>
            </div>
            <h3 style={{ fontSize: '22px', fontWeight: '800', marginBottom: '12px', lineHeight: 1.25 }}>
              Actionable insights, zero manual reporting required.
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)', lineHeight: '1.6', marginBottom: '22px' }}>
              All metrics update dynamically through MongoDB aggregation pipelines and live Socket.IO events as your team completes tasks, clears dependencies, and moves columns on the board.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <Link to="/register">
                <Button variant="primary" size="sm" icon={<ArrowRight size={14} />}>
                  Explore Analytics Live
                </Button>
              </Link>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <img
              src="/assets/images/dashboard-analytics.svg"
              alt="CrewWeave Analytics Dashboard Preview"
              style={{ width: '100%', maxWidth: '460px', borderRadius: '12px', border: '1px solid var(--cw-border)', boxShadow: '0 12px 32px rgba(104, 71, 232, 0.15)' }}
            />
          </div>
        </div>
      </section>

      {/* 7. FAQ Section */}
      <section id="faq" className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionPill}>FAQ</span>
          <h2 className={styles.sectionTitle}>Frequently Asked Questions</h2>
          <p className={styles.sectionSubtitle}>
            Common questions about CrewWeave architecture, workspaces, and team setup.
          </p>
        </div>

        <div className={styles.faqGrid}>
          <div className={styles.faqItem}>
            <h4 className={styles.faqQ}>What is CrewWeave?</h4>
            <p className={styles.faqA}>
              CrewWeave is a collaborative team and project management SaaS platform built on the MERN stack with real-time WebSocket communication, Kanban boards, role-based access control, and analytics.
            </p>
          </div>

          <div className={styles.faqItem}>
            <h4 className={styles.faqQ}>How does real-time synchronization work?</h4>
            <p className={styles.faqA}>
              CrewWeave uses authenticated Socket.IO connections tied to your active workspace room. When a task is moved or comment is created, changes broadcast immediately to all team members in that workspace.
            </p>
          </div>

          <div className={styles.faqItem}>
            <h4 className={styles.faqQ}>How is workspace data isolated?</h4>
            <p className={styles.faqA}>
              Every query and mutation enforces workspace boundary checks at the controller and middleware level. Users can never view or modify data from a workspace they are not an active member of.
            </p>
          </div>

          <div className={styles.faqItem}>
            <h4 className={styles.faqQ}>Can I test CrewWeave without creating an account?</h4>
            <p className={styles.faqA}>
              Yes! The Sign In page features 1-click instant demo fast-fill buttons for 5 pre-configured roles (Owner, Admin, Manager, Member, Viewer). You can log in instantly to explore role permissions and real workspace metrics.
            </p>
          </div>

          <div className={styles.faqItem}>
            <h4 className={styles.faqQ}>Does it support dark and light themes?</h4>
            <p className={styles.faqA}>
              Yes! CrewWeave has a complete CSS variable token system supporting both dark and light modes with seamless persistence and a mobile theme toggle powered by the CrewWeave brand symbol.
            </p>
          </div>
        </div>
      </section>

      {/* 7. Final CTA */}
      <div className={styles.finalCta}>
        <Symbol size={48} variant="dark" />
        <h2 className={styles.finalTitle}>Ready to bring your team's work together?</h2>
        <p className={styles.finalDesc}>
          Join thousands of developers and product teams moving forward faster with CrewWeave.
        </p>
        <Link to="/register">
          <Button variant="secondary" size="lg">
            Create Free Account
          </Button>
        </Link>
      </div>
    </div>
  );
};

export default LandingPage;
