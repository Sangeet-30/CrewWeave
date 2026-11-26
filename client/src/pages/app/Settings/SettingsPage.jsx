import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  User,
  Lock,
  Palette,
  Bell,
  Sun,
  Moon,
  Laptop,
  Upload,
  Trash2,
  ShieldAlert,
  Shield,
  Eye,
  EyeOff,
  Check,
  Clock,
  Mail,
} from 'lucide-react';
import {
  useUpdateProfileMutation,
  useUpdatePasswordMutation,
  useDeleteAccountMutation,
  useUploadFileMutation,
} from '../../../services/api';
import { setTheme } from '../../../features/theme/themeSlice';
import { updateUser, logoutUser } from '../../../features/auth/authSlice';
import { addToast } from '../../../features/ui/uiSlice';
import Button from '../../../components/ui/Button/Button';
import Input from '../../../components/ui/Input/Input';
import ConfirmationModal from '../../../components/ui/ConfirmationModal/ConfirmationModal';
import styles from './SettingsPage.module.css';

const DEMO_EMAILS = [
  'alex@crewweave.io',
  'sarah@crewweave.io',
  'marcus@crewweave.io',
  'elena@crewweave.io',
  'david@crewweave.io',
];

export const SettingsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const user = useSelector((state) => state.auth.user);
  const themeMode = useSelector((state) => state.theme.mode);

  const isDemo = Boolean(
    user?.isDemo || (user?.email && DEMO_EMAILS.includes(user.email.toLowerCase()))
  );

  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'account' | 'appearance' | 'notifications'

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
  const [uploadFileMutation, { isLoading: isUploadingAvatar }] = useUploadFileMutation();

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

  const handleAvatarFileChange = async (e) => {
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

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'avatar');

      const res = await uploadFileMutation(formData).unwrap();
      if (res?.data?.url) {
        setAvatar(res.data.url);
        dispatch(addToast({ type: 'success', message: 'Photo uploaded to Cloudinary! Click "Save Profile Changes" to save.' }));
      }
    } catch (uploadErr) {
      dispatch(addToast({ type: 'error', message: uploadErr.data?.message || 'Failed to upload image to Cloudinary.' }));
    } finally {
      e.target.value = '';
    }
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
      const updatePayload = {
        bio: bio.trim(),
        avatar: avatar.trim(),
      };

      if (!isDemo) {
        updatePayload.name = name.trim();
      }

      const res = await updateProfileMutation(updatePayload).unwrap();
      dispatch(updateUser(res.data));
      dispatch(addToast({ type: 'success', message: 'Profile updated successfully!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to update profile' }));
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();

    if (isDemo) {
      dispatch(addToast({ type: 'error', message: 'Password changes are disabled for demo accounts.' }));
      return;
    }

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
    if (isDemo) {
      dispatch(addToast({ type: 'error', message: 'Demo reviewer accounts cannot be deleted.' }));
      return;
    }

    try {
      await deleteAccountMutation({ password: deletePassword }).unwrap();
      setShowDeleteConfirm(false);
      dispatch(logoutUser());
      dispatch(addToast({ type: 'info', message: 'Your account has been deleted.' }));
      navigate('/login', { replace: true, state: null });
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
    <div className={styles.settingsContainer}>
      {/* Page Header */}
      <div className={styles.header}>
        <h1 className={styles.title}>Account Settings</h1>
        <p className={styles.subtitle}>
          Manage your personal profile, credentials, appearance, and alerts.
        </p>
      </div>

      {/* Demo Account Protected Notice */}
      {isDemo && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: 'var(--cw-radius-md)',
            backgroundColor: 'rgba(104, 71, 232, 0.08)',
            border: '1px solid rgba(104, 71, 232, 0.25)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '13px',
            color: 'var(--cw-text-primary)',
            boxSizing: 'border-box',
          }}
        >
          <Shield size={18} color="var(--cw-primary-purple)" style={{ flexShrink: 0 }} />
          <div>
            <strong>Demo Reviewer Account Protected:</strong> Name, email, bio, avatar, password, and notification preferences cannot be modified on demo accounts to preserve evaluation access for other reviewers.
          </div>
        </div>
      )}

      {/* Settings Navigation Tabs */}
      <div className={styles.tabsBar}>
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
              className={`${styles.tabButton} ${isActive ? styles.tabButtonActive : ''}`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <div className={styles.tabCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Profile Information</h2>
            <p className={styles.sectionDescription}>
              Update your display name, biography, and profile picture visible to team members.
            </p>
          </div>

          <form onSubmit={handleProfileSubmit} className={styles.form}>
            <Input
              label="Full Name"
              required
              disabled={isDemo}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex Rivera"
              helperText={isDemo ? 'Demo account name cannot be edited to preserve evaluation access.' : undefined}
            />

            <Input
              label="Email Address"
              disabled
              value={user?.email || ''}
              helperText={isDemo ? 'Demo user email is locked for demonstration purposes.' : 'Account email cannot be modified directly.'}
            />

            <div>
              <label className={styles.bioLabel}>
                Avatar Photo
              </label>
              <div className={styles.avatarContainer}>
                <div className={styles.avatarWrapper}>
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={name || user?.name || 'Avatar'}
                      className={styles.avatarImage}
                    />
                  ) : (
                    <div className={styles.avatarFallback}>
                      {name ? name.charAt(0).toUpperCase() : (user?.name?.charAt(0).toUpperCase() || 'U')}
                    </div>
                  )}
                </div>

                <div className={styles.avatarControls}>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleAvatarFileChange}
                    accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                    style={{ display: 'none' }}
                  />
                  <div className={styles.avatarButtons}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isDemo}
                      onClick={() => !isDemo && fileInputRef.current?.click()}
                      icon={<Upload size={14} />}
                    >
                      {isDemo ? 'Photo Locked' : 'Choose Image File'}
                    </Button>

                    {avatar && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isDemo}
                        onClick={!isDemo ? handleRemoveAvatar : undefined}
                        style={{ color: isDemo ? 'var(--cw-text-tertiary)' : 'var(--cw-danger)' }}
                        icon={<Trash2 size={14} />}
                      >
                        Remove Photo
                      </Button>
                    )}
                  </div>
                  <span className={styles.avatarHint}>
                    {isDemo ? 'Demo user avatar is permanently locked.' : 'Upload a square photo from your device (PNG, JPG, WebP, or GIF, max 5MB).'}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className={styles.bioLabel}>
                Bio
              </label>
              <textarea
                placeholder={isDemo ? 'Demo account bio is locked.' : 'A few words about your role, specialization, or interests...'}
                value={bio}
                disabled={isDemo}
                onChange={(e) => setBio(e.target.value)}
                rows={3}
                className={styles.bioTextarea}
              />
              {isDemo && (
                <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: '4px', display: 'block' }}>
                  Demo user bio cannot be edited.
                </span>
              )}
            </div>

            <div className={styles.formActions}>
              <Button type="submit" variant="primary" size="md" loading={isUpdatingProfile} disabled={isDemo}>
                {isDemo ? 'Profile Locked for Demo' : 'Save Profile Changes'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 2: Account & Security */}
      {activeTab === 'account' && (
        <div className={styles.tabCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Password & Security</h2>
            <p className={styles.sectionDescription}>
              Ensure your account is protected with a secure password at least 6 characters long.
            </p>
          </div>

          {isDemo && (
            <div
              style={{
                padding: '14px 18px',
                borderRadius: 'var(--cw-radius-md)',
                backgroundColor: 'var(--cw-bg-surface-secondary)',
                border: '1px solid var(--cw-border)',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                fontSize: '13px',
                color: 'var(--cw-text-secondary)',
              }}
            >
              <Lock size={16} color="var(--cw-primary-purple)" style={{ flexShrink: 0 }} />
              <span>
                Password updates are disabled for demo account <strong>{user?.email}</strong> to preserve reviewer access.
              </span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className={styles.form}>
            <Input
              label="Current Password"
              type={showCurrentPassword ? 'text' : 'password'}
              required
              disabled={isDemo}
              placeholder={isDemo ? 'Locked for demo account' : 'Enter current password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              endIcon={
                !isDemo && (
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
                )
              }
            />

            <Input
              label="New Password"
              type={showNewPassword ? 'text' : 'password'}
              required
              disabled={isDemo}
              placeholder={isDemo ? 'Locked for demo account' : 'At least 6 characters'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              endIcon={
                !isDemo && (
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
                )
              }
            />

            <Input
              label="Confirm New Password"
              type={showConfirmPassword ? 'text' : 'password'}
              required
              disabled={isDemo}
              placeholder={isDemo ? 'Locked for demo account' : 'Re-enter new password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              endIcon={
                !isDemo && (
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
                )
              }
            />

            <div className={styles.formActions}>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={isUpdatingPassword}
                disabled={isDemo}
              >
                {isDemo ? 'Password Updates Locked for Demo' : 'Update Password'}
              </Button>
            </div>
          </form>

          {/* Danger Zone: Delete Account */}
          <div className={styles.dangerZone}>
            <div className={styles.dangerHeader}>
              <div className={styles.dangerIconBadge}>
                <ShieldAlert size={20} />
              </div>
              <div>
                <h3 className={styles.dangerTitle}>
                  Danger Zone: Delete Account
                </h3>
                <span className={styles.dangerDesc}>
                  {isDemo
                    ? 'Demo reviewer accounts are permanently protected and cannot be deleted.'
                    : 'Permanently deactivate and delete your account. Your name will be crossed out across all workspaces.'}
                </span>
              </div>
            </div>

            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDemo}
                onClick={() => setShowDeleteConfirm(true)}
                style={{
                  color: isDemo ? 'var(--cw-text-tertiary)' : 'var(--cw-danger)',
                  borderColor: isDemo ? 'var(--cw-border)' : 'rgba(239, 68, 68, 0.4)',
                  cursor: isDemo ? 'not-allowed' : 'pointer',
                }}
                icon={<Trash2 size={14} />}
              >
                {isDemo ? 'Demo Accounts Cannot Be Deleted' : 'Delete My Account...'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteConfirm && !isDemo}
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
        <div className={styles.tabCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Theme Preference</h2>
            <p className={styles.sectionDescription}>
              Choose how CrewWeave looks to you. Select between Light, Dark, or System preference.
            </p>
          </div>

          <div className={styles.themeGrid}>
            {[
              { id: 'light', label: 'Light', icon: Sun, desc: 'Clean white & pale lavender backgrounds' },
              { id: 'dark', label: 'Dark', icon: Moon, desc: 'High-contrast deep violet surfaces' },
              { id: 'system', label: 'System', icon: Laptop, desc: 'Automatically matches your system theme' },
            ].map((theme) => {
              const Icon = theme.icon;
              const isSelected = themeMode === theme.id;
              return (
                <div
                  key={theme.id}
                  onClick={() => dispatch(setTheme(theme.id))}
                  className={`${styles.themeCard} ${isSelected ? styles.themeCardActive : ''}`}
                >
                  <div className={styles.themeCardHeader}>
                    <div className={styles.themeIconBadge}>
                      <Icon size={20} />
                    </div>
                    {isSelected && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          backgroundColor: 'var(--cw-primary-purple)',
                          color: '#ffffff',
                        }}
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div>
                    <div className={styles.themeLabel}>{theme.label}</div>
                    <div className={styles.themeDesc}>{theme.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 4: Notifications */}
      {activeTab === 'notifications' && (
        <div className={styles.tabCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Notification Preferences</h2>
            <p className={styles.sectionDescription}>
              Manage which alerts and digest updates you receive across your workspaces.
            </p>
          </div>

          <div className={styles.toggleList}>
            {isDemo && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'rgba(104, 71, 232, 0.08)',
                  border: '1px solid rgba(104, 71, 232, 0.25)',
                  fontSize: '13px',
                  color: 'var(--cw-text-secondary)',
                  marginBottom: '12px',
                }}
              >
                Notification preferences are locked for demo reviewer accounts.
              </div>
            )}
            <label className={styles.toggleRow} style={{ opacity: isDemo ? 0.65 : 1 }}>
              <div className={styles.toggleInfo}>
                <div className={styles.toggleIconBadge}>
                  <Bell size={18} />
                </div>
                <div>
                  <div className={styles.toggleTitle}>In-App Notifications</div>
                  <div className={styles.toggleDesc}>
                    Receive real-time alerts when tasks are assigned, moved, or teammates mention you.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={inAppNotifs}
                disabled={isDemo}
                onChange={(e) => setInAppNotifs(e.target.checked)}
                className={styles.toggleSwitch}
              />
            </label>

            <label className={styles.toggleRow} style={{ opacity: isDemo ? 0.65 : 1 }}>
              <div className={styles.toggleInfo}>
                <div className={styles.toggleIconBadge}>
                  <Clock size={18} />
                </div>
                <div>
                  <div className={styles.toggleTitle}>Deadline Reminders</div>
                  <div className={styles.toggleDesc}>
                    Receive timely reminders 24 hours before assigned tasks reach their due date.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={deadlineReminders}
                disabled={isDemo}
                onChange={(e) => setDeadlineReminders(e.target.checked)}
                className={styles.toggleSwitch}
              />
            </label>

            <label className={styles.toggleRow} style={{ opacity: isDemo ? 0.65 : 1 }}>
              <div className={styles.toggleInfo}>
                <div className={styles.toggleIconBadge}>
                  <Mail size={18} />
                </div>
                <div>
                  <div className={styles.toggleTitle}>Email Notification Digest</div>
                  <div className={styles.toggleDesc}>
                    Receive workspace invitation emails and sprint summary digests.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={emailNotifs}
                disabled={isDemo}
                onChange={(e) => setEmailNotifs(e.target.checked)}
                className={styles.toggleSwitch}
              />
            </label>
          </div>

          <div className={styles.formActions}>
            <Button
              variant="primary"
              size="md"
              disabled={isDemo || isUpdatingProfile}
              loading={isUpdatingProfile}
              onClick={!isDemo ? handleNotificationSave : undefined}
            >
              {isDemo ? 'Preferences Locked for Demo' : 'Save Notification Preferences'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
