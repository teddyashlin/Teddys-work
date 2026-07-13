import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

public class A11Question {

    public static void main(String[] args) throws InterruptedException {

        // Open browser
        WebDriver driver = new ChromeDriver();
        driver.manage().window().maximize();

        // Go to the site
        driver.get("http://192.168.231.3/app.publish/");
        Thread.sleep(2000);

        // Click on Login page (li[4] in nav)
        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[4]/a")).click();
        Thread.sleep(2000);

        System.out.println("Login page loaded");

        // Use random (invalid) username and password
        String randomUsername = "invalidUser123";
        String randomPassword = "wrongPass456";

        driver.findElement(By.id("Username")).sendKeys(randomUsername);
        driver.findElement(By.id("Password")).sendKeys(randomPassword);

        System.out.println("Invalid credentials entered:");
        System.out.println("  Username: " + randomUsername);
        System.out.println("  Password: " + randomPassword);

        // Click login button
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // Check that login did NOT succeed
        String pageText = driver.findElement(By.tagName("body")).getText();

        System.out.println("\n--- Invalid Login Check ---");

        // Login should fail - no dashboard links
        if (!pageText.contains("Logout") && !pageText.contains("Employees")) {
            System.out.println("PASS: Login correctly failed for invalid credentials");
        } else {
            System.out.println("FAIL: Login unexpectedly succeeded with invalid credentials");
        }

        // Check if an error message is shown
        if (pageText.toLowerCase().contains("invalid") || pageText.toLowerCase().contains("incorrect")
                || pageText.toLowerCase().contains("failed") || pageText.toLowerCase().contains("wrong")) {
            System.out.println("PASS: Error message is displayed on the page");
        } else {
            System.out.println("INFO: No keyword-matched error message found. Checking error elements...");
        }

        // Also check for error elements
        try {
            java.util.List<org.openqa.selenium.WebElement> errors = driver.findElements(By.cssSelector(".field-validation-error, .validation-summary-errors, .text-danger, .alert"));
            if (!errors.isEmpty()) {
                for (org.openqa.selenium.WebElement error : errors) {
                    String msg = error.getText().trim();
                    if (!msg.isEmpty()) {
                        System.out.println("PASS: Error message shown - " + msg);
                    }
                }
            }
        } catch (Exception e) {
            System.out.println("Could not locate error elements: " + e.getMessage());
        }

        Thread.sleep(3000);

        driver.quit();
    }
}
