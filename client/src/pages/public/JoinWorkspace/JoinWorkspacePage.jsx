import React, { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Users, CheckCircle2, ArrowRight, AlertTriangle, LogOut, Mail } from 'lucide-react';
import { useGetInvitationQuery, useAcceptInvitationMutation, useLogoutMutation } from '../../../services/api';
import { setCurrentWorkspace, logoutUser } from '../../../features/auth/authSlice';
import { addToast } from '../../../features/ui/uiSlice';
import Logo from '../../../components/brand/Logo';
import Button from '../../../components/ui/Button/Button';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import styles from '../Auth/Auth.module.css';

export const JoinWorkspacePage = () => {
  const { token } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);
  const currentUser = useSelector((state) => state.auth.user);

  const { data: inviteData, isLoading } = useGetInvitationQuery(token);
  const invitation = inviteData?.data;

  const [acceptMutation, { isLoading: isAccepting }] = useAcceptInvitationMutation();
  const [logoutMutation] = useLogoutMutation();
  const [error, setError] = useState('');

  const isEmailMatch = !currentUser || !invitation?.email ||
    currentUser.email?.toLowerCase() === invitation.email?.toLowerCase();

  const handleSwitchAccount = async () => {
    try {
      await logoutMutation().unwrap();
    } catch {
      // ignore
    }
    dispatch(logoutUser());
    navigate('/login', { state: { returnTo: `/join/${token}`, prefilledEmail: invitation?.email } });
  };

  const handleAccept = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { returnTo: `/join/${token}`, prefilledEmail: invitation?.email } });
      return;
    }

    if (!isEmailMatch) {
      setError(`Cannot accept: This invitation is exclusively for ${invitation?.email}. You are logged in as ${currentUser?.email}.`);
      return;
    }

    try {
      const res = await acceptMutation(token).unwrap();
      dispatch(setCurrentWorkspace(res.data.workspaceId));
      dispatch(addToast({ type: 'success', message: 'Joined workspace successfully!' }));
      navigate('/app/dashboard');
    } catch (err) {
      setError(err.data?.message || 'Failed to accept invitation.');
    }
  };

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className={styles.authHeader}>
          <Logo height={36} />
          <h2 className={styles.authTitle}>Workspace Invitation</h2>
          <p className={styles.authSubtitle}>You have been invited to collaborate on CrewWeave</p>
        </div>

        {error && <div className={styles.alertError}>{error}</div>}

        {isLoading ? (
          <Skeleton height="100px" />
        ) : invitation ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', textAlign: 'center' }}>
            <div
              style={{
                padding: '24px',
                borderRadius: 'var(--cw-radius-lg)',
                backgroundColor: 'var(--cw-bg-surface-secondary)',
                border: '1px solid var(--cw-border)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'var(--cw-primary-purple)',
                  color: '#FFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '20px',
                  fontWeight: '800',
                }}
              >
                {invitation.workspace?.name?.charAt(0).toUpperCase() || 'W'}
              </div>

              <div>
                <h3 style={{ fontSize: '18px', fontWeight: '800', margin: '0 0 6px 0' }}>{invitation.workspace?.name || 'Workspace'}</h3>
                <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', display: 'block' }}>
                  Invited by {invitation.invitedBy?.name || 'Workspace Admin'} as <strong style={{ color: 'var(--cw-text-primary)' }}>{invitation.role || 'Member'}</strong>
                </span>
                <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Mail size={12} /> Issued for: <strong>{invitation.email}</strong>
                </span>
              </div>
            </div>

            {isAuthenticated && !isEmailMatch && (
              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  textAlign: 'left',
                  fontSize: '13px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ fontWeight: '700', color: 'var(--cw-danger)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={16} /> Account Mismatch Detected
                </div>
                <p style={{ margin: 0, color: 'var(--cw-text-secondary)', lineHeight: '1.5' }}>
                  This invitation is strictly for <strong>{invitation.email}</strong>, but you are currently signed in as <strong>{currentUser?.email}</strong>.
                </p>
                <p style={{ margin: 0, color: 'var(--cw-text-tertiary)', fontSize: '12px' }}>
                  The invitation link remains safe and will not expire. To accept, please switch to the correct account.
                </p>
                <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={<LogOut size={14} />}
                    onClick={handleSwitchAccount}
                  >
                    Switch Account
                  </Button>
                </div>
              </div>
            )}

            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={isAccepting}
              disabled={isAuthenticated && !isEmailMatch}
              onClick={handleAccept}
              icon={<ArrowRight size={18} />}
            >
              {!isAuthenticated
                ? 'Sign in to Accept Invitation'
                : !isEmailMatch
                ? 'Switch Account to Accept'
                : 'Accept & Join Workspace'}
            </Button>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '24px 0' }}>
            <p style={{ color: 'var(--cw-danger)', fontSize: '14px', marginBottom: '16px' }}>
              This invitation link is invalid or has expired.
            </p>
            <Link to="/login">
              <Button variant="outline" size="sm">Back to Sign In</Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default JoinWorkspacePage;
