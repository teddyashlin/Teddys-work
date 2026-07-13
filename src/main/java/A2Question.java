import java.util.Scanner;

public class A2Question {

    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        int n;

        System.out.print("Enter the number of rows/columns: ");
        String input = scanner.nextLine();

        try {
            n = Integer.parseInt(input);
            if (n <= 0) {
                System.out.println("Please enter a positive integer. Press any key to exit...");
                scanner.nextLine();
                return;
            }
        } catch (NumberFormatException e) {
            System.out.println("Please enter a positive integer. Press any key to exit...");
            scanner.nextLine();
            return;
        }

        System.out.println();

        // Print the multiplication table with fixed width columns (width = 4)
        for (int i = 1; i <= n; i++) {
            for (int j = 1; j <= n; j++) {
                System.out.printf("%4d", i * j);
            }
            System.out.println();
        }

        System.out.println();
        System.out.println("Multiplication table generated successfully!");
        System.out.println();
        System.out.println("Press any key to exit...");
        scanner.nextLine();
        
        scanner.close();
    }
}
