import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;

public class A4Question {

    public static void main(String[] args) {

        // Specify the path to ChromeDriver
        String chromeDriverPath = "C:\\chromedriver-win64\\chromedriver.exe";

        // Set the system property for ChromeDriver
        System.setProperty("webdriver.chrome.driver", chromeDriverPath);

        // Create an instance of ChromeDriver
        WebDriver driver = new ChromeDriver();

        driver.manage().window().maximize();

        // LOGIN PAGE
        driver.get("http://192.168.231.3/app.publish/");

        // Wait until the page is fully loaded
        WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));
        wait.until(d -> ((JavascriptExecutor) d)
                .executeScript("return document.readyState").toString().equals("complete"));

        System.out.println("Page loaded successfully");

        // Close the browser
        driver.quit();
    }
}
