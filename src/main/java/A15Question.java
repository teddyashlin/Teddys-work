import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.UUID;

public class A15Question {

    public static void main(String[] args) throws InterruptedException {

        WebDriver driver = new ChromeDriver();
        driver.manage().window().maximize();

        // Login as admin
        driver.get("http://192.168.231.3/app.publish/");
        Thread.sleep(2000);
        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[4]/a")).click();
        Thread.sleep(2000);
        driver.findElement(By.id("Username")).sendKeys("admin001");
        driver.findElement(By.id("Password")).sendKeys("Admin$001");
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // Create a new employee
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        driver.findElement(By.linkText("Create New")).click();
        Thread.sleep(2000);

        String newName     = "Transformers" + UUID.randomUUID().toString().substring(0, 4);
        String newUsername = "newuser" + UUID.randomUUID().toString().substring(0, 4);
        String newPassword = "NewPass@123";

        driver.findElement(By.id("Name")).sendKeys(newName);
        driver.findElement(By.id("Address")).sendKeys("Test Address 001");
        driver.findElement(By.id("City")).sendKeys("Kochi");
        driver.findElement(By.id("Country")).sendKeys("India");
        driver.findElement(By.id("Position")).sendKeys("Developer");
        driver.findElement(By.id("Username")).sendKeys(newUsername);
        driver.findElement(By.id("Password")).sendKeys(newPassword);
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        System.out.println("Employee created: " + newName);

        // Logout as admin
        driver.findElement(By.linkText("Logout")).click();
        Thread.sleep(2000);

        // Login with the new employee credentials
        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[4]/a")).click();
        Thread.sleep(2000);
        driver.findElement(By.id("Username")).sendKeys(newUsername);
        driver.findElement(By.id("Password")).sendKeys(newPassword);
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // Check if login was successful
        String pageText = driver.findElement(By.tagName("body")).getText();
        if (pageText.contains("Logout")) {
            System.out.println("PASS: New employee logged in successfully.");
        } else {
            System.out.println("FAIL: Login failed for new employee.");
        }

        Thread.sleep(3000);
        driver.quit();
    }
}
