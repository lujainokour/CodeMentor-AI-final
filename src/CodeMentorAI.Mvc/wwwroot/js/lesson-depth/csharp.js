/* C# lesson depth (Level 1). Display only; see js/lesson-depth.js. Examples use top-level statements (Program.cs, .NET 6 and later)
   and every example's output was checked by running it with the .NET SDK. */
window.lessonDepth = window.lessonDepth || {};
window.lessonDepth.csharp = {
    "variables": {
        paragraphs: [
            "A variable in C# has a type, a name and a value: int age = 19; declares a variable called age that can only ever hold int values. The compiler checks every use, so many mistakes are caught before the program runs.",
            "The most common types are int (whole numbers), double (decimal numbers), bool (true or false), char (one character in single quotes, such as 'A') and string (text in double quotes). For money, C# also has decimal, written with an m suffix: 19.99m.",
            "A local variable must be given a value before it is read. Declaring int total; and then printing it is a compile error, not a crash at runtime.",
            "var lets the compiler work out the type from the value on the right: var city = \"Amman\"; makes city a string. The type is still fixed; you cannot later store a number in city.",
            "Use const for values that never change, such as const int MaxLevel = 6;. C# naming conventions use camelCase for local variables (totalPrice) and PascalCase for constants, methods and classes (MaxLevel)."
        ],
        keyPoints: [
            "Every variable has a fixed type: int, double, bool, char, string, decimal.",
            "A local variable must be assigned before it is used.",
            "var infers the type, but the type is still fixed.",
            "const values cannot be changed after they are declared."
        ],
        examples: [
            {
                title: "Several types together",
                explain: "Each variable is declared with its own type. bool values print as True or False.",
                code: "string course = \"C# Foundations\";\nint lessons = 4;\ndouble hours = 2.5;\nbool isFree = true;\nchar grade = 'A';\n\nConsole.WriteLine(course);\nConsole.WriteLine(lessons);\nConsole.WriteLine(hours);\nConsole.WriteLine(isFree);\nConsole.WriteLine(grade);",
                output: "C# Foundations\n4\n2.5\nTrue\nA"
            },
            {
                title: "var and updating a value",
                explain: "var infers int from 10. The variable can be updated with another int but never with text.",
                code: "var points = 10;\npoints = points + 5;\npoints += 10;\nConsole.WriteLine(points);",
                output: "25"
            },
            {
                title: "Constants",
                explain: "A const is set once. It makes the meaning of a number clear and protects it from being changed by mistake.",
                code: "const int MaxLevel = 6;\nint currentLevel = 2;\nint remaining = MaxLevel - currentLevel;\nConsole.WriteLine($\"Levels left: {remaining}\");",
                output: "Levels left: 4"
            }
        ],
        mistakes: [
            {
                title: "Storing the wrong type",
                wrong: "int age = \"19\";",
                why: "\"19\" is a string, not an int. The compiler reports error CS0029: Cannot implicitly convert type 'string' to 'int'.",
                right: "int age = 19;"
            },
            {
                title: "Using a variable before giving it a value",
                wrong: "int total;\nConsole.WriteLine(total);",
                why: "C# refuses to read an unassigned local variable (error CS0165).",
                right: "int total = 0;\nConsole.WriteLine(total);"
            },
            {
                title: "Missing semicolon or wrong quotes",
                wrong: "string name = 'Maya'\nchar initial = \"M\";",
                why: "Every statement ends with ;. Strings use double quotes and a char uses single quotes around exactly one character.",
                right: "string name = \"Maya\";\nchar initial = 'M';"
            }
        ],
        practice: [
            {
                question: "Which type is best for storing true or false?",
                options: ["bool", "string", "int", "char"],
                correct: 0,
                explanation: "bool has exactly two values: true and false."
            },
            {
                question: "What does this print?",
                code: "int a = 5;\nint b = a;\na = 8;\nConsole.WriteLine(b);",
                options: ["5", "8", "13", "a"],
                correct: 0,
                explanation: "b received a copy of the value 5. Changing a later does not affect b."
            },
            {
                question: "What happens with var x = 10; followed by x = \"ten\";?",
                options: ["A compile error", "x becomes \"ten\"", "x becomes 0", "It prints ten"],
                correct: 0,
                explanation: "var made x an int, and a string cannot be stored in an int variable."
            }
        ],
        tryIt: {
            prompt: "Declare a string city with the value \"Amman\", an int year with 2026 and a double temperature with 18.5. Print each on its own line, then add 1 to year and print it again.",
            expected: "Amman\n2026\n18.5\n2027",
            starter: "// Declare city, year and temperature\n\n// Print them\n\n// Add 1 to year and print it\n",
            solution: "string city = \"Amman\";\nint year = 2026;\ndouble temperature = 18.5;\nConsole.WriteLine(city);\nConsole.WriteLine(year);\nConsole.WriteLine(temperature);\nyear++;\nConsole.WriteLine(year);"
        }
    },

    "input-output": {
        paragraphs: [
            "Console.WriteLine prints a value and moves to a new line. Console.Write prints without the new line, which is useful for a prompt that the user answers on the same line.",
            "Console.ReadLine waits until the user presses Enter and returns the typed line as a string. Even if the user types 25, you receive the text \"25\".",
            "To calculate with input, convert it: int.Parse(text) and double.Parse(text). Parse throws a FormatException when the text is not a valid number, which stops the program.",
            "int.TryParse(text, out int value) is the safe alternative. It returns true and fills value when the text is a number, and returns false instead of crashing when it is not. Real programs use it whenever the user types data.",
            "String interpolation puts values inside text: $\"Total: {total}\". You can format inside the braces: {price:F2} shows two decimal places and {count,3} pads to a width of 3."
        ],
        keyPoints: [
            "Console.Write stays on the same line; Console.WriteLine ends the line.",
            "Console.ReadLine always returns text (a string).",
            "int.Parse converts text but throws on bad input; int.TryParse returns false instead.",
            "$\"...{value}...\" inserts values; {value:F2} formats decimals."
        ],
        examples: [
            {
                title: "Reading a number and calculating",
                explain: "The age is read as text, converted with int.Parse, and used in a calculation.",
                code: "Console.Write(\"Your age: \");\nint age = int.Parse(Console.ReadLine());\nConsole.WriteLine($\"Next year you will be {age + 1}.\");",
                input: "19",
                terminal: true,
                output: "Your age: 19\nNext year you will be 20."
            },
            {
                title: "Safe input with TryParse",
                explain: "\"abc\" is not a number, so TryParse returns false and the program explains the problem instead of crashing.",
                code: "string text = \"abc\";\nif (int.TryParse(text, out int number))\n{\n    Console.WriteLine($\"Double: {number * 2}\");\n}\nelse\n{\n    Console.WriteLine($\"'{text}' is not a whole number.\");\n}",
                output: "'abc' is not a whole number."
            },
            {
                title: "Formatting a receipt",
                explain: "F2 always shows two decimal places, which suits prices.",
                code: "string item = \"Notebook\";\nint quantity = 3;\ndouble price = 1.5;\nConsole.WriteLine($\"{quantity} x {item} = {quantity * price:F2} JOD\");",
                output: "3 x Notebook = 4.50 JOD"
            }
        ],
        mistakes: [
            {
                title: "Doing maths with the text from ReadLine",
                wrong: "string text = Console.ReadLine();\nint next = text + 1;",
                why: "text + 1 joins strings (\"19\" + 1 is \"191\") and cannot be stored in an int, so this does not compile.",
                right: "int age = int.Parse(Console.ReadLine());\nint next = age + 1;"
            },
            {
                title: "Forgetting the $ before an interpolated string",
                wrong: "Console.WriteLine(\"Hello, {name}!\");",
                why: "Without $ the braces are printed as they are: Hello, {name}!",
                right: "Console.WriteLine($\"Hello, {name}!\");"
            },
            {
                title: "Trusting user input with Parse",
                wrong: "int age = int.Parse(\"twenty\");",
                why: "Parse throws a FormatException for text that is not a number. Use TryParse when the input comes from a user.",
                right: "if (!int.TryParse(\"twenty\", out int age))\n{\n    Console.WriteLine(\"Please type a number.\");\n}"
            }
        ],
        practice: [
            {
                question: "What type does Console.ReadLine() return?",
                options: ["string", "int", "double", "char"],
                correct: 0,
                explanation: "It always returns the typed line as text."
            },
            {
                question: "What does int.TryParse(\"12a\", out int n) return?",
                options: ["false", "true", "12", "It throws an exception"],
                correct: 0,
                explanation: "\"12a\" is not a valid int, so TryParse returns false and does not throw."
            },
            {
                question: "What does this print?",
                code: "double avg = 7.0 / 3;\nConsole.WriteLine($\"{avg:F2}\");",
                options: ["2.33", "2.3", "2.333", "2"],
                correct: 0,
                explanation: "F2 rounds to two decimal places: 2.33."
            }
        ],
        tryIt: {
            prompt: "Read a name and a number of hours studied (whole number), then print: <name> studied <hours> hours this week (<minutes> minutes).",
            input: "Lina\n6",
            expected: "Lina studied 6 hours this week (360 minutes).",
            starter: "string name = Console.ReadLine();\n// read and convert the hours\n\n// print the sentence\n",
            solution: "string name = Console.ReadLine();\nint hours = int.Parse(Console.ReadLine());\nConsole.WriteLine($\"{name} studied {hours} hours this week ({hours * 60} minutes).\");"
        }
    },

    "numbers": {
        paragraphs: [
            "The operators +, -, *, / and % work on numbers. % returns the remainder of a division: 17 % 5 is 2. It is used to test even numbers (n % 2 == 0) and to split values such as minutes into hours.",
            "The result type follows the operand types. int with int gives int, so 7 / 2 is 3 because the fraction is dropped. If either operand is a double, the result is a double: 7 / 2.0 is 3.5, and so is (double)7 / 2.",
            "A cast converts between number types. (double)count turns an int into a double. (int)3.9 gives 3 because casting cuts off the decimal part. To round, use Math.Round(3.9), which gives 4.",
            "Multiplication, division and remainder run before addition and subtraction. Use parentheses for averages: (a + b + c) / 3.0.",
            "Shortcut operators update a variable in place: total += 5, count -= 1, count++ and count--. The Math class adds common helpers: Math.Max, Math.Min, Math.Abs, Math.Pow and Math.Sqrt."
        ],
        keyPoints: [
            "int / int drops the fraction: 7 / 2 is 3.",
            "Make one operand a double to keep decimals.",
            "(int) cuts off decimals; Math.Round rounds.",
            "% gives the remainder."
        ],
        examples: [
            {
                title: "Minutes into hours",
                explain: "Integer division gives the whole hours and % gives the minutes left over.",
                code: "int minutes = 135;\nint hours = minutes / 60;\nint rest = minutes % 60;\nConsole.WriteLine($\"{hours} h {rest} min\");",
                output: "2 h 15 min"
            },
            {
                title: "A correct average",
                explain: "Dividing by 3 would drop the decimals. Dividing by 3.0 keeps them.",
                code: "int a = 80, b = 91, c = 76;\nConsole.WriteLine((a + b + c) / 3);\nConsole.WriteLine((a + b + c) / 3.0);",
                output: "82\n82.33333333333333"
            },
            {
                title: "Casting and rounding",
                explain: "The cast cuts off the decimal part; Math.Round rounds to the nearest value or to a number of decimal places.",
                code: "double price = 3.86;\nConsole.WriteLine((int)price);\nConsole.WriteLine(Math.Round(price));\nConsole.WriteLine(Math.Round(price, 1));\nConsole.WriteLine(Math.Max(4, 9));",
                output: "3\n4\n3.9\n9"
            }
        ],
        mistakes: [
            {
                title: "Integer division in an average",
                wrong: "int sum = 7;\ndouble average = sum / 2;",
                why: "sum / 2 is calculated with ints first (3), and only then stored in the double, so average is 3, not 3.5.",
                right: "int sum = 7;\ndouble average = sum / 2.0;"
            },
            {
                title: "Expecting a cast to round",
                wrong: "int rounded = (int)4.7;",
                why: "Casting drops the decimal part, so rounded is 4. Use Math.Round when you want 5.",
                right: "int rounded = (int)Math.Round(4.7);"
            }
        ],
        practice: [
            {
                question: "What does Console.WriteLine(9 / 2); print?",
                options: ["4", "4.5", "5", "4.0"],
                correct: 0,
                explanation: "Both values are int, so the fraction is dropped."
            },
            {
                question: "What does this print?",
                code: "int x = 10;\nx += 5;\nx %= 4;\nConsole.WriteLine(x);",
                options: ["3", "15", "1", "2"],
                correct: 0,
                explanation: "x becomes 15, and 15 % 4 is 3."
            },
            {
                question: "Which expression gives 2.5?",
                options: ["5 / 2.0", "5 / 2", "(int)5.0 / 2", "5 % 2"],
                correct: 0,
                explanation: "Only 5 / 2.0 has a double operand. The others give 2, 2 and 1."
            }
        ],
        tryIt: {
            prompt: "Read a number of seconds and print it as minutes and seconds, for example 125 becomes 2 min 5 s.",
            input: "125",
            expected: "2 min 5 s",
            starter: "int seconds = int.Parse(Console.ReadLine());\n// use / and %\n",
            solution: "int seconds = int.Parse(Console.ReadLine());\nint minutes = seconds / 60;\nint rest = seconds % 60;\nConsole.WriteLine($\"{minutes} min {rest} s\");"
        }
    },

    "conditions": {
        paragraphs: [
            "if evaluates a bool condition in parentheses. When it is true the block in braces runs; when it is false the block is skipped. Unlike some languages, C# requires a real bool: if (count) does not compile when count is an int.",
            "else if and else extend the decision. C# checks the conditions from the top and runs only the first block whose condition is true, so put the strictest condition first.",
            "Combine conditions with && (and), || (or) and ! (not). && and || stop early: in (count > 0 && total / count > 5), the division only runs when count is greater than zero.",
            "== compares numbers, bools and string contents. For text that may differ in capital letters, use string.Equals(a, b, StringComparison.OrdinalIgnoreCase) or compare a.ToLower() with b.ToLower().",
            "Braces are optional for a single statement, but always writing them avoids bugs when you later add a second line. For many fixed values, C# also offers switch, which you will meet in the next level."
        ],
        keyPoints: [
            "The condition must be a bool in parentheses.",
            "Only the first true branch runs.",
            "&& is and, || is or, ! is not.",
            "Always use braces { } around blocks."
        ],
        examples: [
            {
                title: "Grade bands",
                explain: "The conditions are checked in order, so 85 stops at the second branch.",
                code: "int score = 85;\nif (score >= 90)\n{\n    Console.WriteLine(\"A\");\n}\nelse if (score >= 80)\n{\n    Console.WriteLine(\"B\");\n}\nelse if (score >= 70)\n{\n    Console.WriteLine(\"C\");\n}\nelse\n{\n    Console.WriteLine(\"Needs more practice\");\n}",
                output: "B"
            },
            {
                title: "Combining conditions",
                explain: "Both parts of && must be true. The ! operator reverses a bool.",
                code: "int age = 16;\nbool hasTicket = true;\nif (age >= 12 && hasTicket)\n{\n    Console.WriteLine(\"Allowed\");\n}\nif (!hasTicket || age < 12)\n{\n    Console.WriteLine(\"Not allowed\");\n}",
                output: "Allowed"
            },
            {
                title: "Even or odd",
                explain: "The remainder after dividing by 2 decides the branch.",
                code: "int number = 7;\nif (number % 2 == 0)\n{\n    Console.WriteLine($\"{number} is even\");\n}\nelse\n{\n    Console.WriteLine($\"{number} is odd\");\n}",
                output: "7 is odd"
            }
        ],
        mistakes: [
            {
                title: "Using = instead of ==",
                wrong: "if (score = 100) { }",
                why: "= assigns. The result is an int, not a bool, so the compiler reports error CS0029.",
                right: "if (score == 100) { }"
            },
            {
                title: "A semicolon right after the condition",
                wrong: "if (score >= 50);\n{\n    Console.WriteLine(\"Pass\");\n}",
                why: "The ; ends the if with an empty statement, so the block below always runs. The compiler warns about a possible mistaken empty statement (CS0642).",
                right: "if (score >= 50)\n{\n    Console.WriteLine(\"Pass\");\n}"
            },
            {
                title: "Checking a wide condition first",
                wrong: "if (score >= 50) { Console.WriteLine(\"Pass\"); }\nelse if (score >= 90) { Console.WriteLine(\"Excellent\"); }",
                why: "95 already matches the first condition, so Excellent can never be printed.",
                right: "if (score >= 90) { Console.WriteLine(\"Excellent\"); }\nelse if (score >= 50) { Console.WriteLine(\"Pass\"); }"
            }
        ],
        practice: [
            {
                question: "What is printed when x is 7?",
                code: "if (x > 10)\n{\n    Console.WriteLine(\"big\");\n}\nelse if (x > 5)\n{\n    Console.WriteLine(\"medium\");\n}\nelse\n{\n    Console.WriteLine(\"small\");\n}",
                options: ["medium", "big", "small", "medium and small"],
                correct: 0,
                explanation: "7 > 10 is false and 7 > 5 is true, so only medium is printed."
            },
            {
                question: "What is the value of (5 > 3) && !(2 > 1)?",
                options: ["false", "true", "1", "It does not compile"],
                correct: 0,
                explanation: "5 > 3 is true, 2 > 1 is true and ! makes it false. true && false is false."
            },
            {
                question: "What does \"Maya\" == \"maya\" evaluate to in C#?",
                options: ["false", "true", "It does not compile", "It throws an exception"],
                correct: 0,
                explanation: "== compares contents exactly, and capital letters differ."
            }
        ],
        tryIt: {
            prompt: "Read a temperature (whole number). Print Cold below 10, Warm from 10 to 25 (25 included) and Hot above 25.",
            input: "25",
            expected: "Warm",
            starter: "int temp = int.Parse(Console.ReadLine());\n// write the if / else if / else chain\n",
            solution: "int temp = int.Parse(Console.ReadLine());\nif (temp < 10)\n{\n    Console.WriteLine(\"Cold\");\n}\nelse if (temp <= 25)\n{\n    Console.WriteLine(\"Warm\");\n}\nelse\n{\n    Console.WriteLine(\"Hot\");\n}"
        }
    }
};
