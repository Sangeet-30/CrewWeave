import ActivityLog from '../models/ActivityLog.js';
import { broadcastWorkspaceEvent } from '../sockets/socketHandler.js';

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

    broadcastWorkspaceEvent(workspace.toString(), 'activity:created', populatedActivity);
    return populatedActivity;
  } catch (error) {
    console.error('[ActivityLog Error]:', error.message);
  }
};
