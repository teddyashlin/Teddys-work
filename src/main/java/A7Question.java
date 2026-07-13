import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

import java.time.LocalDate;

public class A7Question {

    public static void main(String[] args) throws InterruptedException {

        // Create an instance of ChromeDriver
        // Selenium Manager auto-downloads the correct ChromeDriver version
        WebDriver driver = new ChromeDriver();

        driver.manage().window().maximize();

        // LOGIN PAGE
        driver.get("http://192.168.231.3/app.publish/");

        String[] xPaths = {
            "/html/body/nav/div/div/ul/li[1]/a",
            "/html/body/nav/div/div/ul/li[2]/a",
            "/html/body/nav/div/div/ul/li[3]/a",
            "/html/body/nav/div/div/ul/li[4]/a"
        };

        int year = LocalDate.now().getYear();

        for (String xpath : xPaths) {
            // Click menu link
            driver.findElement(By.xpath(xpath)).click();
            Thread.sleep(1500);

            System.out.println("\nClicked: " + xpath);

            try {
                // Footer lookup
                String footerText = driver.findElement(By.tagName("footer")).getText();

                System.out.println("Footer: " + footerText);

                if (footerText.contains(String.valueOf(year)))
                    System.out.println("Current year present");
                else
                    System.out.println("Current year missing");
            } catch (Exception e) {
                System.out.println("Footer not found on this page");
            }
        }

        driver.quit();
    }
}
