import React from 'react';
import { Outlet, Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Sun, Moon } from 'lucide-react';
import { toggleTheme } from '../features/theme/themeSlice';
import Logo from '../components/brand/Logo';
import Button from '../components/ui/Button/Button';
import ToastContainer from '../components/ui/Toast/ToastContainer';
import Footer from '../components/navigation/Footer/Footer';
import styles from './PublicLayout.module.css';

export const PublicLayout = () => {
  const dispatch = useDispatch();
  const resolvedTheme = useSelector((state) => state.theme.resolvedTheme);
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);

  return (
    <div className={styles.publicContainer}>
      {/* Branded Header */}
      <header className={styles.header}>
        <Link to="/" className={styles.logoLink}>
          <Logo height={52} compactOnMobile />
        </Link>

        <nav className={styles.navLinks}>
          <a href="#features" className={styles.navLink}>Features</a>
          <a href="#kanban" className={styles.navLink}>Kanban Board</a>
          <a href="#collaboration" className={styles.navLink}>Collaboration</a>
          <a href="#analytics" className={styles.navLink}>Analytics</a>
          <a href="#faq" className={styles.navLink}>FAQ</a>
        </nav>

        <div className={styles.actions}>
          <button
            type="button"
            onClick={() => dispatch(toggleTheme())}
            className={styles.themeToggleBtn}
            title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
            aria-label="Toggle theme"
          >
            {resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {isAuthenticated ? (
            <Link to="/app/dashboard">
              <Button variant="primary" size="sm">Go to Workspace</Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">Log In</Button>
              </Link>
              <Link to="/register">
                <Button variant="primary" size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Main page content */}
      <main className={styles.main}>
        <Outlet />
      </main>

      {/* Branded Footer */}
      <Footer />

      <ToastContainer />
    </div>
  );
};

export default PublicLayout;
