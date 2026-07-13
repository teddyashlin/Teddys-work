// Interactive test - manual SSO login, then automated task creation

import { chromium } from "playwright";
import path from "path";
import os from "os";
import readline from "readline";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function askQuestion(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function interactiveTest() {
  console.log("🚀 Starting Interactive Task Automation Test...\n");
  console.log("📂 Using persistent browser context to preserve sessions...\n");

  const userDataDir = path.join(os.tmpdir(), "playwright-persistent-context");
  
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1920, height: 1080 },
  });
  
  const page = context.pages()[0] || await context.newPage();

  try {
    // Step 1: Navigate and login
    console.log("1️⃣ Navigating to the page...");
    await page.goto("https://zpr.zerone-consulting.com/Home/Attendance");
    await page.waitForTimeout(3000);

    console.log("\n⏸️  Please complete the SSO login in the browser if needed.");
    console.log("Once you see the Attendance page with the project dropdown, press Enter here...\n");
    
    await askQuestion("Press Enter when you're logged in and ready to continue...");

    // Step 2: Inspect the page structure
    console.log("\n🔍 Inspecting page elements...");
    
    // Check for project dropdown
    try {
      const projectDropdown = await page.locator("#ProjectSelect").count();
      if (projectDropdown > 0) {
        console.log("✅ Found ProjectSelect dropdown");
        
        // Get all options
        const options = await page.locator("#ProjectSelect option").allTextContents();
        console.log(`   Available projects (${options.length}):`);
        options.forEach((opt, idx) => {
          console.log(`   ${idx + 1}. ${opt}`);
        });
      }
    } catch (e) {
      console.log("❌ ProjectSelect dropdown not found");
    }

    // Check for + button
    try {
      const plusButtons = await page.locator('button:has-text("+")').count();
      console.log(`\n✅ Found ${plusButtons} button(s) with "+" text`);
      
      if (plusButtons > 0) {
        const firstButton = page.locator('button:has-text("+")').first();
        const buttonText = await firstButton.textContent();
        const isVisible = await firstButton.isVisible();
        console.log(`   First + button: "${buttonText}" (visible: ${isVisible})`);
      }
    } catch (e) {
      console.log("❌ No + buttons found");
    }

    console.log("\n\n");
    const proceed = await askQuestion("Would you like to proceed with automation? (y/n): ");
    
    if (proceed.toLowerCase() !== 'y') {
      console.log("Stopping here. Browser will stay open.");
      rl.close();
      return;
    }

    // Step 3: Select Project
    console.log("\n2️⃣ Selecting project...");
    await page.selectOption("#ProjectSelect", { label: "Remitra - Corerun - Operation" });
    await page.waitForTimeout(1500);
    console.log("✅ Project selected!");

    await askQuestion("\nPress Enter to create a test task...");

    // Step 4: Create a test task
    console.log("\n3️⃣ Creating test task...");
    
    // Click + button
    console.log("   Looking for + button...");
    const plusButton = page.locator('button:has-text("+")').first();
    await plusButton.click();
    console.log("   ✅ Clicked + button");

    await page.waitForTimeout(2000);

    // Check what dialog/modal appeared
    console.log("\n   Looking for dialog elements...");
    const dialogTitle = await page.locator('h4').allTextContents();
    console.log(`   Found headings: ${dialogTitle.join(', ')}`);

    // Look for task title field
    console.log("\n   Looking for Task Title field...");
    const taskTitleLabel = page.locator('label:has-text("Task Title")');
    if (await taskTitleLabel.count() > 0) {
      console.log("   ✅ Found Task Title label");
      const taskTitle = page.locator('label:has-text("Task Title")').locator('..').locator('textarea').first();
      await taskTitle.fill("Interactive Test Task");
      console.log("   ✅ Entered task title");
    }

    // Look for client task ID field
    console.log("\n   Looking for Client Task Id field...");
    const clientIdLabel = page.locator('label:has-text("Client Task Id")');
    if (await clientIdLabel.count() > 0) {
      console.log("   ✅ Found Client Task Id label");
      const clientTaskId = page.locator('label:has-text("Client Task Id")').locator('..').locator('input').first();
      await clientTaskId.fill("INT-TEST-001");
      console.log("   ✅ Entered client task ID");
    }

    await askQuestion("\nPress Enter to click Save...");

    // Click Save
    console.log("\n   Looking for Save button...");
    const saveButton = page.locator('button:has-text("Save")');
    if (await saveButton.count() > 0) {
      await saveButton.click();
      console.log("   ✅ Clicked Save");
    }

    await page.waitForTimeout(3000);

    console.log("\n🎉 Test completed!");
    console.log("\n📸 Taking screenshot...");
    await page.screenshot({ path: 'final-state.png', fullPage: true });
    console.log("   Screenshot saved to final-state.png");

    const keepOpen = await askQuestion("\nKeep browser open? (y/n): ");
    
    if (keepOpen.toLowerCase() !== 'y') {
      await context.close();
      console.log("🔒 Browser closed. Session saved for next run.");
    } else {
      console.log("Browser will stay open. Close manually when done.");
    }

  } catch (error) {
    console.error("\n❌ Error:", error.message);
    
    // Take screenshot
    try {
      const screenshotPath = `error-${Date.now()}.png`;
      await page.screenshot({ path: screenshotPath, fullPage: true });
      console.log(`📸 Error screenshot saved to ${screenshotPath}`);
    } catch (e) {}
    
    const keepOpen = await askQuestion("\nKeep browser open for inspection? (y/n): ");
    if (keepOpen.toLowerCase() !== 'y') {
      await context.close();
    }
  } finally {
    rl.close();
  }
}

interactiveTest().catch(console.error);
