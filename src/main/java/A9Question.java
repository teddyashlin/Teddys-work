import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

public class A9Question {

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

        // Click the login button WITHOUT entering any username or password
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(1000);

        // Get full page text
        String pageText = driver.findElement(By.tagName("body")).getText();

        // Check if error messages are shown
        // These are typical validation messages for empty fields
        boolean usernameErrorShown = pageText.contains("Username") && pageText.contains("required");
        boolean passwordErrorShown = pageText.contains("Password") && pageText.contains("required");

        System.out.println("\n--- Validation Check ---");

        if (usernameErrorShown) {
            System.out.println("PASS: Username error message is displayed");
        } else {
            System.out.println("FAIL: Username error message is NOT displayed");
        }

        if (passwordErrorShown) {
            System.out.println("PASS: Password error message is displayed");
        } else {
            System.out.println("FAIL: Password error message is NOT displayed");
        }

        // Also print all error messages visible on the page
        System.out.println("\n--- Visible Error Messages on Page ---");
        try {
            java.util.List<org.openqa.selenium.WebElement> errors = driver.findElements(By.cssSelector(".field-validation-error, .validation-summary-errors, .text-danger"));
            if (errors.isEmpty()) {
                System.out.println("No error elements found with common CSS selectors");
            } else {
                for (org.openqa.selenium.WebElement error : errors) {
                    System.out.println("Error found: " + error.getText());
                }
            }
        } catch (Exception e) {
            System.out.println("Could not locate error elements: " + e.getMessage());
        }

        Thread.sleep(3000);

        driver.quit();
    }
}
