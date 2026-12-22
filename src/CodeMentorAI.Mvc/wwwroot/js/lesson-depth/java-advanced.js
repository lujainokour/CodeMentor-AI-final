/* Java lesson depth (Levels 2-3). Merged into window.lessonDepth.java; see js/lesson-depth.js.
   Every example is a complete program (save it as Main.java and run it with java Main.java). */
window.lessonDepth = window.lessonDepth || {};
window.lessonDepth.java = Object.assign(window.lessonDepth.java || {}, {
    "boolean-logic": {
        paragraphs: [
            "A boolean expression is either true or false. Comparisons such as age >= 18 produce a boolean, and the logical operators combine several of them into one decision.",
            "! is evaluated first, then &&, then ||. a || b && c therefore means a || (b && c). Add parentheses whenever you mix && and ||, both to get the logic right and to make it readable.",
            "Short-circuit evaluation is a safety tool: in name != null && name.length() > 0, the length() call only runs when name is not null, so no NullPointerException is possible.",
            "Store complex conditions in well-named boolean variables: boolean canEnter = isMember && !isBanned;. The if statement then reads like a sentence.",
            "The conditional operator condition ? a : b returns one of two values. Use it for short choices; use if / else when each branch does real work."
        ],
        keyPoints: [
            "Order: !, then &&, then ||. Use parentheses.",
            "&& and || stop early (short-circuit).",
            "Name complex conditions with boolean variables.",
            "condition ? a : b picks one of two values."
        ],
        examples: [
            {
                title: "Truth table",
                explain: "Java prints boolean values in lowercase.",
                code: "public class Main {\n    public static void main(String[] args) {\n        System.out.println((true && true) + \" \" + (true && false));\n        System.out.println((true || false) + \" \" + (false || false));\n        System.out.println(!true + \" \" + !false);\n    }\n}",
                output: "true false\ntrue false\nfalse true"
            },
            {
                title: "Named conditions",
                explain: "Each boolean variable explains one rule, and the final decision combines them.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int age = 20;\n        boolean isMember = true;\n        boolean isBanned = false;\n        boolean isAdult = age >= 18;\n        boolean canEnter = isAdult && isMember && !isBanned;\n        System.out.println(canEnter ? \"Welcome\" : \"Access denied\");\n    }\n}",
                output: "Welcome"
            },
            {
                title: "Short-circuit protection",
                explain: "count is 0, so the division on the right of && is never evaluated.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int count = 0;\n        int total = 50;\n        if (count > 0 && total / count > 5) {\n            System.out.println(\"High average\");\n        } else {\n            System.out.println(\"No data or low average\");\n        }\n    }\n}",
                output: "No data or low average"
            }
        ],
        mistakes: [
            {
                title: "Using & instead of &&",
                wrong: "if (count > 0 & total / count > 5) { }",
                why: "The single & evaluates both sides, so total / count runs even when count is 0 and throws ArithmeticException: / by zero.",
                right: "if (count > 0 && total / count > 5) { }"
            },
            {
                title: "Comparing Strings with ==",
                wrong: "if (answer == \"yes\") { }",
                why: "== checks whether two references point to the same object, not whether the text is equal. Text read from input is a different object, so this is usually false.",
                right: "if (answer.equals(\"yes\")) { }"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int x = 8;\nSystem.out.println(x > 5 && x % 2 == 0);",
                options: ["true", "false", "8", "It does not compile"],
                correct: 0,
                explanation: "8 > 5 and 8 is even, so both sides are true."
            },
            {
                question: "What is the value of true || false && false?",
                options: ["true", "false", "It does not compile", "null"],
                correct: 0,
                explanation: "&& runs first: false && false is false; true || false is true."
            },
            {
                question: "Which expression checks whether the String name holds the text Sara?",
                options: ["name.equals(\"Sara\")", "name == \"Sara\"", "name = \"Sara\"", "name.equal(\"Sara\")"],
                correct: 0,
                explanation: "equals compares the characters; == compares references."
            }
        ],
        tryIt: {
            prompt: "Read a year and print Leap year or Not a leap year. A year is a leap year when it is divisible by 4 and not by 100, or when it is divisible by 400.",
            input: "2024",
            expected: "Leap year",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int year = scanner.nextInt();\n        // combine the rules with && and ||\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int year = scanner.nextInt();\n        boolean isLeap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;\n        System.out.println(isLeap ? \"Leap year\" : \"Not a leap year\");\n    }\n}"
        }
    },

    "switch": {
        paragraphs: [
            "switch replaces long if / else if chains that compare one value with many fixed options. It works with int, char, String and enum values.",
            "In the classic switch statement with case X:, execution falls through to the next case unless you write break. Forgetting break is one of the most common Java bugs.",
            "Java 14 and later add arrow labels: case 1 -> ... runs only that branch, with no fall-through and no break needed. Several values can share one label: case 6, 7 -> ...",
            "A switch expression returns a value: String name = switch (day) { case 1 -> \"Sun\"; default -> \"Other\"; };. Note the semicolon after the closing brace, because the whole switch is part of a statement.",
            "When a branch needs several statements inside a switch expression, use a block and give the value with yield: case 3 -> { System.out.println(\"three\"); yield \"T\"; }."
        ],
        keyPoints: [
            "Classic case X: falls through without break.",
            "Arrow case X -> never falls through.",
            "case 6, 7 -> shares one branch.",
            "A switch expression returns a value; use yield inside a block."
        ],
        examples: [
            {
                title: "Menu with arrow labels",
                explain: "Two values share one branch; default catches the rest.",
                code: "public class Main {\n    public static void main(String[] args) {\n        String command = \"q\";\n        switch (command) {\n            case \"s\" -> System.out.println(\"Starting\");\n            case \"q\", \"x\" -> System.out.println(\"Quitting\");\n            default -> System.out.println(\"Unknown command\");\n        }\n    }\n}",
                output: "Quitting"
            },
            {
                title: "Switch expression",
                explain: "The switch produces the value stored in days.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int[] months = {2, 4, 7};\n        for (int month : months) {\n            int days = switch (month) {\n                case 2 -> 28;\n                case 4, 6, 9, 11 -> 30;\n                default -> 31;\n            };\n            System.out.println(month + \": \" + days);\n        }\n    }\n}",
                output: "2: 28\n4: 30\n7: 31"
            },
            {
                title: "Fall-through in the classic form",
                explain: "case 1 has no break, so the code of case 2 also runs.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int level = 1;\n        switch (level) {\n            case 1:\n                System.out.println(\"Level one\");\n            case 2:\n                System.out.println(\"Level two\");\n                break;\n            default:\n                System.out.println(\"Other\");\n        }\n    }\n}",
                output: "Level one\nLevel two"
            }
        ],
        mistakes: [
            {
                title: "Forgetting break",
                wrong: "case 1:\n    System.out.println(\"One\");\ncase 2:\n    System.out.println(\"Two\");\n    break;",
                why: "When the value is 1, both lines are printed because execution falls through into case 2.",
                right: "case 1 -> System.out.println(\"One\");\ncase 2 -> System.out.println(\"Two\");"
            },
            {
                title: "A switch expression without default",
                wrong: "String name = switch (level) {\n    case 1 -> \"Beginner\";\n    case 2 -> \"Intermediate\";\n};",
                why: "A switch expression on an int must cover every possible value, so the compiler rejects this. Add default.",
                right: "String name = switch (level) {\n    case 1 -> \"Beginner\";\n    case 2 -> \"Intermediate\";\n    default -> \"Advanced\";\n};"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int level = 2;\nString name = switch (level) {\n    case 1 -> \"Beginner\";\n    case 2 -> \"Intermediate\";\n    default -> \"Advanced\";\n};\nSystem.out.println(name);",
                options: ["Intermediate", "Beginner", "Advanced", "2"],
                correct: 0,
                explanation: "2 matches the second label."
            },
            {
                question: "How many lines are printed?",
                code: "int n = 1;\nswitch (n) {\n    case 1:\n        System.out.println(\"A\");\n    case 2:\n        System.out.println(\"B\");\n    default:\n        System.out.println(\"C\");\n}",
                options: ["3", "1", "2", "0"],
                correct: 0,
                explanation: "There is no break, so execution falls through and prints A, B and C."
            },
            {
                question: "Which keyword gives the value from a block inside a switch expression?",
                options: ["yield", "return", "break", "give"],
                correct: 0,
                explanation: "yield supplies the value of a block branch in a switch expression."
            }
        ],
        tryIt: {
            prompt: "Read a month number (1-12) and print the season: Winter for 12, 1 and 2; Spring for 3-5; Summer for 6-8; Autumn for 9-11; otherwise Invalid month.",
            input: "4",
            expected: "Spring",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int month = scanner.nextInt();\n        // use a switch expression\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int month = scanner.nextInt();\n        String season = switch (month) {\n            case 12, 1, 2 -> \"Winter\";\n            case 3, 4, 5 -> \"Spring\";\n            case 6, 7, 8 -> \"Summer\";\n            case 9, 10, 11 -> \"Autumn\";\n            default -> \"Invalid month\";\n        };\n        System.out.println(season);\n    }\n}"
        }
    },

    "for-loops": {
        paragraphs: [
            "Use for when you know how many times to repeat, or when you need the index. The loop variable declared in the header exists only inside the loop.",
            "The update part can be any statement: i += 2 counts in twos and i-- counts down. for (int i = 10; i > 0; i -= 3) visits 10, 7, 4 and 1.",
            "The enhanced for loop, for (String name : names), is simpler when you only need the values of an array or list. Assigning to its variable does not change the array.",
            "Nested loops put one loop inside another. The inner loop runs completely for every round of the outer loop, which is how tables and grids are printed.",
            "break leaves the innermost loop immediately, and continue skips to the next round."
        ],
        keyPoints: [
            "for when you need a count or index; for-each for values.",
            "The update can step by any amount, up or down.",
            "The inner loop of a nested loop runs fully each outer round.",
            "break and continue affect the innermost loop."
        ],
        examples: [
            {
                title: "Multiplication table row",
                explain: "i takes the values 1 to 5.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int n = 7;\n        for (int i = 1; i <= 5; i++) {\n            System.out.println(n + \" x \" + i + \" = \" + (n * i));\n        }\n    }\n}",
                output: "7 x 1 = 7\n7 x 2 = 14\n7 x 3 = 21\n7 x 4 = 28\n7 x 5 = 35"
            },
            {
                title: "Counting vowels",
                explain: "toCharArray gives the characters, and the for-each loop visits each one.",
                code: "public class Main {\n    public static void main(String[] args) {\n        String word = \"programming\";\n        int vowels = 0;\n        for (char letter : word.toCharArray()) {\n            if (\"aeiou\".indexOf(letter) >= 0) {\n                vowels++;\n            }\n        }\n        System.out.println(word + \" has \" + vowels + \" vowels\");\n    }\n}",
                output: "programming has 3 vowels"
            },
            {
                title: "Nested loops",
                explain: "For each row, the inner loop prints that many stars on one line.",
                code: "public class Main {\n    public static void main(String[] args) {\n        for (int row = 1; row <= 3; row++) {\n            for (int col = 1; col <= row; col++) {\n                System.out.print(\"*\");\n            }\n            System.out.println();\n        }\n    }\n}",
                output: "*\n**\n***"
            }
        ],
        mistakes: [
            {
                title: "Off-by-one boundary",
                wrong: "for (int i = 1; i < 10; i++) {\n    System.out.println(i);\n}",
                why: "This prints 1 to 9. Use <= 10 to include 10.",
                right: "for (int i = 1; i <= 10; i++) {\n    System.out.println(i);\n}"
            },
            {
                title: "Changing the for-each variable",
                wrong: "for (int n : numbers) {\n    n = n * 2;\n}",
                why: "n is a copy of each value, so the array is not changed. Use an index to change items.",
                right: "for (int i = 0; i < numbers.length; i++) {\n    numbers[i] = numbers[i] * 2;\n}"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int total = 0;\nfor (int i = 2; i <= 8; i += 2) {\n    total += i;\n}\nSystem.out.println(total);",
                options: ["20", "12", "30", "8"],
                correct: 0,
                explanation: "2 + 4 + 6 + 8 = 20."
            },
            {
                question: "How many stars are printed?",
                code: "for (int i = 0; i < 3; i++)\n    for (int j = 0; j < 4; j++)\n        System.out.print(\"*\");",
                options: ["12", "7", "4", "3"],
                correct: 0,
                explanation: "The inner loop runs 4 times for each of the 3 outer rounds."
            },
            {
                question: "What is printed?",
                code: "for (int i = 1; i <= 5; i++) {\n    if (i == 3) continue;\n    System.out.print(i);\n}",
                options: ["1245", "12", "12345", "345"],
                correct: 0,
                explanation: "continue skips only the round where i is 3."
            }
        ],
        tryIt: {
            prompt: "Read a whole number n and print the sum of the even numbers from 1 to n (n included).",
            input: "10",
            expected: "30",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int n = scanner.nextInt();\n        int total = 0;\n        // loop over the even numbers\n        System.out.println(total);\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int n = scanner.nextInt();\n        int total = 0;\n        for (int i = 2; i <= n; i += 2) {\n            total += i;\n        }\n        System.out.println(total);\n    }\n}"
        }
    },

    "while-loops": {
        paragraphs: [
            "Choose while when the number of rounds depends on what happens inside the loop: keep reading until the user types 0, or keep doubling until a target is reached.",
            "Every while loop needs a starting value, a condition and an update that moves towards making the condition false. Without the update the loop never ends.",
            "while (true) with break is a common pattern when the decision to stop is made in the middle of the loop, for example right after reading a value.",
            "do { } while (condition); runs the body once before checking, which suits menus and input that must be asked at least once. Note the semicolon after the condition.",
            "Scanner.hasNextInt() checks whether the next input is a number before you read it, which lets a loop skip or reject bad input instead of crashing."
        ],
        keyPoints: [
            "Start value, condition and update are all needed.",
            "while can run zero times; do-while runs at least once.",
            "while (true) plus break stops in the middle.",
            "hasNextInt() checks input before reading it."
        ],
        examples: [
            {
                title: "Doubling until a target",
                explain: "The number of rounds depends on the values.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int savings = 100;\n        int years = 0;\n        while (savings < 1000) {\n            savings *= 2;\n            years++;\n        }\n        System.out.println(years + \" years, \" + savings + \" JOD\");\n    }\n}",
                output: "4 years, 1600 JOD"
            },
            {
                title: "Reading until a sentinel",
                explain: "The loop stops when the user types 0; that 0 is not added.",
                code: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int total = 0;\n        while (true) {\n            int number = scanner.nextInt();\n            if (number == 0) {\n                break;\n            }\n            total += number;\n        }\n        System.out.println(\"Total: \" + total);\n    }\n}",
                input: "5\n8\n2\n0",
                output: "Total: 15"
            },
            {
                title: "do-while runs once",
                explain: "The condition is false from the start, but the body still runs one time.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int n = 10;\n        do {\n            System.out.println(\"n is \" + n);\n            n++;\n        } while (n < 5);\n    }\n}",
                output: "n is 10"
            }
        ],
        mistakes: [
            {
                title: "Missing update",
                wrong: "int count = 3;\nwhile (count > 0) {\n    System.out.println(count);\n}",
                why: "count never changes, so the loop never ends.",
                right: "int count = 3;\nwhile (count > 0) {\n    System.out.println(count);\n    count--;\n}"
            },
            {
                title: "A semicolon after while",
                wrong: "while (count > 0);\n{\n    count--;\n}",
                why: "The semicolon is an empty loop body, so the loop spins forever and the block below never runs.",
                right: "while (count > 0) {\n    count--;\n}"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int n = 1;\nwhile (n < 20) {\n    n *= 3;\n}\nSystem.out.println(n);",
                options: ["27", "9", "20", "3"],
                correct: 0,
                explanation: "n goes 1, 3, 9, 27."
            },
            {
                question: "How many lines are printed?",
                code: "int x = 10;\nwhile (x > 10) {\n    System.out.println(x);\n    x--;\n}",
                options: ["0", "1", "10", "It never stops"],
                correct: 0,
                explanation: "10 > 10 is false, so the body never runs."
            },
            {
                question: "Which loop always runs its body at least once?",
                options: ["do-while", "while", "for", "for-each"],
                correct: 0,
                explanation: "do-while checks the condition after the body."
            }
        ],
        tryIt: {
            prompt: "Read numbers until 0. Print how many numbers were entered (not counting 0) and the largest, as: Count: 3, Max: 9",
            input: "4\n9\n2\n0",
            expected: "Count: 3, Max: 9",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int count = 0;\n        int largest = 0;\n        while (true) {\n            int number = scanner.nextInt();\n            // stop on 0, otherwise update count and largest\n        }\n        System.out.println(\"Count: \" + count + \", Max: \" + largest);\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int count = 0;\n        int largest = 0;\n        while (true) {\n            int number = scanner.nextInt();\n            if (number == 0) {\n                break;\n            }\n            count++;\n            if (count == 1 || number > largest) {\n                largest = number;\n            }\n        }\n        System.out.println(\"Count: \" + count + \", Max: \" + largest);\n    }\n}"
        }
    },

    "methods": {
        paragraphs: [
            "A method is a named block of code with parameters and a return type. Calling it runs the block with the arguments you pass, and return hands a result back.",
            "Choose a return type that matches the result: int for a count, boolean for a yes/no check, String for text, and void when the method only does something, such as printing.",
            "Methods called directly from main are declared static, because main itself is static and there is no object yet. They are written inside the class, next to main.",
            "Overloading means several methods with the same name but different parameter lists, such as area(double radius) and area(double width, double height). Java picks the one that matches the arguments.",
            "Java passes arguments by value: a method receives a copy of each primitive, so changing a parameter inside the method does not change the caller's variable."
        ],
        keyPoints: [
            "return gives back a value and ends the method.",
            "void methods return nothing.",
            "Methods used from main are static.",
            "Overloading: same name, different parameters."
        ],
        examples: [
            {
                title: "Several small methods",
                explain: "Each method does one job; main combines them.",
                code: "public class Main {\n    static double average(int a, int b, int c) {\n        return (a + b + c) / 3.0;\n    }\n\n    static String grade(double value) {\n        if (value >= 90) return \"A\";\n        if (value >= 80) return \"B\";\n        return \"C\";\n    }\n\n    public static void main(String[] args) {\n        double avg = average(80, 91, 76);\n        System.out.printf(\"%.1f %s%n\", avg, grade(avg));\n    }\n}",
                output: "82.3 B"
            },
            {
                title: "Overloading",
                explain: "Java chooses the method by the number and types of the arguments.",
                code: "public class Main {\n    static int area(int side) {\n        return side * side;\n    }\n\n    static int area(int width, int height) {\n        return width * height;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(area(4));\n        System.out.println(area(3, 5));\n    }\n}",
                output: "16\n15"
            },
            {
                title: "A boolean method as a check",
                explain: "Returning a boolean keeps the check reusable.",
                code: "public class Main {\n    static boolean isPrime(int n) {\n        if (n < 2) return false;\n        for (int i = 2; i * i <= n; i++) {\n            if (n % i == 0) return false;\n        }\n        return true;\n    }\n\n    public static void main(String[] args) {\n        int[] values = {7, 10, 13};\n        for (int n : values) {\n            System.out.println(n + \": \" + (isPrime(n) ? \"prime\" : \"not prime\"));\n        }\n    }\n}",
                output: "7: prime\n10: not prime\n13: prime"
            }
        ],
        mistakes: [
            {
                title: "Not every path returns a value",
                wrong: "static int sign(int n) {\n    if (n > 0) return 1;\n    if (n < 0) return -1;\n}",
                why: "When n is 0 nothing is returned, so the compiler reports: missing return statement.",
                right: "static int sign(int n) {\n    if (n > 0) return 1;\n    if (n < 0) return -1;\n    return 0;\n}"
            },
            {
                title: "Calling a non-static method from main",
                wrong: "int square(int n) { return n * n; }\n\npublic static void main(String[] args) {\n    System.out.println(square(5));\n}",
                why: "main is static, so it cannot call an instance method without an object. The compiler reports: non-static method cannot be referenced from a static context.",
                right: "static int square(int n) { return n * n; }\n\npublic static void main(String[] args) {\n    System.out.println(square(5));\n}"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "static int twice(int n) { return n * 2; }\n// in main:\nSystem.out.println(twice(twice(3)));",
                options: ["12", "6", "9", "3"],
                correct: 0,
                explanation: "twice(3) is 6 and twice(6) is 12."
            },
            {
                question: "Which return type fits a method that only prints a message?",
                options: ["void", "String", "boolean", "int"],
                correct: 0,
                explanation: "void means nothing is returned."
            },
            {
                question: "What is printed?",
                code: "static void addOne(int n) { n = n + 1; }\n// in main:\nint x = 5;\naddOne(x);\nSystem.out.println(x);",
                options: ["5", "6", "0", "It does not compile"],
                correct: 0,
                explanation: "The method changes its own copy of the value; x stays 5."
            }
        ],
        tryIt: {
            prompt: "Write a method static boolean isEven(int n), then read a number and print Even or Odd using it.",
            input: "7",
            expected: "Odd",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    static boolean isEven(int n) {\n        // return true or false\n        return false;\n    }\n\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int number = scanner.nextInt();\n        // print Even or Odd using isEven\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    static boolean isEven(int n) {\n        return n % 2 == 0;\n    }\n\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int number = scanner.nextInt();\n        System.out.println(isEven(number) ? \"Even\" : \"Odd\");\n    }\n}"
        }
    },

    "arrays": {
        paragraphs: [
            "Create an array with values (int[] a = {3, 5, 8};) or with a size (int[] a = new int[5];). A new int array starts filled with zeros, a boolean array with false and a String array with null.",
            "The size is fixed and stored in a.length (a field, so no parentheses). To add items you need a new array, which is why ArrayList is usually preferred when the number of items changes.",
            "java.util.Arrays has helpers: Arrays.toString(a) for printing, Arrays.sort(a) to sort in place, Arrays.fill(a, value) and Arrays.copyOf(a, newLength).",
            "Arrays are objects: int[] b = a; makes b point to the same array, so changing b[0] also changes a[0]. Use a.clone() or Arrays.copyOf for an independent copy.",
            "A loop with an index is the usual way to find a total, a maximum or the position of a value."
        ],
        keyPoints: [
            "Fixed size; indexes from 0 to length - 1.",
            "length is a field: a.length, not a.length().",
            "Arrays.toString, Arrays.sort, Arrays.copyOf.",
            "Assigning an array copies the reference, not the items."
        ],
        examples: [
            {
                title: "Array basics",
                explain: "The last index is length - 1.",
                code: "import java.util.Arrays;\n\npublic class Main {\n    public static void main(String[] args) {\n        int[] marks = {40, 75, 90, 55, 81};\n        System.out.println(marks.length);\n        System.out.println(marks[0] + \" \" + marks[marks.length - 1]);\n        System.out.println(Arrays.toString(marks));\n    }\n}",
                output: "5\n40 81\n[40, 75, 90, 55, 81]"
            },
            {
                title: "Total, maximum and average",
                explain: "One pass over the array collects all three results.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int[] marks = {40, 75, 90, 55, 81};\n        int total = 0;\n        int max = marks[0];\n        for (int mark : marks) {\n            total += mark;\n            if (mark > max) {\n                max = mark;\n            }\n        }\n        double average = (double) total / marks.length;\n        System.out.println(total + \" \" + max + \" \" + average);\n    }\n}",
                output: "341 90 68.2"
            },
            {
                title: "Sorting and shared references",
                explain: "Arrays.sort changes the array; b points to the same array as a, while the clone is separate.",
                code: "import java.util.Arrays;\n\npublic class Main {\n    public static void main(String[] args) {\n        int[] a = {9, 2, 7, 4};\n        Arrays.sort(a);\n        System.out.println(Arrays.toString(a));\n        int[] b = a;\n        int[] copy = a.clone();\n        b[0] = 99;\n        System.out.println(a[0] + \" \" + copy[0]);\n    }\n}",
                output: "[2, 4, 7, 9]\n99 2"
            }
        ],
        mistakes: [
            {
                title: "Index out of bounds",
                wrong: "int[] items = {1, 2, 3};\nSystem.out.println(items[3]);",
                why: "The last index is 2, so this throws ArrayIndexOutOfBoundsException.",
                right: "int[] items = {1, 2, 3};\nSystem.out.println(items[items.length - 1]);"
            },
            {
                title: "Printing an array directly",
                wrong: "System.out.println(scores);",
                why: "This prints something like [I@1b6d3586 (the type and a hash code), not the values.",
                right: "System.out.println(Arrays.toString(scores));"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int[] a = {3, 6, 9, 12};\nSystem.out.println(a[a.length - 2]);",
                options: ["9", "12", "6", "3"],
                correct: 0,
                explanation: "length is 4, so index 2 holds 9."
            },
            {
                question: "What does new int[3] contain?",
                options: ["0, 0, 0", "null, null, null", "1, 2, 3", "Random values"],
                correct: 0,
                explanation: "int arrays start filled with zeros."
            },
            {
                question: "How do you get the number of items in the array a?",
                options: ["a.length", "a.length()", "a.size()", "a.count"],
                correct: 0,
                explanation: "For arrays, length is a field without parentheses."
            }
        ],
        tryIt: {
            prompt: "Read how many marks there are, then the marks. Print the average with one decimal place and how many marks are 50 or more.",
            input: "4\n40 75 90 55",
            expected: "Average: 65.0\nPassed: 3",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int n = scanner.nextInt();\n        int[] marks = new int[n];\n        for (int i = 0; i < n; i++) {\n            marks[i] = scanner.nextInt();\n        }\n        // calculate the average and count the passes\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        int n = scanner.nextInt();\n        int[] marks = new int[n];\n        for (int i = 0; i < n; i++) {\n            marks[i] = scanner.nextInt();\n        }\n        int total = 0;\n        int passed = 0;\n        for (int mark : marks) {\n            total += mark;\n            if (mark >= 50) passed++;\n        }\n        System.out.printf(\"Average: %.1f%n\", (double) total / n);\n        System.out.println(\"Passed: \" + passed);\n    }\n}"
        }
    },

    "lists": {
        paragraphs: [
            "ArrayList<T> is the everyday resizable list in Java. It keeps items in order and grows as needed. T must be a class type, so a list of whole numbers is ArrayList<Integer>, not ArrayList<int>.",
            "Declare it with the List interface: List<String> names = new ArrayList<>();. List.of(\"a\", \"b\") creates a fixed list that cannot be changed; wrap it in new ArrayList<>(...) when you need to add items.",
            "add(item) appends, add(index, item) inserts, get(index) reads, set(index, item) replaces, remove(index) or remove(object) deletes, and size() gives the count.",
            "contains(item) and indexOf(item) search the list. Collections.sort(list) or list.sort(null) sorts it in place.",
            "Careful with ArrayList<Integer>: remove(1) removes the item at index 1, while remove(Integer.valueOf(1)) removes the value 1."
        ],
        keyPoints: [
            "ArrayList grows and shrinks; arrays do not.",
            "Use wrapper types: Integer, Double, Boolean.",
            "add, get, set, remove, size.",
            "List.of creates a list that cannot be changed."
        ],
        examples: [
            {
                title: "Changing a list",
                explain: "Each method changes the same list; printing a list shows its items.",
                code: "import java.util.ArrayList;\nimport java.util.List;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<String> tasks = new ArrayList<>();\n        tasks.add(\"Read\");\n        tasks.add(\"Code\");\n        tasks.add(\"Test\");\n        tasks.add(0, \"Plan\");\n        tasks.remove(\"Code\");\n        System.out.println(tasks);\n        System.out.println(tasks.size() + \" \" + tasks.contains(\"Test\") + \" \" + tasks.indexOf(\"Read\"));\n    }\n}",
                output: "[Plan, Read, Test]\n3 true 1"
            },
            {
                title: "Summing and filtering",
                explain: "A for-each loop works on lists just like on arrays.",
                code: "import java.util.ArrayList;\nimport java.util.List;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<Integer> prices = new ArrayList<>(List.of(4, 12, 7, 20));\n        List<Integer> expensive = new ArrayList<>();\n        int total = 0;\n        for (int price : prices) {\n            total += price;\n            if (price > 10) {\n                expensive.add(price);\n            }\n        }\n        System.out.println(expensive);\n        System.out.println(total);\n    }\n}",
                output: "[12, 20]\n43"
            },
            {
                title: "Sorting and index versus value",
                explain: "remove(0) uses an index; remove(Integer.valueOf(7)) removes the value 7.",
                code: "import java.util.ArrayList;\nimport java.util.Collections;\nimport java.util.List;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<Integer> numbers = new ArrayList<>(List.of(9, 2, 7, 4));\n        Collections.sort(numbers);\n        System.out.println(numbers);\n        numbers.remove(0);\n        numbers.remove(Integer.valueOf(7));\n        System.out.println(numbers);\n    }\n}",
                output: "[2, 4, 7, 9]\n[4, 9]"
            }
        ],
        mistakes: [
            {
                title: "A list of a primitive type",
                wrong: "List<int> numbers = new ArrayList<>();",
                why: "Generic types cannot be primitives, so this does not compile. Use the wrapper class.",
                right: "List<Integer> numbers = new ArrayList<>();"
            },
            {
                title: "Adding to List.of",
                wrong: "List<String> names = List.of(\"Sara\");\nnames.add(\"Omar\");",
                why: "List.of returns an unmodifiable list, so add throws UnsupportedOperationException.",
                right: "List<String> names = new ArrayList<>(List.of(\"Sara\"));\nnames.add(\"Omar\");"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "List<String> list = new ArrayList<>(List.of(\"a\", \"b\", \"c\"));\nlist.set(1, \"x\");\nSystem.out.println(list);",
                options: ["[a, x, c]", "[x, b, c]", "[a, b, x]", "[a, x, b, c]"],
                correct: 0,
                explanation: "set replaces the item at index 1."
            },
            {
                question: "How do you get the number of items in an ArrayList named list?",
                options: ["list.size()", "list.length", "list.length()", "list.count()"],
                correct: 0,
                explanation: "Lists use size(); arrays use length."
            },
            {
                question: "What is printed?",
                code: "List<Integer> n = new ArrayList<>(List.of(5, 6, 7));\nn.remove(1);\nSystem.out.println(n);",
                options: ["[5, 7]", "[6, 7]", "[5, 6]", "[5, 6, 7]"],
                correct: 0,
                explanation: "remove(1) with an int removes the item at index 1, which is 6."
            }
        ],
        tryIt: {
            prompt: "Read words until the word end. Store them in an ArrayList, then print the list sorted and how many words there are.",
            input: "pear\napple\nfig\nend",
            expected: "[apple, fig, pear]\n3",
            starter: "import java.util.ArrayList;\nimport java.util.Collections;\nimport java.util.List;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        List<String> words = new ArrayList<>();\n        // read until end, then sort and print\n    }\n}",
            solution: "import java.util.ArrayList;\nimport java.util.Collections;\nimport java.util.List;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        List<String> words = new ArrayList<>();\n        while (true) {\n            String word = scanner.next();\n            if (word.equals(\"end\")) break;\n            words.add(word);\n        }\n        Collections.sort(words);\n        System.out.println(words);\n        System.out.println(words.size());\n    }\n}"
        }
    },

    "maps": {
        paragraphs: [
            "A Map stores key-value pairs. HashMap<K, V> looks up a key very fast, which makes maps ideal for lookups by name, id or code. Keys are unique; values can repeat.",
            "put(key, value) adds the key or replaces its value. get(key) returns the value, or null when the key is missing, so check with containsKey or use getOrDefault(key, fallback).",
            "Loop over a map with for (Map.Entry<String, Integer> e : map.entrySet()) and read e.getKey() and e.getValue(). keySet() and values() give just one side.",
            "HashMap does not keep any order. Use TreeMap when you want the keys sorted, or LinkedHashMap to keep the order in which keys were added.",
            "Counting is a classic use: counts.put(word, counts.getOrDefault(word, 0) + 1); or the shorter counts.merge(word, 1, Integer::sum);."
        ],
        keyPoints: [
            "put adds or replaces; keys are unique.",
            "get returns null for a missing key.",
            "getOrDefault reads safely.",
            "TreeMap sorts keys; HashMap has no order."
        ],
        examples: [
            {
                title: "Lookups and safe reads",
                explain: "getOrDefault avoids a null result for a missing key.",
                code: "import java.util.HashMap;\nimport java.util.Map;\n\npublic class Main {\n    public static void main(String[] args) {\n        Map<String, Double> prices = new HashMap<>();\n        prices.put(\"coffee\", 1.5);\n        prices.put(\"tea\", 1.0);\n        prices.put(\"coffee\", 1.75);\n        System.out.println(prices.get(\"coffee\"));\n        System.out.println(prices.get(\"water\"));\n        System.out.println(prices.getOrDefault(\"water\", 0.0));\n        System.out.println(prices.containsKey(\"tea\") + \" \" + prices.size());\n    }\n}",
                output: "1.75\nnull\n0.0\ntrue 2"
            },
            {
                title: "Counting words in sorted order",
                explain: "TreeMap keeps the keys in alphabetical order.",
                code: "import java.util.Map;\nimport java.util.TreeMap;\n\npublic class Main {\n    public static void main(String[] args) {\n        String[] words = \"red blue red green blue red\".split(\" \");\n        Map<String, Integer> counts = new TreeMap<>();\n        for (String word : words) {\n            counts.put(word, counts.getOrDefault(word, 0) + 1);\n        }\n        for (Map.Entry<String, Integer> entry : counts.entrySet()) {\n            System.out.println(entry.getKey() + \": \" + entry.getValue());\n        }\n    }\n}",
                output: "blue: 2\ngreen: 1\nred: 3"
            }
        ],
        mistakes: [
            {
                title: "Using a missing key's null value",
                wrong: "Map<String, Integer> stock = new HashMap<>();\nint pens = stock.get(\"pens\");",
                why: "get returns null, and unboxing null into an int throws NullPointerException.",
                right: "Map<String, Integer> stock = new HashMap<>();\nint pens = stock.getOrDefault(\"pens\", 0);"
            },
            {
                title: "Expecting HashMap to keep order",
                wrong: "Map<String, Integer> scores = new HashMap<>();\n// assuming the keys print in the order they were added",
                why: "HashMap order depends on hashing and can look random. Choose the map type that matches the order you need.",
                right: "Map<String, Integer> scores = new LinkedHashMap<>();\n// insertion order; use TreeMap for sorted keys"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "Map<String, Integer> m = new HashMap<>();\nm.put(\"a\", 1);\nm.put(\"a\", 5);\nm.put(\"b\", 2);\nSystem.out.println(m.get(\"a\") + m.get(\"b\"));",
                options: ["7", "3", "6", "a5b2"],
                correct: 0,
                explanation: "The second put replaces a with 5, and 5 + 2 is 7."
            },
            {
                question: "What does map.get(\"x\") return when the key x is missing?",
                options: ["null", "0", "An empty string", "It throws an exception"],
                correct: 0,
                explanation: "get returns null for a missing key."
            },
            {
                question: "Which map keeps its keys sorted?",
                options: ["TreeMap", "HashMap", "LinkedHashMap", "All of them"],
                correct: 0,
                explanation: "TreeMap stores keys in sorted order."
            }
        ],
        tryIt: {
            prompt: "Read pairs of a name and a score until the name end. Print the name with the highest score as: Top: Omar (91)",
            input: "Sara 82\nOmar 91\nLina 77\nend",
            expected: "Top: Omar (91)",
            starter: "import java.util.HashMap;\nimport java.util.Map;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        Map<String, Integer> scores = new HashMap<>();\n        // read pairs until end, then find the best\n    }\n}",
            solution: "import java.util.HashMap;\nimport java.util.Map;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        Map<String, Integer> scores = new HashMap<>();\n        while (true) {\n            String name = scanner.next();\n            if (name.equals(\"end\")) break;\n            scores.put(name, scanner.nextInt());\n        }\n        String best = null;\n        for (Map.Entry<String, Integer> entry : scores.entrySet()) {\n            if (best == null || entry.getValue() > scores.get(best)) {\n                best = entry.getKey();\n            }\n        }\n        System.out.println(\"Top: \" + best + \" (\" + scores.get(best) + \")\");\n    }\n}"
        }
    }
});
