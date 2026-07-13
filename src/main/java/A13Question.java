import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.UUID;

public class A13Question {

    public static void main(String[] args) throws InterruptedException {

        // Open browser
        WebDriver driver = new ChromeDriver();
        driver.manage().window().maximize();

        // Go to the site
        driver.get("http://192.168.231.3/app.publish/");
        Thread.sleep(2000);

        // Login as administrator
        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[4]/a")).click();
        Thread.sleep(2000);
        driver.findElement(By.id("Username")).sendKeys("admin001");
        driver.findElement(By.id("Password")).sendKeys("Admin$001");
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        System.out.println("Logged in as administrator");

        // Go to Employees page
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);

        System.out.println("Employees page loaded");

        // Click Add / Create New Employee button
        driver.findElement(By.linkText("Create New")).click();
        Thread.sleep(2000);

        System.out.println("Create Employee page loaded");

        // Generate random data using UUID (short random string)
        String randomId       = UUID.randomUUID().toString().substring(0, 5);
        String randomName     = "Transformers" + randomId;
        String randomAddress  = "Address" + randomId;
        String randomCity     = "City" + randomId;
        String randomCountry  = "Country" + randomId;
        String randomPosition = "Position" + randomId;
        String randomUsername = "user" + randomId;
        String randomPassword = "Pass@" + randomId;

        System.out.println("Random employee data:");
        System.out.println("  Name:     " + randomName);
        System.out.println("  Address:  " + randomAddress);
        System.out.println("  City:     " + randomCity);
        System.out.println("  Country:  " + randomCountry);
        System.out.println("  Position: " + randomPosition);
        System.out.println("  Username: " + randomUsername);
        System.out.println("  Password: " + randomPassword);

        // Fill in the employee form
        driver.findElement(By.id("Name")).sendKeys(randomName);
        driver.findElement(By.id("Address")).sendKeys(randomAddress);
        driver.findElement(By.id("City")).sendKeys(randomCity);
        driver.findElement(By.id("Country")).sendKeys(randomCountry);
        driver.findElement(By.id("Position")).sendKeys(randomPosition);
        driver.findElement(By.id("Username")).sendKeys(randomUsername);
        driver.findElement(By.id("Password")).sendKeys(randomPassword);

        // Submit the form
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // Check for success feedback message
        String pageText = driver.findElement(By.tagName("body")).getText();

        System.out.println("\n--- Employee Creation Check ---");

        if (pageText.toLowerCase().contains("success") || pageText.toLowerCase().contains("created")
                || pageText.toLowerCase().contains("saved")) {
            System.out.println("PASS: Success message is shown after employee creation");
        } else {
            System.out.println("INFO: No explicit success message found, checking employee list...");
        }

        // Check if the new employee appears in the employee list
        if (pageText.contains(randomName)) {
            System.out.println("PASS: New employee '" + randomName + "' appears in the employee list");
        } else {
            System.out.println("FAIL: New employee '" + randomName + "' NOT found in the employee list");
        }

        Thread.sleep(3000);

        driver.quit();
    }
}
