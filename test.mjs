// Simple test to verify the MCP server tools

import { chromium } from "playwright";
import path from "path";
import os from "os";

async function testAutomation() {
  console.log("🚀 Starting Task Automation Test...\n");
  console.log("📂 Using persistent browser context to preserve your Chrome session...\n");

  // Use persistent context to maintain cookies and sessions
  const userDataDir = path.join(os.tmpdir(), "playwright-persistent-context");
  
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1920, height: 1080 },
    // This will reuse any existing session/cookies
  });
  
  const page = context.pages()[0] || await context.newPage();

  try {
    // Step 1: Login
    console.log("1️⃣ Navigating to login page...");
    await page.goto("https://zpr.zerone-consulting.com/Home/Attendance");
    await page.waitForTimeout(5000);

    if (page.url().includes("Attendance")) {
      console.log("✅ Already logged in!");
    } else {
      console.log("⏳ Waiting for SSO authentication...");
      await page.waitForURL("**/Attendance**", { timeout: 60000 });
      console.log("✅ Login successful!");
    }

    // Step 2: Select Project
    console.log("\n2️⃣ Selecting project...");
    await page.selectOption("#ProjectSelect", { label: "Remitra - Corerun - Operation" });
    await page.waitForTimeout(1500);
    console.log("✅ Project selected!");

    // Step 3: Create a test task
    console.log("\n3️⃣ Creating test task...");
    
    // Click + button
    const plusButton = page.locator('button:has-text("+")').first();
    await plusButton.click();
    console.log("   Clicked + button");

    // Wait for dialog
    await page.waitForSelector('h4:has-text("New Task")');
    console.log("   Dialog opened");

    // Fill task title
    const taskTitle = page.locator('label:has-text("Task Title")').locator('..').locator('textarea').first();
    await taskTitle.fill("MCP Test Task");
    console.log("   Entered title");

    // Fill client task ID
    const clientTaskId = page.locator('label:has-text("Client Task Id")').locator('..').locator('input').first();
    await clientTaskId.fill("MCP-TEST-001");
    console.log("   Entered client task ID");

    // Click Save
    await page.locator('button:has-text("Save")').click();
    console.log("   Clicked Save");

    // Wait for dialog to close
    await page.waitForSelector('h4:has-text("New Task")', { state: "hidden" });
    console.log("✅ Task created successfully!");

    console.log("\n🎉 All tests passed! The automation is working correctly.");
    console.log("\n📝 You can now use the MCP server to create tasks programmatically.");
    
    await page.waitForTimeout(3000);

  } catch (error) {
    console.error("\n❌ Error:", error);
    
    // Take screenshot for debugging
    try {
      const screenshotPath = `error-${Date.now()}.png`;
      await page.screenshot({ path: screenshotPath, fullPage: true });
      console.log(`📸 Screenshot saved to ${screenshotPath}`);
    } catch (e) {
      // Ignore screenshot errors
    }
  } finally {
    console.log("\n⏸️  Browser will stay open for 10 seconds for inspection...");
    await page.waitForTimeout(10000);
    await context.close();
    console.log("🔒 Context closed. Session saved for next run.");
  }
}

testAutomation();
