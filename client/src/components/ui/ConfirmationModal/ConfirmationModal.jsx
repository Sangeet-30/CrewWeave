import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import Modal from '../Modal/Modal';
import Button from '../Button/Button';

export const ConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Deletion',
  description = 'Are you sure you want to proceed? This action cannot be undone.',
  itemName = '',
  confirmText = 'Delete',
  cancelText = 'Cancel',
  variant = 'danger', // 'danger' | 'warning'
  isLoading = false,
  icon = null,
  children = null,
}) => {
  if (!isOpen) return null;

  const isDanger = variant === 'danger';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', width: '100%' }}>
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={isLoading}
            onClick={onClose}
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={isDanger ? 'danger' : 'primary'}
            size="md"
            loading={isLoading}
            onClick={onConfirm}
            icon={isDanger ? <Trash2 size={16} /> : undefined}
          >
            {confirmText}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: 'var(--cw-radius-lg)',
              backgroundColor: isDanger ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.12)',
              color: isDanger ? 'var(--cw-danger)' : 'var(--cw-warning)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon || <AlertTriangle size={22} />}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p style={{ margin: 0, fontSize: '14px', color: 'var(--cw-text-secondary)', lineHeight: 1.5 }}>
              {description}
            </p>

            {itemName && (
              <div
                style={{
                  marginTop: '4px',
                  padding: '8px 12px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  border: '1px solid var(--cw-border)',
                  fontSize: '13px',
                  fontWeight: '600',
                  color: 'var(--cw-text-primary)',
                  wordBreak: 'break-word',
                }}
              >
                {itemName}
              </div>
            )}
          </div>
        </div>

        {children}
      </div>
    </Modal>
  );
};

export default ConfirmationModal;
