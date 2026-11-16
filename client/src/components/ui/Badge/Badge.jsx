import React from 'react';
import clsx from 'clsx';
import styles from './Badge.module.css';

export const Badge = ({
  children,
  variant = 'neutral',
  withDot = false,
  className = '',
  ...props
}) => {
  return (
    <span className={clsx(styles.badge, styles[variant], className)} {...props}>
      {withDot && <span className={styles.dot} />}
      {children}
    </span>
  );
};

export default Badge;
