import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  LayoutDashboard,
  CheckSquare,
  Briefcase,
  FolderKanban,
  Calendar,
  Users,
  BarChart3,
  Bell,
  Settings,
  ChevronsUpDown,
  Check,
  Plus,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { setMobileSidebarOpen, setSidebarCollapsed, openModal } from '../../../features/ui/uiSlice';
import { setCurrentWorkspace } from '../../../features/auth/authSlice';
import { useGetNotificationsQuery, useGetMyWorkspacesQuery, useGetReceivedInvitationsQuery } from '../../../services/api';
import { Symbol } from '../../brand/Symbol';
import styles from './Sidebar.module.css';

export const Sidebar = () => {
  const dispatch = useDispatch();
  const location = useLocation();

  const collapsed = useSelector((state) => state.ui.sidebarCollapsed);
  const mobileOpen = useSelector((state) => state.ui.mobileSidebarOpen);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const reduxWorkspaces = useSelector((state) => state.auth.workspaces);

  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [collapsedCoords, setCollapsedCoords] = useState({ top: 60, left: 80 });
  const wsDropdownRef = useRef(null);
  const collapsedBtnRef = useRef(null);
  const wsDropdownMenuRef = useRef(null);

  const { data: workspacesData } = useGetMyWorkspacesQuery();
  const { data: invitationsData } = useGetReceivedInvitationsQuery();
  const { data: notifData } = useGetNotificationsQuery(
    { unreadOnly: true, workspaceId: currentWorkspaceId },
    { skip: !currentWorkspaceId }
  );

  const unreadCount = notifData?.data?.totalUnread ?? notifData?.data?.unreadCount ?? 0;
  const pendingInvitesCount = invitationsData?.data?.length || 0;

  const allWorkspaces = workspacesData?.data?.length ? workspacesData.data : (reduxWorkspaces || []);
  const currentWorkspace = allWorkspaces.find((w) => String(w._id) === String(currentWorkspaceId)) || allWorkspaces[0];

  const updateCollapsedCoords = () => {
    if (collapsedBtnRef.current) {
      const rect = collapsedBtnRef.current.getBoundingClientRect();
      setCollapsedCoords({
        top: Math.max(8, rect.top),
        left: rect.right + 10,
      });
    }
  };

  useEffect(() => {
    if (wsDropdownOpen && collapsed) {
      updateCollapsedCoords();
      window.addEventListener('resize', updateCollapsedCoords);
      window.addEventListener('scroll', updateCollapsedCoords, true);
      return () => {
        window.removeEventListener('resize', updateCollapsedCoords);
        window.removeEventListener('scroll', updateCollapsedCoords, true);
      };
    }
  }, [wsDropdownOpen, collapsed]);

  useEffect(() => {
    setWsDropdownOpen(false);
  }, [collapsed]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        wsDropdownRef.current &&
        wsDropdownRef.current.contains(event.target)
      ) {
        return;
      }
      if (
        wsDropdownMenuRef.current &&
        wsDropdownMenuRef.current.contains(event.target)
      ) {
        return;
      }
      setWsDropdownOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setWsDropdownOpen(false);
      }
    };

    if (wsDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [wsDropdownOpen]);

  const handleSwitchWorkspace = (workspaceId) => {
    if (workspaceId !== currentWorkspaceId) {
      dispatch(setCurrentWorkspace(workspaceId));
    }
    setWsDropdownOpen(false);
  };

  const handleOpenCreateModal = () => {
    setWsDropdownOpen(false);
    dispatch(openModal({ modal: 'createWorkspace' }));
  };

  const navItems = [
    { label: 'Dashboard', path: '/app/dashboard', icon: LayoutDashboard },
    { label: 'My Tasks', path: '/app/my-tasks', icon: CheckSquare },
    { label: 'Projects', path: '/app/projects', icon: FolderKanban },
    { label: 'Calendar', path: '/app/calendar', icon: Calendar },
    { label: 'Team Members', path: '/app/members', icon: Users },
    { label: 'Analytics', path: '/app/analytics', icon: BarChart3 },
    { label: 'Workspaces', path: '/app/workspaces', icon: Briefcase, badge: pendingInvitesCount > 0 ? pendingInvitesCount : null },
    { label: 'Notifications', path: '/app/notifications', icon: Bell, badge: unreadCount },
    { label: 'Settings', path: '/app/settings', icon: Settings },
  ];

  const handleNavClick = () => {
    if (window.innerWidth <= 900) {
      dispatch(setMobileSidebarOpen(false));
    }
  };

  const renderWorkspaceDropdown = (isCollapsed = false) => {
    if (!wsDropdownOpen) return null;

    const content = (
      <div
        ref={wsDropdownMenuRef}
        className={clsx(styles.wsDropdownMenu, isCollapsed && styles.collapsedWsDropdown)}
        style={
          isCollapsed
            ? {
                position: 'fixed',
                top: `${collapsedCoords.top}px`,
                left: `${collapsedCoords.left}px`,
                zIndex: 99999,
              }
            : undefined
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.wsDropdownHeader}>
          <span className={styles.wsDropdownTitle}>Workspaces</span>
          <span className={styles.wsCountBadge}>{allWorkspaces.length}</span>
        </div>

        <div className={styles.wsList}>
          {allWorkspaces.map((ws) => {
            const isSelected = String(ws._id) === String(currentWorkspace?._id);
            return (
              <button
                key={ws._id}
                type="button"
                className={clsx(styles.wsItem, isSelected && styles.wsItemSelected)}
                onClick={() => handleSwitchWorkspace(ws._id)}
                title={`Switch to ${ws.name || 'Workspace'}`}
              >
                <div className={styles.wsItemLeft}>
                  <div className={styles.wsItemAvatar}>
                    {ws.logo ? (
                      <img
                        src={ws.logo}
                        alt={ws.name || 'Workspace'}
                        style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }}
                      />
                    ) : (
                      ws.name?.charAt(0).toUpperCase() || 'W'
                    )}
                  </div>
                  <div className={styles.wsItemMeta}>
                    <span className={styles.wsItemName}>{ws.name || 'Workspace'}</span>
                    <span className={styles.wsItemRole}>{ws.role || 'Member'}</span>
                  </div>
                </div>
                {isSelected && <Check size={16} className={styles.wsCheckIcon} />}
              </button>
            );
          })}
        </div>

        <div className={styles.wsDropdownDivider} />

        <div className={styles.wsDropdownFooter}>
          <button
            type="button"
            className={clsx(styles.wsFooterBtn, styles.wsFooterBtnCreate)}
            onClick={handleOpenCreateModal}
          >
            <Plus size={15} />
            <span>Create Workspace</span>
          </button>
          <Link
            to="/app/workspaces"
            className={styles.wsFooterBtn}
            onClick={() => {
              setWsDropdownOpen(false);
              handleNavClick();
            }}
          >
            <Briefcase size={14} />
            <span>Manage Workspaces</span>
          </Link>
        </div>
      </div>
    );

    if (isCollapsed) {
      return createPortal(content, document.body);
    }

    return content;
  };

  return (
    <>
      {mobileOpen && (
        <div
          className={styles.mobileBackdrop}
          onClick={() => dispatch(setMobileSidebarOpen(false))}
          aria-hidden="true"
        />
      )}

      <aside
        className={clsx(
          styles.sidebar,
          collapsed && styles.collapsed,
          mobileOpen && styles.mobileOpen
        )}
      >
        {/* Brand Header */}
        <div className={clsx(styles.brandHeader, collapsed && styles.brandHeaderCollapsed)}>
          <Link
            to="/app/dashboard"
            className={styles.brandLink}
            onClick={handleNavClick}
            title="CrewWeave Dashboard"
          >
            <Symbol size={collapsed ? 34 : 28} />
            {!collapsed && (
              <span className={styles.brandName}>
                Crew<span>Weave</span>
              </span>
            )}
          </Link>

          <button
            type="button"
            className={styles.mobileCloseBtn}
            onClick={() => dispatch(setMobileSidebarOpen(false))}
            aria-label="Collapse sidebar"
            title="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Workspace Quick Switcher */}
        {currentWorkspace && (
          collapsed ? (
            <div className={styles.collapsedWsWrapper} ref={wsDropdownRef}>
              <button
                ref={collapsedBtnRef}
                type="button"
                className={clsx(styles.collapsedWsBtn, wsDropdownOpen && styles.collapsedWsBtnActive)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!wsDropdownOpen) {
                    updateCollapsedCoords();
                  }
                  setWsDropdownOpen((prev) => !prev);
                }}
                title={`${currentWorkspace?.name || 'Workspace'} — Switch workspace`}
                aria-expanded={wsDropdownOpen}
                aria-haspopup="true"
              >
                {currentWorkspace?.logo ? (
                  <img
                    src={currentWorkspace.logo}
                    alt={currentWorkspace?.name || 'Workspace'}
                    style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }}
                  />
                ) : (
                  currentWorkspace?.name?.charAt(0).toUpperCase() || 'W'
                )}
              </button>
              {renderWorkspaceDropdown(true)}
            </div>
          ) : (
            <div className={styles.workspaceSelector} ref={wsDropdownRef}>
              <div
                className={clsx(styles.workspaceCard, wsDropdownOpen && styles.workspaceCardActive)}
                onClick={() => setWsDropdownOpen((prev) => !prev)}
                title="Switch workspace"
                role="button"
                tabIndex={0}
                aria-expanded={wsDropdownOpen}
                aria-haspopup="true"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setWsDropdownOpen((prev) => !prev);
                  }
                }}
              >
                <div className={styles.wsInfo}>
                  <div className={styles.wsAvatar}>
                    {currentWorkspace?.logo ? (
                      <img
                        src={currentWorkspace.logo}
                        alt={currentWorkspace?.name || 'Workspace'}
                        style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }}
                      />
                    ) : (
                      currentWorkspace?.name?.charAt(0).toUpperCase() || 'W'
                    )}
                  </div>
                  <div className={styles.wsDetails}>
                    <span className={styles.wsName}>{currentWorkspace?.name || 'Workspace'}</span>
                    <span className={styles.wsRoleBadge}>{currentWorkspace.role || 'Member'}</span>
                  </div>
                </div>
                <ChevronsUpDown
                  size={14}
                  className={clsx(styles.wsChevron, wsDropdownOpen && styles.wsChevronRotated)}
                />
              </div>
              {renderWorkspaceDropdown(false)}
            </div>
          )
        )}

        {/* Nav Items */}
        <nav className={styles.navSection}>
          {!collapsed && <div className={styles.sectionTitle}>Workspace Menu</div>}
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={clsx(styles.navItem, isActive && styles.active, collapsed && styles.navItemCollapsed)}
                onClick={handleNavClick}
                title={collapsed ? item.label : undefined}
              >
                <div className={styles.navIcon}>
                  <Icon size={19} />
                  {collapsed && item.badge > 0 && (
                    <span className={styles.collapsedBadgeDot} />
                  )}
                </div>
                {!collapsed && <span className={styles.navLabel}>{item.label}</span>}
                {!collapsed && item.badge > 0 && (
                  <span className={styles.badgePill}>{item.badge}</span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </aside>
    </>
  );
};

export default Sidebar;
