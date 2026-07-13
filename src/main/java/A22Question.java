import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.List;

public class A22Question {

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

        // ---- Step 1: Find admin001 in the employee list and get their ID ----
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);

        String adminId = "";
        List<WebElement> rows = driver.findElements(By.cssSelector("table tr"));
        for (WebElement row : rows) {
            if (row.getText().contains("admin001")) {
                // The Details button has data-employee-id attribute with the ID
                WebElement detailsBtn = row.findElement(By.cssSelector("button[data-employee-id]"));
                adminId = detailsBtn.getAttribute("data-employee-id");
                System.out.println("Found admin001 with ID: " + adminId);
                break;
            }
        }

        if (adminId.isEmpty()) {
            System.out.println("FAIL: Could not find admin001 in the list.");
            driver.quit();
            return;
        }

        // ---- Step 2: Construct and visit the delete URL for admin001 ----
        String deleteUrl = "http://192.168.231.3/app.publish/Employee/Delete/" + adminId;
        System.out.println("Navigating to delete URL: " + deleteUrl);
        driver.get(deleteUrl);
        Thread.sleep(3000);

        // ---- Step 3: Verify the page shows an appropriate message ----
        String pageText = driver.findElement(By.tagName("body")).getText();
        System.out.println("Delete page response: " + pageText.substring(0, Math.min(300, pageText.length())));

        // Check for any protection/error/redirect message
        boolean hasMessage = pageText.toLowerCase().contains("cannot")
                || pageText.toLowerCase().contains("not allowed")
                || pageText.toLowerCase().contains("access denied")
                || pageText.toLowerCase().contains("unauthorized")
                || pageText.toLowerCase().contains("forbidden")
                || pageText.toLowerCase().contains("error")
                || pageText.toLowerCase().contains("redirect")
                || pageText.contains("admin001");   // redirected back to a page showing admin

        System.out.println("Appropriate feedback shown: " + (hasMessage ? "PASS" : "FAIL"));

        // ---- Step 4: Verify admin001 is still in the employee list ----
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        String listText = driver.findElement(By.tagName("body")).getText();
        System.out.println("admin001 NOT deleted (still in list): " + (listText.contains("admin001") ? "PASS" : "FAIL"));

        Thread.sleep(3000);
        driver.quit();
    }
}
