import java.util.Scanner;

public class A3Question {

    public static void main(String[] args) {

        Scanner scanner = new Scanner(System.in);
        int biggest = Integer.MIN_VALUE;

        System.out.println("Enter 5 numbers:");

        for (int i = 1; i <= 5; i++) {
            System.out.print("Number " + i + ": ");
            int num = scanner.nextInt();
            if (num > biggest) {
                biggest = num;
            }
        }

        System.out.println("The biggest number is: " + biggest);

        scanner.close();
    }
}
