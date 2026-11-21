import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  User,
  Settings,
  ChevronDown,
  PanelLeft,
} from 'lucide-react';
import clsx from 'clsx';
import { toggleSidebar, toggleMobileSidebar, setSearchModalOpen } from '../../../features/ui/uiSlice';
import { toggleTheme } from '../../../features/theme/themeSlice';
import { logoutUser } from '../../../features/auth/authSlice';
import { useLogoutMutation, useGetNotificationsQuery, useGetMyWorkspacesQuery } from '../../../services/api';
import { useWorkspaceRole } from '../../../hooks/useWorkspaceRole';
import { Symbol } from '../../brand/Symbol';
import Badge from '../../ui/Badge/Badge';
import styles from './Topbar.module.css';

export const Topbar = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const user = useSelector((state) => state.auth.user);
  const resolvedTheme = useSelector((state) => state.theme.resolvedTheme);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const sidebarCollapsed = useSelector((state) => state.ui.sidebarCollapsed);
  const reduxWorkspaces = useSelector((state) => state.auth.workspaces);
  const { role } = useWorkspaceRole();

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const userMenuRef = useRef(null);

  const [logoutMutation] = useLogoutMutation();

  const { data: workspacesData } = useGetMyWorkspacesQuery();
  const allWorkspaces = workspacesData?.data?.length ? workspacesData.data : reduxWorkspaces;
  const currentWorkspace = allWorkspaces?.find((w) => String(w._id) === String(currentWorkspaceId)) || allWorkspaces?.[0];

  const { data: notifData } = useGetNotificationsQuery(
    { unreadOnly: true, workspaceId: currentWorkspaceId },
    { skip: !currentWorkspaceId }
  );
  const unreadCount = notifData?.data?.totalUnread ?? notifData?.data?.unreadCount ?? 0;

  const getPageTitle = (pathname) => {
    if (pathname.startsWith('/app/dashboard')) return 'Dashboard';
    if (pathname.startsWith('/app/my-tasks')) return 'My Tasks';
    if (pathname.startsWith('/app/projects')) return 'Projects';
    if (pathname.startsWith('/app/calendar')) return 'Calendar';
    if (pathname.startsWith('/app/members')) return 'Team Members';
    if (pathname.startsWith('/app/analytics')) return 'Analytics';
    if (pathname.startsWith('/app/workspaces')) return 'Workspaces';
    if (pathname.startsWith('/app/notifications')) return 'Notifications';
    if (pathname.startsWith('/app/settings')) return 'Settings';
    return 'Workspace';
  };
  const pageTitle = getPageTitle(location.pathname);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    try {
      await logoutMutation().unwrap();
    } catch (err) {
      // Ignore
    } finally {
      dispatch(logoutUser());
      navigate('/login');
    }
  };

  return (
    <header className={styles.topbar}>
      {/* Left section: sidebar toggle + Multi-Workspace Switcher + location breadcrumbs */}
      <div className={styles.leftSection}>
        <button
          type="button"
          className={styles.sidebarToggleBtn}
          onClick={() => {
            if (window.innerWidth <= 900) {
              dispatch(toggleMobileSidebar());
            } else {
              dispatch(toggleSidebar());
            }
          }}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <PanelLeft size={18} />
        </button>

        <div className={styles.breadcrumbs}>
          <span className={styles.wsBreadcrumb}>
            {currentWorkspace?.name || 'Workspace'}
          </span>
          <span className={styles.breadcrumbSeparator}>/</span>
          <span className={styles.pageBreadcrumb}>{pageTitle}</span>
        </div>
      </div>

      {/* Center section: Global Search Trigger */}
      <div className={styles.centerSection}>
        <button
          type="button"
          className={styles.searchTrigger}
          onClick={() => dispatch(setSearchModalOpen(true))}
          aria-label="Search projects, tasks, members"
        >
          <Search size={15} className={styles.searchIcon} />
          <span className={styles.searchPlaceholder}>Search or jump to...</span>
          <kbd className={styles.searchKbd}>Ctrl K</kbd>
        </button>
      </div>

      {/* Right section: notifications, theme toggle, user profile */}
      <div className={styles.rightSection}>
        {/* Notifications Icon Button */}
        <Link
          to="/app/notifications"
          className={styles.iconButton}
          title={unreadCount > 0 ? `${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}` : 'Notifications'}
          aria-label={`Notifications (${unreadCount} unread)`}
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <span className={styles.notifBadge}>
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Link>

        {/* Desktop Theme Toggle */}
        <button
          type="button"
          className={`${styles.iconButton} ${styles.desktopThemeToggle}`}
          onClick={() => dispatch(toggleTheme())}
          title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
          aria-label="Toggle theme"
        >
          {resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* Mobile Theme Toggle using the standalone CrewWeave symbol */}
        <button
          type="button"
          className={styles.mobileThemeToggle}
          onClick={() => dispatch(toggleTheme())}
          title={`CrewWeave theme toggle: currently ${resolvedTheme} mode. Click to toggle.`}
          aria-label={`CrewWeave theme toggle: currently ${resolvedTheme} mode`}
        >
          <Symbol size={26} />
          <span className={styles.themeActiveDot} />
        </button>

        <div className={styles.actionDivider} />

        {/* User Profile Menu */}
        <div className={styles.userMenuWrapper} ref={userMenuRef}>
          <button
            type="button"
            className={clsx(styles.userButton, userDropdownOpen && styles.userButtonActive)}
            onClick={() => setUserDropdownOpen(!userDropdownOpen)}
            aria-expanded={userDropdownOpen}
            aria-haspopup="true"
          >
            {user?.avatar ? (
              <img src={user.avatar} alt={user.name} className={styles.avatar} />
            ) : (
              <div className={styles.avatar}>
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </div>
            )}
            <div className={styles.userInfoCol}>
              <span className={styles.userName}>{user?.name || 'Account'}</span>
              <span className={styles.userRoleTag}>{role}</span>
            </div>
            <ChevronDown size={14} className={clsx(styles.dropdownArrow, userDropdownOpen && styles.dropdownArrowRotated)} />
          </button>

          {userDropdownOpen && (
            <div className={styles.dropdown} role="menu">
              <div className={styles.dropdownHeader}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div className={styles.dropdownUserName}>{user?.name || 'Account'}</div>
                  <Badge variant="purple">{role}</Badge>
                </div>
                <div className={styles.dropdownUserEmail}>{user?.email || ''}</div>
              </div>
              <div className={styles.dropdownDivider} />
              <Link
                to="/app/settings"
                className={styles.dropdownItem}
                onClick={() => setUserDropdownOpen(false)}
                role="menuitem"
              >
                <User size={15} />
                Profile & Account
              </Link>
              <Link
                to="/app/settings"
                className={styles.dropdownItem}
                onClick={() => setUserDropdownOpen(false)}
                role="menuitem"
              >
                <Settings size={15} />
                Workspace Settings
              </Link>
              <div className={styles.dropdownDivider} />
              <button
                type="button"
                className={`${styles.dropdownItem} ${styles.logoutItem}`}
                onClick={handleLogout}
                role="menuitem"
              >
                <LogOut size={15} />
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Topbar;
