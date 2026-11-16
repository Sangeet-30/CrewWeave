import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  Bell,
  CheckCheck,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MessageSquare,
  Users,
  Check,
  X,
  Briefcase,
  ArrowRight,
  Mail,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  useGetNotificationsQuery,
  useMarkNotificationAsReadMutation,
  useMarkAllNotificationsAsReadMutation,
  useDeleteNotificationMutation,
  useGetReceivedInvitationsQuery,
  useAcceptInvitationByIdMutation,
  useRejectInvitationByIdMutation,
  useGetMyWorkspacesQuery,
} from '../../../services/api';
import { openTaskDrawer, addToast } from '../../../features/ui/uiSlice';
import { setCurrentWorkspace } from '../../../features/auth/authSlice';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import EmptyState from '../../../components/ui/EmptyState/EmptyState';

export const NotificationsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [workspaceFilter, setWorkspaceFilter] = useState('current'); // 'current' | 'all'
  const [actionLoading, setActionLoading] = useState(null);

  const { data: notifData, isLoading } = useGetNotificationsQuery({
    unreadOnly,
    workspaceId: workspaceFilter === 'current' ? currentWorkspaceId : 'all',
  });

  const { data: invitationsData } = useGetReceivedInvitationsQuery();
  const receivedInvitations = invitationsData?.data || [];

  const { data: workspacesData } = useGetMyWorkspacesQuery();
  const myWorkspaces = workspacesData?.data || [];

  const [markRead] = useMarkNotificationAsReadMutation();
  const [markAllRead, { isLoading: isMarkingAll }] = useMarkAllNotificationsAsReadMutation();
  const [deleteNotif] = useDeleteNotificationMutation();
  const [acceptInvitation] = useAcceptInvitationByIdMutation();
  const [rejectInvitation] = useRejectInvitationByIdMutation();

  const notifications = notifData?.data?.notifications || [];
  const unreadCount = notifData?.data?.unreadCount || 0;
  const totalUnread = notifData?.data?.totalUnread || 0;

  const handleNotificationClick = async (notif) => {
    if (!notif.isRead) {
      await markRead(notif._id);
    }

    if (notif.relatedEntity?.taskId) {
      const taskId = notif.relatedEntity.taskId._id || notif.relatedEntity.taskId;
      dispatch(openTaskDrawer(taskId));
    } else if (notif.relatedEntity?.projectId) {
      const projId = notif.relatedEntity.projectId._id || notif.relatedEntity.projectId;
      navigate(`/app/projects/${projId}`);
    }
  };

  const handleAcceptInvite = async (e, invitationId, workspaceId, wsName) => {
    e.stopPropagation();
    try {
      setActionLoading(invitationId);
      const res = await acceptInvitation(invitationId).unwrap();
      const joinedId = res?.data?.workspaceId || workspaceId;
      if (joinedId) {
        dispatch(setCurrentWorkspace(joinedId));
      }
      dispatch(addToast({ type: 'success', message: `Joined "${wsName || 'workspace'}" successfully!` }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to join workspace' }));
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectInvite = async (e, invitationId, wsName) => {
    e.stopPropagation();
    try {
      setActionLoading(invitationId);
      await rejectInvitation(invitationId).unwrap();
      dispatch(addToast({ type: 'info', message: `Declined invitation to "${wsName || 'workspace'}"` }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to decline invitation' }));
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkAll = async (targetScope = workspaceFilter) => {
    try {
      const scopeId = targetScope === 'all' ? 'all' : currentWorkspaceId;
      await markAllRead(scopeId).unwrap();
      dispatch(addToast({ type: 'success', message: 'Notifications marked as read' }));
    } catch (e) {
      dispatch(addToast({ type: 'error', message: 'Failed to mark notifications' }));
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    try {
      await deleteNotif(id).unwrap();
    } catch (e) {
      // Ignore
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '860px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>Notifications</h1>
          <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
            Real-time updates regarding your task assignments, comments, and project milestones.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {(unreadCount > 0 || totalUnread > 0) && (
            <Button
              variant="outline"
              size="sm"
              icon={<CheckCheck size={15} />}
              loading={isMarkingAll}
              onClick={() => handleMarkAll(workspaceFilter === 'all' ? 'all' : 'current')}
            >
              Mark {workspaceFilter === 'all' ? 'All Workspaces' : 'This Workspace'} as Read
            </Button>
          )}
        </div>
      </div>

      {/* Cross-workspace notice banner if unread exists elsewhere */}
      {workspaceFilter === 'current' && totalUnread > unreadCount && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--cw-radius-md)',
            backgroundColor: 'rgba(104, 71, 232, 0.08)',
            border: '1px solid rgba(104, 71, 232, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '13px',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <span style={{ color: 'var(--cw-text-primary)' }}>
            You have <strong>{totalUnread - unreadCount}</strong> unread notification(s) in other workspaces.
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWorkspaceFilter('all')}
            >
              View All Workspaces
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleMarkAll('all')}
            >
              Clear All
            </Button>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        {/* Read / Unread Tabs */}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setUnreadOnly(false)}
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--cw-radius-full)',
              fontSize: '13px',
              fontWeight: '600',
              border: '1px solid',
              cursor: 'pointer',
              borderColor: !unreadOnly ? 'var(--cw-border-focus)' : 'var(--cw-border)',
              backgroundColor: !unreadOnly ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
              color: !unreadOnly ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
            }}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setUnreadOnly(true)}
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--cw-radius-full)',
              fontSize: '13px',
              fontWeight: '600',
              border: '1px solid',
              cursor: 'pointer',
              borderColor: unreadOnly ? 'var(--cw-border-focus)' : 'var(--cw-border)',
              backgroundColor: unreadOnly ? 'var(--cw-bg-active-nav)' : 'var(--cw-bg-surface)',
              color: unreadOnly ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
            }}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {/* Workspace Scope Selector */}
        <div style={{ display: 'flex', gap: '6px', backgroundColor: 'var(--cw-bg-surface-secondary)', padding: '3px', borderRadius: 'var(--cw-radius-md)', border: '1px solid var(--cw-border)' }}>
          <button
            type="button"
            onClick={() => setWorkspaceFilter('current')}
            style={{
              padding: '4px 10px',
              borderRadius: 'var(--cw-radius-sm)',
              fontSize: '12px',
              fontWeight: workspaceFilter === 'current' ? '700' : '500',
              border: 'none',
              cursor: 'pointer',
              backgroundColor: workspaceFilter === 'current' ? 'var(--cw-card-bg)' : 'transparent',
              color: workspaceFilter === 'current' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
              boxShadow: workspaceFilter === 'current' ? 'var(--cw-shadow-xs)' : 'none',
            }}
          >
            This Workspace
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceFilter('all')}
            style={{
              padding: '4px 10px',
              borderRadius: 'var(--cw-radius-sm)',
              fontSize: '12px',
              fontWeight: workspaceFilter === 'all' ? '700' : '500',
              border: 'none',
              cursor: 'pointer',
              backgroundColor: workspaceFilter === 'all' ? 'var(--cw-card-bg)' : 'transparent',
              color: workspaceFilter === 'all' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
              boxShadow: workspaceFilter === 'all' ? 'var(--cw-shadow-xs)' : 'none',
            }}
          >
            All Workspaces ({totalUnread})
          </button>
        </div>
      </div>

      {/* Notifications List */}
      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <Skeleton height="70px" />
          <Skeleton height="70px" />
          <Skeleton height="70px" />
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          illustration="notifications"
          title={unreadOnly ? 'No unread notifications' : 'All caught up!'}
          description="When tasks are assigned to you or teammates mention you, alerts will appear here in real time."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {notifications.map((notif) => {
            const isInvite = notif.type === 'workspace_invitation';
            const notifInvId = notif.relatedEntity?.invitationId?._id || notif.relatedEntity?.invitationId;
            const pendingInvite = receivedInvitations?.find(
              (inv) => inv._id === notifInvId || inv.workspace?._id === (notif.workspace?._id || notif.workspace)
            );
            const wsTarget = pendingInvite?.workspace || notif.workspace;
            const wsId = wsTarget?._id || wsTarget;
            const isAlreadyMember = myWorkspaces.some((w) => w._id === wsId);
            const invRole = pendingInvite?.role || notif.relatedEntity?.invitationId?.role || 'Member';

            return (
              <div
                key={notif._id}
                onClick={() => handleNotificationClick(notif)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  padding: '16px 20px',
                  borderRadius: 'var(--cw-radius-lg)',
                  backgroundColor: notif.isRead ? 'var(--cw-card-bg)' : 'var(--cw-bg-surface-secondary)',
                  border: `1px solid ${notif.isRead ? 'var(--cw-card-border)' : 'var(--cw-border-strong)'}`,
                  boxShadow: notif.isRead ? 'none' : 'var(--cw-shadow-sm)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: 1, minWidth: 0 }}>
                  <div style={{ marginTop: '2px', color: isInvite ? 'var(--cw-primary-purple)' : notif.isRead ? 'var(--cw-text-tertiary)' : 'var(--cw-primary-purple)' }}>
                    {isInvite ? <Mail size={18} /> : <Bell size={18} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '14px', fontWeight: notif.isRead ? '600' : '700' }}>
                        {notif.title}
                      </span>
                      {!notif.isRead && (
                        <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: 'var(--cw-primary-purple)', flexShrink: 0 }} />
                      )}
                    </div>
                    <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                      {notif.message}
                    </p>

                    {/* Workspace Invitation Action Card */}
                    {isInvite && (
                      <div
                        style={{
                          marginTop: '10px',
                          padding: '12px 14px',
                          borderRadius: 'var(--cw-radius-md)',
                          backgroundColor: 'var(--cw-bg-surface)',
                          border: '1px solid var(--cw-border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div
                              style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: 'var(--cw-radius-md)',
                                backgroundColor: 'var(--cw-primary-purple)',
                                color: '#FFF',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '14px',
                                fontWeight: '800',
                                overflow: 'hidden',
                                flexShrink: 0,
                              }}
                            >
                              {wsTarget?.logo ? (
                                <img src={wsTarget.logo} alt={wsTarget?.name || 'Workspace'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                wsTarget?.name?.charAt(0).toUpperCase() || 'W'
                              )}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--cw-text-primary)' }}>
                                  {wsTarget?.name || 'Workspace'}
                                </span>
                                <Badge variant="purple">{invRole}</Badge>
                              </div>
                              {wsTarget?.description && (
                                <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', display: 'block', marginTop: '2px' }}>
                                  {wsTarget.description}
                                </span>
                              )}
                            </div>
                          </div>

                          {pendingInvite ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="primary"
                                size="sm"
                                icon={<Check size={14} />}
                                loading={actionLoading === pendingInvite._id}
                                onClick={(e) => handleAcceptInvite(e, pendingInvite._id, wsId, wsTarget?.name)}
                              >
                                Join Workspace
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                icon={<X size={14} />}
                                loading={actionLoading === pendingInvite._id}
                                onClick={(e) => handleRejectInvite(e, pendingInvite._id, wsTarget?.name)}
                              >
                                Decline
                              </Button>
                            </div>
                          ) : isAlreadyMember ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={(e) => e.stopPropagation()}>
                              <Badge variant="completed" withDot>Joined Workspace</Badge>
                              <Button
                                variant="ghost"
                                size="sm"
                                icon={<ArrowRight size={13} />}
                                onClick={() => {
                                  dispatch(setCurrentWorkspace(wsId));
                                  navigate('/app/dashboard');
                                }}
                              >
                                Go to Workspace
                              </Button>
                            </div>
                          ) : (
                            <Badge variant={notif.relatedEntity?.invitationId?.status === 'rejected' ? 'red' : 'gray'}>
                              {notif.relatedEntity?.invitationId?.status === 'rejected' ? 'Invitation Declined' : 'Handled'}
                            </Badge>
                          )}
                        </div>
                      </div>
                    )}

                    <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)', marginTop: '6px', display: 'inline-block' }}>
                      {format(new Date(notif.createdAt), 'MMM d, h:mm a')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleDelete(e, notif._id)}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-text-tertiary)', padding: '4px' }}
                  title="Delete notification"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
