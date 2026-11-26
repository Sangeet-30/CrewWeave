import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  User,
  Briefcase,
  Users,
  FolderKanban,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Upload,
  Trash2,
} from 'lucide-react';
import { setCurrentWorkspace, updateUser } from '../../../features/auth/authSlice';
import { addToast } from '../../../features/ui/uiSlice';
import {
  useUpdateProfileMutation,
  useCreateWorkspaceMutation,
  useInviteMemberMutation,
  useCreateProjectMutation,
  useCreateTaskMutation,
  useCompleteOnboardingMutation,
  useUploadFileMutation,
} from '../../../services/api';
import Logo from '../../../components/brand/Logo';
import Input from '../../../components/ui/Input/Input';
import Button from '../../../components/ui/Button/Button';
import styles from '../Auth/Auth.module.css';

export const OnboardingPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const user = useSelector((state) => state.auth.user);
  const activeWsId = useSelector((state) => state.auth.currentWorkspaceId);

  const [step, setStep] = useState(1);

  // Step 1: Profile
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const avatarFileInputRef = useRef(null);

  // Step 2: Workspace
  const [workspaceName, setWorkspaceName] = useState(`${user?.name?.split(' ')[0] || 'My'}'s Team`);
  const [workspaceDesc, setWorkspaceDesc] = useState('Central workspace for engineering and product tasks.');
  const [createdWsId, setCreatedWsId] = useState(activeWsId);

  // Step 3: Invite Team
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Member');

  // Step 4: Initial Project & Task
  const [projectName, setProjectName] = useState('Platform Launch 1.0');
  const [firstTaskTitle, setFirstTaskTitle] = useState('Explore CrewWeave Kanban board');

  const [updateProfileMutation] = useUpdateProfileMutation();
  const [createWorkspaceMutation] = useCreateWorkspaceMutation();
  const [inviteMemberMutation] = useInviteMemberMutation();
  const [createProjectMutation] = useCreateProjectMutation();
  const [createTaskMutation] = useCreateTaskMutation();
  const [completeOnboardingMutation] = useCompleteOnboardingMutation();
  const [uploadFileMutation] = useUploadFileMutation();

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'avatar');
      const res = await uploadFileMutation(formData).unwrap();
      if (res?.data?.url) {
        setAvatar(res.data.url);
        dispatch(addToast({ type: 'success', message: 'Profile photo uploaded to Cloudinary!' }));
      }
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || err.message || 'Failed to upload avatar.' }));
    }
    e.target.value = '';
  };

  const handleNextStep1 = async () => {
    try {
      if (bio || avatar) {
        const res = await updateProfileMutation({ bio, avatar }).unwrap();
        dispatch(updateUser(res.data));
      }
    } catch (e) {
      // Continue
    }
    setStep(2);
  };

  const handleNextStep2 = async () => {
    try {
      if (workspaceName.trim()) {
        const res = await createWorkspaceMutation({
          name: workspaceName.trim(),
          description: workspaceDesc,
        }).unwrap();
        setCreatedWsId(res.data._id);
        dispatch(setCurrentWorkspace(res.data._id));
      }
    } catch (e) {
      // Continue
    }
    setStep(3);
  };

  const handleNextStep3 = async () => {
    if (inviteEmail.trim() && createdWsId) {
      try {
        await inviteMemberMutation({
          workspaceId: createdWsId,
          email: inviteEmail.trim(),
          role: inviteRole,
        }).unwrap();
      } catch (e) {
        // Continue
      }
    }
    setStep(4);
  };

  const handleNextStep4 = async () => {
    const wsId = createdWsId || activeWsId;
    if (projectName.trim() && wsId) {
      try {
        const pRes = await createProjectMutation({
          workspaceId: wsId,
          name: projectName.trim(),
          description: 'Initial onboarding project',
        }).unwrap();

        if (firstTaskTitle.trim() && pRes.data?._id) {
          await createTaskMutation({
            projectId: pRes.data._id,
            title: firstTaskTitle.trim(),
            status: 'todo',
            priority: 'high',
          }).unwrap();
        }
      } catch (e) {
        // Continue
      }
    }
    setStep(5);
  };

  const handleFinish = async () => {
    try {
      await completeOnboardingMutation({ completed: true, step: 5 }).unwrap();
    } catch (e) {
      // Continue
    }
    navigate('/app/dashboard');
  };

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard} style={{ maxWidth: '540px' }}>
        <div className={styles.authHeader}>
          <Logo height={36} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '12px', fontSize: '12px', fontWeight: '700', color: 'var(--cw-text-brand)', textTransform: 'uppercase' }}>
            <Sparkles size={14} /> Step {step} of 5
          </div>
        </div>

        {/* Progress bar */}
        <div style={{ height: '4px', width: '100%', backgroundColor: 'var(--cw-border)', borderRadius: '2px', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${(step / 5) * 100}%`, backgroundColor: 'var(--cw-primary-purple)', transition: 'width 0.3s ease' }} />
        </div>

        {/* Step 1: Profile Setup */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '20px', fontWeight: '800' }}>Tell us about yourself</h3>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
              Set up your public team profile to help teammates recognize you.
            </p>

            <Input
              label="Bio / Title"
              placeholder="e.g. Senior Frontend Engineer"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              autoFocus
            />

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
                Profile Photo (optional)
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '16px',
                  padding: '12px 16px',
                  borderRadius: 'var(--cw-radius-md)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  border: '1px solid var(--cw-border)',
                }}
              >
                {avatar ? (
                  <img
                    src={avatar}
                    alt="Preview"
                    style={{
                      width: '54px',
                      height: '54px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '2px solid var(--cw-primary-purple)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '54px',
                      height: '54px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--cw-primary-purple)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '20px',
                      fontWeight: '700',
                    }}
                  >
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <input
                    type="file"
                    ref={avatarFileInputRef}
                    onChange={handleAvatarFileChange}
                    accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                    style={{ display: 'none' }}
                  />
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => avatarFileInputRef.current?.click()}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Upload size={14} />
                      Choose Photo
                    </Button>
                    {avatar && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setAvatar('')}
                        style={{ color: 'var(--cw-danger)' }}
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                    JPG, PNG, or WebP. Max 5MB.
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
              <Button variant="ghost" onClick={() => setStep(2)}>Skip</Button>
              <Button variant="primary" onClick={handleNextStep1} icon={<ArrowRight size={16} />}>
                Continue
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Workspace Setup */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '20px', fontWeight: '800' }}>Name your workspace</h3>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
              A workspace houses all your team's projects, tasks, members, and documents.
            </p>

            <Input
              label="Workspace Name"
              required
              placeholder="e.g. Acme Product & Engineering"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              autoFocus
            />

            <Input
              label="Description (optional)"
              placeholder="Central workspace for our sprint delivery."
              value={workspaceDesc}
              onChange={(e) => setWorkspaceDesc(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '12px' }}>
              <Button variant="ghost" onClick={() => setStep(1)} icon={<ArrowLeft size={16} />}>Back</Button>
              <Button variant="primary" onClick={handleNextStep2} icon={<ArrowRight size={16} />}>
                Continue
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Invite Teammates */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '20px', fontWeight: '800' }}>Invite your team</h3>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
              Collaboration is better together. Invite a coworker to your workspace.
            </p>

            <Input
              label="Colleague Email Address"
              type="email"
              placeholder="colleague@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              autoFocus
            />

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
                Assigned Role
              </label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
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
                <option value="Admin">Admin</option>
                <option value="Manager">Manager</option>
                <option value="Team-leader">Team-leader</option>
                <option value="Member">Member</option>
                <option value="Viewer">Viewer</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '12px' }}>
              <Button variant="ghost" onClick={() => setStep(4)}>Skip for now</Button>
              <Button variant="primary" onClick={handleNextStep3} icon={<ArrowRight size={16} />}>
                Continue
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Initial Project */}
        {step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '20px', fontWeight: '800' }}>Create your first project</h3>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
              Set up your first project container and start with an initial task.
            </p>

            <Input
              label="Project Name"
              required
              placeholder="e.g. Sprint 1.0 — Web Platform"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              autoFocus
            />

            <Input
              label="First Task"
              placeholder="e.g. Set up development environment"
              value={firstTaskTitle}
              onChange={(e) => setFirstTaskTitle(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '12px' }}>
              <Button variant="ghost" onClick={() => setStep(3)} icon={<ArrowLeft size={16} />}>Back</Button>
              <Button variant="primary" onClick={handleNextStep4} icon={<ArrowRight size={16} />}>
                Continue
              </Button>
            </div>
          </div>
        )}

        {/* Step 5: Ready to Launch */}
        {step === 5 && (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
            <CheckCircle2 size={56} color="var(--cw-primary-purple)" />
            <h3 style={{ fontSize: '24px', fontWeight: '800' }}>You're all set!</h3>
            <p style={{ fontSize: '15px', color: 'var(--cw-text-secondary)', maxWidth: '400px', lineHeight: 1.6 }}>
              Your workspace is ready. You can now organize tasks on Kanban boards, invite more teammates, and monitor delivery analytics.
            </p>

            <Button variant="primary" size="lg" onClick={handleFinish} icon={<ArrowRight size={18} />}>
              Launch CrewWeave Dashboard
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default OnboardingPage;
