import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { closeModal, addToast } from '../../../features/ui/uiSlice';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { useInviteMemberMutation } from '../../../services/api';
import Modal from '../../ui/Modal/Modal';
import Input from '../../ui/Input/Input';
import Button from '../../ui/Button/Button';

export const InviteMemberModal = () => {
  const dispatch = useDispatch();
  const activeModal = useSelector((state) => state.ui.activeModal);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const { isOwnerOrAdmin, canInviteMembers } = useWorkspaceRole();

  const isOpen = activeModal === 'inviteMember' && canInviteMembers;

  const [inviteMemberMutation, { isLoading }] = useInviteMemberMutation();

  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Member');
  const [error, setError] = useState('');
  const [inviteLink, setInviteLink] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Email address is required');
      return;
    }

    try {
      const res = await inviteMemberMutation({
        workspaceId: currentWorkspaceId,
        email: email.trim(),
        role,
      }).unwrap();

      dispatch(addToast({ type: 'success', message: `Invitation dispatched to ${email}` }));
      if (res.data?.inviteLink) {
        setInviteLink(window.location.origin + res.data.inviteLink);
      } else {
        dispatch(closeModal());
      }
    } catch (err) {
      setError(err.data?.message || 'Failed to send invitation');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => dispatch(closeModal())}
      title="Invite Team Member"
      size="sm"
      footer={
        inviteLink ? (
          <Button variant="primary" onClick={() => dispatch(closeModal())}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={() => dispatch(closeModal())}>
              Cancel
            </Button>
            <Button variant="primary" loading={isLoading} onClick={handleSubmit}>
              Send Invitation
            </Button>
          </>
        )
      }
    >
      {inviteLink ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-success-bg)', color: 'var(--cw-success)', fontSize: '13px', fontWeight: '600' }}>
            Invitation created successfully!
          </div>
          <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Share this invitation link with your team member:
          </p>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              readOnly
              value={inviteLink}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-bg-surface-secondary)',
                fontSize: '13px',
                color: 'var(--cw-text-primary)',
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(inviteLink);
                dispatch(addToast({ type: 'info', message: 'Invite link copied to clipboard!' }));
              }}
            >
              Copy
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--cw-danger)', fontSize: '13px' }}>
              {error}
            </div>
          )}

          <Input
            label="Email Address"
            type="email"
            required
            placeholder="colleague@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />

          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
              Role & Permissions
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              style={{
                width: '100%',
                height: '40px',
                padding: '0 12px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-input-bg)',
                color: 'var(--cw-text-primary)',
                fontSize: '14px',
                outline: 'none',
              }}
            >
              {isOwnerOrAdmin && <option value="Manager">Manager</option>}
              <option value="Team-leader">Team-leader</option>
              <option value="Member">Member</option>
              <option value="Viewer">Viewer</option>
            </select>
          </div>
        </form>
      )}
    </Modal>
  );
};

export default InviteMemberModal;
