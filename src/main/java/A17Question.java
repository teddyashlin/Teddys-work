import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.List;

public class A17Question {

    public static void main(String[] args) throws InterruptedException {

        WebDriver driver = new ChromeDriver();
        JavascriptExecutor js = (JavascriptExecutor) driver;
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

        // Go to Employees page
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);

        // "Details" is a button (opens a Bootstrap modal), not a link
        List<WebElement> detailButtons = driver.findElements(By.cssSelector("button.detailBtn"));
        System.out.println("Total Details buttons found: " + detailButtons.size());

        int checked = 0;
        for (int i = 0; i < detailButtons.size() && checked < 3; i++) {

            // Get the employee name from the same row
            WebElement btn = detailButtons.get(i);
            WebElement row = btn.findElement(By.xpath("./ancestor::tr"));
            String empName = row.findElement(By.cssSelector("td")).getText().trim();

            System.out.println("\nEmployee " + (checked + 1) + ": " + empName);

            // Click the Details button via JS (bypasses any interception)
            js.executeScript("arguments[0].click();", btn);
            Thread.sleep(2000);

            // Wait for the modal to become visible
            WebElement modal = driver.findElement(By.id("exampleModal"));
            boolean modalVisible = modal.getAttribute("class").contains("show");
            System.out.println("  Modal opened:    " + (modalVisible ? "PASS" : "FAIL"));

            // Verify the employee name appears in the modal
            String modalText = modal.getText();
            System.out.println("  Name in modal:   " + (modalText.contains(empName) ? "PASS" : "FAIL"));

            // Verify other detail labels are present in the modal
            System.out.println("  Has City label:  " + (modalText.contains("City") ? "PASS" : "FAIL"));
            System.out.println("  Has Country label:" + (modalText.contains("Country") ? "PASS" : "FAIL"));
            System.out.println("  Has Username label:" + (modalText.contains("Username") ? "PASS" : "FAIL"));

            // Close the modal by clicking its Close button
            try {
                WebElement closeBtn = modal.findElement(By.cssSelector("[data-bs-dismiss='modal']"));
                js.executeScript("arguments[0].click();", closeBtn);
            } catch (Exception e) {
                // fallback: press Escape
                driver.findElement(By.tagName("body")).sendKeys(org.openqa.selenium.Keys.ESCAPE);
            }
            Thread.sleep(1500);

            checked++;
        }

        if (checked == 0) {
            System.out.println("FAIL: No Details buttons found on the page.");
        }

        Thread.sleep(2000);
        driver.quit();
    }
}
