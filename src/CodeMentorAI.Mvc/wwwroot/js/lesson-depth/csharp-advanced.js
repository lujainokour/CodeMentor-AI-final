/* C# lesson depth (Levels 2-3). Merged into window.lessonDepth.csharp; see js/lesson-depth.js.
   Every example's output was checked by running it with the .NET SDK (top-level statements). */
window.lessonDepth = window.lessonDepth || {};
window.lessonDepth.csharp = Object.assign(window.lessonDepth.csharp || {}, {
    "boolean-logic": {
        paragraphs: [
            "A bool expression is either true or false. Comparisons such as age >= 18 produce a bool, and the logical operators combine several of them into one decision.",
            "! is evaluated first, then &&, then ||. a || b && c therefore means a || (b && c). Add parentheses whenever you mix && and ||, both to get the logic right and to make it readable.",
            "Short-circuit evaluation is a safety tool: in name != null && name.Length > 0, the Length check only runs when name is not null, so no NullReferenceException is possible.",
            "Store complex conditions in well-named bool variables: bool canEnter = isMember && !isBanned;. The if statement then reads like a sentence.",
            "The conditional operator condition ? a : b returns one of two values. Use it for short choices; use if / else when each branch does real work."
        ],
        keyPoints: [
            "Order: !, then &&, then ||. Use parentheses.",
            "&& and || stop early (short-circuit).",
            "Name complex conditions with bool variables.",
            "condition ? a : b picks one of two values."
        ],
        examples: [
            {
                title: "Truth table",
                explain: "C# prints bool values as True and False.",
                code: "Console.WriteLine($\"{true && true} {true && false}\");\nConsole.WriteLine($\"{true || false} {false || false}\");\nConsole.WriteLine($\"{!true} {!false}\");",
                output: "True False\nTrue False\nFalse True"
            },
            {
                title: "Named conditions",
                explain: "Each bool variable explains one rule, and the final decision combines them.",
                code: "int age = 20;\nbool isMember = true;\nbool isBanned = false;\nbool isAdult = age >= 18;\nbool canEnter = isAdult && isMember && !isBanned;\nConsole.WriteLine(canEnter ? \"Welcome\" : \"Access denied\");",
                output: "Welcome"
            },
            {
                title: "Short-circuit protection",
                explain: "count is 0, so the division on the right of && is never evaluated.",
                code: "int count = 0;\nint total = 50;\nif (count > 0 && total / count > 5)\n{\n    Console.WriteLine(\"High average\");\n}\nelse\n{\n    Console.WriteLine(\"No data or low average\");\n}",
                output: "No data or low average"
            }
        ],
        mistakes: [
            {
                title: "Using & or | by accident",
                wrong: "if (count > 0 & total / count > 5) { }",
                why: "The single & evaluates both sides, so total / count runs even when count is 0 and throws DivideByZeroException.",
                right: "if (count > 0 && total / count > 5) { }"
            },
            {
                title: "Mixing && and || without parentheses",
                wrong: "if (isAdmin || isMember && isActive) { }",
                why: "&& binds tighter, so this means isAdmin || (isMember && isActive). If you meant the other grouping, write it.",
                right: "if ((isAdmin || isMember) && isActive) { }"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int x = 8;\nConsole.WriteLine(x > 5 && x % 2 == 0);",
                options: ["True", "False", "8", "It does not compile"],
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
                question: "What is printed?",
                code: "int score = 45;\nConsole.WriteLine(score >= 50 ? \"Pass\" : \"Fail\");",
                options: ["Fail", "Pass", "45", "True"],
                correct: 0,
                explanation: "45 >= 50 is false, so the second value is chosen."
            }
        ],
        tryIt: {
            prompt: "Read a year and print Leap year or Not a leap year. A year is a leap year when it is divisible by 4 and not by 100, or when it is divisible by 400.",
            input: "2024",
            expected: "Leap year",
            starter: "int year = int.Parse(Console.ReadLine());\n// combine the rules with && and ||\n",
            solution: "int year = int.Parse(Console.ReadLine());\nbool isLeap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;\nConsole.WriteLine(isLeap ? \"Leap year\" : \"Not a leap year\");"
        }
    },

    "switch": {
        paragraphs: [
            "switch replaces long if / else if chains that compare one value with many fixed options. Each case label is a constant such as 1, \"admin\" or a character.",
            "In a switch statement every case section must end with break, return or another jump. C# does not allow falling through to the next section by accident, which prevents a classic bug from C and Java.",
            "Several labels can share one section: case 6: case 7: Console.WriteLine(\"Weekend\"); break;.",
            "A switch expression returns a value and is often shorter: var name = day switch { 1 => \"Sun\", 2 => \"Mon\", _ => \"Other\" };. The arms are checked in order and _ matches anything else.",
            "Switch expressions support patterns: relational patterns such as >= 90, combinations with and / or, and type patterns. If no arm matches and there is no _, a SwitchExpressionException is thrown at runtime."
        ],
        keyPoints: [
            "Every case section ends with break (no fall-through).",
            "Several case labels can share one section.",
            "value switch { pattern => result, _ => default } returns a value.",
            "Patterns: >= 90, 6 or 7, and more."
        ],
        examples: [
            {
                title: "Menu with a switch statement",
                explain: "Two labels share the same section; default catches the rest.",
                code: "string command = \"q\";\nswitch (command)\n{\n    case \"s\":\n        Console.WriteLine(\"Starting\");\n        break;\n    case \"q\":\n    case \"x\":\n        Console.WriteLine(\"Quitting\");\n        break;\n    default:\n        Console.WriteLine(\"Unknown command\");\n        break;\n}",
                output: "Quitting"
            },
            {
                title: "Grades with relational patterns",
                explain: "The arms are tested from top to bottom, like an else if chain.",
                code: "int[] scores = { 95, 82, 71, 40 };\nforeach (int score in scores)\n{\n    string grade = score switch\n    {\n        >= 90 => \"A\",\n        >= 80 => \"B\",\n        >= 70 => \"C\",\n        _ => \"F\"\n    };\n    Console.WriteLine($\"{score}: {grade}\");\n}",
                output: "95: A\n82: B\n71: C\n40: F"
            }
        ],
        mistakes: [
            {
                title: "Forgetting break",
                wrong: "case 1:\n    Console.WriteLine(\"One\");\ncase 2:\n    Console.WriteLine(\"Two\");\n    break;",
                why: "C# refuses to compile this: Control cannot fall through from one case label ('case 1:') to another (CS0163).",
                right: "case 1:\n    Console.WriteLine(\"One\");\n    break;\ncase 2:\n    Console.WriteLine(\"Two\");\n    break;"
            },
            {
                title: "A catch-all arm placed first",
                wrong: "string grade = score switch { _ => \"F\", >= 90 => \"A\" };",
                why: "_ matches everything, so the later arm can never be reached and the compiler reports an error.",
                right: "string grade = score switch { >= 90 => \"A\", _ => \"F\" };"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int level = 2;\nstring name = level switch\n{\n    1 => \"Beginner\",\n    2 => \"Intermediate\",\n    _ => \"Advanced\"\n};\nConsole.WriteLine(name);",
                options: ["Intermediate", "Beginner", "Advanced", "2"],
                correct: 0,
                explanation: "2 matches the second arm."
            },
            {
                question: "What happens if a case section in a switch statement has no break?",
                options: ["It does not compile", "It falls through to the next case", "It runs default", "It loops forever"],
                correct: 0,
                explanation: "C# forbids implicit fall-through (error CS0163)."
            },
            {
                question: "What is printed?",
                code: "char c = 'e';\nstring kind = c switch\n{\n    'a' or 'e' or 'i' or 'o' or 'u' => \"vowel\",\n    _ => \"consonant\"\n};\nConsole.WriteLine(kind);",
                options: ["vowel", "consonant", "e", "It does not compile"],
                correct: 0,
                explanation: "'e' matches the or pattern."
            }
        ],
        tryIt: {
            prompt: "Read a month number (1-12) and print the season: Winter for 12, 1 and 2; Spring for 3-5; Summer for 6-8; Autumn for 9-11; otherwise Invalid month.",
            input: "4",
            expected: "Spring",
            starter: "int month = int.Parse(Console.ReadLine());\n// use a switch expression\n",
            solution: "int month = int.Parse(Console.ReadLine());\nstring season = month switch\n{\n    12 or 1 or 2 => \"Winter\",\n    >= 3 and <= 5 => \"Spring\",\n    >= 6 and <= 8 => \"Summer\",\n    >= 9 and <= 11 => \"Autumn\",\n    _ => \"Invalid month\"\n};\nConsole.WriteLine(season);"
        }
    },

    "for-loops": {
        paragraphs: [
            "Use for when you know how many times to repeat, or when you need the index. The loop variable declared in the header exists only inside the loop.",
            "The update part can be any statement: i += 2 counts in twos and i-- counts down. for (int i = 10; i > 0; i -= 3) visits 10, 7, 4 and 1.",
            "foreach is simpler when you only need the values: foreach (var name in names). The loop variable is read-only, so you cannot assign to it inside the loop.",
            "Nested loops put one loop inside another. The inner loop runs completely for every round of the outer loop, which is how tables and grids are printed.",
            "break leaves the innermost loop immediately, and continue skips to the next round."
        ],
        keyPoints: [
            "for when you need a count or index; foreach for values.",
            "The update can step by any amount, up or down.",
            "The inner loop of a nested loop runs fully each outer round.",
            "break and continue affect the innermost loop."
        ],
        examples: [
            {
                title: "Multiplication table row",
                explain: "i takes the values 1 to 5.",
                code: "int n = 7;\nfor (int i = 1; i <= 5; i++)\n{\n    Console.WriteLine($\"{n} x {i} = {n * i}\");\n}",
                output: "7 x 1 = 7\n7 x 2 = 14\n7 x 3 = 21\n7 x 4 = 28\n7 x 5 = 35"
            },
            {
                title: "foreach over a string",
                explain: "foreach visits every character; the counter grows only for vowels.",
                code: "string word = \"programming\";\nint vowels = 0;\nforeach (char letter in word)\n{\n    if (\"aeiou\".Contains(letter))\n    {\n        vowels++;\n    }\n}\nConsole.WriteLine($\"{word} has {vowels} vowels\");",
                output: "programming has 3 vowels"
            },
            {
                title: "Nested loops",
                explain: "For each row, the inner loop prints that many stars.",
                code: "for (int row = 1; row <= 3; row++)\n{\n    string line = \"\";\n    for (int col = 1; col <= row; col++)\n    {\n        line += \"*\";\n    }\n    Console.WriteLine(line);\n}",
                output: "*\n**\n***"
            }
        ],
        mistakes: [
            {
                title: "Off-by-one boundary",
                wrong: "for (int i = 1; i < 10; i++) { Console.WriteLine(i); }",
                why: "This prints 1 to 9. Use <= 10 to include 10.",
                right: "for (int i = 1; i <= 10; i++) { Console.WriteLine(i); }"
            },
            {
                title: "Changing the foreach variable",
                wrong: "foreach (int n in numbers)\n{\n    n = n * 2;\n}",
                why: "The foreach iteration variable is read-only, so this does not compile (CS1656). Use a for loop with an index to change items.",
                right: "for (int i = 0; i < numbers.Length; i++)\n{\n    numbers[i] = numbers[i] * 2;\n}"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int total = 0;\nfor (int i = 2; i <= 8; i += 2)\n{\n    total += i;\n}\nConsole.WriteLine(total);",
                options: ["20", "12", "30", "8"],
                correct: 0,
                explanation: "2 + 4 + 6 + 8 = 20."
            },
            {
                question: "How many stars are printed?",
                code: "for (int i = 0; i < 3; i++)\n    for (int j = 0; j < 4; j++)\n        Console.Write(\"*\");",
                options: ["12", "7", "4", "3"],
                correct: 0,
                explanation: "The inner loop runs 4 times for each of the 3 outer rounds."
            },
            {
                question: "Which loop is the simplest way to read every item of a list without an index?",
                options: ["foreach", "while", "do-while", "for with i--"],
                correct: 0,
                explanation: "foreach gives each value directly."
            }
        ],
        tryIt: {
            prompt: "Read a whole number n and print the sum of the even numbers from 1 to n (n included).",
            input: "10",
            expected: "30",
            starter: "int n = int.Parse(Console.ReadLine());\nint total = 0;\n// loop over the even numbers\n\nConsole.WriteLine(total);",
            solution: "int n = int.Parse(Console.ReadLine());\nint total = 0;\nfor (int i = 2; i <= n; i += 2)\n{\n    total += i;\n}\nConsole.WriteLine(total);"
        }
    },

    "while-loops": {
        paragraphs: [
            "Choose while when the number of rounds depends on what happens inside the loop: keep asking until the input is valid, or keep doubling until a target is reached.",
            "Every while loop needs a starting value, a condition and an update that moves towards making the condition false. Without the update the loop never ends.",
            "while (true) with break is a common pattern when the decision to stop is made in the middle of the loop, for example after reading a value.",
            "do { } while (condition); runs the body once before checking, which suits menus and input that must be asked at least once. Note the semicolon after the condition.",
            "int.TryParse inside a loop is the standard way to keep asking until the user types a valid number."
        ],
        keyPoints: [
            "Start value, condition and update are all needed.",
            "while can run zero times; do-while runs at least once.",
            "while (true) plus break stops in the middle.",
            "Use TryParse in a loop for reliable input."
        ],
        examples: [
            {
                title: "Doubling until a target",
                explain: "The number of rounds depends on the values.",
                code: "int savings = 100;\nint years = 0;\nwhile (savings < 1000)\n{\n    savings *= 2;\n    years++;\n}\nConsole.WriteLine($\"{years} years, {savings} JOD\");",
                output: "4 years, 1600 JOD"
            },
            {
                title: "Asking until the input is valid",
                explain: "TryParse returns false for text that is not a number, so the loop asks again.",
                code: "int age;\nwhile (true)\n{\n    string text = Console.ReadLine();\n    if (int.TryParse(text, out age) && age >= 0)\n    {\n        break;\n    }\n    Console.WriteLine(\"Please enter a valid age\");\n}\nConsole.WriteLine($\"Age saved: {age}\");",
                input: "abc\n-5\n21",
                output: "Please enter a valid age\nPlease enter a valid age\nAge saved: 21"
            },
            {
                title: "do-while runs once",
                explain: "The condition is false from the start, but the body still runs one time.",
                code: "int n = 10;\ndo\n{\n    Console.WriteLine($\"n is {n}\");\n    n++;\n} while (n < 5);",
                output: "n is 10"
            }
        ],
        mistakes: [
            {
                title: "Missing update",
                wrong: "int count = 3;\nwhile (count > 0)\n{\n    Console.WriteLine(count);\n}",
                why: "count never changes, so the loop never ends.",
                right: "int count = 3;\nwhile (count > 0)\n{\n    Console.WriteLine(count);\n    count--;\n}"
            },
            {
                title: "A semicolon after while",
                wrong: "while (count > 0);\n{\n    count--;\n}",
                why: "The semicolon is an empty loop body, so the loop spins forever and the block below never runs.",
                right: "while (count > 0)\n{\n    count--;\n}"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int n = 1;\nwhile (n < 20)\n{\n    n *= 3;\n}\nConsole.WriteLine(n);",
                options: ["27", "9", "20", "3"],
                correct: 0,
                explanation: "n goes 1, 3, 9, 27."
            },
            {
                question: "How many lines are printed?",
                code: "int x = 10;\nwhile (x > 10)\n{\n    Console.WriteLine(x);\n    x--;\n}",
                options: ["0", "1", "10", "It never stops"],
                correct: 0,
                explanation: "10 > 10 is false, so the body never runs."
            },
            {
                question: "Which loop always runs its body at least once?",
                options: ["do-while", "while", "for", "foreach"],
                correct: 0,
                explanation: "do-while checks the condition after the body."
            }
        ],
        tryIt: {
            prompt: "Read numbers one per line until 0. Print how many numbers were entered (not counting 0) and the largest, as: Count: 3, Max: 9",
            input: "4\n9\n2\n0",
            expected: "Count: 3, Max: 9",
            starter: "int count = 0;\nint largest = 0;\nwhile (true)\n{\n    int number = int.Parse(Console.ReadLine());\n    // stop on 0, otherwise update count and largest\n}\nConsole.WriteLine($\"Count: {count}, Max: {largest}\");",
            solution: "int count = 0;\nint largest = 0;\nwhile (true)\n{\n    int number = int.Parse(Console.ReadLine());\n    if (number == 0)\n    {\n        break;\n    }\n    count++;\n    if (count == 1 || number > largest)\n    {\n        largest = number;\n    }\n}\nConsole.WriteLine($\"Count: {count}, Max: {largest}\");"
        }
    },

    "methods": {
        paragraphs: [
            "A method is a named block of code with parameters and a return type. Calling it runs the block with the arguments you pass, and return hands a result back.",
            "Choose a return type that matches the result: int for a count, bool for a yes/no check, string for text, and void when the method only does something, such as printing.",
            "In a top-level Program.cs, methods written after the main code are local functions and can be called from above. Inside classes, methods are usually declared static when they do not need an object.",
            "Optional parameters give defaults (string greeting = \"Hello\"), and named arguments make calls clearer: Greet(name: \"Sara\", greeting: \"Welcome\").",
            "Keep methods small and focused. A method called IsValidEmail that returns a bool is easier to test and reuse than one long block that validates, saves and prints."
        ],
        keyPoints: [
            "return gives back a value and ends the method.",
            "void methods return nothing.",
            "Parameters can have default values.",
            "Small, single-purpose methods are easy to test."
        ],
        examples: [
            {
                title: "Several small methods",
                explain: "Each method does one job; the main code combines them.",
                code: "double average = Average(80, 91, 76);\nConsole.WriteLine($\"{average:F1} {Grade(average)}\");\n\ndouble Average(int a, int b, int c) => (a + b + c) / 3.0;\n\nstring Grade(double value)\n{\n    if (value >= 90) return \"A\";\n    if (value >= 80) return \"B\";\n    return \"C\";\n}",
                output: "82.3 B"
            },
            {
                title: "Default and named arguments",
                explain: "The default is used when the argument is omitted.",
                code: "Console.WriteLine(Greet(\"Sara\"));\nConsole.WriteLine(Greet(\"Omar\", \"Welcome\"));\nConsole.WriteLine(Greet(greeting: \"Hi\", name: \"Lina\"));\n\nstring Greet(string name, string greeting = \"Hello\") => $\"{greeting}, {name}!\";",
                output: "Hello, Sara!\nWelcome, Omar!\nHi, Lina!"
            },
            {
                title: "A bool method as a check",
                explain: "Returning a bool keeps the check reusable.",
                code: "foreach (int n in new[] { 7, 10, 13 })\n{\n    Console.WriteLine($\"{n}: {(IsPrime(n) ? \"prime\" : \"not prime\")}\");\n}\n\nbool IsPrime(int n)\n{\n    if (n < 2) return false;\n    for (int i = 2; i * i <= n; i++)\n    {\n        if (n % i == 0) return false;\n    }\n    return true;\n}",
                output: "7: prime\n10: not prime\n13: prime"
            }
        ],
        mistakes: [
            {
                title: "Not every path returns a value",
                wrong: "int Sign(int n)\n{\n    if (n > 0) return 1;\n    if (n < 0) return -1;\n}",
                why: "When n is 0 nothing is returned, so the compiler reports CS0161: not all code paths return a value.",
                right: "int Sign(int n)\n{\n    if (n > 0) return 1;\n    if (n < 0) return -1;\n    return 0;\n}"
            },
            {
                title: "Ignoring the returned value",
                wrong: "Square(5);\nConsole.WriteLine(\"Done\");",
                why: "The result of Square is calculated and thrown away. Store it or use it.",
                right: "int result = Square(5);\nConsole.WriteLine(result);"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "Console.WriteLine(Add(2));\n\nint Add(int a, int b = 10) => a + b;",
                options: ["12", "2", "It does not compile", "10"],
                correct: 0,
                explanation: "b uses its default of 10."
            },
            {
                question: "Which return type fits a method that only prints a message?",
                options: ["void", "string", "bool", "int"],
                correct: 0,
                explanation: "void means nothing is returned."
            },
            {
                question: "What is printed?",
                code: "Console.WriteLine(Twice(Twice(3)));\n\nint Twice(int n) => n * 2;",
                options: ["12", "6", "9", "3"],
                correct: 0,
                explanation: "Twice(3) is 6 and Twice(6) is 12."
            }
        ],
        tryIt: {
            prompt: "Write a method bool IsEven(int n), then read a number and print Even or Odd using it.",
            input: "7",
            expected: "Odd",
            starter: "int number = int.Parse(Console.ReadLine());\n// print Even or Odd using IsEven\n\nbool IsEven(int n)\n{\n    // return true or false\n    return false;\n}",
            solution: "int number = int.Parse(Console.ReadLine());\nConsole.WriteLine(IsEven(number) ? \"Even\" : \"Odd\");\n\nbool IsEven(int n) => n % 2 == 0;"
        }
    },

    "arrays": {
        paragraphs: [
            "Create an array with values (int[] a = { 3, 5, 8 };) or with a size (int[] a = new int[5];). A new numeric array starts filled with zeros and a string array with null.",
            "The size is fixed. To add items you need a new array, which is why List<T> is usually preferred when the number of items changes.",
            "Index from the end with ^: a[^1] is the last item and a[^2] the one before it. Ranges such as a[1..3] copy the items at index 1 and 2.",
            "Useful helpers: Array.Sort(a), Array.Reverse(a), Array.IndexOf(a, value), and the LINQ methods a.Sum(), a.Max(), a.Min() and a.Average().",
            "Arrays are reference types: int[] b = a; makes b point to the same array, so changing b[0] also changes a[0]. Use a.Clone() or a.ToArray() for a copy."
        ],
        keyPoints: [
            "Fixed size; indexes from 0 to Length - 1.",
            "a[^1] is the last item; a[1..3] is a slice.",
            "Sum, Max, Min and Average work on arrays.",
            "Assigning an array copies the reference, not the items."
        ],
        examples: [
            {
                title: "Array basics",
                explain: "^1 counts from the end, and the range creates a new smaller array.",
                code: "int[] marks = { 40, 75, 90, 55, 81 };\nConsole.WriteLine(marks.Length);\nConsole.WriteLine($\"{marks[0]} {marks[^1]}\");\nint[] middle = marks[1..3];\nConsole.WriteLine(string.Join(\", \", middle));\nConsole.WriteLine($\"{marks.Sum()} {marks.Max()} {marks.Average()}\");",
                output: "5\n40 81\n75, 90\n341 90 68.2"
            },
            {
                title: "Sorting and searching",
                explain: "Array.Sort changes the array itself.",
                code: "int[] values = { 9, 2, 7, 4 };\nArray.Sort(values);\nConsole.WriteLine(string.Join(\" \", values));\nConsole.WriteLine(Array.IndexOf(values, 7));\nConsole.WriteLine(Array.IndexOf(values, 5));",
                output: "2 4 7 9\n2\n-1"
            },
            {
                title: "Shared reference",
                explain: "b and a are the same array; the copy is independent.",
                code: "int[] a = { 1, 2, 3 };\nint[] b = a;\nint[] copy = (int[])a.Clone();\nb[0] = 99;\nConsole.WriteLine($\"{a[0]} {copy[0]}\");",
                output: "99 1"
            }
        ],
        mistakes: [
            {
                title: "Index out of range",
                wrong: "int[] items = { 1, 2, 3 };\nConsole.WriteLine(items[3]);",
                why: "The last index is 2, so this throws IndexOutOfRangeException.",
                right: "int[] items = { 1, 2, 3 };\nConsole.WriteLine(items[^1]);"
            },
            {
                title: "Printing an array directly",
                wrong: "Console.WriteLine(scores);",
                why: "This prints the type name System.Int32[], not the values.",
                right: "Console.WriteLine(string.Join(\", \", scores));"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "int[] a = { 3, 6, 9, 12 };\nConsole.WriteLine(a[^2]);",
                options: ["9", "12", "6", "3"],
                correct: 0,
                explanation: "^1 is 12, so ^2 is 9."
            },
            {
                question: "What does new int[3] contain?",
                options: ["0, 0, 0", "Nothing (null)", "1, 2, 3", "Random values"],
                correct: 0,
                explanation: "Numeric arrays start filled with zeros."
            },
            {
                question: "What is printed?",
                code: "int[] a = { 5, 1, 4 };\nArray.Sort(a);\nConsole.WriteLine(a[0]);",
                options: ["1", "5", "4", "0"],
                correct: 0,
                explanation: "After sorting the smallest value is first."
            }
        ],
        tryIt: {
            prompt: "Read marks on one line separated by spaces. Print the average with one decimal place and how many marks are 50 or more.",
            input: "40 75 90 55",
            expected: "Average: 65.0\nPassed: 3",
            starter: "int[] marks = Console.ReadLine().Split(' ').Select(int.Parse).ToArray();\n// calculate the average and count the passes\n",
            solution: "int[] marks = Console.ReadLine().Split(' ').Select(int.Parse).ToArray();\nint passed = 0;\nforeach (int mark in marks)\n{\n    if (mark >= 50) passed++;\n}\nConsole.WriteLine($\"Average: {marks.Average():F1}\");\nConsole.WriteLine($\"Passed: {passed}\");"
        }
    },

    "lists": {
        paragraphs: [
            "List<T> is the everyday collection in C#: it keeps items in order, grows and shrinks as needed, and T says what type the items have, such as List<string>.",
            "A collection initializer fills a list in one line: var names = new List<string> { \"Sara\", \"Omar\" };. With C# 12 you can also write List<int> nums = [1, 2, 3];.",
            "Add appends, Insert(index, item) places an item at a position, Remove(item) deletes the first match, RemoveAt(index) deletes by position and Clear empties the list.",
            "Count gives the number of items, Contains checks for a value and IndexOf returns its position or -1. Sort sorts in place.",
            "LINQ methods such as Where, Select, OrderBy and Sum work on lists and return new sequences: scores.Where(s => s >= 50).Count() counts the passes."
        ],
        keyPoints: [
            "List<T> grows and shrinks; arrays do not.",
            "Add, Insert, Remove, RemoveAt, Clear.",
            "Count, Contains, IndexOf, Sort.",
            "LINQ: Where filters, Select transforms."
        ],
        examples: [
            {
                title: "Changing a list",
                explain: "Each method changes the same list.",
                code: "var tasks = new List<string> { \"Read\", \"Code\" };\ntasks.Add(\"Test\");\ntasks.Insert(0, \"Plan\");\ntasks.Remove(\"Code\");\nConsole.WriteLine(string.Join(\", \", tasks));\nConsole.WriteLine($\"{tasks.Count} {tasks.Contains(\"Test\")} {tasks.IndexOf(\"Read\")}\");",
                output: "Plan, Read, Test\n3 True 1"
            },
            {
                title: "Filtering and transforming with LINQ",
                explain: "Where keeps matching items and Select changes each one.",
                code: "var prices = new List<int> { 4, 12, 7, 20 };\nvar expensive = prices.Where(p => p > 10).ToList();\nvar doubled = prices.Select(p => p * 2).ToList();\nConsole.WriteLine(string.Join(\" \", expensive));\nConsole.WriteLine(string.Join(\" \", doubled));\nConsole.WriteLine(prices.Sum());",
                output: "12 20\n8 24 14 40\n43"
            },
            {
                title: "A list of records",
                explain: "Lists can hold any type, including your own records.",
                code: "var students = new List<Student>\n{\n    new(\"Sara\", 82),\n    new(\"Omar\", 74),\n    new(\"Lina\", 91)\n};\nforeach (var s in students.OrderByDescending(s => s.Score))\n{\n    Console.WriteLine($\"{s.Name}: {s.Score}\");\n}\n\nrecord Student(string Name, int Score);",
                output: "Lina: 91\nSara: 82\nOmar: 74"
            }
        ],
        mistakes: [
            {
                title: "Removing items inside foreach",
                wrong: "foreach (var n in numbers)\n{\n    if (n < 0) numbers.Remove(n);\n}",
                why: "Changing a list while foreach is reading it throws InvalidOperationException: Collection was modified.",
                right: "numbers.RemoveAll(n => n < 0);"
            },
            {
                title: "Using Length on a list",
                wrong: "Console.WriteLine(names.Length);",
                why: "List<T> has Count, not Length (which belongs to arrays and strings), so this does not compile.",
                right: "Console.WriteLine(names.Count);"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "var list = new List<int> { 3, 6, 9 };\nlist.RemoveAt(1);\nConsole.WriteLine(string.Join(\",\", list));",
                options: ["3,9", "6,9", "3,6", "9"],
                correct: 0,
                explanation: "RemoveAt(1) removes the item at index 1, which is 6."
            },
            {
                question: "What is printed?",
                code: "var nums = new List<int> { 5, 8, 3, 10 };\nConsole.WriteLine(nums.Where(n => n > 4).Count());",
                options: ["3", "2", "4", "1"],
                correct: 0,
                explanation: "5, 8 and 10 are greater than 4."
            },
            {
                question: "Which method sorts a List<int> in place?",
                options: ["Sort()", "OrderBy()", "Order()", "Arrange()"],
                correct: 0,
                explanation: "Sort changes the list itself; OrderBy returns a new sequence."
            }
        ],
        tryIt: {
            prompt: "Read words on one line. Store them in a List<string>, remove duplicates and print the unique words in alphabetical order separated by spaces, then the count.",
            input: "pear apple pear fig apple",
            expected: "apple fig pear\n3",
            starter: "var words = Console.ReadLine().Split(' ').ToList();\n",
            solution: "var words = Console.ReadLine().Split(' ').ToList();\nvar unique = words.Distinct().ToList();\nunique.Sort();\nConsole.WriteLine(string.Join(\" \", unique));\nConsole.WriteLine(unique.Count);"
        }
    },

    "dictionaries": {
        paragraphs: [
            "Dictionary<TKey, TValue> maps keys to values. Looking up a key is very fast even with many entries, which makes dictionaries ideal for lookups by name, id or code.",
            "dict[key] = value adds the key or replaces its value. Add(key, value) only adds and throws ArgumentException if the key already exists.",
            "Reading dict[key] for a missing key throws KeyNotFoundException. Use ContainsKey, TryGetValue(key, out var value) or GetValueOrDefault(key, fallback) when a key may be missing.",
            "foreach (var (key, value) in dict) visits every pair; .Keys and .Values give just one side. A Dictionary does not promise any order, so sort the keys when order matters.",
            "Counting is a classic use: counts[word] = counts.GetValueOrDefault(word) + 1;."
        ],
        keyPoints: [
            "dict[key] = value adds or replaces.",
            "Reading a missing key with dict[key] throws.",
            "TryGetValue and GetValueOrDefault read safely.",
            "Sort keys when you need a stable order."
        ],
        examples: [
            {
                title: "Lookups and safe reads",
                explain: "TryGetValue returns false instead of throwing.",
                code: "var prices = new Dictionary<string, double>\n{\n    [\"coffee\"] = 1.5,\n    [\"tea\"] = 1.0\n};\nprices[\"juice\"] = 2.25;\nConsole.WriteLine(prices[\"coffee\"]);\nif (prices.TryGetValue(\"water\", out double price))\n{\n    Console.WriteLine(price);\n}\nelse\n{\n    Console.WriteLine(\"water is not on the menu\");\n}\nConsole.WriteLine(prices.Count);",
                output: "1.5\nwater is not on the menu\n3"
            },
            {
                title: "Counting words",
                explain: "GetValueOrDefault starts each new word at 0.",
                code: "string[] words = \"red blue red green blue red\".Split(' ');\nvar counts = new Dictionary<string, int>();\nforeach (string word in words)\n{\n    counts[word] = counts.GetValueOrDefault(word) + 1;\n}\nforeach (var key in counts.Keys.OrderBy(k => k))\n{\n    Console.WriteLine($\"{key}: {counts[key]}\");\n}",
                output: "blue: 2\ngreen: 1\nred: 3"
            }
        ],
        mistakes: [
            {
                title: "Reading a missing key",
                wrong: "var stock = new Dictionary<string, int>();\nConsole.WriteLine(stock[\"pens\"]);",
                why: "The key does not exist, so this throws KeyNotFoundException.",
                right: "var stock = new Dictionary<string, int>();\nConsole.WriteLine(stock.GetValueOrDefault(\"pens\"));"
            },
            {
                title: "Add with an existing key",
                wrong: "stock.Add(\"pens\", 5);\nstock.Add(\"pens\", 7);",
                why: "Add throws ArgumentException when the key is already present. Use the indexer to replace.",
                right: "stock[\"pens\"] = 5;\nstock[\"pens\"] = 7;"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "var d = new Dictionary<string, int> { [\"a\"] = 1 };\nd[\"a\"] = 5;\nd[\"b\"] = 2;\nConsole.WriteLine(d[\"a\"] + d[\"b\"]);",
                options: ["7", "3", "6", "It throws"],
                correct: 0,
                explanation: "a is replaced by 5, and 5 + 2 is 7."
            },
            {
                question: "What is printed?",
                code: "var d = new Dictionary<string, int>();\nConsole.WriteLine(d.GetValueOrDefault(\"x\", -1));",
                options: ["-1", "0", "null", "It throws"],
                correct: 0,
                explanation: "The key is missing, so the given fallback -1 is returned."
            },
            {
                question: "What does d.Add(\"k\", 1) do if \"k\" already exists?",
                options: ["Throws ArgumentException", "Replaces the value", "Adds a second entry", "Nothing"],
                correct: 0,
                explanation: "Add refuses duplicate keys; the indexer replaces."
            }
        ],
        tryIt: {
            prompt: "Read lines of the form name:score until the user types end. Print the name with the highest score as: Top: Omar (91)",
            input: "Sara:82\nOmar:91\nLina:77\nend",
            expected: "Top: Omar (91)",
            starter: "var scores = new Dictionary<string, int>();\nwhile (true)\n{\n    string line = Console.ReadLine();\n    if (line == \"end\") break;\n    // split and store\n}\n// find the best\n",
            solution: "var scores = new Dictionary<string, int>();\nwhile (true)\n{\n    string line = Console.ReadLine();\n    if (line == \"end\") break;\n    string[] parts = line.Split(':');\n    scores[parts[0]] = int.Parse(parts[1]);\n}\nvar best = scores.OrderByDescending(pair => pair.Value).First();\nConsole.WriteLine($\"Top: {best.Key} ({best.Value})\");"
        }
    }
});
