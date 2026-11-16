import React, { useState, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Upload, Trash2 } from 'lucide-react';
import { closeModal, addToast } from '../../../features/ui/uiSlice';
import { setCurrentWorkspace } from '../../../features/auth/authSlice';
import { useCreateWorkspaceMutation } from '../../../services/api';
import { processImageFile } from '../../../utils/imageUtils';
import Modal from '../../ui/Modal/Modal';
import Input from '../../ui/Input/Input';
import Button from '../../ui/Button/Button';

export const CreateWorkspaceModal = () => {
  const dispatch = useDispatch();
  const activeModal = useSelector((state) => state.ui.activeModal);
  const isOpen = activeModal === 'createWorkspace';

  const [createWorkspaceMutation, { isLoading }] = useCreateWorkspaceMutation();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logo, setLogo] = useState('');
  const [error, setError] = useState('');
  const logoFileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleLogoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processImageFile(file, { maxWidth: 300, maxHeight: 300, quality: 0.88 });
      setLogo(dataUrl);
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.message || 'Failed to process logo' }));
    }
    e.target.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Workspace name is required');
      return;
    }

    try {
      const res = await createWorkspaceMutation({
        name: name.trim(),
        description: description.trim(),
        logo: logo || undefined,
      }).unwrap();

      dispatch(setCurrentWorkspace(res.data._id));
      dispatch(addToast({ type: 'success', message: 'Workspace created!' }));
      dispatch(closeModal());
    } catch (err) {
      setError(err.data?.message || 'Failed to create workspace');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => dispatch(closeModal())}
      title="Create New Workspace"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => dispatch(closeModal())}>
            Cancel
          </Button>
          <Button variant="primary" loading={isLoading} onClick={handleSubmit}>
            Create Workspace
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
          <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
            Workspace Logo (optional)
          </label>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '12px 14px',
              borderRadius: 'var(--cw-radius-md)',
              backgroundColor: 'var(--cw-bg-surface-secondary)',
              border: '1px solid var(--cw-border)',
            }}
          >
            {logo ? (
              <img
                src={logo}
                alt="Logo"
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: 'var(--cw-radius-md)',
                  objectFit: 'cover',
                  border: '2px solid var(--cw-primary-purple)',
                }}
              />
            ) : (
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'var(--cw-primary-purple)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '18px',
                  fontWeight: '800',
                }}
              >
                {name?.charAt(0).toUpperCase() || 'W'}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <input
                type="file"
                ref={logoFileInputRef}
                onChange={handleLogoFileChange}
                accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                style={{ display: 'none' }}
              />
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => logoFileInputRef.current?.click()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Upload size={13} />
                  Choose Logo
                </Button>
                {logo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setLogo('')}
                    style={{ color: 'var(--cw-danger)' }}
                  >
                    <Trash2 size={13} />
                  </Button>
                )}
              </div>
              <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)' }}>
                PNG, JPG, or WebP. Max 5MB.
              </span>
            </div>
          </div>
        </div>

        <Input
          label="Workspace Name"
          required
          placeholder="e.g. Acme Engineering"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />

        <div>
          <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
            Description
          </label>
          <textarea
            placeholder="Brief overview of this team or organization..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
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
      </form>
    </Modal>
  );
};

export default CreateWorkspaceModal;
