import Project from '../models/Project.js';
import Task from '../models/Task.js';
import WorkspaceMember, { ROLE_RANKS } from '../models/WorkspaceMember.js';

const toIdStr = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return val.toString();
};

/**
 * Evaluates a user's membership and project-level access rights consistently
 * across projects, tasks, comments, dependencies, uploads, analytics, activity,
 * and Socket.IO project rooms.
 *
 * Visibility Policy:
 * - Workspace Owner / Admin (rank >= 5): workspace-wide access to all projects.
 * - Workspace Manager (rank === 4): access only if project owner, designated
 *   manager (`manager` / `managers`), explicit `members`, OR task `assignee`/`reporter`.
 * - Team-leader / Member / Viewer (rank <= 3): access if project `owner`, explicit
 *   `members`, OR assigned to / reporting at least one task inside the project.
 *   (Intentional so My Tasks / TaskDetailDrawer / Kanban task actions remain
 *   accessible to workspace members assigned tasks inside a project.)
 */
export async function checkProjectAccess(projectOrId, userId, existingMembership = null) {
  const project =
    projectOrId && typeof projectOrId === 'object' && projectOrId.workspace
      ? projectOrId
      : await Project.findById(projectOrId);

  if (!project) {
    return { found: false, allowed: false, project: null, membership: null };
  }

  let membership = existingMembership;
  if (
    !membership ||
    toIdStr(membership.workspace) !== toIdStr(project.workspace) ||
    toIdStr(membership.user) !== toIdStr(userId)
  ) {
    membership = await WorkspaceMember.findOne({
      workspace: project.workspace,
      user: userId,
    });
  }

  if (!membership) {
    return { found: true, allowed: false, project, membership: null, reason: 'NOT_WORKSPACE_MEMBER' };
  }

  const userRank = ROLE_RANKS[membership.role] || 0;
  const userIdStr = toIdStr(userId);

  const isProjectOwner = toIdStr(project.owner) === userIdStr;
  const isProjectManager =
    toIdStr(project.manager) === userIdStr ||
    (Array.isArray(project.managers) && project.managers.some((m) => toIdStr(m) === userIdStr));
  const isProjectMember =
    Array.isArray(project.members) && project.members.some((m) => toIdStr(m) === userIdStr);

  if (userRank >= 5) {
    return {
      found: true,
      allowed: true,
      project,
      membership,
      userRank,
      isWorkspaceAdmin: true,
      isProjectOwner,
      isProjectManager,
      isProjectMember,
    };
  }

  let hasAccess =
    userRank === 4
      ? isProjectOwner || isProjectManager || isProjectMember
      : isProjectOwner || isProjectMember;

  if (!hasAccess) {
    const hasTask = await Task.exists({
      project: project._id,
      $or: [{ assignee: userId }, { reporter: userId }],
    });
    hasAccess = Boolean(hasTask);
  }

  return {
    found: true,
    allowed: hasAccess,
    project,
    membership,
    userRank,
    isWorkspaceAdmin: false,
    isProjectOwner,
    isProjectManager,
    isProjectMember,
    reason: hasAccess ? null : 'PROJECT_ACCESS_DENIED',
  };
}

/**
 * Resolves all project IDs in a workspace that a user is allowed to read.
 * Returns null when userRank >= 5 (workspace Owner/Admin has workspace-wide visibility).
 */
export async function getAccessibleProjectIds(workspaceId, userId, userRank, { includeArchived = false } = {}) {
  if (userRank >= 5) {
    return null;
  }

  const userTaskProjectIds = await Task.find({
    workspace: workspaceId,
    $or: [{ assignee: userId }, { reporter: userId }],
  }).distinct('project');

  const orConditions =
    userRank === 4
      ? [
          { owner: userId },
          { manager: userId },
          { managers: userId },
          { members: userId },
          { _id: { $in: userTaskProjectIds } },
        ]
      : [
          { owner: userId },
          { members: userId },
          { _id: { $in: userTaskProjectIds } },
        ];

  const query = {
    workspace: workspaceId,
    $or: orConditions,
  };
  if (!includeArchived) {
    query.isArchived = false;
  }

  return Project.find(query).distinct('_id');
}

/**
 * Resolves all workspace user IDs authorized to view the given project according
 * to checkProjectAccess() / getAccessibleProjectIds() visibility rules.
 */
export async function getAuthorizedProjectViewerIds(projectOrId) {
  const project =
    projectOrId && typeof projectOrId === 'object' && projectOrId.workspace
      ? projectOrId
      : await Project.findById(projectOrId);

  if (!project) {
    return [];
  }

  const workspaceId = toIdStr(project.workspace);
  const [workspaceMembers, taskParticipants] = await Promise.all([
    WorkspaceMember.find({ workspace: workspaceId }).select('user role'),
    Task.find({ project: project._id }).select('assignee reporter'),
  ]);

  const managerIds = new Set([
    toIdStr(project.manager),
    ...(Array.isArray(project.managers) ? project.managers.map(toIdStr) : []),
  ]);
  const directMemberIds = new Set([
    toIdStr(project.owner),
    ...(Array.isArray(project.members) ? project.members.map(toIdStr) : []),
  ]);
  const taskUserIds = new Set();
  for (const t of taskParticipants) {
    if (t.assignee) taskUserIds.add(toIdStr(t.assignee));
    if (t.reporter) taskUserIds.add(toIdStr(t.reporter));
  }

  const authorizedIds = new Set();
  for (const member of workspaceMembers) {
    const uid = toIdStr(member.user);
    if (!uid) continue;
    const rank = ROLE_RANKS[member.role] || 0;
    if (
      rank >= 5 ||
      directMemberIds.has(uid) ||
      taskUserIds.has(uid) ||
      (rank === 4 && managerIds.has(uid))
    ) {
      authorizedIds.add(uid);
    }
  }

  return Array.from(authorizedIds);
}
