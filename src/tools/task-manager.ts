/**
 * BharathBuild - Task Management System
 *
 * Provides todo list functionality for tracking progress on complex tasks
 */

import * as fs from 'fs';
import * as path from 'path';
import { Tool, ToolResult, getToolContext } from './types';
import { config } from '../config/settings';

export interface Task {
  id: string;
  content: string;
  status: 'pending' | 'in_progress' | 'completed';
  createdAt: string;
  updatedAt: string;
}

export interface TaskList {
  tasks: Task[];
  sessionId: string;
  createdAt: string;
}

// In-memory task storage (persisted to file)
let currentTaskList: TaskList | null = null;

function getTaskFilePath(): string {
  return path.join(config.configDir, 'current-tasks.json');
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

function loadTasks(): TaskList {
  if (currentTaskList) {
    return currentTaskList;
  }

  const filePath = getTaskFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      currentTaskList = JSON.parse(content);
      return currentTaskList!;
    }
  } catch (error) {
    // Ignore errors, create new list
  }

  currentTaskList = {
    tasks: [],
    sessionId: generateId(),
    createdAt: new Date().toISOString(),
  };
  return currentTaskList;
}

function saveTasks(): void {
  if (!currentTaskList) return;

  const filePath = getTaskFilePath();
  try {
    fs.writeFileSync(filePath, JSON.stringify(currentTaskList, null, 2));
  } catch (error) {
    console.error('Failed to save tasks:', error);
  }
}

export const taskWriteTool: Tool = {
  name: 'TaskWrite',
  description: 'Create or update a todo list to track progress on complex tasks. Use this to plan and track multi-step operations.',
  inputSchema: {
    type: 'object',
    properties: {
      tasks: {
        type: 'array',
        description: 'Array of tasks with content and status',
        items: {
          type: 'object',
        },
      },
    },
    required: ['tasks'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const tasksInput = input.tasks as Array<{
      content: string;
      status: 'pending' | 'in_progress' | 'completed';
    }>;

    try {
      const taskList = loadTasks();
      const now = new Date().toISOString();

      // Replace all tasks with new ones
      taskList.tasks = tasksInput.map((t, index) => ({
        id: generateId(),
        content: t.content,
        status: t.status || 'pending',
        createdAt: now,
        updatedAt: now,
      }));

      saveTasks();

      const summary = taskList.tasks
        .map((t, i) => {
          const statusIcon = t.status === 'completed' ? '✓' : t.status === 'in_progress' ? '►' : '○';
          return `  ${statusIcon} ${t.content}`;
        })
        .join('\n');

      return {
        success: true,
        output: `Task list updated (${taskList.tasks.length} tasks):\n${summary}`,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Failed to update tasks: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

export const taskReadTool: Tool = {
  name: 'TaskRead',
  description: 'Read the current todo list to see task progress.',
  inputSchema: {
    type: 'object',
    properties: {},
  },
  execute: async (): Promise<ToolResult> => {
    try {
      const taskList = loadTasks();

      if (taskList.tasks.length === 0) {
        return {
          success: true,
          output: 'No tasks in the current list.',
        };
      }

      const summary = taskList.tasks
        .map((t, i) => {
          const statusIcon = t.status === 'completed' ? '✓' : t.status === 'in_progress' ? '►' : '○';
          return `  ${i + 1}. [${statusIcon}] ${t.content}`;
        })
        .join('\n');

      const completed = taskList.tasks.filter((t) => t.status === 'completed').length;
      const inProgress = taskList.tasks.filter((t) => t.status === 'in_progress').length;
      const pending = taskList.tasks.filter((t) => t.status === 'pending').length;

      return {
        success: true,
        output: `Task List (${completed}/${taskList.tasks.length} completed):\n${summary}\n\nStatus: ${completed} done, ${inProgress} in progress, ${pending} pending`,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Failed to read tasks: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

// Helper functions for programmatic access
export function getTasks(): Task[] {
  return loadTasks().tasks;
}

export function clearTasks(): void {
  currentTaskList = {
    tasks: [],
    sessionId: generateId(),
    createdAt: new Date().toISOString(),
  };
  saveTasks();
}

export function addTask(content: string, status: Task['status'] = 'pending'): Task {
  const taskList = loadTasks();
  const task: Task = {
    id: generateId(),
    content,
    status,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  taskList.tasks.push(task);
  saveTasks();
  return task;
}

export function updateTaskStatus(id: string, status: Task['status']): boolean {
  const taskList = loadTasks();
  const task = taskList.tasks.find((t) => t.id === id);
  if (task) {
    task.status = status;
    task.updatedAt = new Date().toISOString();
    saveTasks();
    return true;
  }
  return false;
}
