import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

public class A6Question {

    public static void main(String[] args) throws InterruptedException {

        // Create an instance of ChromeDriver
        // Selenium Manager auto-downloads the correct ChromeDriver version
        WebDriver driver = new ChromeDriver();

        driver.manage().window().maximize();

        // Open the site WITHOUT logging in
        driver.get("http://192.168.231.3/app.publish/");

        Thread.sleep(3000);

        System.out.println("Page loaded successfully (not logged in)");

        // Check if 'Logout' and 'Employees' links are present in the navbar
        boolean isLogoutPresent = driver.findElements(By.linkText("Logout")).size() > 0;
        boolean isEmployeesPresent = driver.findElements(By.linkText("Employees")).size() > 0;

        System.out.println("\n--- Navbar Check (Initial Page Load - Not Logged In) ---");

        if (!isLogoutPresent) {
            System.out.println("PASS: 'Logout' link is NOT visible in navbar.");
        } else {
            System.out.println("FAIL: 'Logout' link IS visible in navbar (should not be).");
        }

        if (!isEmployeesPresent) {
            System.out.println("PASS: 'Employees' link is NOT visible in navbar.");
        } else {
            System.out.println("FAIL: 'Employees' link IS visible in navbar (should not be).");
        }

        Thread.sleep(3000);

        // Close the browser
        driver.quit();
    }
}
