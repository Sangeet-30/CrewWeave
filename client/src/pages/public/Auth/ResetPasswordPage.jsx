import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, CheckCircle2, ArrowRight } from 'lucide-react';
import { useResetPasswordMutation } from '../../../services/api';
import Logo from '../../../components/brand/Logo';
import Input from '../../../components/ui/Input/Input';
import Button from '../../../components/ui/Button/Button';
import styles from './Auth.module.css';

export const ResetPasswordPage = () => {
  const { token } = useParams();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const [resetPasswordMutation, { isLoading }] = useResetPasswordMutation();

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      await resetPasswordMutation({ token, password }).unwrap();
      setSuccess(true);
      setTimeout(() => {
        navigate('/login');
      }, 2500);
    } catch (err) {
      setError(err.data?.message || 'Invalid or expired password reset token.');
    }
  };

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className={styles.authHeader}>
          <Logo height={36} />
          <h2 className={styles.authTitle}>Set new password</h2>
          <p className={styles.authSubtitle}>Please enter a strong new password for your account</p>
        </div>

        {error && <div className={styles.alertError}>{error}</div>}

        {success ? (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <CheckCircle2 size={48} color="var(--cw-success)" />
            <div style={{ fontSize: '16px', fontWeight: '700' }}>Password updated successfully!</div>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
              Redirecting you to sign in...
            </p>
            <Link to="/login">
              <Button variant="primary" size="md">Sign In Now</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleReset} className={styles.form}>
            <Input
              label="New Password"
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              startIcon={<Lock size={16} />}
              endIcon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit' }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
              autoFocus
            />

            <Input
              label="Confirm New Password"
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Repeat new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              startIcon={<Lock size={16} />}
            />

            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              loading={isLoading}
              icon={<ArrowRight size={16} />}
            >
              Update Password
            </Button>
          </form>
        )}

        <div className={styles.authFooter}>
          Remember your credentials? <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
