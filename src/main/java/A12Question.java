import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

public class A12Question {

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

        // Login as administrator
        driver.findElement(By.id("Username")).sendKeys("admin001");
        driver.findElement(By.id("Password")).sendKeys("Admin$001");
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        System.out.println("Logged in as administrator");

        // Check login was successful
        String pageTextAfterLogin = driver.findElement(By.tagName("body")).getText();
        if (pageTextAfterLogin.contains("Logout")) {
            System.out.println("PASS: Login successful, Logout link is visible");
        } else {
            System.out.println("FAIL: Login may have failed, Logout link not found");
        }

        // Click the Logout link
        driver.findElement(By.linkText("Logout")).click();
        Thread.sleep(2000);

        System.out.println("Clicked Logout");

        // Check if we are back on the Login page
        String pageTextAfterLogout = driver.findElement(By.tagName("body")).getText();

        System.out.println("\n--- Logout Check ---");

        if (pageTextAfterLogout.contains("Username") && pageTextAfterLogout.contains("Password")) {
            System.out.println("PASS: Logout successful! Reached the Login page.");
        } else {
            System.out.println("FAIL: Did not reach the Login page after logout.");
        }

        // Also make sure dashboard links are gone
        if (!pageTextAfterLogout.contains("Logout") && !pageTextAfterLogout.contains("Employees")) {
            System.out.println("PASS: Dashboard links are no longer visible after logout.");
        } else {
            System.out.println("FAIL: Dashboard links are still visible after logout.");
        }

        Thread.sleep(3000);

        driver.quit();
    }
}
