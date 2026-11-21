import TaskDependency from '../models/TaskDependency.js';
import Task from '../models/Task.js';
import Project from '../models/Project.js';
import { ROLE_RANKS } from '../models/WorkspaceMember.js';
import { logActivity } from '../services/activityService.js';
import { broadcastWorkspaceEvent } from '../sockets/socketHandler.js';

// Recursive check for circular dependencies
async function checkCircularDependency(currentTaskId, targetTaskId, visited = new Set()) {
  if (currentTaskId.toString() === targetTaskId.toString()) {
    return true;
  }
  if (visited.has(currentTaskId.toString())) {
    return false;
  }
  visited.add(currentTaskId.toString());

  // Find all tasks that currentTaskId depends on
  const deps = await TaskDependency.find({ task: currentTaskId });
  for (const dep of deps) {
    if (await checkCircularDependency(dep.dependsOnTask, targetTaskId, visited)) {
      return true;
    }
  }
  return false;
}

export const getDependencies = async (req, res, next) => {
  try {
    const { taskId } = req.params;

    const dependencies = await TaskDependency.find({
      $or: [{ task: taskId }, { dependsOnTask: taskId }],
    })
      .populate('task', 'title status priority')
      .populate('dependsOnTask', 'title status priority');

    res.json({
      success: true,
      data: dependencies,
    });
  } catch (error) {
    next(error);
  }
};

export const createDependency = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { dependsOnTaskId, dependencyType } = req.body;

    if (taskId === dependsOnTaskId) {
      return res.status(400).json({
        success: false,
        message: 'A task cannot depend on itself.',
      });
    }

    const [task, targetTask] = await Promise.all([
      Task.findById(taskId),
      Task.findById(dependsOnTaskId),
    ]);

    if (!task || !targetTask) {
      return res.status(404).json({
        success: false,
        message: 'One or both tasks not found.',
      });
    }

    const project = await Project.findById(task.project);
    if (project && project.status === 'completed') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot add dependencies for tasks in a completed project. Reopen the project first.',
      });
    }

    const isCreator = task.reporter && task.reporter.toString() === req.user._id.toString();
    const isAssignee = task.assignee && task.assignee.toString() === req.user._id.toString();
    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;

    if (!isCreator && !isAssignee && userRank < 3) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the task creator, assignee, or team leadership can add dependencies.',
      });
    }

    // Check if dependency already exists
    const existing = await TaskDependency.findOne({
      task: taskId,
      dependsOnTask: dependsOnTaskId,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'This dependency relationship already exists.',
      });
    }

    // Check for circular dependency: does targetTask already depend on taskId (directly or transitively)?
    const isCircular = await checkCircularDependency(dependsOnTaskId, taskId);
    if (isCircular) {
      return res.status(400).json({
        success: false,
        message: 'Circular dependency detected. This relationship would create an infinite loop.',
      });
    }

    const dependency = await TaskDependency.create({
      workspace: task.workspace,
      task: taskId,
      dependsOnTask: dependsOnTaskId,
      dependencyType: dependencyType || 'blocks',
    });

    const populated = await dependency.populate([
      { path: 'task', select: 'title status priority' },
      { path: 'dependsOnTask', select: 'title status priority' },
    ]);

    await logActivity({
      workspace: task.workspace,
      project: task.project,
      actor: req.user._id,
      action: `added dependency: "${task.title}" ${dependencyType || 'blocks'} "${targetTask.title}"`,
      entityType: 'dependency',
      entityId: dependency._id,
    });

    broadcastWorkspaceEvent(task.workspace.toString(), 'dependency:created', populated);

    res.status(201).json({
      success: true,
      message: 'Dependency created successfully.',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDependency = async (req, res, next) => {
  try {
    const { dependencyId } = req.params;

    const dependency = await TaskDependency.findById(dependencyId);
    if (!dependency) {
      return res.status(404).json({ success: false, message: 'Dependency not found.' });
    }

    const task = await Task.findById(dependency.task);
    const project = task ? await Project.findById(task.project) : null;
    if (project && project.status === 'completed') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot remove dependencies from a completed project. Reopen the project first.',
      });
    }
    const isCreator = task?.reporter && task.reporter.toString() === req.user._id.toString();
    const isAssignee = task?.assignee && task.assignee.toString() === req.user._id.toString();
    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;

    if (!isCreator && !isAssignee && userRank < 3) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the task creator, assignee, or team leadership can remove dependencies.',
      });
    }

    await TaskDependency.deleteOne({ _id: dependencyId });

    broadcastWorkspaceEvent(dependency.workspace.toString(), 'dependency:deleted', {
      dependencyId,
      taskId: dependency.task,
      dependsOnTask: dependency.dependsOnTask,
    });

    res.json({
      success: true,
      message: 'Dependency removed successfully.',
    });
  } catch (error) {
    next(error);
  }
};
