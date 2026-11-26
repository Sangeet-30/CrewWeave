import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Eye, EyeOff, Lock, Mail, ArrowRight } from 'lucide-react';
import { setCredentials, setWorkspaces, setCurrentWorkspace } from '../../../features/auth/authSlice';
import { resetUiOverlays } from '../../../features/ui/uiSlice';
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
  const [isRedirecting, setIsRedirecting] = useState(false);

  const [loginMutation, { isLoading }] = useLoginMutation();

  const completeLoginSession = async (res) => {
    setIsRedirecting(true);
    dispatch(resetUiOverlays());

    const targetWorkspaceId = res.data.defaultWorkspaceId || res.data.workspaces?.[0]?._id || null;
    dispatch(setCredentials({
      user: res.data.user,
      defaultWorkspaceId: targetWorkspaceId,
      forceWorkspaceReset: true,
    }));
    if (res.data.workspaces) {
      dispatch(setWorkspaces(res.data.workspaces));
    }
    if (targetWorkspaceId) {
      dispatch(setCurrentWorkspace(targetWorkspaceId));
    }

    // Pause briefly until auth, active workspace, and reset API state settle before routing
    await new Promise((resolve) => setTimeout(resolve, 250));

    const destination = location.state?.returnTo || '/app/dashboard';
    navigate(destination, { replace: true });
  };

  const handleLogin = async (e) => {
    e?.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please provide both email and password.');
      return;
    }

    try {
      const res = await loginMutation({ email, password, rememberMe }).unwrap();
      await completeLoginSession(res);
    } catch (err) {
      setIsRedirecting(false);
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
      await completeLoginSession(res);
    } catch (err) {
      setIsRedirecting(false);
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
            loading={isLoading || isRedirecting}
            disabled={isLoading || isRedirecting || Boolean(loadingDemoEmail)}
            icon={<ArrowRight size={16} />}
          >
            {isRedirecting ? 'Redirecting to Dashboard...' : 'Sign In'}
          </Button>
        </form>

        {/* Demo Fast Login Pill Box - All 5 Hierarchy Roles */}
        <div className={styles.demoBox}>
          <div className={styles.demoTitle}>
            Demo Team Roles & Hierarchy (1-Click Instant Login)
          </div>
          <div className={styles.demoGrid}>
            <button
              type="button"
              disabled={isLoading || isRedirecting || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('alex@crewweave.io')}
              className={`${styles.demoBtn} ${loadingDemoEmail && loadingDemoEmail !== 'alex@crewweave.io' ? styles.demoBtnDimmed : ''}`}
              title="Alex — Owner / Admin (Full workspace administration & governance)"
            >
              👑 {loadingDemoEmail === 'alex@crewweave.io' ? 'Signing in...' : 'Alex (Owner / Admin)'}
            </button>

            <button
              type="button"
              disabled={isLoading || isRedirecting || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('sarah@crewweave.io')}
              className={`${styles.demoBtn} ${loadingDemoEmail && loadingDemoEmail !== 'sarah@crewweave.io' ? styles.demoBtnDimmed : ''}`}
              title="Sarah — Manager (Project planning & team coordination)"
            >
              🛡️ {loadingDemoEmail === 'sarah@crewweave.io' ? 'Signing in...' : 'Sarah (Manager)'}
            </button>

            <button
              type="button"
              disabled={isLoading || isRedirecting || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('jordan@crewweave.io')}
              className={`${styles.demoBtn} ${loadingDemoEmail && loadingDemoEmail !== 'jordan@crewweave.io' ? styles.demoBtnDimmed : ''}`}
              title="Jordan — Manager (Engineering management & QA program lead)"
            >
              🛡️ {loadingDemoEmail === 'jordan@crewweave.io' ? 'Signing in...' : 'Jordan (Manager)'}
            </button>

            <button
              type="button"
              disabled={isLoading || isRedirecting || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('marcus@crewweave.io')}
              className={`${styles.demoBtn} ${loadingDemoEmail && loadingDemoEmail !== 'marcus@crewweave.io' ? styles.demoBtnDimmed : ''}`}
              title="Marcus — Team-leader (Sprint task assignments & dependencies)"
            >
              ⚡ {loadingDemoEmail === 'marcus@crewweave.io' ? 'Signing in...' : 'Marcus (Team-leader)'}
            </button>

            <button
              type="button"
              disabled={isLoading || isRedirecting || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('elena@crewweave.io')}
              className={`${styles.demoBtn} ${loadingDemoEmail && loadingDemoEmail !== 'elena@crewweave.io' ? styles.demoBtnDimmed : ''}`}
              title="Elena — Member (Task execution & workflow updates)"
            >
              🎨 {loadingDemoEmail === 'elena@crewweave.io' ? 'Signing in...' : 'Elena (Member)'}
            </button>

            <button
              type="button"
              disabled={isLoading || isRedirecting || Boolean(loadingDemoEmail)}
              onClick={() => handleDemoLogin('david@crewweave.io')}
              className={`${styles.demoBtn} ${loadingDemoEmail && loadingDemoEmail !== 'david@crewweave.io' ? styles.demoBtnDimmed : ''}`}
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
