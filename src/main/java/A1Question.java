import java.io.BufferedReader;
import java.io.InputStreamReader;

public class A1Question {

    public static void main(String[] args) throws Exception {

        BufferedReader reader = new BufferedReader(new InputStreamReader(System.in));

        System.out.print("Enter your name: ");
        String name = reader.readLine();

        System.out.print("Enter your height in cm: ");
        double heightCm = Double.parseDouble(reader.readLine());

        System.out.print("Enter your weight in kg: ");
        double weight = Double.parseDouble(reader.readLine());

        // Convert height to meters
        double heightM = heightCm / 100;

        // Calculate BMI
        double bmi = weight / (heightM * heightM);

        System.out.printf("%nBMI Value: %.2f%n", bmi);

        if (bmi < 18) {
            System.out.println(name + " is Underweight");
        } else if (bmi <= 25) {
            System.out.println(name + " has Optimum Weight");
        } else {
            System.out.println(name + " is Overweight");
        }
    }
}
