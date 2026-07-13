import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.List;

public class A20Question {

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

        // Go to employee list and pick any employee that is not admin001
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);

        List<WebElement> rows = driver.findElements(By.cssSelector("table tbody tr"));
        String empName = "";
        for (WebElement r : rows) {
            String rowText = r.getText();
            if (!rowText.contains("admin001") && rowText.contains("Delete")) {
                empName = r.findElement(By.cssSelector("td")).getText().trim();
                break;
            }
        }

        if (empName.isEmpty()) {
            System.out.println("No employee available to delete. Please add employees first.");
            driver.quit();
            return;
        }

        System.out.println("Selected employee to delete: " + empName);

        // --- Step 1: Click Delete, then click No on the alert ---
        WebElement row = driver.findElement(By.xpath("//td[normalize-space()='" + empName + "']/.."));
        row.findElement(By.linkText("Delete")).click();
        Thread.sleep(1000);

        // Dismiss the JS confirm dialog (clicking No/Cancel)
        driver.switchTo().alert().dismiss();
        Thread.sleep(2000);

        // Verify employee is still in the list
        String pageText = driver.findElement(By.tagName("body")).getText();
        System.out.println("After choosing No - employee still in list: " + (pageText.contains(empName) ? "PASS" : "FAIL"));

        // --- Step 2: Click Delete again, then click Yes on the alert ---
        row = driver.findElement(By.xpath("//td[normalize-space()='" + empName + "']/.."));
        row.findElement(By.linkText("Delete")).click();
        Thread.sleep(1000);

        // Accept the JS confirm dialog (clicking Yes)
        driver.switchTo().alert().accept();
        Thread.sleep(3000);

        // Verify employee is no longer in the list
        String listText = driver.findElement(By.tagName("body")).getText();
        System.out.println("After confirming delete - employee removed: " + (!listText.contains(empName) ? "PASS" : "FAIL"));

        Thread.sleep(3000);
        driver.quit();
    }
}
