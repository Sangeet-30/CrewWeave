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
  ArrowRight,
  ArrowRightLeft,
  Mail,
  AtSign,
  Shield,
  FolderKanban,
  Info,
  UserCheck,
  UserX,
  UserMinus,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import {
  useGetNotificationsQuery,
  useMarkNotificationAsReadMutation,
  useMarkAllNotificationsAsReadMutation,
  useDeleteNotificationMutation,
  useDeleteAllNotificationsMutation,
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
import styles from './NotificationsPage.module.css';

const getNotifVisuals = (type, isRead) => {
  switch (type) {
    case 'task_assigned':
      return { icon: CheckCircle2, colorClass: styles.iconBadge_purple, label: 'Task Assigned' };
    case 'task_reassigned':
      return { icon: ArrowRightLeft, colorClass: styles.iconBadge_purple, label: 'Task Reassigned' };
    case 'task_deleted':
      return { icon: Trash2, colorClass: styles.iconBadge_red, label: 'Task Deleted' };
    case 'task_status_changed':
      return { icon: ArrowRight, colorClass: styles.iconBadge_purple, label: 'Status Changed' };
    case 'task_deadline_approaching':
      return { icon: Clock, colorClass: styles.iconBadge_amber, label: 'Deadline Approaching' };
    case 'task_overdue':
      return { icon: AlertTriangle, colorClass: styles.iconBadge_red, label: 'Task Overdue' };
    case 'comment_added':
      return { icon: MessageSquare, colorClass: styles.iconBadge_blue, label: 'New Comment' };
    case 'comment_mention':
      return { icon: AtSign, colorClass: styles.iconBadge_blue, label: 'Mentioned You' };
    case 'workspace_invitation':
      return { icon: Mail, colorClass: styles.iconBadge_purple, label: 'Workspace Invite' };
    case 'member_joined':
      return { icon: Users, colorClass: styles.iconBadge_green, label: 'Member Joined' };
    case 'member_role_changed':
      return { icon: Shield, colorClass: styles.iconBadge_purple, label: 'Role Updated' };
    case 'project_created':
      return { icon: FolderKanban, colorClass: styles.iconBadge_purple, label: 'Project Created' };
    case 'project_deleted':
      return { icon: Trash2, colorClass: styles.iconBadge_red, label: 'Project Deleted' };
    case 'project_manager_added':
      return { icon: UserCheck, colorClass: styles.iconBadge_purple, label: 'Manager Added' };
    case 'project_manager_removed':
      return { icon: UserX, colorClass: styles.iconBadge_amber, label: 'Manager Removed' };
    case 'project_member_added':
      return { icon: Users, colorClass: styles.iconBadge_blue, label: 'Added to Project' };
    case 'project_member_removed':
      return { icon: UserMinus, colorClass: styles.iconBadge_red, label: 'Removed from Project' };
    default:
      return { icon: Bell, colorClass: isRead ? styles.iconBadge_gray : styles.iconBadge_purple, label: 'Notification' };
  }
};

const formatTimestamp = (dateString) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffHours = (now - date) / (1000 * 60 * 60);
    if (diffHours < 24) {
      return formatDistanceToNow(date, { addSuffix: true });
    }
    return format(date, 'MMM d, h:mm a');
  } catch (e) {
    return dateString;
  }
};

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

  const { data: invitationsData } = useGetReceivedInvitationsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const receivedInvitations = invitationsData?.data || [];

  const { data: workspacesData } = useGetMyWorkspacesQuery();
  const myWorkspaces = workspacesData?.data || [];

  const [markRead] = useMarkNotificationAsReadMutation();
  const [markAllRead, { isLoading: isMarkingAll }] = useMarkAllNotificationsAsReadMutation();
  const [deleteNotif] = useDeleteNotificationMutation();
  const [deleteAllNotifs, { isLoading: isDeletingAll }] = useDeleteAllNotificationsMutation();
  const [acceptInvitation] = useAcceptInvitationByIdMutation();
  const [rejectInvitation] = useRejectInvitationByIdMutation();

  const notifications = notifData?.data?.notifications || [];
  const unreadCount = notifData?.data?.unreadCount || 0;
  const totalUnread = notifData?.data?.totalUnread || 0;

  const handleNotificationClick = async (notif) => {
    if (!notif.isRead) {
      await markRead(notif._id);
    }

    // Switch workspace if notification is from another workspace (only when not an unaccepted invitation)
    const notifWsId = notif.workspace?._id || notif.workspace;
    const isWorkspaceMember = myWorkspaces.some((w) => String(w._id) === String(notifWsId));
    if (
      notifWsId &&
      String(notifWsId) !== String(currentWorkspaceId) &&
      (notif.type !== 'workspace_invitation' || isWorkspaceMember)
    ) {
      dispatch(setCurrentWorkspace(notifWsId));
    }

    if (notif.relatedEntity?.taskId) {
      const taskId = notif.relatedEntity.taskId._id || notif.relatedEntity.taskId;
      if (taskId) {
        dispatch(openTaskDrawer(taskId));
      }
    } else if (notif.type !== 'project_deleted' && notif.relatedEntity?.projectId) {
      const projId = notif.relatedEntity.projectId._id || notif.relatedEntity.projectId;
      if (projId) {
        navigate(`/app/projects/${projId}`);
      }
    }
  };

  const handleMarkSingleRead = async (e, notifId) => {
    e.stopPropagation();
    try {
      await markRead(notifId).unwrap();
      dispatch(addToast({ type: 'success', message: 'Notification marked as read' }));
    } catch (e) {
      dispatch(addToast({ type: 'error', message: 'Failed to update notification' }));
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

  const handleDeleteAll = async () => {
    try {
      const scopeId = workspaceFilter === 'all' ? 'all' : currentWorkspaceId;
      await deleteAllNotifs({ workspaceId: scopeId }).unwrap();
      dispatch(addToast({ type: 'success', message: 'All notifications deleted' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Failed to delete notifications' }));
    }
  };

  return (
    <div className={styles.notificationsContainer}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>Notifications</h1>
            {unreadCount > 0 && (
              <Badge variant="purple">{unreadCount} unread</Badge>
            )}
          </div>
          <p className={styles.subtitle}>
            Real-time updates regarding task assignments, comments, deadlines, and project milestones.
          </p>
        </div>

        <div className={styles.headerRight}>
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

          {notifications.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              icon={<Trash2 size={15} />}
              loading={isDeletingAll}
              onClick={handleDeleteAll}
              style={{ color: 'var(--cw-danger)', borderColor: 'rgba(239, 68, 68, 0.35)' }}
            >
              Delete All
            </Button>
          )}
        </div>
      </div>

      {/* Cross-workspace notice banner if unread exists elsewhere */}
      {workspaceFilter === 'current' && totalUnread > unreadCount && (
        <div className={styles.crossWsBanner}>
          <div className={styles.bannerText}>
            <Info size={16} color="var(--cw-primary-purple)" />
            <span>
              You have <strong>{totalUnread - unreadCount}</strong> unread notification(s) in other workspaces.
            </span>
          </div>
          <div className={styles.bannerActions}>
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

      {/* Filter Tabs & Scope Segmented Control */}
      <div className={styles.filterBar}>
        {/* Read / Unread Tabs */}
        <div className={styles.pillGroup}>
          <button
            type="button"
            onClick={() => setUnreadOnly(false)}
            className={`${styles.filterPill} ${!unreadOnly ? styles.filterPillActive : ''}`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setUnreadOnly(true)}
            className={`${styles.filterPill} ${unreadOnly ? styles.filterPillActive : ''}`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {/* Workspace Scope Selector */}
        <div className={styles.scopeSegmented}>
          <button
            type="button"
            onClick={() => setWorkspaceFilter('current')}
            className={`${styles.scopeButton} ${workspaceFilter === 'current' ? styles.scopeButtonActive : ''}`}
          >
            This Workspace
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceFilter('all')}
            className={`${styles.scopeButton} ${workspaceFilter === 'all' ? styles.scopeButtonActive : ''}`}
          >
            All Workspaces ({totalUnread})
          </button>
        </div>
      </div>

      {/* Notifications List */}
      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <Skeleton height="76px" />
          <Skeleton height="76px" />
          <Skeleton height="76px" />
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          illustration="notifications"
          title={unreadOnly ? 'No unread notifications' : 'All caught up!'}
          description="When tasks are assigned to you or teammates mention you, alerts will appear here in real time."
        />
      ) : (
        <div className={styles.notifList}>
          {notifications.map((notif) => {
            const isInvite = notif.type === 'workspace_invitation';
            const populatedInv =
              notif.relatedEntity?.invitationId &&
              typeof notif.relatedEntity.invitationId === 'object'
                ? notif.relatedEntity.invitationId
                : null;
            const notifInvId = populatedInv?._id || notif.relatedEntity?.invitationId;
            const notifWsId = notif.workspace?._id || notif.workspace;
            const matchedPendingInvite = receivedInvitations?.find(
              (inv) =>
                (notifInvId && String(inv._id) === String(notifInvId)) ||
                (notifWsId && String(inv.workspace?._id || inv.workspace) === String(notifWsId))
            );
            const isPopulatedPending =
              Boolean(populatedInv?._id) &&
              populatedInv.status === 'pending' &&
              (!populatedInv.expiresAt || new Date(populatedInv.expiresAt) > new Date());
            const pendingInvite =
              matchedPendingInvite ||
              (isPopulatedPending
                ? {
                    _id: populatedInv._id,
                    workspace: populatedInv.workspace || notif.workspace,
                    role: populatedInv.role,
                    status: populatedInv.status,
                    expiresAt: populatedInv.expiresAt,
                  }
                : null);
            const wsTarget = pendingInvite?.workspace || notif.workspace;
            const wsId = wsTarget?._id || wsTarget;
            const wsObj = typeof wsTarget === 'object' ? wsTarget : myWorkspaces.find((w) => String(w._id) === String(wsId));
            const wsName = wsObj?.name || (typeof wsTarget === 'string' ? 'Workspace' : '');
            const isAlreadyMember = myWorkspaces.some((w) => String(w._id) === String(wsId));
            const invRole = pendingInvite?.role || populatedInv?.role || 'Member';
            const invStatus = populatedInv?.status;
            const invStatusLabel =
              invStatus === 'rejected'
                ? 'Invitation Declined'
                : invStatus === 'revoked'
                ? 'Invitation Revoked'
                : invStatus === 'expired'
                ? 'Invitation Expired'
                : invStatus === 'accepted'
                ? 'Invitation Accepted'
                : 'Handled';

            const visuals = getNotifVisuals(notif.type, notif.isRead);
            const IconComponent = visuals.icon;

            return (
              <div
                key={notif._id}
                onClick={() => handleNotificationClick(notif)}
                className={`${styles.notifCard} ${!notif.isRead ? styles.notifCardUnread : ''}`}
              >
                <div className={styles.notifBody}>
                  {/* Contextual Icon Badge */}
                  <div className={`${styles.iconBadge} ${visuals.colorClass}`}>
                    <IconComponent size={18} />
                  </div>

                  <div className={styles.contentArea}>
                    <div className={styles.cardTopRow}>
                      <div className={styles.titleArea}>
                        <span className={styles.notifTitle}>
                          {notif.title}
                        </span>
                        {!notif.isRead && <span className={styles.unreadDot} />}
                        {wsName && (
                          <Badge variant="gray">{wsName}</Badge>
                        )}
                      </div>
                    </div>

                    <p className={styles.notifMessage}>
                      {notif.message}
                    </p>

                    {/* Workspace Invitation Action Card */}
                    {isInvite && (
                      <div className={styles.invitationBox}>
                        <div className={styles.invitationInner}>
                          <div className={styles.wsMeta}>
                            <div className={styles.wsLogo}>
                              {wsObj?.logo ? (
                                <img src={wsObj.logo} alt={wsName || 'Workspace'} className={styles.wsLogoImg} />
                              ) : (
                                wsName ? wsName.charAt(0).toUpperCase() : 'W'
                              )}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span className={styles.wsName}>
                                  {wsName || 'Workspace'}
                                </span>
                                <Badge variant="purple">{invRole}</Badge>
                              </div>
                              {wsObj?.description && (
                                <span className={styles.wsDesc}>
                                  {wsObj.description}
                                </span>
                              )}
                            </div>
                          </div>

                          {isAlreadyMember ? (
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
                          ) : pendingInvite ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="primary"
                                size="sm"
                                icon={<Check size={14} />}
                                loading={actionLoading === pendingInvite._id}
                                onClick={(e) => handleAcceptInvite(e, pendingInvite._id, wsId, wsName)}
                              >
                                Accept
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                icon={<X size={14} />}
                                loading={actionLoading === pendingInvite._id}
                                onClick={(e) => handleRejectInvite(e, pendingInvite._id, wsName)}
                              >
                                Decline
                              </Button>
                            </div>
                          ) : (
                            <Badge variant={invStatus === 'rejected' ? 'red' : 'gray'}>
                              {invStatusLabel}
                            </Badge>
                          )}
                        </div>
                      </div>
                    )}

                    <div className={styles.cardBottomRow}>
                      <span className={styles.timestamp} title={notif.createdAt ? format(new Date(notif.createdAt), 'PPpp') : ''}>
                        <Clock size={12} />
                        {formatTimestamp(notif.createdAt)}
                      </span>
                      {notif.relatedEntity?.taskId && (
                        <span className={styles.actionHint}>• Click to open task</span>
                      )}
                      {notif.relatedEntity?.projectId && !notif.relatedEntity?.taskId && (
                        <span className={styles.actionHint}>• Click to view project</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className={styles.actionsArea}>
                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={(e) => handleMarkSingleRead(e, notif._id)}
                      className={`${styles.actionBtn} ${styles.actionBtnMarkRead}`}
                      title="Mark as read"
                      aria-label="Mark as read"
                    >
                      <Check size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, notif._id)}
                    className={`${styles.actionBtn} ${styles.actionBtnDelete}`}
                    title="Delete notification"
                    aria-label="Delete notification"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
