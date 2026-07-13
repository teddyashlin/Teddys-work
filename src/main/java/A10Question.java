import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

public class A10Question {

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

        // Enter username and password (case sensitive)
        driver.findElement(By.id("Username")).sendKeys("admin001");
        driver.findElement(By.id("Password")).sendKeys("Admin$001");

        System.out.println("Credentials entered");

        // Click login button
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // Check if login was successful by looking for Logout or Employees link
        String pageText = driver.findElement(By.tagName("body")).getText();

        System.out.println("\n--- Login Validation ---");

        if (pageText.contains("Logout") || pageText.contains("Employees")) {
            System.out.println("PASS: Login successful! Dashboard is visible.");
        } else {
            System.out.println("FAIL: Login failed. Dashboard not visible.");
        }

        Thread.sleep(3000);

        driver.quit();
    }
}
