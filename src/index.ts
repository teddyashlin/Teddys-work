#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { chromium, Browser, Page, BrowserContext } from "playwright";
import path from "path";
import os from "os";

// Task interface
interface Task {
  title: string;
  clientTaskId: string;
}

// Global browser instance
let context: BrowserContext | null = null;
let page: Page | null = null;

const PROJECT_URL = "https://zpr.zerone-consulting.com/Home/Attendance";
const PROJECT_NAME = "Remitra - Corerun - Operation";
const USER_DATA_DIR = path.join(os.tmpdir(), "mcp-playwright-session");

/**
 * Initialize browser with persistent context to preserve sessions
 */
async function initBrowser(): Promise<void> {
  if (!context) {
    // Use persistent context to keep cookies and sessions
    context = await chromium.launchPersistentContext(USER_DATA_DIR, {
      headless: false,
      viewport: { width: 1920, height: 1080 },
      slowMo: 100,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    });
  }

  if (!page) {
    // Use existing page if available, or create new one
    const pages = context.pages();
    page = pages.length > 0 ? pages[0] : await context.newPage();
  }
}

/**
 * Login to the application (Microsoft SSO)
 */
async function login(): Promise<{ success: boolean; message: string }> {
  try {
    await initBrowser();
    if (!page) throw new Error("Page not initialized");

    console.log("Navigating to login page...");
    await page.goto(PROJECT_URL, { waitUntil: "networkidle" });

    // Wait for either the attendance page or login page
    await page.waitForTimeout(3000);

    const currentUrl = page.url();
    console.log("Current URL:", currentUrl);

    // Check if already logged in
    if (currentUrl.includes("Attendance")) {
      return {
        success: true,
        message: "Already logged in via SSO",
      };
    }

    // If redirected to Microsoft login, wait for SSO to complete
    if (currentUrl.includes("login.microsoftonline.com")) {
      console.log("Waiting for SSO authentication...");
      
      // Wait for redirect back to the application (up to 60 seconds)
      await page.waitForURL("**/Attendance**", {
        timeout: 60000,
        waitUntil: "networkidle",
      });

      return {
        success: true,
        message: "SSO authentication completed successfully",
      };
    }

    return {
      success: true,
      message: "Login successful",
    };
  } catch (error) {
    return {
      success: false,
      message: `Login failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Select project from dropdown
 */
async function selectProject(): Promise<{ success: boolean; message: string }> {
  try {
    if (!page) throw new Error("Page not initialized. Please login first.");

    console.log(`Selecting project: ${PROJECT_NAME}`);

    // Wait for the project dropdown to be visible
    await page.waitForSelector("#ProjectSelect", { state: "visible" });

    // Select the project
    await page.selectOption("#ProjectSelect", { label: PROJECT_NAME });

    console.log("Project selected successfully");

    // Wait a moment for the page to update
    await page.waitForTimeout(1500);

    return {
      success: true,
      message: `Project "${PROJECT_NAME}" selected successfully`,
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to select project: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Create a single task
 */
async function createTask(task: Task): Promise<{ success: boolean; message: string }> {
  try {
    if (!page) throw new Error("Page not initialized. Please login first.");

    console.log(`Creating task: ${task.title}`);

    // Find and click the + button
    const plusButton = page.locator('button:has-text("+")').first();
    await plusButton.waitFor({ state: "visible", timeout: 10000 });
    await plusButton.click();

    console.log("Clicked + button");

    // Wait for the New Task dialog to appear
    await page.waitForSelector('h4:has-text("New Task")', { state: "visible", timeout: 10000 });

    console.log("New Task dialog opened");

    // Fill in the task title (textarea)
    const taskTitleField = page.locator('label:has-text("Task Title")').locator('..').locator('textarea').first();
    await taskTitleField.waitFor({ state: "visible" });
    await taskTitleField.fill(task.title);

    console.log(`Entered task title: ${task.title}`);

    // Fill in the client task ID
    const clientTaskIdField = page.locator('label:has-text("Client Task Id")').locator('..').locator('input').first();
    await clientTaskIdField.waitFor({ state: "visible" });
    await clientTaskIdField.fill(task.clientTaskId);

    console.log(`Entered client task ID: ${task.clientTaskId}`);

    // Click Save button
    const saveButton = page.locator('button:has-text("Save")');
    await saveButton.click();

    console.log("Clicked Save button");

    // Wait for the dialog to close
    await page.waitForSelector('h4:has-text("New Task")', { state: "hidden", timeout: 10000 });

    console.log("Task created successfully");

    // Small delay between tasks
    await page.waitForTimeout(1500);

    return {
      success: true,
      message: `Task "${task.title}" (${task.clientTaskId}) created successfully`,
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to create task: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Create multiple tasks
 */
async function createMultipleTasks(tasks: Task[]): Promise<{ success: boolean; message: string; results: Array<{ task: Task; success: boolean; message: string }> }> {
  const results: Array<{ task: Task; success: boolean; message: string }> = [];
  let successCount = 0;

  for (const task of tasks) {
    const result = await createTask(task);
    results.push({
      task,
      success: result.success,
      message: result.message,
    });

    if (result.success) {
      successCount++;
    }
  }

  return {
    success: successCount === tasks.length,
    message: `Created ${successCount} out of ${tasks.length} tasks`,
    results,
  };
}

/**
 * Close browser and save session
 */
async function closeBrowser(): Promise<{ success: boolean; message: string }> {
  try {
    if (page) {
      await page.close();
      page = null;
    }

    if (context) {
      await context.close();
      context = null;
    }

    return {
      success: true,
      message: "Browser closed successfully. Session saved for next use.",
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to close browser: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Take a screenshot
 */
async function takeScreenshot(path?: string): Promise<{ success: boolean; message: string }> {
  try {
    if (!page) throw new Error("Page not initialized");

    const screenshotPath = path || `screenshot-${Date.now()}.png`;
    await page.screenshot({ path: screenshotPath, fullPage: true });

    return {
      success: true,
      message: `Screenshot saved to ${screenshotPath}`,
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to take screenshot: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

// Define MCP tools
const tools: Tool[] = [
  {
    name: "login",
    description: "Login to the ZPR Zerone Consulting application using Microsoft SSO. The browser will open and wait for automatic SSO authentication.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "select_project",
    description: `Select the project "${PROJECT_NAME}" from the dropdown. Must be called after login and before creating tasks.`,
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "create_task",
    description: "Create a single task with the specified title and client task ID. The project must be selected first.",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "The title/name of the task to create",
        },
        clientTaskId: {
          type: "string",
          description: "The client task ID for the task",
        },
      },
      required: ["title", "clientTaskId"],
    },
  },
  {
    name: "create_multiple_tasks",
    description: "Create multiple tasks at once. Each task should have a title and clientTaskId. The project must be selected first.",
    inputSchema: {
      type: "object",
      properties: {
        tasks: {
          type: "array",
          description: "Array of tasks to create",
          items: {
            type: "object",
            properties: {
              title: {
                type: "string",
                description: "The title/name of the task",
              },
              clientTaskId: {
                type: "string",
                description: "The client task ID",
              },
            },
            required: ["title", "clientTaskId"],
          },
        },
      },
      required: ["tasks"],
    },
  },
  {
    name: "close_browser",
    description: "Close the browser and clean up resources. Call this when you're done with all automation tasks.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "screenshot",
    description: "Take a screenshot of the current page for debugging purposes.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Optional path where to save the screenshot. Defaults to screenshot-{timestamp}.png",
        },
      },
    },
  },
];

// Create MCP server
const server = new Server(
  {
    name: "task-automation-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools };
});

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    const { name, arguments: args } = request.params;

    switch (name) {
      case "login": {
        const result = await login();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "select_project": {
        const result = await selectProject();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "create_task": {
        if (!args || typeof args !== "object") {
          throw new Error("Invalid arguments");
        }

        const { title, clientTaskId } = args as { title: string; clientTaskId: string };
        
        if (!title || !clientTaskId) {
          throw new Error("Both title and clientTaskId are required");
        }

        const result = await createTask({ title, clientTaskId });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "create_multiple_tasks": {
        if (!args || typeof args !== "object") {
          throw new Error("Invalid arguments");
        }

        const { tasks } = args as { tasks: Task[] };
        
        if (!Array.isArray(tasks) || tasks.length === 0) {
          throw new Error("tasks must be a non-empty array");
        }

        const result = await createMultipleTasks(tasks);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "close_browser": {
        const result = await closeBrowser();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "screenshot": {
        const { path } = (args as { path?: string }) || {};
        const result = await takeScreenshot(path);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            success: false,
            error: error instanceof Error ? error.message : String(error),
          }, null, 2),
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Task Automation MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
