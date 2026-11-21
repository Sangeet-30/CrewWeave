import Task, { TASK_STATUS } from '../models/Task.js';
import Notification from '../models/Notification.js';
import { createNotification } from '../services/notificationService.js';

export const runDeadlineReminderCheck = async () => {
  try {
    const now = new Date();
    const in24Hours = new Date(Date.now() + 24 * 60 * 60 * 1000);

    // 1. Find upcoming tasks due within 24 hours that are not completed
    const upcomingTasks = await Task.find({
      dueDate: { $gte: now, $lte: in24Hours },
      status: { $ne: TASK_STATUS.COMPLETED },
      assignee: { $ne: null },
    });

    for (const task of upcomingTasks) {
      // Check if reminder was already sent in last 24h to prevent duplicates
      const alreadyNotified = await Notification.findOne({
        recipient: task.assignee,
        'relatedEntity.taskId': task._id,
        type: 'task_deadline_approaching',
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      });

      if (!alreadyNotified) {
        await createNotification({
          recipient: task.assignee,
          workspace: task.workspace,
          type: 'task_deadline_approaching',
          title: 'Task Deadline Approaching',
          message: `Task "${task.title}" is due soon (${task.dueDate.toLocaleDateString()}).`,
          relatedEntity: {
            entityType: 'task',
            entityId: task._id,
            projectId: task.project,
            taskId: task._id,
          },
        });
      }
    }

    // 2. Find overdue tasks
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const overdueTasks = await Task.find({
      dueDate: { $lt: now },
      status: { $ne: TASK_STATUS.COMPLETED },
      assignee: { $ne: null },
    });

    for (const task of overdueTasks) {
      const due = new Date(task.dueDate);
      const isMidnight = due.getUTCHours() === 0 && due.getUTCMinutes() === 0 && due.getUTCSeconds() === 0;
      if (isMidnight && due >= startOfToday) {
        continue; // Still due today, not overdue yet
      }

      const assigneeId = (task.assignee?._id || task.assignee).toString();
      const alreadyNotified = await Notification.findOne({
        recipient: assigneeId,
        'relatedEntity.taskId': task._id,
        type: 'task_overdue',
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      });

      if (!alreadyNotified) {
        await createNotification({
          recipient: assigneeId,
          workspace: task.workspace,
          type: 'task_overdue',
          title: 'Task Overdue',
          message: `Task "${task.title}" is overdue! Please update status or reschedule.`,
          relatedEntity: {
            entityType: 'task',
            entityId: task._id,
            projectId: task.project,
            taskId: task._id,
          },
        });
      }
    }
  } catch (error) {
    console.error('[Deadline Reminder Job Error]:', error.message);
  }
};

export const startDeadlineReminderScheduler = (intervalMs = 5 * 60 * 1000) => {
  // Run once shortly after startup, then at periodic interval
  setTimeout(() => runDeadlineReminderCheck(), 5000);
  return setInterval(() => runDeadlineReminderCheck(), intervalMs);
};
