import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.chrome.ChromeDriver;
import java.util.List;
import java.util.UUID;

public class A21Question {

    // Find the data row whose text contains the given name (skips header row)
    static WebElement findRow(WebDriver driver, String name) {
        List<WebElement> rows = driver.findElements(By.cssSelector("table tbody tr"));
        for (WebElement r : rows) {
            if (r.getText().contains(name) && !r.findElements(By.linkText("Edit")).isEmpty()) {
                return r;
            }
        }
        return null;
    }

    // JS-click a link inside a row (bypasses navbar interception)
    static void jsClick(JavascriptExecutor js, WebElement row, String linkText) {
        WebElement link = row.findElement(By.linkText(linkText));
        js.executeScript("arguments[0].click();", link);
    }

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

        // ---- Step 1: Create employee with full data ----
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        driver.findElement(By.linkText("Create New")).click();
        Thread.sleep(2000);

        String uid      = UUID.randomUUID().toString().substring(0, 5);
        String name     = "Transformers" + uid;
        String address  = "Address" + uid;
        String city     = "City" + uid;
        String country  = "Country" + uid;
        String position = "Position" + uid;
        String username = "user" + uid;
        String password = "Pass@" + uid;

        driver.findElement(By.id("Name")).sendKeys(name);
        driver.findElement(By.id("Address")).sendKeys(address);
        driver.findElement(By.id("City")).sendKeys(city);
        driver.findElement(By.id("Country")).sendKeys(country);
        driver.findElement(By.id("Position")).sendKeys(position);
        driver.findElement(By.id("Username")).sendKeys(username);
        driver.findElement(By.id("Password")).sendKeys(password);
        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // ---- Step 2: Verify employee appears in the list ----
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        String listText = driver.findElement(By.tagName("body")).getText();
        System.out.println("Employee in list:          " + (listText.contains(name) ? "PASS" : "FAIL"));

        // ---- Step 3: Open Edit form to verify all details are correct ----
        WebElement row = findRow(driver, name);
        jsClick(js, row, "Edit");
        Thread.sleep(2000);
        System.out.println("Details - Name correct:    " + (driver.findElement(By.id("Name")).getAttribute("value").equals(name) ? "PASS" : "FAIL"));
        System.out.println("Details - Address correct: " + (driver.findElement(By.id("Address")).getAttribute("value").equals(address) ? "PASS" : "FAIL"));
        System.out.println("Details - City correct:    " + (driver.findElement(By.id("City")).getAttribute("value").equals(city) ? "PASS" : "FAIL"));
        System.out.println("Details - Country correct: " + (driver.findElement(By.id("Country")).getAttribute("value").equals(country) ? "PASS" : "FAIL"));
        System.out.println("Details - Position correct:" + (driver.findElement(By.id("Position")).getAttribute("value").equals(position) ? "PASS" : "FAIL"));
        System.out.println("Details - Username correct:" + (driver.findElement(By.id("Username")).getAttribute("value").equals(username) ? "PASS" : "FAIL"));

        // ---- Step 4: Go back to list, click Edit again, verify loaded data ----
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        row = findRow(driver, name);
        jsClick(js, row, "Edit");
        Thread.sleep(2000);
        System.out.println("Edit load - Name:     " + (driver.findElement(By.id("Name")).getAttribute("value").equals(name) ? "PASS" : "FAIL"));
        System.out.println("Edit load - Address:  " + (driver.findElement(By.id("Address")).getAttribute("value").equals(address) ? "PASS" : "FAIL"));
        System.out.println("Edit load - City:     " + (driver.findElement(By.id("City")).getAttribute("value").equals(city) ? "PASS" : "FAIL"));
        System.out.println("Edit load - Country:  " + (driver.findElement(By.id("Country")).getAttribute("value").equals(country) ? "PASS" : "FAIL"));
        System.out.println("Edit load - Position: " + (driver.findElement(By.id("Position")).getAttribute("value").equals(position) ? "PASS" : "FAIL"));

        // ---- Step 5: Modify each field by appending text ----
        String modName     = name + "_mod";
        String modAddress  = address + "_mod";
        String modCity     = city + "_mod";
        String modCountry  = country + "_mod";
        String modPosition = position + "_mod";

        WebElement nameField = driver.findElement(By.id("Name"));
        nameField.clear();
        nameField.sendKeys(modName);

        WebElement addressField = driver.findElement(By.id("Address"));
        addressField.clear();
        addressField.sendKeys(modAddress);

        WebElement cityField = driver.findElement(By.id("City"));
        cityField.clear();
        cityField.sendKeys(modCity);

        WebElement countryField = driver.findElement(By.id("Country"));
        countryField.clear();
        countryField.sendKeys(modCountry);

        WebElement positionField = driver.findElement(By.id("Position"));
        positionField.clear();
        positionField.sendKeys(modPosition);

        driver.findElement(By.cssSelector(".btn.btn-primary")).click();
        Thread.sleep(3000);

        // ---- Step 6: Verify changes are reflected in the Employee list ----
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        listText = driver.findElement(By.tagName("body")).getText();
        System.out.println("List after edit - Name:     " + (listText.contains(modName) ? "PASS" : "FAIL"));
        System.out.println("List after edit - City:     " + (listText.contains(modCity) ? "PASS" : "FAIL"));
        System.out.println("List after edit - Country:  " + (listText.contains(modCountry) ? "PASS" : "FAIL"));

        // ---- Step 7: Open Edit again and verify all changes are saved ----
        row = findRow(driver, modName);
        jsClick(js, row, "Edit");
        Thread.sleep(2000);
        System.out.println("Edit save - Name:     " + (driver.findElement(By.id("Name")).getAttribute("value").equals(modName) ? "PASS" : "FAIL"));
        System.out.println("Edit save - Address:  " + (driver.findElement(By.id("Address")).getAttribute("value").equals(modAddress) ? "PASS" : "FAIL"));
        System.out.println("Edit save - City:     " + (driver.findElement(By.id("City")).getAttribute("value").equals(modCity) ? "PASS" : "FAIL"));
        System.out.println("Edit save - Country:  " + (driver.findElement(By.id("Country")).getAttribute("value").equals(modCountry) ? "PASS" : "FAIL"));
        System.out.println("Edit save - Position: " + (driver.findElement(By.id("Position")).getAttribute("value").equals(modPosition) ? "PASS" : "FAIL"));

        // ---- Step 8: Delete the employee and verify removed from list ----
        driver.findElement(By.linkText("Employees")).click();
        Thread.sleep(2000);
        row = findRow(driver, modName);
        jsClick(js, row, "Delete");
        Thread.sleep(1000);
        driver.switchTo().alert().accept();  // Click Yes on the JS confirm dialog
        Thread.sleep(3000);

        listText = driver.findElement(By.tagName("body")).getText();
        System.out.println("Employee deleted:          " + (!listText.contains(modName) ? "PASS" : "FAIL"));

        Thread.sleep(3000);
        driver.quit();
    }
}
