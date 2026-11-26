import ActivityLog from '../models/ActivityLog.js';
import { broadcastWorkspaceEvent, broadcastProjectEvent } from '../sockets/socketHandler.js';

const toIdStr = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return val.toString();
};

export const logActivity = async ({ workspace, project, actor, action, entityType, entityId, metadata = {} }) => {
  try {
    const activity = await ActivityLog.create({
      workspace,
      project,
      actor,
      action,
      entityType,
      entityId,
      metadata,
    });

    const populatedActivity = await activity.populate('actor', 'name email avatar');

    const projectIdStr = toIdStr(project);
    if (projectIdStr) {
      // Strictly scope project-related activity broadcasts to authorized project-room members
      broadcastProjectEvent(projectIdStr, 'activity:created', populatedActivity);
    } else if (workspace) {
      broadcastWorkspaceEvent(toIdStr(workspace), 'activity:created', populatedActivity);
    }
    return populatedActivity;
  } catch (error) {
    console.error('[ActivityLog Error]:', error.message);
  }
};
