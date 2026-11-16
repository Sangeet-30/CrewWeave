/**
 * Client-Side CSV and JSON Export Utility for CrewWeave
 */

/**
 * Escapes fields for CSV format
 */
const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return '""';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
};

/**
 * Triggers a file download in the browser
 */
export const downloadFile = (content, filename, mimeType = 'text/csv;charset=utf-8;') => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Exports tasks list to CSV
 */
export const exportTasksToCsv = (tasks, projectName = 'CrewWeave') => {
  if (!tasks || !tasks.length) return false;

  const headers = ['Task Title', 'Status', 'Priority', 'Assignee', 'Reporter', 'Due Date', 'Labels', 'Completed At'];
  const rows = tasks.map((t) => [
    t.title || '',
    t.status || '',
    t.priority || '',
    t.assignee?.name || 'Unassigned',
    t.reporter?.name || '',
    t.dueDate ? new Date(t.dueDate).toLocaleDateString() : 'None',
    Array.isArray(t.labels) ? t.labels.join('; ') : '',
    t.completedAt ? new Date(t.completedAt).toLocaleDateString() : '',
  ]);

  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');

  const sanitizedName = projectName.replace(/[^a-z0-9_-]/gi, '_');
  const dateStr = new Date().toISOString().split('T')[0];
  downloadFile(csvContent, `${sanitizedName}_tasks_${dateStr}.csv`);
  return true;
};

/**
 * Exports projects list to CSV
 */
export const exportProjectsToCsv = (projects, workspaceName = 'CrewWeave') => {
  if (!projects || !projects.length) return false;

  const headers = ['Project Name', 'Status', 'Priority', 'Owner', 'Progress (%)', 'Total Tasks', 'Completed Tasks', 'Due Date'];
  const rows = projects.map((p) => [
    p.name || '',
    p.status || '',
    p.priority || '',
    p.owner?.name || '',
    p.progress || 0,
    p.totalTasks || 0,
    p.completedTasks || 0,
    p.dueDate ? new Date(p.dueDate).toLocaleDateString() : 'None',
  ]);

  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');

  const sanitizedName = workspaceName.replace(/[^a-z0-9_-]/gi, '_');
  const dateStr = new Date().toISOString().split('T')[0];
  downloadFile(csvContent, `${sanitizedName}_projects_${dateStr}.csv`);
  return true;
};
