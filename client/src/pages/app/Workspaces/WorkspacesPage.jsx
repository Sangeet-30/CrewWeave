import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Briefcase, Users, FolderKanban, Plus, CheckCircle2, ArrowRight, Mail, Check, X } from 'lucide-react';
import {
  useGetMyWorkspacesQuery,
  useGetReceivedInvitationsQuery,
  useAcceptInvitationByIdMutation,
  useRejectInvitationByIdMutation,
} from '../../../services/api';
import { setCurrentWorkspace } from '../../../features/auth/authSlice';
import { openModal, addToast } from '../../../features/ui/uiSlice';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';

export const WorkspacesPage = () => {
  const dispatch = useDispatch();
  const activeWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const [actionLoading, setActionLoading] = useState(null);

  const { data: workspacesData, isLoading } = useGetMyWorkspacesQuery();
  const workspaces = workspacesData?.data || [];

  const { data: invitationsData, isLoading: isInvitesLoading } = useGetReceivedInvitationsQuery();
  const pendingInvitations = invitationsData?.data || [];

  const [acceptInvitation] = useAcceptInvitationByIdMutation();
  const [rejectInvitation] = useRejectInvitationByIdMutation();

  const handleAccept = async (invitationId, workspaceId, wsName) => {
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

  const handleReject = async (invitationId, wsName) => {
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>Workspaces</h1>
          <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
            Switch between workspaces or manage organizational permissions.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          icon={<Plus size={15} />}
          onClick={() => dispatch(openModal({ modal: 'createWorkspace' }))}
        >
          Create Workspace
        </Button>
      </div>

      {/* Pending Workspace Invitations Section */}
      {isInvitesLoading ? (
        <Skeleton height="90px" />
      ) : pendingInvitations.length > 0 ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            padding: '20px',
            borderRadius: 'var(--cw-radius-xl)',
            backgroundColor: 'rgba(104, 71, 232, 0.04)',
            border: '1.5px solid rgba(104, 71, 232, 0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Mail size={18} color="var(--cw-primary-purple)" />
              <h2 style={{ fontSize: '17px', fontWeight: '800', letterSpacing: '-0.3px', margin: 0 }}>
                Pending Workspace Invitations
              </h2>
              <Badge variant="purple">{pendingInvitations.length}</Badge>
            </div>
            <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
              Invitations awaiting your response
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '14px' }}>
            {pendingInvitations.map((inv) => (
              <div
                key={inv._id}
                style={{
                  background: 'var(--cw-card-bg)',
                  border: '1px solid var(--cw-card-border)',
                  borderRadius: 'var(--cw-radius-lg)',
                  padding: '16px 18px',
                  boxShadow: 'var(--cw-shadow-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: 'var(--cw-radius-md)',
                        backgroundColor: 'var(--cw-primary-purple)',
                        color: '#FFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '16px',
                        fontWeight: '800',
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      {inv.workspace?.logo ? (
                        <img
                          src={inv.workspace.logo}
                          alt={inv.workspace?.name || 'Workspace'}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        inv.workspace?.name?.charAt(0).toUpperCase() || 'W'
                      )}
                    </div>
                    <div>
                      <h3 style={{ fontSize: '15px', fontWeight: '800', margin: 0 }}>{inv.workspace?.name || 'Workspace'}</h3>
                      <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        Invited by {inv.invitedBy?.name || 'Teammate'}
                      </span>
                    </div>
                  </div>
                  <Badge variant="purple">{inv.role || 'Member'}</Badge>
                </div>

                <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', lineHeight: 1.4, margin: 0 }}>
                  {inv.workspace?.description || 'Collaborative workspace in CrewWeave.'}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--cw-border-subtle)' }}>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Check size={14} />}
                    loading={actionLoading === inv._id}
                    onClick={() => handleAccept(inv._id, inv.workspace?._id, inv.workspace?.name || 'Workspace')}
                    style={{ flex: 1 }}
                  >
                    Join Workspace
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<X size={14} />}
                    loading={actionLoading === inv._id}
                    onClick={() => handleReject(inv._id, inv.workspace?.name || 'Workspace')}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: '800', letterSpacing: '-0.3px', margin: 0 }}>
            My Workspaces
          </h2>
          <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            {workspaces.length} workspace{workspaces.length !== 1 ? 's' : ''}
          </span>
        </div>

        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>
            <Skeleton height="160px" />
            <Skeleton height="160px" />
          </div>
        ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>
          {workspaces.map((ws) => {
            const isActive = ws._id === activeWorkspaceId;
            return (
              <div
                key={ws._id}
                style={{
                  background: 'var(--cw-card-bg)',
                  border: `2px solid ${isActive ? 'var(--cw-primary-purple)' : 'var(--cw-card-border)'}`,
                  borderRadius: 'var(--cw-radius-xl)',
                  padding: '24px',
                  boxShadow: 'var(--cw-shadow-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  position: 'relative',
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: 'var(--cw-radius-md)',
                      backgroundColor: 'var(--cw-primary-purple)',
                      color: '#FFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '18px',
                      fontWeight: '800',
                      overflow: 'hidden',
                    }}>
                      {ws.logo ? (
                        <img
                          src={ws.logo}
                          alt={ws?.name || 'Workspace'}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        ws?.name?.charAt(0).toUpperCase() || 'W'
                      )}
                    </div>
                    <div>
                      <h3 style={{ fontSize: '17px', fontWeight: '800' }}>{ws?.name || 'Workspace'}</h3>
                      <Badge variant="purple">{ws.role || 'Member'}</Badge>
                    </div>
                  </div>

                  {isActive && (
                    <Badge variant="completed" withDot>Active</Badge>
                  )}
                </div>

                <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', lineHeight: 1.5, minHeight: '38px' }}>
                  {ws.description || 'No description provided.'}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Users size={15} /> {ws.memberCount || 1} members
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <FolderKanban size={15} /> {ws.projectCount || 0} projects
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '14px', borderTop: '1px solid var(--cw-border-subtle)' }}>
                  {!isActive ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => dispatch(setCurrentWorkspace(ws._id))}
                    >
                      Switch to Workspace
                    </Button>
                  ) : (
                    <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--cw-text-brand)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <CheckCircle2 size={16} /> Currently Selected
                    </span>
                  )}

                  <Link to={`/app/workspaces/${ws._id}`}>
                    <Button variant="ghost" size="sm" icon={<ArrowRight size={14} />}>
                      Settings
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
};

export default WorkspacesPage;
