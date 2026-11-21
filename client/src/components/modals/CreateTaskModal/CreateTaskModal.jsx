import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { closeModal, addToast } from '../../../features/ui/uiSlice';
import {
  useCreateTaskMutation,
  useGetProjectsQuery,
  useGetMembersQuery,
} from '../../../services/api';
import useWorkspaceRole, { ROLE_RANKS } from '../../../hooks/useWorkspaceRole';
import { getTodayDateString } from '../../../utils';
import Modal from '../../ui/Modal/Modal';
import Input from '../../ui/Input/Input';
import Button from '../../ui/Button/Button';

export const CreateTaskModal = () => {
  const dispatch = useDispatch();
  const activeModal = useSelector((state) => state.ui.activeModal);
  const modalData = useSelector((state) => state.ui.modalData);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const user = useSelector((state) => state.auth.user);
  const { canCreateTask, rank } = useWorkspaceRole();

  const isOpen = activeModal === 'createTask' && canCreateTask;

  const { data: projectsData } = useGetProjectsQuery(
    { workspaceId: currentWorkspaceId },
    { skip: !isOpen || !currentWorkspaceId }
  );

  const { data: membersData } = useGetMembersQuery(
    currentWorkspaceId,
    { skip: !isOpen || !currentWorkspaceId }
  );

  const [createTaskMutation, { isLoading }] = useCreateTaskMutation();

  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [assignee, setAssignee] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (modalData?.projectId) {
        setProjectId(modalData.projectId);
      } else if (projectsData?.data?.length > 0) {
        setProjectId(projectsData.data[0]._id);
      }
      setTitle('');
      setDescription('');
      setAssignee(user?._id || '');
      setDueDate('');
      setError('');
    }
  }, [isOpen, modalData, projectsData, user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!projectId) {
      setError('Please select a project');
      return;
    }
    if (!title.trim()) {
      setError('Task title is required');
      return;
    }
    if (!dueDate) {
      setError('Due date is required for new tasks');
      return;
    }
    if (dueDate < getTodayDateString()) {
      setError('Due date cannot be in the past. Please select today or a future date.');
      return;
    }
    if (!assignee) {
      setError('Please select an assignee. Tasks cannot be created unassigned.');
      return;
    }

    const isSelf = String(assignee) === String(user?._id || user?.id);
    const selectedMember = (membersData?.data || []).find((m) => String(m.user?._id) === String(assignee));
    if (selectedMember) {
      if (selectedMember.user?.isDeleted || selectedMember.user?.isActive === false) {
        setError('Cannot assign tasks to a deactivated or deleted user account.');
        return;
      }
      const memberRank = ROLE_RANKS[selectedMember.role] || 2;
      if (!isSelf && memberRank >= rank) {
        setError(`Cannot assign task to someone with the same or higher post (${selectedMember.role}). You can only assign to members with a lower post.`);
        return;
      }
    }

    try {
      await createTaskMutation({
        projectId,
        title: title.trim(),
        description,
        status: 'todo',
        priority,
        assignee: assignee || null,
        dueDate,
      }).unwrap();

      dispatch(addToast({ type: 'success', message: 'Task created successfully!' }));
      dispatch(closeModal());
    } catch (err) {
      setError(err.data?.message || 'Failed to create task');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => dispatch(closeModal())}
      title="Create New Task"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => dispatch(closeModal())}>
            Cancel
          </Button>
          <Button variant="primary" loading={isLoading} onClick={handleSubmit}>
            Create Task
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {error && (
          <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--cw-danger)', fontSize: '13px' }}>
            {error}
          </div>
        )}

        <div>
          <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
            Project <span style={{ color: 'var(--cw-danger)' }}>*</span>
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            style={{
              width: '100%',
              height: '40px',
              padding: '0 12px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border)',
              backgroundColor: 'var(--cw-input-bg)',
              color: 'var(--cw-text-primary)',
              fontSize: '14px',
              outline: 'none',
            }}
          >
            {(projectsData?.data || []).map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Task Title"
          required
          placeholder="e.g. Implement drag-and-drop column reordering"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />

        <div>
          <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
            Description
          </label>
          <textarea
            placeholder="Add relevant notes, requirements, or links..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border)',
              backgroundColor: 'var(--cw-input-bg)',
              color: 'var(--cw-text-primary)',
              fontSize: '14px',
              outline: 'none',
              resize: 'vertical',
            }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
              Initial Status
            </label>
            <div
              style={{
                width: '100%',
                height: '40px',
                padding: '0 12px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-bg-surface-secondary)',
                color: 'var(--cw-text-secondary)',
                fontSize: '13px',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--cw-primary-purple)' }} />
              <span>To Do</span>
              <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)', marginLeft: 'auto' }}>Default</span>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              style={{
                width: '100%',
                height: '40px',
                padding: '0 12px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-input-bg)',
                color: 'var(--cw-text-primary)',
                fontSize: '14px',
                outline: 'none',
              }}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
              Assignee *
            </label>
            <select
              value={assignee}
              required
              onChange={(e) => setAssignee(e.target.value)}
              style={{
                width: '100%',
                height: '40px',
                padding: '0 12px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border)',
                backgroundColor: 'var(--cw-input-bg)',
                color: 'var(--cw-text-primary)',
                fontSize: '14px',
                outline: 'none',
              }}
            >
              <option value="" disabled>-- Select Assignee * --</option>
              {(membersData?.data || []).map((m) => {
                const isUserDeleted = m.user?.isDeleted || m.user?.isActive === false;
                const memberRank = ROLE_RANKS[m.role] || 2;
                const isSelf = String(m.user?._id || '') === String(user?._id || user?.id || '');
                const isSameOrHigherPost = !isSelf && memberRank >= rank;

                if (isUserDeleted) {
                  return (
                    <option
                      key={m.user?._id || m._id}
                      value={m.user?._id}
                      disabled
                      style={{ color: 'var(--cw-text-tertiary)', textDecoration: 'line-through' }}
                    >
                      ❌ {m.user?.name || 'Deleted User'} (Deleted Account)
                    </option>
                  );
                }

                return (
                  <option
                    key={m.user?._id || m._id}
                    value={m.user?._id}
                    disabled={isSameOrHigherPost}
                  >
                    {m.user?.name || 'Teammate'} ({m.role || 'Member'}){isSameOrHigherPost ? ' — Same or Higher Post (Cannot assign)' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <Input
            label="Due Date"
            type="date"
            required
            min={getTodayDateString()}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
};

export default CreateTaskModal;
