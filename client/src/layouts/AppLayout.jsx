import React, { useEffect, useRef, useState } from 'react';
import { Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useGetMeQuery } from '../services/api';
import { setCredentials, setWorkspaces, logoutUser } from '../features/auth/authSlice';
import { resetUiOverlays } from '../features/ui/uiSlice';
import { initSocketClient, joinWorkspaceRoom, leaveWorkspaceRoom, disconnectSocket } from '../services/socket';
import Sidebar from '../components/navigation/Sidebar/Sidebar';
import Topbar from '../components/navigation/Topbar/Topbar';
import Footer from '../components/navigation/Footer/Footer';
import GlobalModals from '../components/modals/GlobalModals';
import Skeleton from '../components/ui/Skeleton/Skeleton';
import styles from './AppLayout.module.css';

const WORKSPACE_SCOPED_DETAIL_RE = /^\/app\/(?:projects|workspaces)\/[^/]+/;

export const AppLayout = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();

  const user = useSelector((state) => state.auth.user);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);
  const hasLoggedOut = useSelector((state) => state.auth.hasLoggedOut);

  const { data: meData, error: meError, isLoading: meLoading, isFetching: meFetching } = useGetMeQuery(
    undefined,
    { refetchOnMountOrArgChange: true, skip: hasLoggedOut }
  );

  const meUser = meData?.data?.user;
  const meWorkspaces = meData?.data?.workspaces || [];
  const activeUserId = user?._id || user?.id;
  const meUserId = meUser?._id || meUser?.id;
  const isUserSynced = Boolean(meUserId && activeUserId && String(meUserId) === String(activeUserId));
  const isWorkspaceSynced =
    meWorkspaces.length === 0 ||
    (Boolean(currentWorkspaceId) && meWorkspaces.some((w) => String(w._id) === String(currentWorkspaceId)));

  const [isStabilizing, setIsStabilizing] = useState(true);
  const prevWorkspaceIdRef = useRef(currentWorkspaceId);
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  useEffect(() => {
    if (meData?.data) {
      dispatch(setCredentials({ user: meData.data.user }));
      if (meData.data.workspaces) {
        dispatch(setWorkspaces(meData.data.workspaces));
      }
    }
  }, [meData, dispatch]);

  useEffect(() => {
    if (meError) {
      dispatch(logoutUser());
    }
  }, [meError, dispatch]);

  // Pause interactive workspace views briefly when user or workspace changes until state & rooms settle
  useEffect(() => {
    if (!activeUserId) return;

    const prevWsId = prevWorkspaceIdRef.current;
    if (prevWsId && currentWorkspaceId && String(prevWsId) !== String(currentWorkspaceId)) {
      dispatch(resetUiOverlays());
      if (WORKSPACE_SCOPED_DETAIL_RE.test(pathnameRef.current)) {
        navigate('/app/dashboard', { replace: true });
      }
    }
    prevWorkspaceIdRef.current = currentWorkspaceId;

    setIsStabilizing(true);
    const timer = setTimeout(() => {
      setIsStabilizing(false);
    }, 200);

    return () => clearTimeout(timer);
  }, [activeUserId, currentWorkspaceId, dispatch, navigate]);

  // Connect Socket.IO once per authenticated session (without tearing down on workspace switches)
  useEffect(() => {
    if (!hasLoggedOut && (isAuthenticated || meUserId)) {
      initSocketClient(dispatch);
      return () => {
        disconnectSocket();
      };
    }
    if (hasLoggedOut) {
      disconnectSocket(true);
    }
  }, [hasLoggedOut, isAuthenticated, meUserId, dispatch]);

  // Join / leave workspace socket room cleanly when active workspace changes
  useEffect(() => {
    if (!hasLoggedOut && (isAuthenticated || meUserId) && currentWorkspaceId) {
      joinWorkspaceRoom(currentWorkspaceId);
      return () => {
        leaveWorkspaceRoom(currentWorkspaceId);
      };
    }
  }, [hasLoggedOut, isAuthenticated, meUserId, currentWorkspaceId]);

  if (meLoading && !user) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <Skeleton height="60px" width="200px" />
      </div>
    );
  }

  if (hasLoggedOut || meError || (!isAuthenticated && !user && !meData?.data?.user)) {
    return <Navigate to="/login" replace />;
  }

  if ((meLoading && !meData) || (meFetching && !isUserSynced) || !isUserSynced || !isWorkspaceSynced || isStabilizing) {
    return (
      <div style={{ display: 'flex', height: '100vh', padding: '24px', gap: '24px' }}>
        <Skeleton width="260px" height="100%" />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Skeleton height="64px" />
          <Skeleton height="200px" />
          <Skeleton height="300px" />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.appContainer}>
      <Sidebar />
      <div className={styles.mainWrapper}>
        <Topbar />
        <main className={styles.content}>
          <Outlet />
        </main>
        <Footer compact />
      </div>
      <GlobalModals />
    </div>
  );
};

export default AppLayout;
