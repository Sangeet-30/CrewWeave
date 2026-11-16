import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { closeModal, addToast } from '../../../features/ui/uiSlice';
import {
  useCreateTaskMutation,
  useGetProjectsQuery,
  useGetMembersQuery,
} from '../../../services/api';
import useWorkspaceRole, { ROLE_RANKS } from '../../../hooks/useWorkspaceRole';
import Modal from '../../ui/Modal/Modal';
import Input from '../../ui/Input/Input';
import Button from '../../ui/Button/Button';

export const CreateTaskModal = () => {
  const dispatch = useDispatch();
  const activeModal = useSelector((state) => state.ui.activeModal);
  const modalData = useSelector((state) => state.ui.modalData);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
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
  const [status, setStatus] = useState('todo');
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
      if (modalData?.status) {
        setStatus(modalData.status);
      }
      setTitle('');
      setDescription('');
      setAssignee('');
      setDueDate('');
      setError('');
    }
  }, [isOpen, modalData, projectsData]);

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

    if (assignee) {
      const selectedMember = (membersData?.data || []).find((m) => m.user?._id === assignee);
      if (selectedMember) {
        const memberRank = ROLE_RANKS[selectedMember.role] || 2;
        if (memberRank > rank) {
          setError(`Cannot assign task to someone with a higher post (${selectedMember.role})`);
          return;
        }
      }
    }

    try {
      await createTaskMutation({
        projectId,
        title: title.trim(),
        description,
        status,
        priority,
        assignee: assignee || null,
        dueDate: dueDate || null,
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
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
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
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="in_review">In Review</option>
              <option value="completed">Completed</option>
            </select>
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
              Assignee
            </label>
            <select
              value={assignee}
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
              <option value="">Unassigned</option>
              {(membersData?.data || []).map((m) => {
                const memberRank = ROLE_RANKS[m.role] || 2;
                const isHigherPost = memberRank > rank;
                return (
                  <option
                    key={m.user?._id}
                    value={m.user?._id}
                    disabled={isHigherPost}
                  >
                    {m.user?.name} ({m.role}){isHigherPost ? ' — Higher post (Cannot assign)' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <Input
            label="Due Date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
};

export default CreateTaskModal;
