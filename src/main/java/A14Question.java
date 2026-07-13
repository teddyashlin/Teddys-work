import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.List;

public class A14Question {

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

        // Go to Create Employee page
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        driver.findElement(By.linkText("Create New")).click();
        Thread.sleep(2000);

        // Click Save without entering any data
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(2000);

        // Check that error messages are shown
        List<org.openqa.selenium.WebElement> errors = driver.findElements(
                By.cssSelector(".field-validation-error, .text-danger"));

        if (!errors.isEmpty()) {
            System.out.println("PASS: Validation errors are shown:");
            for (org.openqa.selenium.WebElement error : errors) {
                String msg = error.getText().trim();
                if (!msg.isEmpty()) {
                    System.out.println("  - " + msg);
                }
            }
        } else {
            System.out.println("FAIL: No error messages were displayed.");
        }

        Thread.sleep(3000);
        driver.quit();
    }
}
