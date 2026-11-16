import React from 'react';
import CreateTaskModal from './CreateTaskModal/CreateTaskModal';
import CreateProjectModal from './CreateProjectModal/CreateProjectModal';
import CreateWorkspaceModal from './CreateWorkspaceModal/CreateWorkspaceModal';
import InviteMemberModal from './InviteMemberModal/InviteMemberModal';
import SearchModal from './SearchModal/SearchModal';
import TaskDetailDrawer from '../tasks/TaskDetailDrawer/TaskDetailDrawer';
import ToastContainer from '../ui/Toast/ToastContainer';

export const GlobalModals = () => {
  return (
    <>
      <CreateTaskModal />
      <CreateProjectModal />
      <CreateWorkspaceModal />
      <InviteMemberModal />
      <SearchModal />
      <TaskDetailDrawer />
      <ToastContainer />
    </>
  );
};

export default GlobalModals;
