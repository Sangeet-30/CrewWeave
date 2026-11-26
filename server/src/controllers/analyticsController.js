import mongoose from 'mongoose';
import Task, { TASK_STATUS } from '../models/Task.js';
import Project from '../models/Project.js';
import WorkspaceMember, { ROLE_RANKS } from '../models/WorkspaceMember.js';
import ActivityLog from '../models/ActivityLog.js';
import { getAccessibleProjectIds, checkProjectAccess } from '../utils/projectAuth.js';

const STATUS_LABELS = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  completed: 'Completed',
};

const formatStatusLabel = (status) =>
  STATUS_LABELS[status] || (status ? String(status).replace('_', ' ').replace(/\b\w/g, (l) => l.toUpperCase()) : 'Unknown');

export { getAccessibleProjectIds };

export const getDashboardMetrics = async (req, res, next) => {
  try {
    const { workspaceId } = req.query;

    if (!workspaceId) {
      return res.status(400).json({ success: false, message: 'Workspace ID is required' });
    }

    const wsObjectId = new mongoose.Types.ObjectId(workspaceId);
    const now = new Date();

    // Determine user rank in workspace
    let userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    if (!req.membership) {
      const membership = await WorkspaceMember.findOne({
        workspace: wsObjectId,
        user: req.user._id,
      });
      if (membership?.role) {
        userRank = ROLE_RANKS[membership.role] || 2;
      }
    }

    const accessibleProjectIds = await getAccessibleProjectIds(wsObjectId, req.user._id, userRank);
    const projectTaskMatch = accessibleProjectIds !== null
      ? { project: { $in: accessibleProjectIds } }
      : {};
    const projectDocMatch = accessibleProjectIds !== null
      ? { _id: { $in: accessibleProjectIds } }
      : {};

    const [
      totalProjects,
      activeProjects,
      totalTasks,
      completedTasks,
      overdueTasks,
      myAssignedTasks,
      statusDistribution,
      priorityDistribution,
      upcomingDeadlines,
      recentActivity,
      projectProgress,
      teamWorkload,
      weeklyCompletion,
    ] = await Promise.all([
      // Total Projects
      Project.countDocuments({ workspace: wsObjectId, isArchived: false, ...projectDocMatch }),

      // Active Projects
      Project.countDocuments({ workspace: wsObjectId, isArchived: false, status: 'in_progress', ...projectDocMatch }),

      // Total Tasks
      Task.countDocuments({ workspace: wsObjectId, ...projectTaskMatch }),

      // Completed Tasks
      Task.countDocuments({ workspace: wsObjectId, status: TASK_STATUS.COMPLETED, ...projectTaskMatch }),

      // Overdue Tasks (dueDate < now and not completed)
      Task.countDocuments({
        workspace: wsObjectId,
        status: { $ne: TASK_STATUS.COMPLETED },
        dueDate: { $lt: now },
        ...projectTaskMatch,
      }),

      // My Assigned Tasks
      Task.countDocuments({
        workspace: wsObjectId,
        assignee: req.user._id,
        status: { $ne: TASK_STATUS.COMPLETED },
        ...projectTaskMatch,
      }),

      // Task Status Distribution
      Task.aggregate([
        { $match: { workspace: wsObjectId, ...projectTaskMatch } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),

      // Task Priority Distribution
      Task.aggregate([
        { $match: { workspace: wsObjectId, ...projectTaskMatch } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),

      // Upcoming Deadlines (due in future, not completed)
      Task.find({
        workspace: wsObjectId,
        status: { $ne: TASK_STATUS.COMPLETED },
        dueDate: { $gte: now },
        ...projectTaskMatch,
      })
        .populate('project', 'name')
        .populate('assignee', 'name avatar')
        .sort({ dueDate: 1 })
        .limit(6),

      // Recent Activity
      ActivityLog.find({
        workspace: wsObjectId,
        ...(accessibleProjectIds !== null
          ? {
              $or: [
                { project: { $in: accessibleProjectIds } },
                { actor: req.user._id },
                { project: null },
                { project: { $exists: false } },
              ],
            }
          : {}),
      })
        .populate('actor', 'name avatar email')
        .populate('project', 'name')
        .sort({ createdAt: -1 })
        .limit(10),

      // Project Progress
      Project.find({ workspace: wsObjectId, isArchived: false, ...projectDocMatch })
        .limit(6)
        .lean(),

      // Team Workload
      Task.aggregate([
        { $match: { workspace: wsObjectId, assignee: { $ne: null }, ...projectTaskMatch } },
        {
          $group: {
            _id: '$assignee',
            totalTasks: { $sum: 1 },
            completedTasks: {
              $sum: { $cond: [{ $eq: ['$status', TASK_STATUS.COMPLETED] }, 1, 0] },
            },
            pendingTasks: {
              $sum: { $cond: [{ $ne: ['$status', TASK_STATUS.COMPLETED] }, 1, 0] },
            },
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'user',
          },
        },
        { $unwind: '$user' },
        {
          $lookup: {
            from: 'workspacemembers',
            let: { uId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$user', '$$uId'] },
                      { $eq: ['$workspace', wsObjectId] },
                    ],
                  },
                },
              },
            ],
            as: 'memberInfo',
          },
        },
        {
          $unwind: {
            path: '$memberInfo',
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $project: {
            userId: '$_id',
            name: '$user.name',
            avatar: '$user.avatar',
            role: { $ifNull: ['$memberInfo.role', 'Member'] },
            totalTasks: 1,
            completedTasks: 1,
            pendingTasks: 1,
          },
        },
      ]),

      // Weekly Completion trend (last 7 days)
      Task.aggregate([
        {
          $match: {
            workspace: wsObjectId,
            completedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
            status: TASK_STATUS.COMPLETED,
            ...projectTaskMatch,
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } },
            completed: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    // Enhance Project Progress with calculated percentages
    const enhancedProjectProgress = await Promise.all(
      projectProgress.map(async (p) => {
        const [total, comp] = await Promise.all([
          Task.countDocuments({ project: p._id }),
          Task.countDocuments({ project: p._id, status: TASK_STATUS.COMPLETED }),
        ]);
        return {
          _id: p._id,
          name: p.name,
          progress: total > 0 ? Math.round((comp / total) * 100) : 0,
          totalTasks: total,
          completedTasks: comp,
        };
      })
    );

    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    res.json({
      success: true,
      data: {
        summary: {
          totalProjects,
          activeProjects,
          totalTasks,
          completedTasks,
          overdueTasks,
          myAssignedTasks,
          completionRate,
        },
        statusDistribution: statusDistribution.map((s) => ({
          name: formatStatusLabel(s._id),
          value: s.count,
          status: s._id,
        })),
        priorityDistribution: priorityDistribution.map((p) => ({
          name: p._id.charAt(0).toUpperCase() + p._id.slice(1),
          value: p.count,
          priority: p._id,
        })),
        upcomingDeadlines,
        recentActivity,
        projectProgress: enhancedProjectProgress,
        teamWorkload,
        weeklyCompletion,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceAnalytics = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const wsObjectId = new mongoose.Types.ObjectId(workspaceId);
    const now = new Date();

    // Determine user rank in workspace
    let userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    if (!req.membership) {
      const membership = await WorkspaceMember.findOne({
        workspace: wsObjectId,
        user: req.user._id,
      });
      if (membership?.role) {
        userRank = ROLE_RANKS[membership.role] || 2;
      }
    }

    const accessibleProjectIds = await getAccessibleProjectIds(wsObjectId, req.user._id, userRank);
    const projectTaskMatch = accessibleProjectIds !== null
      ? { project: { $in: accessibleProjectIds } }
      : {};
    const projectDocMatch = accessibleProjectIds !== null
      ? { _id: { $in: accessibleProjectIds } }
      : {};

    const [
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
      statusBreakdown,
      priorityBreakdown,
      teamWorkload,
      projectsSummary,
      monthlyProductivity,
    ] = await Promise.all([
      Task.countDocuments({ workspace: wsObjectId, ...projectTaskMatch }),
      Task.countDocuments({ workspace: wsObjectId, status: TASK_STATUS.COMPLETED, ...projectTaskMatch }),
      Task.countDocuments({ workspace: wsObjectId, status: { $ne: TASK_STATUS.COMPLETED }, ...projectTaskMatch }),
      Task.countDocuments({
        workspace: wsObjectId,
        status: { $ne: TASK_STATUS.COMPLETED },
        dueDate: { $lt: now },
        ...projectTaskMatch,
      }),

      Task.aggregate([
        { $match: { workspace: wsObjectId, ...projectTaskMatch } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),

      Task.aggregate([
        { $match: { workspace: wsObjectId, ...projectTaskMatch } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),

      Task.aggregate([
        { $match: { workspace: wsObjectId, assignee: { $ne: null }, ...projectTaskMatch } },
        {
          $group: {
            _id: '$assignee',
            totalTasks: { $sum: 1 },
            completedTasks: {
              $sum: { $cond: [{ $eq: ['$status', TASK_STATUS.COMPLETED] }, 1, 0] },
            },
            pendingTasks: {
              $sum: { $cond: [{ $ne: ['$status', TASK_STATUS.COMPLETED] }, 1, 0] },
            },
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'user',
          },
        },
        { $unwind: '$user' },
        {
          $lookup: {
            from: 'workspacemembers',
            let: { uId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$user', '$$uId'] },
                      { $eq: ['$workspace', wsObjectId] },
                    ],
                  },
                },
              },
            ],
            as: 'memberInfo',
          },
        },
        {
          $unwind: {
            path: '$memberInfo',
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $project: {
            userId: '$_id',
            name: '$user.name',
            avatar: '$user.avatar',
            role: { $ifNull: ['$memberInfo.role', 'Member'] },
            totalTasks: 1,
            completedTasks: 1,
            pendingTasks: 1,
          },
        },
      ]),

      Project.find({ workspace: wsObjectId, isArchived: false, ...projectDocMatch }).lean(),

      // Monthly productivity (tasks created vs completed per month over last 6 months)
      Task.aggregate([
        {
          $match: {
            workspace: wsObjectId,
            createdAt: { $gte: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000) },
            ...projectTaskMatch,
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            created: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', TASK_STATUS.COMPLETED] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const projectProgress = await Promise.all(
      projectsSummary.map(async (p) => {
        const [total, comp] = await Promise.all([
          Task.countDocuments({ project: p._id }),
          Task.countDocuments({ project: p._id, status: TASK_STATUS.COMPLETED }),
        ]);
        return {
          _id: p._id,
          name: p.name,
          status: p.status,
          totalTasks: total,
          completedTasks: comp,
          progress: total > 0 ? Math.round((comp / total) * 100) : 0,
        };
      })
    );

    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    res.json({
      success: true,
      data: {
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        completionRate,
        statusBreakdown: statusBreakdown.map((s) => ({
          _id: s._id,
          status: s._id,
          name: formatStatusLabel(s._id),
          count: s.count,
        })),
        priorityBreakdown: priorityBreakdown.map((p) => ({
          _id: p._id,
          priority: p._id,
          name: p._id.charAt(0).toUpperCase() + p._id.slice(1),
          count: p.count,
        })),
        teamWorkload,
        projectProgress,
        monthlyProductivity,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getProjectAnalytics = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const projObjectId = new mongoose.Types.ObjectId(projectId);
    const now = new Date();

    const access = await checkProjectAccess(projObjectId, req.user._id, req.membership);
    if (!access.found) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to this project analytics.',
      });
    }

    const [
      totalTasks,
      completedTasks,
      overdueTasks,
      statusBreakdown,
      priorityBreakdown,
      recentActivity,
    ] = await Promise.all([
      Task.countDocuments({ project: projObjectId }),
      Task.countDocuments({ project: projObjectId, status: TASK_STATUS.COMPLETED }),
      Task.countDocuments({
        project: projObjectId,
        status: { $ne: TASK_STATUS.COMPLETED },
        dueDate: { $lt: now },
      }),
      Task.aggregate([
        { $match: { project: projObjectId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { project: projObjectId } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      ActivityLog.find({ project: projObjectId })
        .populate('actor', 'name avatar')
        .sort({ createdAt: -1 })
        .limit(10),
    ]);

    res.json({
      success: true,
      data: {
        totalTasks,
        completedTasks,
        overdueTasks,
        progress: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
        statusBreakdown: statusBreakdown.map((s) => ({
          _id: s._id,
          status: s._id,
          name: formatStatusLabel(s._id),
          count: s.count,
        })),
        priorityBreakdown: priorityBreakdown.map((p) => ({
          _id: p._id,
          priority: p._id,
          name: p._id.charAt(0).toUpperCase() + p._id.slice(1),
          count: p.count,
        })),
        recentActivity,
      },
    });
  } catch (error) {
    next(error);
  }
};
