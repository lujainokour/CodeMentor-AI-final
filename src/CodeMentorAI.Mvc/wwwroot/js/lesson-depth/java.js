/* Java lesson depth (Level 1). Display only; see js/lesson-depth.js. Every example is a complete program (save it as Main.java). */
window.lessonDepth = window.lessonDepth || {};
window.lessonDepth.java = {
    "variables": {
        paragraphs: [
            "Java code lives inside a class, and a program starts in the method public static void main(String[] args). Every example below is a complete program: save it as Main.java and run it with java Main.java.",
            "A variable declaration names a type, then the variable: int lessons = 4;. The common primitive types are int (whole numbers), double (decimals), boolean (true or false) and char (one character in single quotes). String, with a capital S, holds text in double quotes.",
            "Java is statically typed: once age is declared as int, it can only hold int values. The compiler checks this before the program runs, so a wrong type is a compile error rather than a surprise later.",
            "A local variable must be assigned before it is read. var (Java 10 and later) lets the compiler infer the type from the value, as in var city = \"Amman\";, but the type is still fixed.",
            "Mark a value that must not change with final: final int MAX_LEVEL = 6;. By convention, variables use camelCase (totalPrice), constants use UPPER_CASE and class names start with a capital letter."
        ],
        keyPoints: [
            "Programs start in public static void main(String[] args).",
            "Primitive types: int, double, boolean, char. Text uses String.",
            "A variable's type never changes.",
            "final makes a value constant."
        ],
        examples: [
            {
                title: "Several types together",
                explain: "Each variable has its own type. Java prints boolean values in lowercase.",
                code: "public class Main {\n    public static void main(String[] args) {\n        String course = \"Java Foundations\";\n        int lessons = 4;\n        double hours = 2.5;\n        boolean isFree = true;\n        char grade = 'A';\n\n        System.out.println(course);\n        System.out.println(lessons);\n        System.out.println(hours);\n        System.out.println(isFree);\n        System.out.println(grade);\n    }\n}",
                output: "Java Foundations\n4\n2.5\ntrue\nA"
            },
            {
                title: "Updating a value",
                explain: "The right side is calculated first, then stored back in the same variable. += is a shortcut for the same idea.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int points = 10;\n        points = points + 5;\n        points += 10;\n        System.out.println(points);\n    }\n}",
                output: "25"
            },
            {
                title: "A constant with final",
                explain: "MAX_LEVEL cannot be reassigned. Using a named constant explains what the number means.",
                code: "public class Main {\n    public static void main(String[] args) {\n        final int MAX_LEVEL = 6;\n        int currentLevel = 2;\n        int remaining = MAX_LEVEL - currentLevel;\n        System.out.println(\"Levels left: \" + remaining);\n    }\n}",
                output: "Levels left: 4"
            }
        ],
        mistakes: [
            {
                title: "Storing text in a number variable",
                wrong: "int age = \"19\";",
                why: "\"19\" is a String. The compiler reports: incompatible types: String cannot be converted to int.",
                right: "int age = 19;"
            },
            {
                title: "Writing string instead of String",
                wrong: "string name = \"Maya\";",
                why: "Java is case-sensitive and the class is String with a capital S. string is reported as: cannot find symbol.",
                right: "String name = \"Maya\";"
            },
            {
                title: "Reading a variable that has no value yet",
                wrong: "int total;\nSystem.out.println(total);",
                why: "Local variables have no default value, so the compiler reports: variable total might not have been initialized.",
                right: "int total = 0;\nSystem.out.println(total);"
            }
        ],
        practice: [
            {
                question: "Which type should store the value true?",
                options: ["boolean", "String", "int", "char"],
                correct: 0,
                explanation: "boolean holds true or false."
            },
            {
                question: "What does this print?",
                code: "int a = 5;\nint b = a;\na = 8;\nSystem.out.println(b);",
                options: ["5", "8", "13", "a"],
                correct: 0,
                explanation: "b received a copy of 5. Changing a afterwards does not affect b."
            },
            {
                question: "Which declaration is valid Java?",
                options: ["char initial = 'M';", "char initial = \"M\";", "String name = 'Maya';", "int count = 2.5;"],
                correct: 0,
                explanation: "char uses single quotes around one character. Strings need double quotes, and 2.5 is not an int."
            }
        ],
        tryIt: {
            prompt: "Write a program that declares a String city with \"Amman\", an int year with 2026 and a double temperature with 18.5. Print each on its own line, then add 1 to year and print it again.",
            expected: "Amman\n2026\n18.5\n2027",
            starter: "public class Main {\n    public static void main(String[] args) {\n        // declare city, year and temperature\n\n        // print them, then add 1 to year and print it\n    }\n}",
            solution: "public class Main {\n    public static void main(String[] args) {\n        String city = \"Amman\";\n        int year = 2026;\n        double temperature = 18.5;\n        System.out.println(city);\n        System.out.println(year);\n        System.out.println(temperature);\n        year++;\n        System.out.println(year);\n    }\n}"
        }
    },

    "input-output": {
        paragraphs: [
            "System.out.println prints a value and ends the line. System.out.print prints without ending the line, which suits a prompt that the user answers on the same line.",
            "Scanner reads what the user types. Import it at the top of the file with import java.util.Scanner; and create one with Scanner in = new Scanner(System.in);. Create a single Scanner and reuse it for every input.",
            "nextLine() returns the whole line as a String. nextInt() and nextDouble() read one number. If the user types something that is not a number, nextInt() throws an InputMismatchException.",
            "A classic trap: nextInt() reads the number but leaves the Enter key in the input. A nextLine() called straight after it returns an empty string. A safe approach is to read every line with nextLine() and convert it with Integer.parseInt or Double.parseDouble.",
            "To build output, join text and values with +, or use System.out.printf with placeholders: %s for text, %d for whole numbers, %.2f for a decimal with two places and %n for a new line."
        ],
        keyPoints: [
            "Scanner in = new Scanner(System.in); needs import java.util.Scanner;.",
            "nextLine() reads a String; nextInt() and nextDouble() read numbers.",
            "After nextInt(), a following nextLine() may return an empty line.",
            "printf: %s text, %d whole number, %.2f two decimals, %n new line."
        ],
        examples: [
            {
                title: "Reading a name and an age",
                explain: "Both values are read as lines; the age is converted with Integer.parseInt, which avoids the nextInt / nextLine trap.",
                code: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        String name = in.nextLine();\n        int age = Integer.parseInt(in.nextLine());\n        System.out.println(name + \" will be \" + (age + 1) + \" next year.\");\n    }\n}",
                input: "Maya\n19",
                output: "Maya will be 20 next year."
            },
            {
                title: "Formatting with printf",
                explain: "%d inserts the int, %s the String and %.2f the total with two decimal places.",
                code: "public class Main {\n    public static void main(String[] args) {\n        String item = \"Notebook\";\n        int quantity = 3;\n        double price = 1.5;\n        System.out.printf(\"%d x %s = %.2f JOD%n\", quantity, item, quantity * price);\n    }\n}",
                output: "3 x Notebook = 4.50 JOD"
            },
            {
                title: "print versus println",
                explain: "print keeps the cursor on the same line; println ends the line.",
                code: "public class Main {\n    public static void main(String[] args) {\n        System.out.print(\"Loading\");\n        System.out.print(\"...\");\n        System.out.println(\"done\");\n        System.out.println(\"Next line\");\n    }\n}",
                output: "Loading...done\nNext line"
            }
        ],
        mistakes: [
            {
                title: "Forgetting the import",
                wrong: "Scanner in = new Scanner(System.in);",
                why: "Without import java.util.Scanner; at the top of the file, the compiler reports: cannot find symbol Scanner.",
                right: "import java.util.Scanner;\n// ... inside main:\nScanner in = new Scanner(System.in);"
            },
            {
                title: "nextInt() followed by nextLine()",
                wrong: "int age = in.nextInt();\nString name = in.nextLine();",
                why: "nextInt() leaves the Enter key in the input, so nextLine() immediately returns an empty String and the name is lost.",
                right: "int age = Integer.parseInt(in.nextLine());\nString name = in.nextLine();"
            },
            {
                title: "Adding numbers inside a text join",
                wrong: "System.out.println(\"Total: \" + 2 + 3);",
                why: "Java works left to right: \"Total: \" + 2 is text, then + 3 adds more text, printing Total: 23.",
                right: "System.out.println(\"Total: \" + (2 + 3));"
            }
        ],
        practice: [
            {
                question: "Which Scanner method reads a whole line of text?",
                options: ["nextLine()", "next()", "nextInt()", "readLine()"],
                correct: 0,
                explanation: "nextLine() returns everything up to the end of the line. next() reads only one word."
            },
            {
                question: "What does this print?",
                code: "System.out.println(\"Sum: \" + 4 + 5);",
                options: ["Sum: 45", "Sum: 9", "Sum: 4 5", "It does not compile"],
                correct: 0,
                explanation: "Once text is on the left, + joins text, so 4 and 5 are added as characters."
            },
            {
                question: "Which printf placeholder shows a double with two decimal places?",
                options: ["%.2f", "%d", "%s", "%2d"],
                correct: 0,
                explanation: "%.2f formats a decimal number with two digits after the point."
            }
        ],
        tryIt: {
            prompt: "Read a name and a number of hours studied (one per line). Print: <name> studied <hours> hours (<minutes> minutes).",
            input: "Lina\n6",
            expected: "Lina studied 6 hours (360 minutes).",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        // read the name and the hours, then print the sentence\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        String name = in.nextLine();\n        int hours = Integer.parseInt(in.nextLine());\n        System.out.println(name + \" studied \" + hours + \" hours (\" + (hours * 60) + \" minutes).\");\n    }\n}"
        }
    },

    "numbers": {
        paragraphs: [
            "Java's arithmetic operators are +, -, *, / and % (remainder). 17 % 5 is 2 because 17 = 3 x 5 + 2. n % 2 == 0 is the usual test for an even number.",
            "The operand types decide the result type. Two int values produce an int, so 7 / 2 is 3 and the fraction is lost. If either side is a double, the result is a double: 7 / 2.0 and (double) 7 / 2 are both 3.5.",
            "A cast converts between number types. (int) 3.9 is 3 because the decimal part is cut off, not rounded. Math.round(3.9) returns 4 (as a long), and Math.max, Math.min, Math.abs and Math.sqrt cover other common needs.",
            "Multiplication, division and remainder run before addition and subtraction. Write averages as (a + b + c) / 3.0 so the sum happens first and the division keeps its decimals.",
            "Compound operators update a variable in place: total += 5, count -= 1, count++ and count--. An int has a limited range (about plus or minus 2.1 billion); for larger whole numbers use long."
        ],
        keyPoints: [
            "int / int drops the fraction: 7 / 2 is 3.",
            "Use a double operand to keep decimals: 7 / 2.0 is 3.5.",
            "(int) cuts off decimals; Math.round rounds.",
            "% returns the remainder."
        ],
        examples: [
            {
                title: "Minutes into hours",
                explain: "Integer division gives whole hours; % gives the minutes left over.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int minutes = 135;\n        int hours = minutes / 60;\n        int rest = minutes % 60;\n        System.out.println(hours + \" h \" + rest + \" min\");\n    }\n}",
                output: "2 h 15 min"
            },
            {
                title: "A correct average",
                explain: "Dividing by the int 3 loses the decimals; dividing by 3.0 keeps them. printf rounds the display to two places.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int a = 80, b = 91, c = 76;\n        System.out.println((a + b + c) / 3);\n        System.out.printf(\"%.2f%n\", (a + b + c) / 3.0);\n    }\n}",
                output: "82\n82.33"
            },
            {
                title: "Casting and rounding",
                explain: "The cast cuts off the decimal part, while Math.round rounds to the nearest whole number.",
                code: "public class Main {\n    public static void main(String[] args) {\n        double price = 3.86;\n        System.out.println((int) price);\n        System.out.println(Math.round(price));\n        System.out.println(Math.max(4, 9));\n        System.out.println(Math.abs(-7));\n    }\n}",
                output: "3\n4\n9\n7"
            }
        ],
        mistakes: [
            {
                title: "Integer division in an average",
                wrong: "int sum = 7;\ndouble average = sum / 2;",
                why: "sum / 2 is calculated with ints (3) before it is stored, so average is 3.0, not 3.5.",
                right: "int sum = 7;\ndouble average = sum / 2.0;"
            },
            {
                title: "Storing a decimal in an int",
                wrong: "int price = 2.5;",
                why: "The compiler refuses: incompatible types: possible lossy conversion from double to int. Use a double, or cast on purpose if you really want the whole part.",
                right: "double price = 2.5;"
            }
        ],
        practice: [
            {
                question: "What does System.out.println(9 / 2); print?",
                options: ["4", "4.5", "5", "4.0"],
                correct: 0,
                explanation: "Both values are int, so the result is the int 4."
            },
            {
                question: "What does this print?",
                code: "int x = 10;\nx += 5;\nx %= 4;\nSystem.out.println(x);",
                options: ["3", "15", "1", "2"],
                correct: 0,
                explanation: "x becomes 15, and 15 % 4 is 3."
            },
            {
                question: "What is the value of (int) 7.9?",
                options: ["7", "8", "7.9", "It does not compile"],
                correct: 0,
                explanation: "Casting to int drops the decimal part."
            }
        ],
        tryIt: {
            prompt: "Read a number of seconds and print it as minutes and seconds, for example 125 becomes 2 min 5 s.",
            input: "125",
            expected: "2 min 5 s",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        int seconds = in.nextInt();\n        // use / and %\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        int seconds = in.nextInt();\n        int minutes = seconds / 60;\n        int rest = seconds % 60;\n        System.out.println(minutes + \" min \" + rest + \" s\");\n    }\n}"
        }
    },

    "conditions": {
        paragraphs: [
            "if takes a boolean condition in parentheses and runs its block in braces only when the condition is true. The condition must really be a boolean; if (count) does not compile when count is an int.",
            "else if adds more cases and else catches everything left. Java checks from the top and runs only the first matching block, so put the strictest condition first.",
            "&& (and), || (or) and ! (not) combine conditions. && and || stop as soon as the answer is known, so in (count > 0 && total / count > 5) the division never runs when count is 0.",
            "For Strings, == checks whether two variables refer to the same object in memory, not whether the text is the same. Always compare text with equals, as in name.equals(\"Maya\"), or equalsIgnoreCase when capital letters should not matter.",
            "Always write braces around a block, even for one statement. It prevents bugs when a second line is added later. Java also has switch for many fixed values, which comes in the next level."
        ],
        keyPoints: [
            "The condition must be a boolean in parentheses.",
            "Only the first true branch runs.",
            "&& is and, || is or, ! is not.",
            "Compare Strings with equals, never ==."
        ],
        examples: [
            {
                title: "Grade bands",
                explain: "Conditions are checked in order. 85 fails the first and passes the second.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int score = 85;\n        if (score >= 90) {\n            System.out.println(\"A\");\n        } else if (score >= 80) {\n            System.out.println(\"B\");\n        } else if (score >= 70) {\n            System.out.println(\"C\");\n        } else {\n            System.out.println(\"Needs more practice\");\n        }\n    }\n}",
                output: "B"
            },
            {
                title: "Comparing text correctly",
                explain: "equals compares the characters. equalsIgnoreCase also ignores capital letters.",
                code: "public class Main {\n    public static void main(String[] args) {\n        String answer = \"Yes\";\n        System.out.println(answer.equals(\"yes\"));\n        System.out.println(answer.equalsIgnoreCase(\"yes\"));\n        if (answer.equalsIgnoreCase(\"yes\")) {\n            System.out.println(\"Confirmed\");\n        }\n    }\n}",
                output: "false\ntrue\nConfirmed"
            },
            {
                title: "Combining conditions",
                explain: "Both sides of && must be true for entry.",
                code: "public class Main {\n    public static void main(String[] args) {\n        int age = 16;\n        boolean hasTicket = true;\n        if (age >= 12 && hasTicket) {\n            System.out.println(\"Allowed\");\n        } else {\n            System.out.println(\"Not allowed\");\n        }\n    }\n}",
                output: "Allowed"
            }
        ],
        mistakes: [
            {
                title: "Comparing Strings with ==",
                wrong: "if (name == \"Maya\") { ... }",
                why: "== compares object references, so it can be false even when the text is identical (for example text read with Scanner).",
                right: "if (name.equals(\"Maya\")) { ... }"
            },
            {
                title: "A semicolon after the condition",
                wrong: "if (score >= 50);\n{\n    System.out.println(\"Pass\");\n}",
                why: "The semicolon ends the if with an empty statement, so the block below runs every time.",
                right: "if (score >= 50) {\n    System.out.println(\"Pass\");\n}"
            },
            {
                title: "Using = instead of ==",
                wrong: "if (score = 100) { ... }",
                why: "= assigns, and the result is an int, so the compiler reports: incompatible types: int cannot be converted to boolean.",
                right: "if (score == 100) { ... }"
            }
        ],
        practice: [
            {
                question: "What is printed when x is 7?",
                code: "if (x > 10) {\n    System.out.println(\"big\");\n} else if (x > 5) {\n    System.out.println(\"medium\");\n} else {\n    System.out.println(\"small\");\n}",
                options: ["medium", "big", "small", "medium and small"],
                correct: 0,
                explanation: "7 > 10 is false and 7 > 5 is true, so only medium is printed."
            },
            {
                question: "What is the value of (5 > 3) && !(2 > 1)?",
                options: ["false", "true", "1", "It does not compile"],
                correct: 0,
                explanation: "true && !true is true && false, which is false."
            },
            {
                question: "What does \"Java\".equals(\"java\") return?",
                options: ["false", "true", "It does not compile", "It throws an exception"],
                correct: 0,
                explanation: "equals is case-sensitive. equalsIgnoreCase would return true."
            }
        ],
        tryIt: {
            prompt: "Read a temperature (whole number). Print Cold below 10, Warm from 10 to 25 (25 included) and Hot above 25.",
            input: "25",
            expected: "Warm",
            starter: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        int temp = in.nextInt();\n        // write the if / else if / else chain\n    }\n}",
            solution: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        int temp = in.nextInt();\n        if (temp < 10) {\n            System.out.println(\"Cold\");\n        } else if (temp <= 25) {\n            System.out.println(\"Warm\");\n        } else {\n            System.out.println(\"Hot\");\n        }\n    }\n}"
        }
    }
};
