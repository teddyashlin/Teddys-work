import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;

public class A5Question {

    public static void main(String[] args) throws InterruptedException {

        // Create an instance of ChromeDriver
        // Selenium Manager will automatically download the correct ChromeDriver version
        WebDriver driver = new ChromeDriver();

        driver.manage().window().maximize();

        // LOGIN PAGE
        driver.get("http://192.168.231.3/app.publish/");

        Thread.sleep(3000);

        System.out.println("Page loaded successfully");

        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[1]/a")).click();

        Thread.sleep(2000);

        System.out.println("Home Page loaded successfully");

        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[2]/a")).click();

        Thread.sleep(2000);

        System.out.println("About Page loaded successfully");

        driver.findElement(By.xpath("/html/body/nav/div/div/ul/li[3]/a")).click();

        Thread.sleep(2000);

        System.out.println("Contact Page loaded successfully");

        // Close the browser
        driver.quit();
    }
}
