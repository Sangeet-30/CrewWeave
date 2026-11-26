import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  Users,
  UserPlus,
  Trash2,
  Mail,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  XCircle,
  Shield,
  Send,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  useGetMembersQuery,
  useGetWorkspaceInvitationsQuery,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
  useRevokeInvitationMutation,
  useResendInvitationMutation,
} from '../../../services/api';
import { openModal, addToast } from '../../../features/ui/uiSlice';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import EmptyState from '../../../components/ui/EmptyState/EmptyState';
import ConfirmationModal from '../../../components/ui/ConfirmationModal/ConfirmationModal';
import { useWorkspaceRole } from '../../../hooks/useWorkspaceRole';

export const MembersPage = () => {
  const dispatch = useDispatch();
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const { canInviteMembers, canManageMembers, isOwnerOrAdmin, isManager, user, role: userRole } = useWorkspaceRole();

  const [activeTab, setActiveTab] = useState('members'); // 'members' | 'invitations'
  const [inviteScope, setInviteScope] = useState('me'); // 'me' | 'all'

  const { data: membersData, isLoading: isLoadingMembers } = useGetMembersQuery(currentWorkspaceId, {
    skip: !currentWorkspaceId,
  });
  const members = membersData?.data || [];

  const { data: invitationsData, isLoading: isLoadingInvitations } = useGetWorkspaceInvitationsQuery(
    currentWorkspaceId,
    { skip: !currentWorkspaceId || !canInviteMembers }
  );
  const invitations = invitationsData?.data || [];

  const myInvitations = invitations.filter((inv) => {
    return (
      inv.isInvitedByMe ||
      inv.invitedBy?._id === user?._id ||
      inv.invitedBy === user?._id ||
      inv.invitedBy?.email?.toLowerCase() === user?.email?.toLowerCase()
    );
  });
  const displayedInvitations = inviteScope === 'me' ? myInvitations : invitations;

  const [updateMemberRoleMutation] = useUpdateMemberRoleMutation();
  const [removeMemberMutation, { isLoading: isRemovingMember }] = useRemoveMemberMutation();
  const [revokeInvitationMutation, { isLoading: isRevokingInvitation }] = useRevokeInvitationMutation();
  const [resendInvitationMutation, { isLoading: isResending }] = useResendInvitationMutation();

  const [confirmModalState, setConfirmModalState] = useState({
    isOpen: false,
    title: '',
    description: '',
    itemName: '',
    confirmText: 'Delete',
    action: null,
  });

  const handleRoleChange = async (memberId, role) => {
    try {
      await updateMemberRoleMutation({ workspaceId: currentWorkspaceId, memberId, role }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Member role updated' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to update role' }));
    }
  };

  const handleRemove = (memberId, name) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Remove Team Member',
      description: 'Are you sure you want to remove this member from the workspace? They will lose access to all projects and tasks.',
      itemName: name,
      confirmText: 'Remove Member',
      action: async () => {
        try {
          await removeMemberMutation({ workspaceId: currentWorkspaceId, memberId }).unwrap();
          dispatch(addToast({ type: 'success', message: 'Member removed' }));
        } catch (err) {
          dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to remove member' }));
        }
      },
    });
  };

  const handleRevokeInvitation = (invitationId, email) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Revoke Workspace Invitation',
      description: 'Are you sure you want to revoke this invitation? The recipient will no longer be able to use the link to join.',
      itemName: email,
      confirmText: 'Revoke Invitation',
      action: async () => {
        try {
          await revokeInvitationMutation({ workspaceId: currentWorkspaceId, invitationId }).unwrap();
          dispatch(addToast({ type: 'success', message: `Invitation for ${email} revoked.` }));
        } catch (err) {
          dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to revoke invitation.' }));
        }
      },
    });
  };

  const handleResendInvitation = async (invitationId, email) => {
    try {
      const res = await resendInvitationMutation({ workspaceId: currentWorkspaceId, invitationId }).unwrap();
      const newUrl = window.location.origin + res.data.inviteLink;
      navigator.clipboard.writeText(newUrl);
      dispatch(addToast({ type: 'success', message: `Invitation resent! New link copied to clipboard.` }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to resend invitation.' }));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>Team Members</h1>
          <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
            Manage workspace members, collaborate on projects, and configure access roles.
          </p>
        </div>

        {canInviteMembers ? (
          <Button
            variant="primary"
            size="sm"
            icon={<UserPlus size={15} />}
            onClick={() => dispatch(openModal({ modal: 'inviteMember' }))}
          >
            Invite Teammate
          </Button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>Role:</span>
            <Badge variant="purple">{userRole}</Badge>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      {canInviteMembers && (
        <div style={{ display: 'flex', borderBottom: '1px solid var(--cw-border)', gap: '16px' }}>
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 4px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'members' ? '700' : '500',
              color: activeTab === 'members' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
              borderBottom: `2px solid ${activeTab === 'members' ? 'var(--cw-primary-purple)' : 'transparent'}`,
            }}
          >
            <Users size={16} />
            Active Members ({members.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('invitations')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 4px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'invitations' ? '700' : '500',
              color: activeTab === 'invitations' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
              borderBottom: `2px solid ${activeTab === 'invitations' ? 'var(--cw-primary-purple)' : 'transparent'}`,
            }}
          >
            <Mail size={16} />
            Sent Invitations ({invitations.length})
          </button>
        </div>
      )}

      {/* Tab 1: Active Members */}
      {activeTab === 'members' && (
        isLoadingMembers ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Skeleton height="70px" />
            <Skeleton height="70px" />
            <Skeleton height="70px" />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {members.map((member) => {
              const isUserDeleted = member.user?.isDeleted || member.user?.isActive === false;

              return (
                <div
                  key={member._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '16px 20px',
                    borderRadius: 'var(--cw-radius-lg)',
                    backgroundColor: isUserDeleted ? 'var(--cw-bg-surface-secondary)' : 'var(--cw-card-bg)',
                    border: '1px solid var(--cw-card-border)',
                    boxShadow: 'var(--cw-shadow-sm)',
                    flexWrap: 'wrap',
                    gap: '12px',
                    opacity: isUserDeleted ? 0.78 : 1,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: '1 1 220px', minWidth: 0 }}>
                    {member.user?.avatar ? (
                      <img
                        src={member.user.avatar}
                        alt={member.user?.name || 'Member'}
                        style={{
                          width: '42px',
                          height: '42px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          filter: isUserDeleted ? 'grayscale(80%)' : 'none',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '42px',
                          height: '42px',
                          borderRadius: '50%',
                          backgroundColor: isUserDeleted ? 'var(--cw-text-tertiary)' : 'var(--cw-primary-purple)',
                          color: '#FFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: '700',
                          fontSize: '15px',
                        }}
                      >
                        {member.user?.name?.charAt(0).toUpperCase() || 'M'}
                      </div>
                    )}

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '15px',
                            fontWeight: '700',
                            textDecoration: isUserDeleted ? 'line-through' : 'none',
                            color: isUserDeleted ? 'var(--cw-text-secondary)' : 'var(--cw-text-primary)',
                          }}
                        >
                          {member.user?.name || (isUserDeleted ? 'Deleted Account' : 'Member')}
                        </span>
                        {isUserDeleted && (
                          <Badge variant="red">Account Deleted</Badge>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Mail size={13} />
                        <span style={{ textDecoration: isUserDeleted ? 'line-through' : 'none' }}>
                          {member.user?.email}
                        </span>
                      </div>
                      {member.user?.bio && !isUserDeleted && (
                        <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: '2px' }}>
                          {member.user.bio}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      {member.assignedTasksCount || 0} tasks assigned
                    </span>

                    {(() => {
                      const isSelf = member.user?._id === user?._id;
                      const isTargetOwnerOrAdmin = member.role === 'Owner' || member.role === 'Admin';
                      const isTargetManager = member.role === 'Manager';

                      let canEditThisMember = false;
                      if (canManageMembers && !isSelf && !isUserDeleted) {
                        if (isOwnerOrAdmin) {
                          canEditThisMember = !isTargetOwnerOrAdmin;
                        } else if (isManager) {
                          canEditThisMember = !isTargetOwnerOrAdmin && !isTargetManager;
                        }
                      }

                      if (!canEditThisMember) {
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Badge variant={isUserDeleted ? 'default' : 'purple'}>{member.role}</Badge>
                            {isSelf && (
                              <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)', fontWeight: '600' }}>(You)</span>
                            )}
                          </div>
                        );
                      }

                      return (
                        <select
                          value={member.role}
                          onChange={(e) => handleRoleChange(member._id, e.target.value)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 'var(--cw-radius-md)',
                            border: '1px solid var(--cw-border)',
                            backgroundColor: 'var(--cw-bg-surface)',
                            color: 'var(--cw-text-primary)',
                            fontSize: '13px',
                            fontWeight: '500',
                            outline: 'none',
                          }}
                        >
                          {isOwnerOrAdmin && <option value="Manager">Manager</option>}
                          <option value="Team-leader">Team-leader</option>
                          <option value="Member">Member</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      );
                    })()}

                    {(() => {
                      const isSelf = member.user?._id === user?._id;
                      const isTargetOwnerOrAdmin = member.role === 'Owner' || member.role === 'Admin';
                      const isTargetManager = member.role === 'Manager';

                      let canRemoveThisMember = false;
                      if (canManageMembers && !isSelf) {
                        if (isOwnerOrAdmin) {
                          canRemoveThisMember = !isTargetOwnerOrAdmin;
                        } else if (isManager) {
                          canRemoveThisMember = !isTargetOwnerOrAdmin && !isTargetManager;
                        }
                      }

                      if (!canRemoveThisMember) return null;

                      return (
                        <button
                          type="button"
                          onClick={() => handleRemove(member._id, member.user?.name)}
                          style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-danger)', padding: '6px' }}
                          title={isUserDeleted ? "Remove deleted member" : "Remove member"}
                        >
                          <Trash2 size={16} />
                        </button>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Tab 2: Sent Invitations */}
      {activeTab === 'invitations' && (
        isLoadingInvitations ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Skeleton height="70px" />
            <Skeleton height="70px" />
          </div>
        ) : invitations.length === 0 ? (
          <EmptyState
            title="No Invitations Found"
            description="You have not sent any pending invitations for this workspace yet."
            actionText="Invite a Teammate"
            onAction={() => dispatch(openModal({ modal: 'inviteMember' }))}
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* User Separated Invitations Filter */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '6px', backgroundColor: 'var(--cw-bg-surface-secondary)', padding: '3px', borderRadius: 'var(--cw-radius-md)', border: '1px solid var(--cw-border)' }}>
                <button
                  type="button"
                  onClick={() => setInviteScope('me')}
                  style={{
                    padding: '5px 14px',
                    borderRadius: 'var(--cw-radius-sm)',
                    fontSize: '12px',
                    fontWeight: inviteScope === 'me' ? '700' : '500',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: inviteScope === 'me' ? 'var(--cw-card-bg)' : 'transparent',
                    color: inviteScope === 'me' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
                    boxShadow: inviteScope === 'me' ? 'var(--cw-shadow-xs)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  Sent by Me ({myInvitations.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInviteScope('all')}
                  style={{
                    padding: '5px 14px',
                    borderRadius: 'var(--cw-radius-sm)',
                    fontSize: '12px',
                    fontWeight: inviteScope === 'all' ? '700' : '500',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: inviteScope === 'all' ? 'var(--cw-card-bg)' : 'transparent',
                    color: inviteScope === 'all' ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)',
                    boxShadow: inviteScope === 'all' ? 'var(--cw-shadow-xs)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  All Team Invitations ({invitations.length})
                </button>
              </div>

              <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                {inviteScope === 'me'
                  ? `Showing invitations sent by you (${myInvitations.length})`
                  : `Showing all invitations sent across this workspace (${invitations.length})`}
              </span>
            </div>

            {displayedInvitations.length === 0 ? (
              <EmptyState
                title={inviteScope === 'me' ? 'No Invitations Sent by You' : 'No Invitations Found'}
                description={
                  inviteScope === 'me'
                    ? 'You have not sent any invitations in this workspace yet. Click "Invite Member" above to invite teammates.'
                    : 'No invitations have been sent in this workspace.'
                }
                actionText="Invite Member"
                onAction={() => dispatch(openModal({ modal: 'inviteMember' }))}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {displayedInvitations.map((inv) => {
                  const isPending = inv.status === 'pending';
                  const isAccepted = inv.status === 'accepted';
                  const isExpired = inv.status === 'expired';
                  const isRevoked = inv.status === 'revoked';
                  const isInviteeDeleted = inv.isInviteeDeleted;
                  const isInvitedByMe = inv.isInvitedByMe || inv.invitedBy?._id === user?._id || inv.invitedBy === user?._id;

                  return (
                    <div
                      key={inv._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '16px 20px',
                        borderRadius: 'var(--cw-radius-lg)',
                        backgroundColor: isInviteeDeleted ? 'var(--cw-bg-surface-secondary)' : 'var(--cw-card-bg)',
                        border: '1px solid var(--cw-card-border)',
                        boxShadow: 'var(--cw-shadow-sm)',
                        flexWrap: 'wrap',
                        gap: '12px',
                        opacity: isInviteeDeleted ? 0.8 : 1,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: '1 1 220px', minWidth: 0 }}>
                        <div
                          style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '50%',
                            backgroundColor: isInviteeDeleted
                              ? 'rgba(239, 68, 68, 0.12)'
                              : isAccepted
                              ? 'rgba(16, 185, 129, 0.15)'
                              : isPending
                              ? 'rgba(104, 71, 232, 0.15)'
                              : 'rgba(107, 114, 128, 0.15)',
                            color: isInviteeDeleted
                              ? 'var(--cw-danger)'
                              : isAccepted
                              ? 'var(--cw-success)'
                              : isPending
                              ? 'var(--cw-primary-purple)'
                              : 'var(--cw-text-secondary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {isInviteeDeleted ? (
                            <XCircle size={20} />
                          ) : isAccepted ? (
                            <CheckCircle2 size={20} />
                          ) : isPending ? (
                            <Clock size={20} />
                          ) : (
                            <Mail size={20} />
                          )}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '15px',
                                fontWeight: '700',
                                textDecoration: isInviteeDeleted ? 'line-through' : 'none',
                                color: isInviteeDeleted ? 'var(--cw-text-secondary)' : 'var(--cw-text-primary)',
                              }}
                            >
                              {inv.email}
                            </span>
                            <Badge variant="purple">{inv.role}</Badge>
                            <Badge
                              variant={
                                isInviteeDeleted
                                  ? 'red'
                                  : isAccepted
                                  ? 'green'
                                  : isPending
                                  ? 'yellow'
                                  : isExpired
                                  ? 'default'
                                  : 'red'
                              }
                            >
                              {isInviteeDeleted
                                ? 'Account Deleted'
                                : inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                            </Badge>

                            {isInvitedByMe ? (
                              <Badge variant="purple">Sent by You</Badge>
                            ) : (
                              <Badge variant="gray">Sent by {inv.invitedBy?.name || 'Teammate'}</Badge>
                            )}
                          </div>

                          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                            <span>Invited by: <strong>{isInvitedByMe ? 'You' : (inv.invitedBy?.name || 'Admin')}</strong></span>
                            <span>Sent: {inv.createdAt ? format(new Date(inv.createdAt), 'MMM d, yyyy') : 'Recently'}</span>
                            {isAccepted && inv.acceptedAt && (
                              <span style={{ color: isInviteeDeleted ? 'var(--cw-text-tertiary)' : 'var(--cw-success)' }}>
                                Accepted: {format(new Date(inv.acceptedAt), 'MMM d, yyyy')}
                              </span>
                            )}
                            {isPending && inv.expiresAt && !isInviteeDeleted && (
                              <span>Expires: {format(new Date(inv.expiresAt), 'MMM d, yyyy')}</span>
                            )}
                            {isInviteeDeleted && (
                              <span style={{ color: 'var(--cw-danger)' }}>
                                Recipient account was deactivated / deleted
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {(isPending || isExpired) && (isInvitedByMe || isOwnerOrAdmin) && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isResending}
                            onClick={() => handleResendInvitation(inv._id, inv.email)}
                            icon={<RefreshCw size={13} />}
                          >
                            Resend & Copy Link
                          </Button>
                        )}

                        {isPending && (isInvitedByMe || isOwnerOrAdmin) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRevokeInvitation(inv._id, inv.email)}
                            style={{ color: 'var(--cw-danger)' }}
                            icon={<XCircle size={14} />}
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )
      )}

      {/* Reusable Action Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModalState.isOpen}
        onClose={() => setConfirmModalState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={async () => {
          if (confirmModalState.action) {
            await confirmModalState.action();
          }
          setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
        }}
        title={confirmModalState.title}
        description={confirmModalState.description}
        itemName={confirmModalState.itemName}
        confirmText={confirmModalState.confirmText}
        variant="danger"
        isLoading={isRemovingMember || isRevokingInvitation}
      />
    </div>
  );
};

export default MembersPage;
