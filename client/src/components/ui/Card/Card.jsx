import React from 'react';
import clsx from 'clsx';
import styles from './Card.module.css';

export const Card = ({
  children,
  hoverable = false,
  interactive = false,
  padding = 'md', // 'none' | 'sm' | 'md' | 'lg'
  className = '',
  onClick,
  ...props
}) => {
  const padClass = {
    none: styles.padNone,
    sm: styles.padSm,
    md: styles.padMd,
    lg: styles.padLg,
  }[padding];

  return (
    <div
      onClick={onClick}
      className={clsx(
        styles.card,
        hoverable && styles.hoverable,
        interactive && styles.interactive,
        padClass,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export default Card;
