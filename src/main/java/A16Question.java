import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.UUID;

public class A16Question {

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

        String empName     = "Transformers" + UUID.randomUUID().toString().substring(0, 4);
        String empAddress  = "Test Address 123";
        String empUsername = "user" + UUID.randomUUID().toString().substring(0, 4);

        driver.findElement(By.id("Name")).sendKeys(empName);
        driver.findElement(By.id("Address")).sendKeys(empAddress);
        driver.findElement(By.id("City")).sendKeys("Kochi");
        driver.findElement(By.id("Country")).sendKeys("India");
        driver.findElement(By.id("Position")).sendKeys("Developer");
        driver.findElement(By.id("Username")).sendKeys(empUsername);
        driver.findElement(By.id("Password")).sendKeys("Pass@123");
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        System.out.println("Employee created: " + empName);

        // Find the employee and open the Edit form
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        WebElement row = driver.findElement(By.xpath("//td[normalize-space()='" + empName + "']/.."));
        row.findElement(By.linkText("Edit")).click();
        Thread.sleep(2000);

        // Verify all fields are loaded correctly
        String loadedName     = driver.findElement(By.id("Name")).getAttribute("value");
        String loadedAddress  = driver.findElement(By.id("Address")).getAttribute("value");
        String loadedUsername = driver.findElement(By.id("Username")).getAttribute("value");

        System.out.println("Name:     " + (loadedName.equals(empName) ? "PASS" : "FAIL") + " - " + loadedName);
        System.out.println("Address:  " + (loadedAddress.equals(empAddress) ? "PASS" : "FAIL") + " - " + loadedAddress);
        System.out.println("Username: " + (loadedUsername.equals(empUsername) ? "PASS" : "FAIL") + " - " + loadedUsername);

        Thread.sleep(3000);
        driver.quit();
    }
}
