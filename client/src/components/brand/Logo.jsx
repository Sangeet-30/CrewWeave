import React from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import Symbol from './Symbol';
import styles from './Logo.module.css';

export const Logo = ({
  height = 42,
  className = '',
  variant = null,
  showTagline = true,
  compactOnMobile = false,
  useSvgImage = false,
  alt = 'CrewWeave — Work Together. Move Forward.',
}) => {
  const resolvedTheme = useSelector((state) => state.theme?.resolvedTheme || 'light');
  const activeVariant = variant || resolvedTheme;

  if (useSvgImage) {
    const src = activeVariant === 'dark'
      ? '/assets/brand/crewweave-logo-dark.svg'
      : '/assets/brand/crewweave-logo-light.svg';

    return (
      <img
        src={src}
        alt={alt}
        height={height}
        className={className}
        style={{
          height: `${height}px`,
          width: 'auto',
          display: 'inline-block',
          verticalAlign: 'middle',
        }}
      />
    );
  }

  // Calculate proportional font sizing based on component height (prominently sized for brand clarity)
  const symbolSize = Math.max(34, Math.round(height * 0.92));
  const fontSize = Math.max(23, Math.round(height * 0.64));
  const taglineSize = Math.max(10, Math.round(fontSize * 0.42));

  return (
    <div
      className={`${styles.logoContainer} ${compactOnMobile ? styles.compactOnMobile : ''} ${className}`}
      style={{ height: `${height}px` }}
      aria-label={alt}
    >
      <Symbol size={symbolSize} variant={activeVariant} />
      <div className={styles.brandText}>
        <div className={styles.brandTitle} style={{ fontSize: `${fontSize}px` }}>
          <span className={styles.crewPart}>Crew</span>
          <span className={styles.weavePart}>Weave</span>
        </div>
        {showTagline && (
          <div className={styles.tagline} style={{ fontSize: `${taglineSize}px` }}>
            Work Together. Move Forward.
          </div>
        )}
      </div>
    </div>
  );
};

Logo.propTypes = {
  height: PropTypes.number,
  className: PropTypes.string,
  variant: PropTypes.oneOf(['light', 'dark']),
  showTagline: PropTypes.bool,
  compactOnMobile: PropTypes.bool,
  useSvgImage: PropTypes.bool,
  alt: PropTypes.string,
};

export default Logo;
