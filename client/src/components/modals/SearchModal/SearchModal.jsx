import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Search, FolderKanban, CheckSquare, Users, X } from 'lucide-react';
import { setSearchModalOpen, openTaskDrawer } from '../../../features/ui/uiSlice';
import { useGetProjectsQuery, useGetMyTasksQuery, useGetMembersQuery } from '../../../services/api';
import Badge from '../../ui/Badge/Badge';
import { isTaskOverdue } from '../../../utils';
import styles from './SearchModal.module.css';

export const SearchModal = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const isOpen = useSelector((state) => state.ui.searchModalOpen);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const [query, setQuery] = useState('');

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        dispatch(setSearchModalOpen(!isOpen));
      } else if (e.key === 'Escape' && isOpen) {
        dispatch(setSearchModalOpen(false));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dispatch]);

  const { data: projectsData } = useGetProjectsQuery(
    { workspaceId: currentWorkspaceId },
    { skip: !isOpen || !currentWorkspaceId }
  );

  const { data: tasksData } = useGetMyTasksQuery(
    { workspaceId: currentWorkspaceId },
    { skip: !isOpen || !currentWorkspaceId }
  );

  const { data: membersData } = useGetMembersQuery(
    currentWorkspaceId,
    { skip: !isOpen || !currentWorkspaceId }
  );

  if (!isOpen) return null;

  const filterItem = (text) => text?.toLowerCase().includes(query.toLowerCase());

  const matchedProjects = (projectsData?.data || []).filter((p) => filterItem(p.name) || filterItem(p.description)).slice(0, 4);
  const matchedTasks = (tasksData?.data || []).filter((t) => filterItem(t.title)).slice(0, 5);
  const matchedMembers = (membersData?.data || []).filter((m) => filterItem(m.user?.name) || filterItem(m.user?.email)).slice(0, 4);

  const handleSelectProject = (projectId) => {
    dispatch(setSearchModalOpen(false));
    navigate(`/app/projects/${projectId}`);
  };

  const handleSelectTask = (taskId) => {
    dispatch(setSearchModalOpen(false));
    dispatch(openTaskDrawer(taskId));
  };

  const handleSelectMember = () => {
    dispatch(setSearchModalOpen(false));
    navigate('/app/members');
  };

  return (
    <div className={styles.overlay} onClick={() => dispatch(setSearchModalOpen(false))}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.searchHeader}>
          <Search size={18} style={{ color: 'var(--cw-text-secondary)' }} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Type to search projects, tasks, or team members..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <button
            type="button"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-text-tertiary)' }}
            onClick={() => dispatch(setSearchModalOpen(false))}
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.results}>
          {matchedProjects.length > 0 && (
            <div>
              <div className={styles.categoryTitle}>Projects</div>
              {matchedProjects.map((project) => (
                <div
                  key={project._id}
                  className={styles.resultItem}
                  onClick={() => handleSelectProject(project._id)}
                >
                  <FolderKanban size={16} style={{ color: 'var(--cw-primary-purple)' }} />
                  <span style={{ fontWeight: '600', flex: 1 }}>{project.name}</span>
                  <Badge variant={project.status}>{project.status}</Badge>
                </div>
              ))}
            </div>
          )}

          {matchedTasks.length > 0 && (
            <div>
              <div className={styles.categoryTitle}>Tasks</div>
              {matchedTasks.map((task) => (
                <div
                  key={task._id}
                  className={styles.resultItem}
                  onClick={() => handleSelectTask(task._id)}
                >
                  <CheckSquare size={16} style={{ color: 'var(--cw-info)' }} />
                  <span style={{ fontWeight: '500', flex: 1 }}>{task.title}</span>
                  {isTaskOverdue(task) && (
                    <Badge variant="overdue" withDot>Overdue</Badge>
                  )}
                  <Badge variant={task.status}>{task.status}</Badge>
                </div>
              ))}
            </div>
          )}

          {matchedMembers.length > 0 && (
            <div>
              <div className={styles.categoryTitle}>Team Members</div>
              {matchedMembers.map((member) => (
                <div
                  key={member._id}
                  className={styles.resultItem}
                  onClick={handleSelectMember}
                >
                  <Users size={16} style={{ color: 'var(--cw-success)' }} />
                  <span style={{ fontWeight: '500', flex: 1 }}>{member.user?.name || 'Member'}</span>
                  <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>{member.role}</span>
                </div>
              ))}
            </div>
          )}

          {query && matchedProjects.length === 0 && matchedTasks.length === 0 && matchedMembers.length === 0 && (
            <div style={{ padding: '28px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
              <img src="/assets/illustrations/empty-search.svg" alt="" width={130} height={95} style={{ opacity: 0.85 }} />
              <div style={{ color: 'var(--cw-text-secondary)', fontSize: '14px', fontWeight: '500' }}>
                No matches found for "{query}".
              </div>
            </div>
          )}
        </div>

        <div className={styles.footer}>
          <span>Navigate with arrows, press ESC to close</span>
          <span style={{ fontWeight: '600' }}>CrewWeave Command</span>
        </div>
      </div>
    </div>
  );
};

export default SearchModal;
