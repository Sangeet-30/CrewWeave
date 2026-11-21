import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Eye, EyeOff, Lock, Mail, ArrowRight } from 'lucide-react';
import { setCredentials, setWorkspaces, setCurrentWorkspace } from '../../../features/auth/authSlice';
import { useLoginMutation } from '../../../services/api';
import Logo from '../../../components/brand/Logo';
import Input from '../../../components/ui/Input/Input';
import Button from '../../../components/ui/Button/Button';
import styles from './Auth.module.css';

export const LoginPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState(location.state?.prefilledEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [loadingDemoEmail, setLoadingDemoEmail] = useState('');

  const [loginMutation, { isLoading }] = useLoginMutation();

  const handleLogin = async (e) => {
    e?.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please provide both email and password.');
      return;
    }

    try {
      const res = await loginMutation({ email, password, rememberMe }).unwrap();
      dispatch(setCredentials({
        user: res.data.user,
        accessToken: res.data.accessToken,
        defaultWorkspaceId: res.data.defaultWorkspaceId,
      }));
      if (res.data.workspaces) {
        dispatch(setWorkspaces(res.data.workspaces));
      }
      if (res.data.defaultWorkspaceId) {
        dispatch(setCurrentWorkspace(res.data.defaultWorkspaceId));
      }

      const destination = location.state?.returnTo || location.state?.from?.pathname || '/app/dashboard';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.data?.message || 'Invalid email or password.');
    }
  };

  // 1-Click login for demo reviewer
  const handleDemoLogin = async (demoEmail) => {
    setLoadingDemoEmail(demoEmail);
    setEmail(demoEmail);
    setPassword(''); // Never expose or populate the demo password in the form input
    setShowPassword(false);
    setError('');

    try {
      const res = await loginMutation({ email: demoEmail, password: 'Password123!', rememberMe: true }).unwrap();
      dispatch(setCredentials({
        user: res.data.user,
        accessToken: res.data.accessToken,
        defaultWorkspaceId: res.data.defaultWorkspaceId,
      }));
      if (res.data.workspaces) {
        dispatch(setWorkspaces(res.data.workspaces));
      }
      if (res.data.defaultWorkspaceId) {
        dispatch(setCurrentWorkspace(res.data.defaultWorkspaceId));
      }

      const destination = location.state?.returnTo || location.state?.from?.pathname || '/app/dashboard';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.data?.message || 'Demo user login failed.');
    } finally {
      setLoadingDemoEmail('');
    }
  };

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className={styles.authHeader}>
          <Logo height={36} />
          <h2 className={styles.authTitle}>Welcome back</h2>
          <p className={styles.authSubtitle}>Sign in to your collaborative workspace</p>
        </div>

        {error && <div className={styles.alertError}>{error}</div>}

        <form onSubmit={handleLogin} className={styles.form}>
          <Input
            label="Email Address"
            type="email"
            required
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            startIcon={<Mail size={16} />}
            autoFocus
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            startIcon={<Lock size={16} />}
            endIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit' }}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <div className={styles.rememberRow}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Remember me</span>
            </label>
            <Link to="/forgot-password" className={styles.forgotLink}>
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            loading={isLoading}
            icon={<ArrowRight size={16} />}
          >
            Sign In
          </Button>
        </form>

        {/* Demo Fast Login Pill Box - All 5 Hierarchy Roles */}
        <div style={{ backgroundColor: 'var(--cw-bg-surface-secondary)', padding: '14px', borderRadius: 'var(--cw-radius-md)', textAlign: 'center', border: '1px solid var(--cw-border)' }}>
          <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--cw-text-secondary)', textTransform: 'uppercase', marginBottom: '10px', letterSpacing: '0.05em' }}>
            Demo Team Roles & Hierarchy (1-Click Instant Login)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', justifyContent: 'center' }}>
            <button
              type="button"
              disabled={isLoading || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('alex@crewweave.io')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: loadingDemoEmail ? 'not-allowed' : 'pointer',
                opacity: loadingDemoEmail && loadingDemoEmail !== 'alex@crewweave.io' ? 0.6 : 1,
                transition: 'all 0.2s',
              }}
              title="Alex — Owner / Admin (Full workspace administration & governance)"
            >
              👑 {loadingDemoEmail === 'alex@crewweave.io' ? 'Signing in...' : 'Alex (Owner / Admin)'}
            </button>

            <button
              type="button"
              disabled={isLoading || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('sarah@crewweave.io')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: loadingDemoEmail ? 'not-allowed' : 'pointer',
                opacity: loadingDemoEmail && loadingDemoEmail !== 'sarah@crewweave.io' ? 0.6 : 1,
                transition: 'all 0.2s',
              }}
              title="Sarah — Manager (Project planning & team coordination)"
            >
              🛡️ {loadingDemoEmail === 'sarah@crewweave.io' ? 'Signing in...' : 'Sarah (Manager)'}
            </button>

            <button
              type="button"
              disabled={isLoading || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('marcus@crewweave.io')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: loadingDemoEmail ? 'not-allowed' : 'pointer',
                opacity: loadingDemoEmail && loadingDemoEmail !== 'marcus@crewweave.io' ? 0.6 : 1,
                transition: 'all 0.2s',
              }}
              title="Marcus — Team-leader (Sprint task assignments & dependencies)"
            >
              ⚡ {loadingDemoEmail === 'marcus@crewweave.io' ? 'Signing in...' : 'Marcus (Team-leader)'}
            </button>

            <button
              type="button"
              disabled={isLoading || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('elena@crewweave.io')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: loadingDemoEmail ? 'not-allowed' : 'pointer',
                opacity: loadingDemoEmail && loadingDemoEmail !== 'elena@crewweave.io' ? 0.6 : 1,
                transition: 'all 0.2s',
              }}
              title="Elena — Member (Task execution & workflow updates)"
            >
              🎨 {loadingDemoEmail === 'elena@crewweave.io' ? 'Signing in...' : 'Elena (Member)'}
            </button>

            <button
              type="button"
              disabled={isLoading || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('david@crewweave.io')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: loadingDemoEmail ? 'not-allowed' : 'pointer',
                opacity: loadingDemoEmail && loadingDemoEmail !== 'david@crewweave.io' ? 0.6 : 1,
                transition: 'all 0.2s',
              }}
              title="David — Viewer (Read-only observation across boards & analytics)"
            >
              👁️ {loadingDemoEmail === 'david@crewweave.io' ? 'Signing in...' : 'David (Viewer)'}
            </button>
          </div>
        </div>

        <div className={styles.authFooter}>
          Don't have an account? <Link to="/register">Create one free</Link>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
