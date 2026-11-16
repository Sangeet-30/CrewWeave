import ActivityLog from '../models/ActivityLog.js';

export const getWorkspaceActivity = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const { limit = 30, page = 1 } = req.query;

    const skip = (Number(page) - 1) * Number(limit);

    const [activities, total] = await Promise.all([
      ActivityLog.find({ workspace: workspaceId })
        .populate('actor', 'name email avatar')
        .populate('project', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      ActivityLog.countDocuments({ workspace: workspaceId }),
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
