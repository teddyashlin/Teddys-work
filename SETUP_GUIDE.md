# Task Automation MCP Server - Complete Setup Guide

## ✅ MCP Server Created Successfully!

Your MCP server has been built and is ready to use for automating task creation on ZPR Zerone Consulting.

## 📁 Project Structure

```
C:\Users\teddy.d\automation\
├── src/
│   └── index.ts          # MCP server implementation
├── build/                # Compiled JavaScript
├── package.json          # Dependencies
├── tsconfig.json         # TypeScript config
├── README.md            # Documentation
└── test.mjs             # Test script
```

## 🚀 How to Use

### Option 1: Use with Claude Desktop (Recommended)

1. **Add to Claude Desktop Config**

   Edit your Claude Desktop config file:
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`

   Add this configuration:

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

2. **Restart Claude Desktop**

3. **Use the Tools in Chat**

   You can now ask Claude to:
   
   ```
   "Create these tasks for me:
   - Task 1: Development Work (DEV-001)
   - Task 2: Code Review (CR-002)
   - Task 3: Testing (TEST-003)"
   ```

   Claude will:
   - Call `login` to open browser
   - Wait for you to authenticate via SSO
   - Call `select_project` 
   - Call `create_multiple_tasks` with your data
   - Call `close_browser` when done

### Option 2: Run Directly

```bash
cd C:\Users\teddy.d\automation
node build/index.js
```

## 🔧 Available MCP Tools

### 1. `login`
Opens browser and waits for SSO authentication.
```json
{}
```

### 2. `select_project`
Selects "Remitra - Corerun - Operation" from dropdown.
```json
{}
```

### 3. `create_task`
Creates a single task.
```json
{
  "title": "Task Title",
  "clientTaskId": "TASK-001"
}
```

### 4. `create_multiple_tasks`
Creates multiple tasks in one go.
```json
{
  "tasks": [
    {"title": "Development", "clientTaskId": "DEV-001"},
    {"title": "Testing", "clientTaskId": "TEST-002"}
  ]
}
```

### 5. `close_browser`
Closes browser and cleans up.
```json
{}
```

### 6. `screenshot`
Takes a screenshot for debugging.
```json
{
  "path": "screenshot.png"
}
```

## 📝 Typical Workflow

1. **Login**: Browser opens automatically, you login via SSO
2. **Select Project**: Automatically selects the project
3. **Create Tasks**: Provide your task data as an array
4. **Done**: Browser closes automatically

## 🎯 Example Usage in Claude

```
User: "I need to create 5 tasks:
1. Sprint Planning - PLAN-001
2. Daily Standup - MEET-001
3. Code Development - DEV-001
4. Unit Testing - TEST-001
5. Deployment - DEPLOY-001"

Claude will:
1. Use login tool → Browser opens for SSO
2. Use select_project tool → Project selected
3. Use create_multiple_tasks tool → All 5 tasks created
4. Use close_browser tool → Done!
```

## ⚙️ Configuration

The server is configured for:
- **URL**: https://zpr.zerone-consulting.com/Home/Attendance
- **Project**: Remitra - Corerun - Operation
- **Browser**: Chromium (non-headless for visibility)

## 🔍 Testing

Run the test script to verify:
```bash
node test.mjs
```

This will:
- Open browser
- Navigate to the site
- Wait for SSO login (you do this manually)
- Select project
- Create a test task
- Close browser

## ❗ Important Notes

1. **SSO Authentication**: You need to login manually in the browser window
2. **Browser Visibility**: Browser runs in visible mode so you can see what's happening
3. **Sequential Creation**: Tasks are created one by one with delays for stability
4. **Error Handling**: Each tool returns success/failure status

## 🐛 Troubleshooting

**Browser doesn't open**:
```bash
npx playwright install chromium
```

**TypeScript errors**:
```bash
npm run build
```

**Can't find tools in Claude**:
- Check config file path
- Restart Claude Desktop
- Check logs in Claude Desktop

## 📊 What Was Automated

✅ Microsoft SSO Login
✅ Project Selection (Remitra - Corerun - Operation)
✅ Task Creation (Title + Client Task ID)
✅ Multiple Task Creation
✅ Browser Management
✅ Error Handling
✅ Type Safety (TypeScript)
✅ MCP Protocol Integration

## 🎉 You're All Set!

The MCP server is ready to use. Just add it to your Claude Desktop config and start creating tasks through conversation!
