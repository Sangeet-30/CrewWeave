import { useSelector } from 'react-redux';

export const ROLES = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  TEAM_LEADER: 'Team-leader',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};

/**
 * Exact Role Ranks Requested:
 * Rank 5: Owner / Admin
 * Rank 4: Manager
 * Rank 3: Team-leader
 * Rank 2: Member
 * Rank 1: Viewer
 */
export const ROLE_RANKS = {
  [ROLES.OWNER]: 5,
  [ROLES.ADMIN]: 5,
  [ROLES.MANAGER]: 4,
  [ROLES.TEAM_LEADER]: 3,
  'Team Leader': 3,
  'Team-leader': 3,
  [ROLES.MEMBER]: 2,
  [ROLES.VIEWER]: 1,
};

export const useWorkspaceRole = () => {
  const user = useSelector((state) => state.auth.user);
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);
  const workspaces = useSelector((state) => state.auth.workspaces);

  const currentWorkspace = workspaces?.find((w) => String(w._id) === String(currentWorkspaceId)) || null;
  const rawRole = currentWorkspace?.role || ROLES.MEMBER;
  const role = rawRole === 'Team Leader' ? 'Team-leader' : rawRole;
  const rank = ROLE_RANKS[role] || ROLE_RANKS[rawRole] || 2;

  const isOwner = role === ROLES.OWNER;
  const isAdmin = role === ROLES.ADMIN;
  const isManager = role === ROLES.MANAGER;
  const isTeamLeader = role === ROLES.TEAM_LEADER || role === 'Team Leader' || role === 'Team-leader';
  const isMember = role === ROLES.MEMBER;
  const isViewer = role === ROLES.VIEWER;

  // Hierarchical Rank Gates
  const isRank5 = rank >= 5; // Owner / Admin
  const isRank4OrAbove = rank >= 4; // Manager and above
  const isRank3OrAbove = rank >= 3; // Team-leader and above
  const isRank2OrAbove = rank >= 2; // Member and above

  return {
    user,
    currentWorkspaceId,
    currentWorkspace,
    role,
    rank,
    isOwner,
    isAdmin,
    isManager,
    isTeamLeader,
    isMember,
    isViewer,
    isOwnerOrAdmin: isRank5,
    isManagerOrAbove: isRank4OrAbove,
    isTeamLeaderOrAbove: isRank3OrAbove,
    isMemberOrAbove: isRank2OrAbove,
    // Action Permissions matching Hierarchy & Delegation
    canManageWorkspace: isRank5,
    canDeleteWorkspace: isRank5,
    canManageMembers: isRank4OrAbove,
    canInviteMembers: isRank4OrAbove,
    canDeleteProject: isRank5,
    canCreateProject: isRank4OrAbove,
    canEditProject: isRank4OrAbove,
    canDeleteTask: isRank4OrAbove,
    canManageDependencies: isRank3OrAbove,
    canCreateTask: isRank3OrAbove, // Team-leader and above (Members CANNOT create tasks)
    canEditTask: isRank3OrAbove,   // Team-leader and above (Members CANNOT edit task specs)
    canUpdateTaskStatus: isRank2OrAbove, // Members can update task status
    canMoveTask: isRank2OrAbove,   // Members can drag/move task columns
    canComment: isRank2OrAbove,
  };
};

export default useWorkspaceRole;
