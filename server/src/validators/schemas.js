import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(70),
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(1, 'Password is required'),
    rememberMe: z.boolean().optional(),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().email('Please enter a valid email address'),
  }),
});

export const resetPasswordSchema = z.object({
  params: z.object({
    token: z.string().min(1, 'Reset token is required'),
  }),
  body: z.object({
    password: z.string().min(6, 'Password must be at least 6 characters'),
  }),
});

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(70).optional(),
    bio: z.string().max(300).optional(),
    avatar: z.string().optional(),
    preferences: z.object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      language: z.string().optional(),
    }).optional(),
    notificationPreferences: z.object({
      emailNotifications: z.boolean().optional(),
      inAppNotifications: z.boolean().optional(),
      deadlineReminders: z.boolean().optional(),
    }).optional(),
  }),
});

export const updatePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(6, 'New password must be at least 6 characters'),
  }),
});

export const workspaceCreateSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Workspace name must be at least 2 characters').max(80),
    description: z.string().max(500).optional().default(''),
    logo: z.string().optional(),
  }),
});

export const workspaceUpdateSchema = z.object({
  params: z.object({
    workspaceId: z.string().min(1),
  }),
  body: z.object({
    name: z.string().min(2).max(80).optional(),
    description: z.string().max(500).optional(),
    logo: z.string().optional(),
    settings: z.object({
      brandColor: z.string().optional(),
      defaultRole: z.enum(['Admin', 'Manager', 'Member', 'Viewer']).optional(),
      allowMemberInvites: z.boolean().optional(),
    }).optional(),
  }),
});

export const inviteMemberSchema = z.object({
  params: z.object({
    workspaceId: z.string().min(1),
  }),
  body: z.object({
    email: z.string().email('Valid email is required'),
    role: z.enum(['Admin', 'Manager', 'Team-leader', 'Team Leader', 'Member', 'Viewer']).default('Member'),
  }),
});

export const updateMemberRoleSchema = z.object({
  params: z.object({
    workspaceId: z.string().min(1),
    memberId: z.string().min(1),
  }),
  body: z.object({
    role: z.enum(['Admin', 'Manager', 'Team-leader', 'Team Leader', 'Member', 'Viewer']),
  }),
});

export const projectCreateSchema = z.object({
  params: z.object({
    workspaceId: z.string().min(1),
  }),
  body: z.object({
    name: z.string().min(2, 'Project name is required').max(100),
    description: z.string().max(1000).optional().default(''),
    coverImage: z.string().optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
    status: z.enum(['planning', 'in_progress', 'on_hold', 'completed', 'archived']).optional().default('in_progress'),
    members: z.array(z.string()).optional().default([]),
    manager: z.string().optional(),
    managers: z.array(z.string()).optional(),
    startDate: z.string().optional(),
    dueDate: z.string().optional().nullable(),
  }),
});

export const projectUpdateSchema = z.object({
  params: z.object({
    projectId: z.string().min(1),
  }),
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    description: z.string().max(1000).optional(),
    coverImage: z.string().optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    status: z.enum(['planning', 'in_progress', 'on_hold', 'completed', 'archived']).optional(),
    members: z.array(z.string()).optional(),
    manager: z.string().optional(),
    managers: z.array(z.string()).optional(),
    startDate: z.string().optional(),
    dueDate: z.string().optional().nullable(),
    isArchived: z.boolean().optional(),
  }),
});

export const taskCreateSchema = z.object({
  params: z.object({
    projectId: z.string().min(1),
  }),
  body: z.object({
    title: z.string().min(2, 'Title is required').max(200),
    description: z.string().max(5000).optional().default(''),
    status: z.enum(['todo', 'in_progress', 'in_review', 'completed']).optional().default('todo'),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
    assignee: z.string().min(1).optional(),
    labels: z.array(z.string()).optional().default([]),
    startDate: z.string().optional().nullable(),
    dueDate: z.string().optional().nullable(),
    order: z.number().optional(),
  }),
});

export const taskUpdateSchema = z.object({
  params: z.object({
    taskId: z.string().min(1),
  }),
  body: z.object({
    title: z.string().min(2).max(200).optional(),
    description: z.string().max(5000).optional(),
    status: z.enum(['todo', 'in_progress', 'in_review', 'completed']).optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    assignee: z.string().min(1).optional(),
    labels: z.array(z.string()).optional(),
    startDate: z.string().optional().nullable(),
    dueDate: z.string().optional().nullable(),
    order: z.number().optional(),
  }),
});

export const taskMoveSchema = z.object({
  params: z.object({
    taskId: z.string().min(1),
  }),
  body: z.object({
    status: z.enum(['todo', 'in_progress', 'in_review', 'completed']),
    order: z.number(),
  }),
});

export const commentCreateSchema = z.object({
  params: z.object({
    taskId: z.string().min(1),
  }),
  body: z.object({
    content: z.string().min(1, 'Comment text is required').max(3000),
    mentions: z.array(z.string()).optional().default([]),
    attachments: z.array(z.object({
      name: z.string(),
      url: z.string(),
      publicId: z.string().optional(),
      size: z.number().optional(),
    })).optional().default([]),
  }),
});

export const dependencyCreateSchema = z.object({
  params: z.object({
    taskId: z.string().min(1),
  }),
  body: z.object({
    dependsOnTaskId: z.string().min(1, 'Target dependent task ID is required'),
    dependencyType: z.enum(['blocks', 'blocked_by', 'relates_to']).optional().default('blocks'),
  }),
});
