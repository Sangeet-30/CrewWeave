import React from 'react';
import PropTypes from 'prop-types';
import { Symbol } from '../../brand/Symbol';
import Button from '../Button/Button';

const ILLUSTRATION_MAP = {
  tasks: '/assets/illustrations/empty-tasks.svg',
  projects: '/assets/illustrations/empty-projects.svg',
  notifications: '/assets/illustrations/empty-notifications.svg',
  search: '/assets/illustrations/empty-search.svg',
  collaboration: '/assets/illustrations/collaboration.svg',
};

export const EmptyState = ({
  icon = null,
  illustration = null,
  title = 'No items found',
  description = 'There are no records to display right now.',
  actionLabel = null,
  onAction = null,
  className = '',
}) => {
  const illustrationSrc = illustration ? ILLUSTRATION_MAP[illustration] : null;

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 24px',
        textAlign: 'center',
        borderRadius: 'var(--cw-radius-lg, 12px)',
        border: '1px dashed var(--cw-border)',
        backgroundColor: 'var(--cw-bg-surface-secondary)',
        minHeight: '220px',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ marginBottom: '16px' }}>
        {illustrationSrc ? (
          <img
            src={illustrationSrc}
            alt=""
            width={160}
            height={120}
            style={{ objectFit: 'contain', opacity: 0.95 }}
          />
        ) : (
          icon || <Symbol size={48} />
        )}
      </div>
      <h4 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '8px', color: 'var(--cw-text-primary)' }}>
        {title}
      </h4>
      <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)', maxWidth: '400px', marginBottom: actionLabel ? '20px' : '0', lineHeight: 1.5 }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

EmptyState.propTypes = {
  icon: PropTypes.node,
  illustration: PropTypes.oneOf(['tasks', 'projects', 'notifications', 'search', 'collaboration']),
  title: PropTypes.string,
  description: PropTypes.string,
  actionLabel: PropTypes.string,
  onAction: PropTypes.func,
  className: PropTypes.string,
};

export default EmptyState;
