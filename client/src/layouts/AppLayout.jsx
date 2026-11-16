import React, { useEffect } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useGetMeQuery } from '../services/api';
import { setCredentials, setWorkspaces, logoutUser } from '../features/auth/authSlice';
import { initSocketClient, joinWorkspaceRoom, leaveWorkspaceRoom, disconnectSocket } from '../services/socket';
import Sidebar from '../components/navigation/Sidebar/Sidebar';
import Topbar from '../components/navigation/Topbar/Topbar';
import Footer from '../components/navigation/Footer/Footer';
import GlobalModals from '../components/modals/GlobalModals';
import Skeleton from '../components/ui/Skeleton/Skeleton';
import styles from './AppLayout.module.css';

export const AppLayout = () => {
  const dispatch = useDispatch();
  const location = useLocation();

  const token = useSelector((state) => state.auth.accessToken);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);

  const { data: meData, error: meError, isLoading: meLoading } = useGetMeQuery(undefined, {
    skip: !token,
  });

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

  // Connect Socket.IO
  useEffect(() => {
    if (token) {
      const socket = initSocketClient(token, dispatch);
      if (currentWorkspaceId) {
        joinWorkspaceRoom(currentWorkspaceId);
      }
      return () => {
        if (currentWorkspaceId) {
          leaveWorkspaceRoom(currentWorkspaceId);
        }
        disconnectSocket();
      };
    }
  }, [token, currentWorkspaceId, dispatch]);

  if (!token && !isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (meLoading && !meData) {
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
