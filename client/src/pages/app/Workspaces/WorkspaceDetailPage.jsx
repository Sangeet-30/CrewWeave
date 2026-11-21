import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  Briefcase,
  Users,
  FolderKanban,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  CheckCircle2,
  Upload,
  Camera,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  useGetWorkspaceQuery,
  useGetMembersQuery,
  useGetProjectsQuery,
  useUpdateWorkspaceMutation,
  useDeleteWorkspaceMutation,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
} from '../../../services/api';
import { openModal, addToast } from '../../../features/ui/uiSlice';
import { processImageFile } from '../../../utils/imageUtils';
import Button from '../../../components/ui/Button/Button';
import Badge from '../../../components/ui/Badge/Badge';
import Input from '../../../components/ui/Input/Input';
import Skeleton from '../../../components/ui/Skeleton/Skeleton';
import ConfirmationModal from '../../../components/ui/ConfirmationModal/ConfirmationModal';

export const WorkspaceDetailPage = () => {
  const { workspaceId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const user = useSelector((state) => state.auth.user);

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'members' | 'settings'

  const { data: wsData, isLoading: wsLoading } = useGetWorkspaceQuery(workspaceId);
  const workspace = wsData?.data;

  const { data: membersData } = useGetMembersQuery(workspaceId);
  const members = membersData?.data || [];

  const { data: projectsData } = useGetProjectsQuery({ workspaceId });
  const projects = projectsData?.data || [];

  const [updateWorkspaceMutation] = useUpdateWorkspaceMutation();
  const [deleteWorkspaceMutation, { isLoading: isDeletingWs }] = useDeleteWorkspaceMutation();
  const [updateMemberRoleMutation] = useUpdateMemberRoleMutation();
  const [removeMemberMutation, { isLoading: isRemovingMember }] = useRemoveMemberMutation();

  const [confirmModalState, setConfirmModalState] = useState({
    isOpen: false,
    title: '',
    description: '',
    itemName: '',
    confirmText: 'Delete',
    action: null,
  });

  const [showDeleteWsModal, setShowDeleteWsModal] = useState(false);
  const [wsPassword, setWsPassword] = useState('');
  const [showWsPassword, setShowWsPassword] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logo, setLogo] = useState('');
  const logoFileInputRef = useRef(null);

  useEffect(() => {
    if (workspace) {
      setName(workspace.name || '');
      setDescription(workspace.description || '');
      setLogo(workspace.logo || '');
    }
  }, [workspace]);

  const isOwner = workspace?.currentUserRole === 'Owner';
  const isAdmin = workspace?.currentUserRole === 'Admin';
  const isManager = workspace?.currentUserRole === 'Manager';
  const isOwnerOrAdmin = isOwner || isAdmin;
  const isManagerOrAbove = isOwner || isAdmin || isManager;

  const handleLogoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processImageFile(file, { maxWidth: 300, maxHeight: 300, quality: 0.88 });
      setLogo(dataUrl);
      dispatch(addToast({ type: 'info', message: 'Logo selected. Click "Save Changes" to apply.' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.message || 'Failed to process logo' }));
    }
    e.target.value = '';
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await updateWorkspaceMutation({
        workspaceId,
        name: name.trim(),
        description: description.trim(),
        logo: logo || undefined,
      }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Workspace updated successfully!' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: 'Failed to update workspace' }));
    }
  };

  const handleDeleteWorkspace = () => {
    setWsPassword('');
    setShowDeleteWsModal(true);
  };

  const executeDeleteWorkspace = async () => {
    if (!wsPassword.trim()) {
      dispatch(addToast({ type: 'error', message: 'Account password is required to delete this workspace' }));
      return;
    }
    try {
      await deleteWorkspaceMutation({ workspaceId, password: wsPassword }).unwrap();
      setShowDeleteWsModal(false);
      setWsPassword('');
      dispatch(addToast({ type: 'success', message: 'Workspace deleted.' }));
      navigate('/app/workspaces');
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to delete workspace' }));
    }
  };

  const handleRoleChange = async (memberId, newRole) => {
    try {
      await updateMemberRoleMutation({ workspaceId, memberId, role: newRole }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Role updated' }));
    } catch (err) {
      dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to update role' }));
    }
  };

  const handleRemoveMember = (memberId, memberName) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Remove Member',
      description: 'Are you sure you want to remove this member from the workspace? They will lose all access immediately.',
      itemName: memberName || 'Workspace Member',
      confirmText: 'Remove Member',
      action: async () => {
        try {
          await removeMemberMutation({ workspaceId, memberId }).unwrap();
          dispatch(addToast({ type: 'success', message: 'Member removed' }));
        } catch (err) {
          dispatch(addToast({ type: 'error', message: err.data?.message || 'Failed to remove member' }));
        }
      },
    });
  };

  if (wsLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <Skeleton height="120px" />
        <Skeleton height="300px" />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Banner Card */}
      <div
        style={{
          background: 'var(--cw-card-bg)',
          border: '1px solid var(--cw-card-border)',
          borderRadius: 'var(--cw-radius-xl)',
          padding: '28px',
          boxShadow: 'var(--cw-shadow-sm)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: 'var(--cw-radius-lg)',
              backgroundColor: 'var(--cw-primary-purple)',
              color: '#FFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '24px',
              fontWeight: '800',
              overflow: 'hidden',
            }}
          >
            {workspace?.logo ? (
              <img
                src={workspace.logo}
                alt={workspace?.name || 'Workspace'}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              workspace?.name?.charAt(0).toUpperCase() || 'W'
            )}
          </div>
          <div>
            <h1 style={{ fontSize: '24px', fontWeight: '800' }}>{workspace?.name || 'Workspace'}</h1>
            <p style={{ fontSize: '14px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>
              {workspace?.description || 'Collaborative team workspace'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {isManagerOrAbove && (
            <Button
              variant="outline"
              size="sm"
              icon={<UserPlus size={15} />}
              onClick={() => dispatch(openModal({ modal: 'inviteMember' }))}
            >
              Invite Member
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--cw-border)', gap: '24px' }}>
        {[
          { id: 'overview', label: 'Projects & Stats', icon: FolderKanban },
          { id: 'members', label: `Members (${members.length})`, icon: Users },
          { id: 'settings', label: 'Settings', icon: Settings },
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
                padding: '12px 4px',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: isActive ? '700' : '500',
                color: isActive ? 'var(--cw-text-brand)' : 'var(--cw-text-secondary)',
                borderBottom: `2px solid ${isActive ? 'var(--cw-text-brand)' : 'transparent'}`,
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
            <div style={{ padding: '20px', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)' }}>
              <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Total Projects</div>
              <div style={{ fontSize: '28px', fontWeight: '800', marginTop: '4px' }}>{projects.length}</div>
            </div>
            <div style={{ padding: '20px', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)' }}>
              <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Total Team Members</div>
              <div style={{ fontSize: '28px', fontWeight: '800', marginTop: '4px' }}>{members.length}</div>
            </div>
            <div style={{ padding: '20px', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-card-bg)', border: '1px solid var(--cw-border)' }}>
              <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Your Role</div>
              <div style={{ fontSize: '24px', fontWeight: '800', color: 'var(--cw-text-brand)', marginTop: '4px' }}>
                {workspace?.currentUserRole || 'Member'}
              </div>
            </div>
          </div>

          <h3 style={{ fontSize: '18px', fontWeight: '700', marginTop: '8px' }}>Workspace Projects</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {projects.map((p) => (
              <div
                key={p._id}
                onClick={() => navigate(`/app/projects/${p._id}`)}
                style={{
                  padding: '18px',
                  borderRadius: 'var(--cw-radius-lg)',
                  background: 'var(--cw-card-bg)',
                  border: '1px solid var(--cw-card-border)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: '700' }}>{p.name}</h4>
                  <Badge variant={p.status}>{p.status}</Badge>
                </div>
                <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', lineHeight: 1.4 }}>
                  {p.description || 'No description provided.'}
                </p>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)', marginTop: 'auto' }}>
                  {p.totalTasks || 0} tasks • {p.progress || 0}% progress
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Members */}
      {activeTab === 'members' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
              Team members can access projects and collaborate based on their assigned role.
            </span>
            {isManagerOrAbove && (
              <Button
                variant="primary"
                size="sm"
                icon={<UserPlus size={15} />}
                onClick={() => dispatch(openModal({ modal: 'inviteMember' }))}
              >
                Invite Member
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {members.map((m) => (
              <div
                key={m._id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 18px',
                  borderRadius: 'var(--cw-radius-lg)',
                  background: 'var(--cw-card-bg)',
                  border: '1px solid var(--cw-card-border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '50%', backgroundColor: 'var(--cw-primary-purple)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700' }}>
                    {m.user?.name?.charAt(0).toUpperCase() || 'M'}
                  </div>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: '700' }}>{m.user?.name || 'Member'}</div>
                    <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{m.user?.email}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {(() => {
                    const isSelf = m.user?._id === user?._id;
                    const isTargetOwnerOrAdmin = m.role === 'Owner' || m.role === 'Admin';
                    const isTargetManager = m.role === 'Manager';

                    // Owner and Admin are the same tier (Rank 5).
                    // Role modification authority is strictly downward:
                    // - Owner / Admin: can modify members below Rank 5 (Manager, Team-leader, Member, Viewer)
                    // - Manager: can modify members below Rank 4 (Team-leader, Member, Viewer)
                    let canEditThisMember = false;
                    if (!isSelf) {
                      if (isOwnerOrAdmin) {
                        canEditThisMember = !isTargetOwnerOrAdmin;
                      } else if (isManager) {
                        canEditThisMember = !isTargetOwnerOrAdmin && !isTargetManager;
                      }
                    }

                    if (!canEditThisMember) {
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Badge variant="purple">{m.role}</Badge>
                          {isSelf && (
                            <span style={{ fontSize: '11px', color: 'var(--cw-text-tertiary)', fontWeight: '600' }}>(You)</span>
                          )}
                        </div>
                      );
                    }

                    return (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m._id, e.target.value)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 'var(--cw-radius-md)',
                          border: '1px solid var(--cw-border)',
                          background: 'var(--cw-bg-surface)',
                          color: 'var(--cw-text-primary)',
                          fontSize: '13px',
                          outline: 'none',
                        }}
                      >
                        {isOwnerOrAdmin && <option value="Manager">Manager</option>}
                        <option value="Team-leader">Team-leader</option>
                        <option value="Member">Member</option>
                        <option value="Viewer">Viewer</option>
                      </select>
                    );
                  })()}

                  {(() => {
                    const isSelf = m.user?._id === user?._id;
                    const isTargetOwnerOrAdmin = m.role === 'Owner' || m.role === 'Admin';
                    const isTargetManager = m.role === 'Manager';

                    let canRemoveThisMember = false;
                    if (!isSelf) {
                      if (isOwnerOrAdmin) {
                        canRemoveThisMember = !isTargetOwnerOrAdmin;
                      } else if (isManager) {
                        canRemoveThisMember = !isTargetOwnerOrAdmin && !isTargetManager;
                      }
                    }

                    if (!canRemoveThisMember) return null;

                    return (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m._id, m.user?.name)}
                        style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cw-danger)', padding: '6px' }}
                        title="Remove member"
                      >
                        <Trash2 size={16} />
                      </button>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Settings */}
      {activeTab === 'settings' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '600px' }}>
          <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--cw-text-primary)' }}>
                Workspace Logo
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  padding: '16px',
                  borderRadius: 'var(--cw-radius-lg)',
                  backgroundColor: 'var(--cw-bg-surface-secondary)',
                  border: '1px solid var(--cw-border)',
                }}
              >
                {logo ? (
                  <img
                    src={logo}
                    alt="Workspace logo"
                    style={{
                      width: '60px',
                      height: '60px',
                      borderRadius: 'var(--cw-radius-md)',
                      objectFit: 'cover',
                      border: '2px solid var(--cw-primary-purple)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '60px',
                      height: '60px',
                      borderRadius: 'var(--cw-radius-md)',
                      backgroundColor: 'var(--cw-primary-purple)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '24px',
                      fontWeight: '800',
                    }}
                  >
                    {name?.charAt(0).toUpperCase() || 'W'}
                  </div>
                )}

                {isOwnerOrAdmin && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
                        <Upload size={14} />
                        Choose Logo Photo
                      </Button>
                      {logo && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setLogo('')}
                          style={{ color: 'var(--cw-danger)' }}
                        >
                          <Trash2 size={14} />
                        </Button>
                      )}
                    </div>
                    <span style={{ fontSize: '12px', color: 'var(--cw-text-tertiary)' }}>
                      PNG, JPG, or WebP. Max 5MB.
                    </span>
                  </div>
                )}
              </div>
            </div>

            <Input
              label="Workspace Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!isOwnerOrAdmin}
            />

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!isOwnerOrAdmin}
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
                }}
              />
            </div>

            {isOwnerOrAdmin && (
              <div>
                <Button type="submit" variant="primary" size="sm">
                  Save Changes
                </Button>
              </div>
            )}
          </form>

          {/* Danger Zone */}
          {workspace?.currentUserRole === 'Owner' && (
            <div style={{ marginTop: '24px', padding: '20px', borderRadius: 'var(--cw-radius-lg)', border: '1px solid rgba(239, 68, 68, 0.3)', backgroundColor: 'rgba(239, 68, 68, 0.04)' }}>
              <h4 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--cw-danger)', marginBottom: '6px' }}>
                Danger Zone
              </h4>
              <p style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', marginBottom: '16px' }}>
                Permanently delete this workspace and all associated projects, tasks, and attachments.
              </p>
              <Button variant="danger" size="sm" onClick={handleDeleteWorkspace}>
                Delete Workspace
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Delete Workspace Authorization Modal */}
      <ConfirmationModal
        isOpen={showDeleteWsModal}
        onClose={() => {
          setShowDeleteWsModal(false);
          setWsPassword('');
        }}
        onConfirm={executeDeleteWorkspace}
        title="Delete Workspace"
        description="CAUTION: Deleting this workspace will permanently erase all associated projects, tasks, comments, and member associations. This action cannot be reversed."
        itemName={workspace?.name}
        confirmText="Permanently Delete Workspace"
        variant="danger"
        isLoading={isDeletingWs}
      >
        <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <p style={{ fontSize: '13px', color: 'var(--cw-text-primary)', margin: 0, fontWeight: '600' }}>
            Please enter your account password to authorize workspace deletion:
          </p>
          <Input
            label="Account Password"
            type={showWsPassword ? 'text' : 'password'}
            required
            placeholder="Enter your account password"
            value={wsPassword}
            onChange={(e) => setWsPassword(e.target.value)}
            endIcon={
              <button
                type="button"
                onClick={() => setShowWsPassword(!showWsPassword)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '2px',
                  color: 'var(--cw-text-secondary)',
                }}
                title={showWsPassword ? 'Hide password' : 'Show password'}
              >
                {showWsPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
        </div>
      </ConfirmationModal>

      {/* Reusable Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModalState.isOpen}
        onClose={() => setConfirmModalState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={async () => {
          if (confirmModalState.action) {
            await confirmModalState.action();
          }
          setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
        }}
        title={confirmModalState.title}
        description={confirmModalState.description}
        itemName={confirmModalState.itemName}
        confirmText={confirmModalState.confirmText}
        variant="danger"
        isLoading={isDeletingWs || isRemovingMember}
      />
    </div>
  );
};

export default WorkspaceDetailPage;
