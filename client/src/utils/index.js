import { clsx } from 'clsx';

export function cn(...inputs) {
  return clsx(inputs);
}

export function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isTaskOverdue(task) {
  if (!task || !task.dueDate || task.status === 'completed') return false;
  const due = new Date(task.dueDate);
  if (isNaN(due.getTime())) return false;

  const isMidnight = due.getUTCHours() === 0 && due.getUTCMinutes() === 0 && due.getUTCSeconds() === 0;
  if (isMidnight) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    return today > dueDay;
  }

  return due.getTime() < Date.now();
}

export function getTodayDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DEFAULT_PROJECT_COVER = '/assets/images/default-project-cover.svg';

export function isProjectOverdue(project) {
  if (!project || !project.dueDate || project.status === 'completed') return false;
  const due = new Date(project.dueDate);
  if (isNaN(due.getTime())) return false;

  const isMidnight = due.getUTCHours() === 0 && due.getUTCMinutes() === 0 && due.getUTCSeconds() === 0;
  if (isMidnight) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    return today > dueDay;
  }

  return due.getTime() < Date.now();
}
