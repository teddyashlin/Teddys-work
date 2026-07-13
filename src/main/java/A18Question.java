import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.UUID;

public class A18Question {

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

        String empName    = "Transformers" + UUID.randomUUID().toString().substring(0, 4);
        String empAddress = "Original Address";

        driver.findElement(By.id("Name")).sendKeys(empName);
        driver.findElement(By.id("Address")).sendKeys(empAddress);
        driver.findElement(By.id("City")).sendKeys("Kochi");
        driver.findElement(By.id("Country")).sendKeys("India");
        driver.findElement(By.id("Position")).sendKeys("Developer");
        driver.findElement(By.id("Username")).sendKeys("edituser" + UUID.randomUUID().toString().substring(0, 4));
        driver.findElement(By.id("Password")).sendKeys("Pass@123");
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        System.out.println("Employee created: " + empName);

        // Open the Edit form
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        WebElement row = driver.findElement(By.xpath("//td[normalize-space()='" + empName + "']/.."));
        row.findElement(By.linkText("Edit")).click();
        Thread.sleep(2000);

        // Verify data is loaded
        System.out.println("Name loaded:    " + driver.findElement(By.id("Name")).getAttribute("value"));
        System.out.println("Address loaded: " + driver.findElement(By.id("Address")).getAttribute("value"));

        // Update the name and address
        String updatedName    = empName + "_edited";
        String updatedAddress = empAddress + " Updated";

        WebElement nameField = driver.findElement(By.id("Name"));
        nameField.clear();
        nameField.sendKeys(updatedName);

        WebElement addressField = driver.findElement(By.id("Address"));
        addressField.clear();
        addressField.sendKeys(updatedAddress);

        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // Verify updated name appears in the list
        String listText = driver.findElement(By.tagName("body")).getText();
        System.out.println("Updated name in list: " + (listText.contains(updatedName) ? "PASS" : "FAIL"));

        // Open Edit again to confirm saved values
        WebElement updatedRow = driver.findElement(By.xpath("//td[normalize-space()='" + updatedName + "']/.."));
        updatedRow.findElement(By.linkText("Edit")).click();
        Thread.sleep(2000);

        System.out.println("Name saved:    " + driver.findElement(By.id("Name")).getAttribute("value"));
        System.out.println("Address saved: " + driver.findElement(By.id("Address")).getAttribute("value"));

        Thread.sleep(3000);
        driver.quit();
    }
}
