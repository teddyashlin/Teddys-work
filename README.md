# Task Automation MCP Server

An MCP (Model Context Protocol) server that automates task creation on ZPR Zerone Consulting using Playwright.

## Features

- 🔐 Automatic Microsoft SSO authentication
- 📋 Project selection (Remitra - Corerun - Operation)
- ✨ Single and bulk task creation
- 🎯 Type-safe TypeScript implementation
- 🌐 Playwright for reliable browser automation
- 📸 Screenshot capability for debugging

## Installation

```bash
npm install
```

## Build

```bash
npm run build
```

## Run

```bash
npm start
```

## Development

```bash
npm run dev
```

## Available Tools

### 1. `login`
Login to the application using Microsoft SSO.
```json
{}
```

### 2. `select_project`
Select the "Remitra - Corerun - Operation" project.
```json
{}
```

### 3. `create_task`
Create a single task.
```json
{
  "title": "Task Title",
  "clientTaskId": "TASK-001"
}
```

### 4. `create_multiple_tasks`
Create multiple tasks at once.
```json
{
  "tasks": [
    {
      "title": "Task 1",
      "clientTaskId": "TASK-001"
    },
    {
      "title": "Task 2",
      "clientTaskId": "TASK-002"
    }
  ]
}
```

### 5. `close_browser`
Close the browser and clean up resources.
```json
{}
```

### 6. `screenshot`
Take a screenshot for debugging.
```json
{
  "path": "optional-screenshot-path.png"
}
```

## Usage Example

1. **Login**
   ```
   Call the "login" tool to open browser and authenticate via SSO
   ```

2. **Select Project**
   ```
   Call "select_project" to select the target project
   ```

3. **Create Tasks**
   ```
   Call "create_multiple_tasks" with your task data:
   {
     "tasks": [
       {"title": "Development Work", "clientTaskId": "DEV-001"},
       {"title": "Code Review", "clientTaskId": "CR-002"}
     ]
   }
   ```

4. **Close Browser**
   ```
   Call "close_browser" when done
   ```

## MCP Inspector

Test the server using the MCP Inspector:

```bash
npm run inspector
```

## Configuration in Claude Desktop

Add to your Claude Desktop config (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "task-automation": {
      "command": "node",
      "args": ["C:\\Users\\teddy.d\\automation\\build\\index.js"]
    }
  }
}
```

## Workflow

```
Login → Select Project → Create Tasks → Close Browser
```

## Error Handling

Each tool returns a response with:
- `success`: Boolean indicating if the operation succeeded
- `message`: Description of the result
- Additional data depending on the tool

## Notes

- Browser runs in non-headless mode by default for visibility
- SSO authentication happens automatically in the browser
- Tasks are created sequentially with delays to ensure stability
- Project dropdown ID: `ProjectSelect`
- Project name must match exactly: "Remitra - Corerun - Operation"
