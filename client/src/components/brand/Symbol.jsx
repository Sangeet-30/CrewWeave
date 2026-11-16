import React from 'react';
import { useSelector } from 'react-redux';

export const Symbol = ({ size = 32, className = '', variant = null, alt = 'CrewWeave Symbol' }) => {
  const resolvedTheme = useSelector((state) => state.theme?.resolvedTheme || 'light');
  const activeVariant = variant || resolvedTheme;

  const src = activeVariant === 'dark'
    ? '/assets/brand/crewweave-symbol-dark.svg'
    : '/assets/brand/crewweave-symbol-light.svg';

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      className={className}
      style={{ display: 'inline-block', flexShrink: 0 }}
    />
  );
};

export default Symbol;
