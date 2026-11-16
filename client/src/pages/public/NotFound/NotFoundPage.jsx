import React from 'react';
import { Link } from 'react-router-dom';
import { Symbol } from '../../../components/brand/Symbol';
import Button from '../../../components/ui/Button/Button';

export const NotFoundPage = () => {
  return (
    <div
      style={{
        minHeight: '80vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '24px',
        gap: '16px',
      }}
    >
      <Symbol size={64} />
      <h1 style={{ fontSize: '72px', fontWeight: '800', color: 'var(--cw-text-brand)', lineHeight: 1 }}>404</h1>
      <h2 style={{ fontSize: '24px', fontWeight: '700' }}>Page Not Found</h2>
      <p style={{ fontSize: '15px', color: 'var(--cw-text-secondary)', maxWidth: '420px', lineHeight: 1.5 }}>
        The page you are looking for doesn't exist, has been moved, or you don't have access permissions.
      </p>
      <div style={{ marginTop: '8px' }}>
        <Link to="/app/dashboard">
          <Button variant="primary" size="md">
            Back to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
