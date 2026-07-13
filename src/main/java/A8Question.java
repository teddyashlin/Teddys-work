import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

public class A8Question {

    public static void main(String[] args) throws InterruptedException {

        // Create an instance of ChromeDriver
        // Selenium Manager auto-downloads the correct ChromeDriver version
        WebDriver driver = new ChromeDriver();

        driver.manage().window().maximize();

        // Navigate to the site
        driver.get("http://192.168.231.3/app.publish/");

        Thread.sleep(3000);

        System.out.println("Page loaded successfully");

        // Click on Contact page (li[3])
        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[3]/a")).click();

        Thread.sleep(2000);

        System.out.println("Contact Page loaded successfully");

        // Get the full page body text
        String pageText = driver.findElement(By.tagName("body")).getText();

        // Expected values
        String expectedAddress1  = "First Floor, Plot No.17-B";
        String expectedAddress2  = "Cochin Special Economic Zone";
        String expectedAddress3  = "Kakkanad, Kochi - 682037";
        String expectedAddress4  = "Kerala, India";
        String expectedPhone     = "+91 484 241 3575";
        String expectedEmail     = "contact@zerone-consulting.com";

        // Validate address lines
        if (pageText.contains(expectedAddress1)) {
            System.out.println("PASS: Address line 1 found - " + expectedAddress1);
        } else {
            System.out.println("FAIL: Address line 1 NOT found - " + expectedAddress1);
        }

        if (pageText.contains(expectedAddress2)) {
            System.out.println("PASS: Address line 2 found - " + expectedAddress2);
        } else {
            System.out.println("FAIL: Address line 2 NOT found - " + expectedAddress2);
        }

        if (pageText.contains(expectedAddress3)) {
            System.out.println("PASS: Address line 3 found - " + expectedAddress3);
        } else {
            System.out.println("FAIL: Address line 3 NOT found - " + expectedAddress3);
        }

        if (pageText.contains(expectedAddress4)) {
            System.out.println("PASS: Address line 4 found - " + expectedAddress4);
        } else {
            System.out.println("FAIL: Address line 4 NOT found - " + expectedAddress4);
        }

        // Validate phone number
        if (pageText.contains(expectedPhone)) {
            System.out.println("PASS: Phone number found - " + expectedPhone);
        } else {
            System.out.println("FAIL: Phone number NOT found - " + expectedPhone);
        }

        // Validate email
        if (pageText.contains(expectedEmail)) {
            System.out.println("PASS: Email found - " + expectedEmail);
        } else {
            System.out.println("FAIL: Email NOT found - " + expectedEmail);
        }

        Thread.sleep(3000);

        // Close the browser
        driver.quit();
    }
}
