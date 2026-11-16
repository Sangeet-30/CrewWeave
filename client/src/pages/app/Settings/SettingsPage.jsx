import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  User,
  Lock,
  Palette,
  Bell,
  Briefcase,
  AlertTriangle,
  Sun,
  Moon,
  Laptop,
  Camera,
  Upload,
  Trash2,
  ShieldAlert,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  useUpdateProfileMutation,
  useUpdatePasswordMutation,
  useGetWorkspaceQuery,
  useUpdateWorkspaceMutation,
  useDeleteAccountMutation,
} from '../../../services/api';
import { setTheme } from '../../../features/theme/themeSlice';
import { updateUser, logoutUser } from '../../../features/auth/authSlice';
import { addToast } from '../../../features/ui/uiSlice';
import Button from '../../../components/ui/Button/Button';
import Input from '../../../components/ui/Input/Input';
import ConfirmationModal from '../../../components/ui/ConfirmationModal/ConfirmationModal';

export const SettingsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const user = useSelector((state) => state.auth.user);
  const themeMode = useSelector((state) => state.theme.mode);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'account' | 'appearance' | 'notifications' | 'workspace'

  // Delete account state
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteAccountMutation, { isLoading: isDeletingAccount }] = useDeleteAccountMutation();

  // Show/hide password states for Change Password form
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Profile Form state
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const fileInputRef = useRef(null);

  // Account / Password Form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Notification preferences
  const [emailNotifs, setEmailNotifs] = useState(user?.notificationPreferences?.emailNotifications ?? true);
  const [inAppNotifs, setInAppNotifs] = useState(user?.notificationPreferences?.inAppNotifications ?? true);
  const [deadlineReminders, setDeadlineReminders] = useState(user?.notificationPreferences?.deadlineReminders ?? true);

  const [updateProfileMutation, { isLoading: isUpdatingProfile }] = useUpdateProfileMutation();
  const [updatePasswordMutation, { isLoading: isUpdatingPassword }] = useUpdatePasswordMutation();

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setBio(user.bio || '');
      setAvatar(user.avatar || '');
      setEmailNotifs(user?.notificationPreferences?.emailNotifications ?? true);
      setInAppNotifs(user?.notificationPreferences?.inAppNotifications ?? true);
      setDeadlineReminders(user?.notificationPreferences?.deadlineReminders ?? true);
    }
  }, [user]);

  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      dispatch(addToast({ type: 'error', message: 'Please select an image file (PNG, JPG, WebP, GIF)' }));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      dispatch(addToast({ type: 'error', message: 'Image size should be less than 5MB' }));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 400;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        setAvatar(dataUrl);
        dispatch(addToast({ type: 'info', message: 'Photo selected. Click "Save Profile Changes" to update.' }));
      };
      img.onerror = () => {
        setAvatar(event.target.result);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveAvatar = () => {
    setAvatar('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await updateProfileMutation({
        name: name.trim(),
        bio: bio.trim(),
        avatar: avatar.trim(),
      }).unwrap();
      dispatch(updateUser(res.data));
      dispatch(addToast({ type: 'success', message: 'Profile updated successfully!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to update profile' }));
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      dispatch(addToast({ type: 'error', message: 'New password must be at least 6 characters' }));
      return;
    }
    if (newPassword !== confirmPassword) {
      dispatch(addToast({ type: 'error', message: 'Passwords do not match' }));
      return;
    }

    try {
      await updatePasswordMutation({ currentPassword, newPassword }).unwrap();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      dispatch(addToast({ type: 'success', message: 'Password updated successfully!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to update password' }));
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteAccountMutation({ password: deletePassword }).unwrap();
      setShowDeleteConfirm(false);
      dispatch(logoutUser());
      dispatch(addToast({ type: 'info', message: 'Your account has been deleted.' }));
      navigate('/login');
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to delete account' }));
    }
  };

  const handleNotificationSave = async () => {
    try {
      const res = await updateProfileMutation({
        notificationPreferences: {
          emailNotifications: emailNotifs,
          inAppNotifications: inAppNotifs,
          deadlineReminders,
        },
      }).unwrap();
      dispatch(updateUser(res.data));
      dispatch(addToast({ type: 'success', message: 'Notification preferences saved!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: 'Failed to save preferences' }));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '860px', margin: '0 auto' }}>
      <div>
        <h1 style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.5px' }}>Account & Workspace Settings</h1>
        <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
          Manage your personal profile, credentials, appearance, and alerts.
        </p>
      </div>

      {/* Settings Navigation Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--cw-border)', gap: '16px', overflowX: 'auto' }}>
        {[
          { id: 'profile', label: 'Profile', icon: User },
          { id: 'account', label: 'Account & Security', icon: Lock },
          { id: 'appearance', label: 'Appearance', icon: Palette },
          { id: 'notifications', label: 'Notifications', icon: Bell },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 6px',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: isActive ? '700' : '500',
                color: isActive ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                borderBottom: `2px solid ${isActive ? 'var(--cw-text-brand)' : 'transparent'}`,
                whiteSpace: 'nowrap',
              }}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <form onSubmit={handleProfileSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <Input
            label="Full Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Input
            label="Email Address"
            disabled
            value={user?.email || ''}
            helperText="Account email cannot be modified directly."
          />

          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
              Avatar Photo
            </label>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '20px',
                padding: '16px',
                borderRadius: 'var(--cw-radius-lg)',
                backgroundColor: 'var(--cw-bg-surface-secondary)',
                border: '1px solid var(--cw-border)',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ position: 'relative', flexShrink: 0 }}>
                {avatar ? (
                  <img
                    src={avatar}
                    alt={name || user?.name || 'Avatar'}
                    style={{
                      width: '72px',
                      height: '72px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '2px solid var(--cw-primary-purple)',
                      boxShadow: 'var(--cw-shadow-sm)',
                      display: 'block',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '72px',
                      height: '72px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--cw-primary-purple)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '28px',
                      fontWeight: '700',
                      boxShadow: 'var(--cw-shadow-sm)',
                    }}
                  >
                    {name ? name.charAt(0).toUpperCase() : (user?.name?.charAt(0).toUpperCase() || 'U')}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, minWidth: '220px' }}>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleAvatarFileChange}
                  accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                  style={{ display: 'none' }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Upload size={14} />
                    Choose Image File
                  </Button>

                  {avatar && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveAvatar}
                      style={{ color: 'var(--cw-danger)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Trash2 size={14} />
                      Remove Photo
                    </Button>
                  )}
                </div>
                <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                  Upload a photo from your computer (PNG, JPG, WebP, or GIF, max 5MB).
                </span>
              </div>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
              Bio
            </label>
            <textarea
              placeholder="A few words about your role or specialization..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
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

          <div>
            <Button type="submit" variant="primary" size="md" loading={isUpdatingProfile}>
              Save Profile Changes
            </Button>
          </div>
        </form>
      )}

      {/* Tab 2: Account & Security */}
      {activeTab === 'account' && (
        <form onSubmit={handlePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Change Password</h3>
          <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Ensure your account is protected with a secure password at least 6 characters long.
          </p>

          <Input
            label="Current Password"
            type={showCurrentPassword ? 'text' : 'password'}
            required
            placeholder="Enter current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            endIcon={
              <button
                type="button"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '2px',
                  color: 'var(--cw-text-secondary)',
                }}
                title={showCurrentPassword ? 'Hide password' : 'Show password'}
              >
                {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <Input
            label="New Password"
            type={showNewPassword ? 'text' : 'password'}
            required
            placeholder="At least 6 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            endIcon={
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '2px',
                  color: 'var(--cw-text-secondary)',
                }}
                title={showNewPassword ? 'Hide password' : 'Show password'}
              >
                {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <Input
            label="Confirm New Password"
            type={showConfirmPassword ? 'text' : 'password'}
            required
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            endIcon={
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '2px',
                  color: 'var(--cw-text-secondary)',
                }}
                title={showConfirmPassword ? 'Hide password' : 'Show password'}
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <div>
            <Button type="submit" variant="primary" size="md" loading={isUpdatingPassword}>
              Update Password
            </Button>
          </div>

          {/* Danger Zone: Delete Account */}
          <div
            style={{
              marginTop: '32px',
              padding: '24px',
              borderRadius: 'var(--cw-radius-lg)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              backgroundColor: 'rgba(239, 68, 68, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  color: 'var(--cw-danger)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ShieldAlert size={20} />
              </div>
              <div>
                <h4 style={{ fontSize: '15px', fontWeight: '800', color: 'var(--cw-danger)', margin: 0 }}>
                  Danger Zone: Delete Account
                </h4>
                <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                  Deactivate and delete your account. Your name will be crossed out in all workspaces you belong to.
                </span>
              </div>
            </div>

            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteConfirm(true)}
                style={{ color: 'var(--cw-danger)', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                icon={<Trash2 size={14} />}
              >
                Delete My Account...
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Delete Account Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteConfirm}
        onClose={() => {
          setShowDeleteConfirm(false);
          setDeletePassword('');
        }}
        onConfirm={handleDeleteAccount}
        title="Delete CrewWeave Account"
        description="Are you absolutely sure? This will deactivate your account, cross out your name across all workspaces you are a member of, and immediately terminate all active sessions."
        confirmText="Permanently Delete Account"
        variant="danger"
        isLoading={isDeletingAccount}
        icon={<ShieldAlert size={24} />}
      >
        <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <p style={{ fontSize: '13px', color: 'var(--cw-text-primary)', margin: 0, fontWeight: '600' }}>
            Enter your password to confirm deletion:
          </p>
          <Input
            label="Current Password"
            type={showDeletePassword ? 'text' : 'password'}
            required
            placeholder="Enter your current password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            endIcon={
              <button
                type="button"
                onClick={() => setShowDeletePassword(!showDeletePassword)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '2px',
                  color: 'var(--cw-text-secondary)',
                }}
                title={showDeletePassword ? 'Hide password' : 'Show password'}
              >
                {showDeletePassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
        </div>
      </ConfirmationModal>

      {/* Tab 3: Appearance & Themes */}
      {activeTab === 'appearance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Theme Preference</h3>
          <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Choose how CrewWeave looks to you. Select between Light, Dark, or System preference.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
            {[
              { id: 'light', label: 'Light', icon: Sun, desc: 'Clean white & pale lavender backgrounds' },
              { id: 'dark', label: 'Dark', icon: Moon, desc: 'High-contrast deep violet surfaces' },
              { id: 'system', label: 'System', icon: Laptop, desc: 'Syncs with your operating system' },
            ].map((theme) => {
              const Icon = theme.icon;
              const isSelected = themeMode === theme.id;
              return (
                <div
                  key={theme.id}
                  onClick={() => dispatch(setTheme(theme.id))}
                  style={{
                    padding: '20px',
                    borderRadius: 'var(--cw-radius-lg)',
                    border: `2px solid ${isSelected ? 'var(--cw-primary-purple)' : 'var(--cw-border)'}`,
                    backgroundColor: isSelected ? 'var(--cw-bg-active-nav)' : 'var(--cw-card-bg)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Icon size={22} color={isSelected ? 'var(--cw-primary-purple)' : 'var(--cw-text-secondary)'} />
                  <div style={{ fontSize: '15px', fontWeight: '700' }}>{theme.label}</div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{theme.desc}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 4: Notifications */}
      {activeTab === 'notifications' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Notification Preferences</h3>
          <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Choose which alerts you want to receive across workspaces.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', borderRadius: 'var(--cw-radius-md)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', cursor: 'pointer' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: '700' }}>In-App Notifications</div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Receive real-time alerts when tasks are moved or comments mention you.</div>
              </div>
              <input
                type="checkbox"
                checked={inAppNotifs}
                onChange={(e) => setInAppNotifs(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--cw-primary-purple)' }}
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', borderRadius: 'var(--cw-radius-md)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', cursor: 'pointer' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: '700' }}>Deadline Reminders</div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Receive alerts 24 hours before assigned tasks reach their due date.</div>
              </div>
              <input
                type="checkbox"
                checked={deadlineReminders}
                onChange={(e) => setDeadlineReminders(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--cw-primary-purple)' }}
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', borderRadius: 'var(--cw-radius-md)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)', cursor: 'pointer' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: '700' }}>Email Notification Digest</div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Receive invitation emails and daily sprint summary emails.</div>
              </div>
              <input
                type="checkbox"
                checked={emailNotifs}
                onChange={(e) => setEmailNotifs(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--cw-primary-purple)' }}
              />
            </label>
          </div>

          <div>
            <Button variant="primary" size="md" onClick={handleNotificationSave}>
              Save Notification Preferences
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
