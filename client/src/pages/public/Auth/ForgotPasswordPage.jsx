import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, Send } from 'lucide-react';
import { useForgotPasswordMutation } from '../../../services/api';
import Logo from '../../../components/brand/Logo';
import Input from '../../../components/ui/Input/Input';
import Button from '../../../components/ui/Button/Button';
import styles from './Auth.module.css';

export const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [devResetLink, setDevResetLink] = useState('');
  const [error, setError] = useState('');

  const [forgotPasswordMutation, { isLoading }] = useForgotPasswordMutation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setDevResetLink('');

    if (!email) {
      setError('Please provide your account email.');
      return;
    }

    try {
      const res = await forgotPasswordMutation({ email }).unwrap();
      setSuccessMessage(res.message);
      if (res.devResetLink) {
        setDevResetLink(res.devResetLink);
      }
    } catch (err) {
      setError(err.data?.message || 'Failed to request password reset.');
    }
  };

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className={styles.authHeader}>
          <Logo height={36} />
          <h2 className={styles.authTitle}>Reset your password</h2>
          <p className={styles.authSubtitle}>
            Enter your email and we'll send you instructions to reset your password
          </p>
        </div>

        {error && <div className={styles.alertError}>{error}</div>}
        {successMessage && <div className={styles.alertSuccess}>{successMessage}</div>}

        {devResetLink && (
          <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--cw-bg-active-nav)', border: '1px solid var(--cw-border-strong)', fontSize: '13px' }}>
            <div style={{ fontWeight: '700', color: 'var(--cw-text-brand)', marginBottom: '4px' }}>
              Development Mode Direct Reset Link:
            </div>
            <Link to={devResetLink} style={{ color: 'var(--cw-text-brand)', textDecoration: 'underline', wordBreak: 'break-all' }}>
              Click here to reset your password now
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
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

          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            loading={isLoading}
            icon={<Send size={16} />}
          >
            Send Reset Instructions
          </Button>
        </form>

        <div className={styles.authFooter}>
          <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <ArrowLeft size={14} /> Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
