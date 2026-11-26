import ActivityLog from '../models/ActivityLog.js';
import { ROLE_RANKS } from '../models/WorkspaceMember.js';
import { checkProjectAccess, getAccessibleProjectIds } from '../utils/projectAuth.js';

export const getWorkspaceActivity = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const { limit = 30, page = 1 } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    const accessibleProjectIds = await getAccessibleProjectIds(workspaceId, req.user._id, userRank, {
      includeArchived: true,
    });

    const query = { workspace: workspaceId };
    if (accessibleProjectIds !== null) {
      query.$or = [
        { project: { $in: accessibleProjectIds } },
        { project: null },
        { project: { $exists: false } },
      ];
    }

    const [activities, total] = await Promise.all([
      ActivityLog.find(query)
        .populate('actor', 'name email avatar')
        .populate('project', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      ActivityLog.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: {
        activities,
        total,
        page: Number(page),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getProjectActivity = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const { limit = 30, page = 1 } = req.query;

    const access = await checkProjectAccess(projectId, req.user._id, req.membership);
    if (!access.found) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to view activity for this project.',
      });
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [activities, total] = await Promise.all([
      ActivityLog.find({ project: projectId })
        .populate('actor', 'name email avatar')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      ActivityLog.countDocuments({ project: projectId }),
    ]);

    res.json({
      success: true,
      data: {
        activities,
        total,
        page: Number(page),
      },
    });
  } catch (error) {
    next(error);
  }
};
