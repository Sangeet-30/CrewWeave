import React, { useState, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Upload, Trash2, Image as ImageIcon } from 'lucide-react';
import { closeModal, addToast } from '../../../features/ui/uiSlice';
import { useCreateProjectMutation, useGetMembersQuery, useUploadFileMutation } from '../../../services/api';
import useWorkspaceRole from '../../../hooks/useWorkspaceRole';
import { processImageFile } from '../../../utils/imageUtils';
import { getTodayDateString } from '../../../utils';
import Modal from '../../ui/Modal/Modal';
import Input from '../../ui/Input/Input';
import Button from '../../ui/Button/Button';

export const CreateProjectModal = () => {
  const dispatch = useDispatch();
  const activeModal = useSelector((state) => state.ui.activeModal);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const { canCreateProject, isOwnerOrAdmin } = useWorkspaceRole();

  const isOpen = activeModal === 'createProject' && canCreateProject;

  const [createProjectMutation, { isLoading }] = useCreateProjectMutation();
  const [uploadFileMutation, { isLoading: isUploadingCover }] = useUploadFileMutation();
  const { data: membersData } = useGetMembersQuery(currentWorkspaceId, {
    skip: !isOpen || !currentWorkspaceId,
  });

  const managerCandidates = (membersData?.data || []).filter(
    (m) => m.role === 'Manager'
  );

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [manager, setManager] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [status, setStatus] = useState('in_progress');
  const [priority, setPriority] = useState('medium');
  const [coverImage, setCoverImage] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const coverFileInputRef = useRef(null);

  const handleCoverFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'cover');
      if (currentWorkspaceId) {
        formData.append('workspaceId', currentWorkspaceId);
      }
      const uploadRes = await uploadFileMutation(formData).unwrap();
      if (uploadRes?.data?.url) {
        setCoverImage(uploadRes.data.url);
        dispatch(addToast({ type: 'success', message: 'Cover image uploaded to Cloudinary!' }));
      }
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || err.message || 'Failed to upload cover image' }));
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveCover = () => {
    setCoverImage('');
    if (coverFileInputRef.current) {
      coverFileInputRef.current.value = '';
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Project name is required');
      return;
    }
    if (dueDate && dueDate < getTodayDateString()) {
      setError('Target due date cannot be in the past. Please select today or a future date.');
      return;
    }

    try {
      await createProjectMutation({
        workspaceId: currentWorkspaceId,
        name: name.trim(),
        description: description.trim(),
        manager: manager || undefined,
        members: selectedMembers,
        status,
        priority,
        coverImage: coverImage.trim() || undefined,
        dueDate: dueDate || undefined,
      }).unwrap();

      dispatch(addToast({ type: 'success', message: 'Project created successfully!' }));
      setName('');
      setDescription('');
      setManager('');
      setSelectedMembers([]);
      setCoverImage('');
      setDueDate('');
      dispatch(closeModal());
    } catch (err) {
      setError(err.data?.message || 'Failed to create project');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => dispatch(closeModal())}
      title="Create New Project"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => dispatch(closeModal())}>
            Cancel
          </Button>
          <Button variant="primary" loading={isLoading} onClick={handleSubmit}>
            Create Project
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

        <Input
          label="Project Name"
          required
          placeholder="e.g. Mobile Experience & PWA"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />

        <div>
          <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
            Description
          </label>
          <textarea
            placeholder="What is the objective or scope of this project?"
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

        {isOwnerOrAdmin && (
          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
              Assign to Department Manager (Optional)
            </label>
            <select
              value={manager}
              onChange={(e) => setManager(e.target.value)}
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
              <option value="">No designated manager (Owner managed)</option>
              {managerCandidates.map((m) => (
                <option key={m.user?._id || m._id} value={m.user?._id || m.user}>
                  {m.user?.name || m.user?.email} (Manager)
                </option>
              ))}
            </select>
            <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: '4px', display: 'block' }}>
              Designates a Department Manager to lead and oversee this project.
            </span>
          </div>
        )}

        {/* Assign Team Members (optional) */}
        <div>
          <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
            Assign Team Members (optional)
          </label>
          <select
            value=""
            onChange={(e) => {
              const val = e.target.value;
              if (val && !selectedMembers.includes(val)) {
                setSelectedMembers([...selectedMembers, val]);
              }
            }}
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
            <option value="">Select team members to add...</option>
            {(membersData?.data || [])
              .filter((m) => {
                const uid = String(m.user?._id || m.user);
                const isDeletedOrInactive = m.user?.isDeleted || m.user?.isActive === false;
                return (
                  m.role !== 'Owner' &&
                  !isDeletedOrInactive &&
                  uid !== String(manager) &&
                  !selectedMembers.includes(uid)
                );
              })
              .map((m) => (
                <option key={m.user?._id || m._id} value={m.user?._id || m.user}>
                  {m.user?.name || m.user?.email} ({m.role})
                </option>
              ))}
          </select>

          {selectedMembers.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
              {selectedMembers.map((memberId) => {
                const memberObj = (membersData?.data || []).find(
                  (m) => String(m.user?._id || m.user) === memberId
                );
                return (
                  <span
                    key={memberId}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '3px 8px',
                      borderRadius: 'var(--cw-radius-md)',
                      backgroundColor: 'var(--cw-bg-surface-secondary)',
                      border: '1px solid var(--cw-border)',
                      fontSize: '12px',
                    }}
                  >
                    {memberObj?.user?.name || memberObj?.user?.email || 'Member'}
                    <button
                      type="button"
                      onClick={() => setSelectedMembers(selectedMembers.filter((id) => id !== memberId))}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--cw-text-tertiary)',
                        padding: '0 2px',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
          <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: '4px', display: 'block' }}>
            Selected members will be automatically notified and granted access to this project.
          </span>
        </div>

        <div className="cw-form-grid-2">
          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
              Initial Status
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
              <option value="in_progress">In Progress (Active)</option>
              <option value="planning">Planning (Scoping & Roadmap)</option>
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

        <div>
          <Input
            label="Target Due Date"
            type="date"
            min={getTodayDateString()}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>

        <div>
          <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
            Project Cover Image (optional)
          </label>
          <div
            style={{
              padding: '16px',
              borderRadius: 'var(--cw-radius-lg)',
              backgroundColor: 'var(--cw-bg-surface-secondary)',
              border: '1px solid var(--cw-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {coverImage ? (
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '140px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundImage: `url(${coverImage})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  border: '1px solid var(--cw-border)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: '8px',
                    right: '8px',
                    display: 'flex',
                    gap: '6px',
                    background: 'rgba(0, 0, 0, 0.65)',
                    padding: '4px 8px',
                    borderRadius: 'var(--cw-radius-sm)',
                    backdropFilter: 'blur(4px)',
                  }}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => coverFileInputRef.current?.click()}
                    style={{ color: '#ffffff', padding: '2px 8px', height: '26px', fontSize: '12px' }}
                  >
                    Change
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRemoveCover}
                    style={{ color: '#ff6b6b', padding: '2px 8px', height: '26px', fontSize: '12px' }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  flexWrap: 'wrap',
                }}
              >
                <div
                  style={{
                    width: '64px',
                    height: '48px',
                    borderRadius: 'var(--cw-radius-md)',
                    backgroundColor: 'var(--cw-bg-surface)',
                    border: '1px dashed var(--cw-border-strong)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--cw-text-tertiary)',
                  }}
                >
                  <ImageIcon size={22} />
                </div>
                <div style={{ flex: 1, minWidth: '180px' }}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => coverFileInputRef.current?.click()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Upload size={14} />
                    Choose Cover Photo
                  </Button>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: '4px' }}>
                    JPG, PNG, WebP or GIF. Leave empty to use the default geometric cover design.
                  </div>
                </div>
              </div>
            )}
            <input
              type="file"
              ref={coverFileInputRef}
              onChange={handleCoverFileChange}
              accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
              style={{ display: 'none' }}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default CreateProjectModal;
