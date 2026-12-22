/* Python lesson depth (Levels 1-2). Display only; see js/lesson-depth.js. Every example's output was checked by running it. */
window.lessonDepth = window.lessonDepth || {};
window.lessonDepth.python = {
    "variables": {
        paragraphs: [
            "Think of a variable as a label attached to a value, not as a box that holds it. When Python runs score = 10, it creates the value 10 and attaches the name score to it. Later lines use the name to reach the value.",
            "Python reads a program from top to bottom, so a variable must be assigned before it is used. Using a name that has not been assigned yet stops the program with a NameError.",
            "The right side of = is evaluated first, then the result is stored under the name on the left. That is why count = count + 1 is valid: Python reads the current value of count, adds 1, and attaches the name to the new value.",
            "Good names make code readable. Use lowercase words joined with underscores (snake_case), such as total_price or student_name. Names may contain letters, digits and underscores, cannot start with a digit, and are case-sensitive: Score and score are two different variables.",
            "Python can assign several names in one line, for example x, y = 3, 5. It can also swap two values without a temporary variable: x, y = y, x."
        ],
        keyPoints: [
            "= assigns a value; the right side is evaluated first.",
            "A variable must be assigned before it is used.",
            "Names are case-sensitive and use snake_case by convention.",
            "Reassigning a name replaces the value it refers to."
        ],
        examples: [
            {
                title: "Updating a value",
                explain: "The same name is updated step by step. Each line reads the current value and stores a new one.",
                code: "points = 10\npoints = points + 5\npoints = points * 2\nprint(points)",
                output: "30"
            },
            {
                title: "Several variables and a swap",
                explain: "Multiple assignment sets both names at once. The swap works because the right side (y, x) is evaluated before anything is stored.",
                code: "x, y = 3, 5\nprint(x, y)\nx, y = y, x\nprint(x, y)",
                output: "3 5\n5 3"
            },
            {
                title: "Combining text variables",
                explain: "+ joins two strings. Spaces are not added automatically, so the space is written inside the quotes.",
                code: "first_name = \"Sara\"\nlast_name = \"Ali\"\nfull_name = first_name + \" \" + last_name\nprint(full_name)",
                output: "Sara Ali"
            }
        ],
        mistakes: [
            {
                title: "Using a variable before assigning it",
                wrong: "print(total)\ntotal = 50",
                why: "Python runs line 1 before line 2, so total does not exist yet. The program stops with NameError: name 'total' is not defined.",
                right: "total = 50\nprint(total)"
            },
            {
                title: "Different capitalisation",
                wrong: "Name = \"Omar\"\nprint(name)",
                why: "Name and name are different variables. Pick one spelling and use it everywhere; lowercase is the convention.",
                right: "name = \"Omar\"\nprint(name)"
            },
            {
                title: "Invalid variable names",
                wrong: "2nd_score = 80\nmy score = 90",
                why: "A name cannot start with a digit and cannot contain spaces. Both lines raise a SyntaxError.",
                right: "second_score = 80\nmy_score = 90"
            }
        ],
        practice: [
            {
                question: "What does this program print?",
                code: "a = 4\nb = a\na = 10\nprint(b)",
                options: ["4", "10", "a", "An error"],
                correct: 0,
                explanation: "b = a attaches b to the value 4. Reassigning a later does not change b."
            },
            {
                question: "Which of these is a valid Python variable name?",
                options: ["total_score", "2total", "total score", "total-score"],
                correct: 0,
                explanation: "Names may use letters, digits and underscores but cannot start with a digit or contain spaces or hyphens."
            },
            {
                question: "What is printed?",
                code: "count = 3\ncount = count + 1\ncount = count * 2\nprint(count)",
                options: ["8", "7", "6", "5"],
                correct: 0,
                explanation: "count becomes 3 + 1 = 4, then 4 * 2 = 8."
            }
        ],
        tryIt: {
            prompt: "Create a variable city with the value \"Amman\" and a variable year with the value 2026. Print the city, then increase year by 1 and print it.",
            starter: "# Create city and year here\n\n# Print city\n\n# Add 1 to year, then print it\n",
            expected: "Amman\n2027",
            solution: "city = \"Amman\"\nyear = 2026\nprint(city)\nyear = year + 1\nprint(year)"
        }
    },

    "data-types": {
        paragraphs: [
            "A type tells Python what kind of value something is and which operations make sense for it. You can add two numbers, and you can join two strings, but you cannot add a number to a string directly.",
            "Strings (str) are written inside single or double quotes. \"21\" is text made of the characters 2 and 1, while 21 is a number. They look similar when printed but behave differently.",
            "int stores whole numbers of any size, such as -3, 0 or 2026. float stores numbers with a decimal point, such as 3.14 or 2.0. Dividing with / always produces a float, even when the result is whole: 10 / 2 is 5.0.",
            "bool has exactly two values, True and False, written with a capital first letter. Comparisons such as 5 > 3 produce a bool, which is how programs make decisions in the next level.",
            "You can convert between types with int(), float(), str() and bool(). Converting changes the value you work with; it does not change the original variable unless you assign the result back."
        ],
        keyPoints: [
            "str is text, int is a whole number, float has a decimal point, bool is True or False.",
            "type(value) shows a value's type.",
            "/ always returns a float.",
            "Use int(), float() and str() to convert between types."
        ],
        examples: [
            {
                title: "Inspecting several types",
                explain: "type() reports the class of each value. Note that 3.0 is a float even though it is a whole amount.",
                code: "print(type(\"hello\"))\nprint(type(42))\nprint(type(3.0))\nprint(type(10 / 2))",
                output: "<class 'str'>\n<class 'int'>\n<class 'float'>\n<class 'float'>"
            },
            {
                title: "Text that looks like a number",
                explain: "+ joins strings but adds numbers. Converting with int() changes the behaviour.",
                code: "a = \"5\"\nb = \"7\"\nprint(a + b)\nprint(int(a) + int(b))",
                output: "57\n12"
            },
            {
                title: "Converting a number to text",
                explain: "str() turns a number into text so it can be joined with other text.",
                code: "age = 20\nmessage = \"I am \" + str(age) + \" years old\"\nprint(message)",
                output: "I am 20 years old"
            }
        ],
        mistakes: [
            {
                title: "Joining text and a number with +",
                wrong: "age = 20\nprint(\"Age: \" + age)",
                why: "Python refuses to join a str and an int and raises TypeError: can only concatenate str (not \"int\") to str.",
                right: "age = 20\nprint(\"Age: \" + str(age))\nprint(f\"Age: {age}\")"
            },
            {
                title: "Writing true instead of True",
                wrong: "is_ready = true",
                why: "Python's boolean values are True and False with a capital letter. Lowercase true is treated as an unknown variable name (NameError).",
                right: "is_ready = True"
            },
            {
                title: "Expecting int() to round",
                wrong: "print(int(3.9))",
                why: "int() cuts off the decimal part instead of rounding, so this prints 3. Use round(3.9) when you want 4.",
                right: "print(round(3.9))"
            }
        ],
        practice: [
            {
                question: "What is the type of the value 7 / 7?",
                options: ["float", "int", "str", "bool"],
                correct: 0,
                explanation: "The / operator always produces a float, so 7 / 7 is 1.0."
            },
            {
                question: "What does this print?",
                code: "print(\"3\" + \"4\")",
                options: ["34", "7", "3 4", "An error"],
                correct: 0,
                explanation: "Both values are strings, so + joins them into \"34\"."
            },
            {
                question: "Which value is a bool?",
                options: ["False", "\"False\"", "0.0", "\"0\""],
                correct: 0,
                explanation: "False without quotes is a bool. With quotes it is a string."
            }
        ],
        tryIt: {
            prompt: "Store your height in metres as a float (use 1.7) and your age as an int (use 20). Print the type of each, then print the age converted to a float.",
            starter: "height = \nage = \n\n# print the two types, then age as a float\n",
            expected: "<class 'float'>\n<class 'int'>\n20.0",
            solution: "height = 1.7\nage = 20\nprint(type(height))\nprint(type(age))\nprint(float(age))"
        }
    },

    "input-output": {
        paragraphs: [
            "Most programs follow the same pattern: get input, process it, and show output. In Python, input() handles the first step and print() the last.",
            "input() can show a prompt to the user: name = input(\"Your name: \"). The prompt is printed on the same line, and the program waits until the user presses Enter. Whatever was typed is returned as a string, without the Enter key.",
            "print() accepts several values separated by commas and puts one space between them: print(\"Total:\", 5) shows Total: 5. The sep argument changes the separator and end changes what is printed at the end instead of a new line.",
            "An f-string starts with f before the quotes. Anything inside { } is evaluated as Python code and inserted into the text, so f\"{a + b}\" shows the sum. This is the clearest way to mix text and values.",
            "Because input() always returns text, convert it before doing arithmetic: age = int(input()). You will practise converting numbers in the next lesson."
        ],
        keyPoints: [
            "input() always returns a str.",
            "print(a, b) separates values with a space; sep and end change that.",
            "f-strings insert values with {expression}.",
            "Convert input with int() or float() before calculating."
        ],
        examples: [
            {
                title: "Prompt and greeting",
                explain: "The prompt text appears before the user types. The output below is what the terminal shows, including what the user typed after each prompt.",
                code: "name = input(\"Your name: \")\ncity = input(\"Your city: \")\nprint(f\"{name} lives in {city}.\")",
                input: "Lina\nIrbid",
                terminal: true,
                output: "Your name: Lina\nYour city: Irbid\nLina lives in Irbid."
            },
            {
                title: "sep and end",
                explain: "sep sets the text between values; end replaces the newline at the end of a print.",
                code: "print(\"2026\", \"12\", \"04\", sep=\"-\")\nprint(\"Loading\", end=\"...\")\nprint(\"done\")",
                output: "2026-12-04\nLoading...done"
            },
            {
                title: "Expressions inside an f-string",
                explain: "Any expression can go inside the braces, including calculations and method calls.",
                code: "item = \"book\"\nprice = 4\nprint(f\"3 x {item.upper()} = {3 * price} JOD\")",
                output: "3 x BOOK = 12 JOD"
            }
        ],
        mistakes: [
            {
                title: "Forgetting the f in an f-string",
                wrong: "name = \"Ali\"\nprint(\"Hello, {name}\")",
                why: "Without the f prefix the braces are printed literally: Hello, {name}.",
                right: "name = \"Ali\"\nprint(f\"Hello, {name}\")"
            },
            {
                title: "Doing maths with input text",
                wrong: "age = input()\nprint(age + 1)",
                why: "age is a string, so adding the number 1 raises a TypeError.",
                right: "age = int(input())\nprint(age + 1)"
            }
        ],
        practice: [
            {
                question: "What does this print?",
                code: "print(\"a\", \"b\", \"c\", sep=\"\")",
                options: ["abc", "a b c", "a,b,c", "a\nb\nc"],
                correct: 0,
                explanation: "sep=\"\" puts nothing between the values."
            },
            {
                question: "The user types 5. What is printed?",
                code: "x = input()\nprint(x * 2)",
                options: ["55", "10", "x2", "An error"],
                correct: 0,
                explanation: "x is the string \"5\", and multiplying a string by 2 repeats it."
            },
            {
                question: "Which line prints Score: 9 when points is 9?",
                options: ["print(f\"Score: {points}\")", "print(\"Score: {points}\")", "print(f\"Score: points\")", "print(\"Score: \" + points)"],
                correct: 0,
                explanation: "Only the f-string with {points} inserts the value. The last option fails because points is an int."
            }
        ],
        tryIt: {
            prompt: "Read a name and a favourite language from the input, then print one sentence: <name> is learning <language>!",
            input: "Huda\nPython",
            expected: "Huda is learning Python!",
            starter: "name = input()\nlanguage = input()\n# print the sentence with an f-string\n",
            solution: "name = input()\nlanguage = input()\nprint(f\"{name} is learning {language}!\")"
        }
    },

    "numbers": {
        paragraphs: [
            "Python has seven arithmetic operators: + (add), - (subtract), * (multiply), / (divide), // (whole-number division), % (remainder) and ** (power).",
            "// divides and rounds down to a whole number, and % gives what is left over. Together they split a quantity: 17 // 5 is 3 and 17 % 5 is 2, because 17 = 3 x 5 + 2. % is also the usual way to test if a number is even: n % 2 == 0.",
            "Python follows the usual order of operations: ** first, then *, /, // and %, then + and -. Use parentheses when you want a different order or simply to make the intent clear: (2 + 3) * 4 is 20, while 2 + 3 * 4 is 14.",
            "Decimal numbers are stored in binary, so some results are not exact: 0.1 + 0.2 shows 0.30000000000000004. For display, format the value, for example f\"{value:.2f}\", or use round(value, 2).",
            "Shortcut operators update a variable in place: total += 5 means total = total + 5. The same works with -=, *= and /=."
        ],
        keyPoints: [
            "// gives the whole-number part of a division; % gives the remainder.",
            "** is power: 2 ** 3 is 8.",
            "Parentheses control the order of operations.",
            "Format money and measurements with :.2f."
        ],
        examples: [
            {
                title: "Minutes to hours and minutes",
                explain: "// and % split a total into whole hours and the minutes left over.",
                code: "minutes = 135\nhours = minutes // 60\nleft = minutes % 60\nprint(f\"{hours} h {left} min\")",
                output: "2 h 15 min"
            },
            {
                title: "Order of operations",
                explain: "Multiplication happens before addition unless parentheses say otherwise.",
                code: "print(2 + 3 * 4)\nprint((2 + 3) * 4)\nprint(2 ** 3)",
                output: "14\n20\n8"
            },
            {
                title: "Average of three marks",
                explain: "The marks are read as text, converted to int, and the average is formatted to one decimal place.",
                code: "a = int(input())\nb = int(input())\nc = int(input())\naverage = (a + b + c) / 3\nprint(f\"Average: {average:.1f}\")",
                input: "80\n91\n75",
                output: "Average: 82.0"
            }
        ],
        mistakes: [
            {
                title: "Missing parentheses in an average",
                wrong: "average = a + b + c / 3",
                why: "Only c is divided by 3 because / runs before +. Group the sum first.",
                right: "average = (a + b + c) / 3"
            },
            {
                title: "Converting decimal text with int()",
                wrong: "price = int(\"2.5\")",
                why: "int() cannot read text with a decimal point and raises ValueError. Use float() for decimals.",
                right: "price = float(\"2.5\")"
            },
            {
                title: "Expecting exact decimal results",
                wrong: "print(0.1 + 0.2 == 0.3)",
                why: "This prints False because of tiny binary rounding errors. Round before comparing, or compare with a small tolerance.",
                right: "print(round(0.1 + 0.2, 2) == 0.3)"
            }
        ],
        practice: [
            {
                question: "What is 17 % 5?",
                options: ["2", "3", "3.4", "12"],
                correct: 0,
                explanation: "17 = 3 x 5 + 2, so the remainder is 2."
            },
            {
                question: "What does this print?",
                code: "print(10 // 4, 10 / 4)",
                options: ["2 2.5", "2.5 2.5", "2 2", "3 2.5"],
                correct: 0,
                explanation: "// rounds down to 2, and / gives the exact result 2.5."
            },
            {
                question: "What is the value of 2 + 6 / 2?",
                options: ["5.0", "4.0", "5", "4"],
                correct: 0,
                explanation: "Division runs first: 6 / 2 is 3.0, then 2 + 3.0 is 5.0 (a float because of /)."
            }
        ],
        tryIt: {
            prompt: "Read a number of seconds and print it as minutes and seconds in the form M:SS min. For 125 seconds the result is 2:05 min.",
            input: "125",
            expected: "2:05 min",
            starter: "seconds = int(input())\n# use // and %\n",
            solution: "seconds = int(input())\nminutes = seconds // 60\nleft = seconds % 60\nprint(f\"{minutes}:{left:02d} min\")",
            note: ":02d pads a whole number with a leading zero to two digits, so 5 becomes 05."
        }
    },

    "conditions": {
        paragraphs: [
            "A condition is an expression that is either True or False. if checks the condition once; when it is True, Python runs the indented block below it, and when it is False, Python skips that block.",
            "if, elif and else form one chain. Python checks the conditions from top to bottom and runs only the first block whose condition is True. The rest of the chain is skipped, even if a later condition would also be True.",
            "Because of that, the order of conditions matters. When checking ranges such as grades, start with the strictest condition (score >= 90) and move down. If you start with score >= 50, every high score would stop there.",
            "Indentation is part of the syntax. Every line in a block must be indented by the same amount (four spaces is the standard), and the line with if, elif or else must end with a colon.",
            "You can also nest an if inside another if for decisions that depend on each other, but a single if/elif/else chain is often easier to read."
        ],
        keyPoints: [
            "Only the first True branch of an if/elif/else chain runs.",
            "Order conditions from the most specific to the most general.",
            "Each if, elif and else line ends with a colon.",
            "else has no condition; it catches every remaining case."
        ],
        examples: [
            {
                title: "Grade bands",
                explain: "Conditions are checked from the top. 85 fails the first test and passes the second, so only B is printed.",
                code: "score = 85\nif score >= 90:\n    print(\"A\")\nelif score >= 80:\n    print(\"B\")\nelif score >= 70:\n    print(\"C\")\nelse:\n    print(\"Needs more practice\")",
                output: "B"
            },
            {
                title: "Even or odd from input",
                explain: "% 2 gives 0 for even numbers. The input is converted to int before the test.",
                code: "number = int(input())\nif number % 2 == 0:\n    print(f\"{number} is even\")\nelse:\n    print(f\"{number} is odd\")",
                input: "7",
                output: "7 is odd"
            },
            {
                title: "Nested decision",
                explain: "The inner if runs only when the outer condition is True.",
                code: "age = 20\nhas_id = False\nif age >= 18:\n    if has_id:\n        print(\"Entry allowed\")\n    else:\n        print(\"Please bring your ID\")\nelse:\n    print(\"Too young\")",
                output: "Please bring your ID"
            }
        ],
        mistakes: [
            {
                title: "Using = instead of ==",
                wrong: "if score = 100:\n    print(\"Perfect\")",
                why: "= assigns a value and is not allowed in a condition, so Python raises a SyntaxError. Use == to compare.",
                right: "if score == 100:\n    print(\"Perfect\")"
            },
            {
                title: "Conditions in the wrong order",
                wrong: "if score >= 50:\n    print(\"Pass\")\nelif score >= 90:\n    print(\"Excellent\")",
                why: "A score of 95 matches the first condition, so Excellent can never be printed. Put the stricter test first.",
                right: "if score >= 90:\n    print(\"Excellent\")\nelif score >= 50:\n    print(\"Pass\")"
            },
            {
                title: "Missing colon or indentation",
                wrong: "if score >= 50\nprint(\"Pass\")",
                why: "The if line needs a colon and its block must be indented. Python reports a SyntaxError or IndentationError.",
                right: "if score >= 50:\n    print(\"Pass\")"
            }
        ],
        practice: [
            {
                question: "What is printed when x is 15?",
                code: "if x > 10:\n    print(\"big\")\nelif x > 5:\n    print(\"medium\")\nelse:\n    print(\"small\")",
                options: ["big", "medium", "big and medium", "small"],
                correct: 0,
                explanation: "15 > 10 is True, so the first branch runs and the rest of the chain is skipped."
            },
            {
                question: "Which operator checks whether two values are equal?",
                options: ["==", "=", "!=", "=>"],
                correct: 0,
                explanation: "== compares; = assigns; != means not equal."
            },
            {
                question: "What is printed when temp is 30?",
                code: "if temp < 10:\n    print(\"cold\")\nelif temp < 25:\n    print(\"mild\")\nelse:\n    print(\"hot\")",
                options: ["hot", "mild", "cold", "Nothing"],
                correct: 0,
                explanation: "30 is not below 10 or 25, so else runs."
            }
        ],
        tryIt: {
            prompt: "Read a temperature in degrees Celsius. Print Cold below 10, Warm from 10 up to 25 (25 included), and Hot above 25.",
            input: "25",
            expected: "Warm",
            starter: "temp = int(input())\n# write an if / elif / else chain\n",
            solution: "temp = int(input())\nif temp < 10:\n    print(\"Cold\")\nelif temp <= 25:\n    print(\"Warm\")\nelse:\n    print(\"Hot\")"
        }
    },

    "boolean-logic": {
        paragraphs: [
            "and is True only when both sides are True. or is True when at least one side is True. not flips a value: not True is False.",
            "Python evaluates not first, then and, then or. So a or b and c means a or (b and c). Add parentheses whenever you mix and with or; it prevents mistakes and makes the rule obvious to readers.",
            "Python can chain comparisons: 0 <= x <= 100 means 0 <= x and x <= 100. This is a clean way to test whether a value is inside a range.",
            "and and or stop as soon as the answer is known (short-circuit evaluation). In False and anything, the right side is never evaluated. This lets you write safe checks such as count > 0 and total / count > 5, where the division only happens when count is not zero.",
            "Each side of and / or must be a complete comparison. x == 1 or 2 does not mean \"x is 1 or 2\"; write x == 1 or x == 2, or x in (1, 2)."
        ],
        keyPoints: [
            "and: both must be True. or: at least one. not: reverses.",
            "Order: not, then and, then or. Use parentheses.",
            "0 <= x <= 100 tests a range.",
            "Write full comparisons on both sides of and / or."
        ],
        examples: [
            {
                title: "Truth table",
                explain: "Printing every combination shows how and / or behave.",
                code: "print(True and True, True and False)\nprint(True or False, False or False)\nprint(not True, not False)",
                output: "True False\nTrue False\nFalse True"
            },
            {
                title: "Range check",
                explain: "A chained comparison checks both limits at once.",
                code: "mark = 105\nif 0 <= mark <= 100:\n    print(\"Valid mark\")\nelse:\n    print(\"Mark must be between 0 and 100\")",
                output: "Mark must be between 0 and 100"
            },
            {
                title: "Weekend or holiday discount",
                explain: "Parentheses group the or before the and, so the discount needs a valid day and a member card.",
                code: "day = \"Fri\"\nis_holiday = False\nis_member = True\nif (day == \"Fri\" or day == \"Sat\" or is_holiday) and is_member:\n    print(\"20% discount\")\nelse:\n    print(\"Regular price\")",
                output: "20% discount"
            }
        ],
        mistakes: [
            {
                title: "Incomplete comparison with or",
                wrong: "if day == \"Fri\" or \"Sat\":\n    print(\"Weekend\")",
                why: "\"Sat\" on its own is a non-empty string, which counts as True, so this prints Weekend for every day.",
                right: "if day == \"Fri\" or day == \"Sat\":\n    print(\"Weekend\")"
            },
            {
                title: "Mixing and / or without parentheses",
                wrong: "if is_admin or is_member and is_active:",
                why: "and runs first, so this means is_admin or (is_member and is_active). If you meant (is_admin or is_member) and is_active, write the parentheses.",
                right: "if (is_admin or is_member) and is_active:"
            }
        ],
        practice: [
            {
                question: "What does this print?",
                code: "x = 7\nprint(x > 5 and x < 10)",
                options: ["True", "False", "7", "An error"],
                correct: 0,
                explanation: "Both comparisons are True, so and gives True."
            },
            {
                question: "What is the value of not (3 > 2)?",
                options: ["False", "True", "3", "2"],
                correct: 0,
                explanation: "3 > 2 is True, and not reverses it."
            },
            {
                question: "What does True or False and False evaluate to?",
                options: ["True", "False", "None", "An error"],
                correct: 0,
                explanation: "and runs first: False and False is False, then True or False is True."
            }
        ],
        tryIt: {
            prompt: "Read an age and the word yes or no (has a ticket). Print Allowed only when the age is at least 12 and the answer is yes; otherwise print Not allowed.",
            input: "14\nyes",
            expected: "Allowed",
            starter: "age = int(input())\nticket = input()\n# combine two conditions with and\n",
            solution: "age = int(input())\nticket = input()\nif age >= 12 and ticket == \"yes\":\n    print(\"Allowed\")\nelse:\n    print(\"Not allowed\")"
        }
    },

    "for-loops": {
        paragraphs: [
            "A for loop repeats a block once for every item in a sequence. The loop variable takes the next item on each round, so you never manage a counter yourself.",
            "range() creates a sequence of numbers. range(5) gives 0 to 4, range(2, 6) gives 2 to 5, and range(10, 0, -2) counts down by two: 10, 8, 6, 4, 2. The stop value is never included.",
            "A for loop can also walk over the characters of a string: for letter in \"code\" visits c, o, d and e. Later you will loop over lists in exactly the same way.",
            "Two common patterns are the accumulator and the counter. An accumulator collects a result (total += value). A counter counts matches (count += 1 inside an if). Both are created with a starting value before the loop.",
            "Statements inside the loop body are indented. The first line that is not indented runs once, after the loop has finished."
        ],
        keyPoints: [
            "range(start, stop, step) never includes stop.",
            "The loop variable takes each value in turn.",
            "Create accumulators and counters before the loop.",
            "Code after the loop (not indented) runs once."
        ],
        examples: [
            {
                title: "Multiplication table",
                explain: "The loop variable i takes the values 1 to 5 and is used in the calculation.",
                code: "n = 7\nfor i in range(1, 6):\n    print(f\"{n} x {i} = {n * i}\")",
                output: "7 x 1 = 7\n7 x 2 = 14\n7 x 3 = 21\n7 x 4 = 28\n7 x 5 = 35"
            },
            {
                title: "Counting vowels",
                explain: "The loop visits each character; the counter grows only for vowels.",
                code: "word = \"programming\"\nvowels = 0\nfor letter in word:\n    if letter in \"aeiou\":\n        vowels += 1\nprint(f\"{word} has {vowels} vowels\")",
                output: "programming has 3 vowels"
            },
            {
                title: "Counting down with a step",
                explain: "A negative step counts down. The stop value 0 is not included.",
                code: "for n in range(10, 0, -3):\n    print(n)\nprint(\"Done\")",
                output: "10\n7\n4\n1\nDone"
            }
        ],
        mistakes: [
            {
                title: "Off-by-one with range",
                wrong: "for i in range(1, 10):\n    print(i)",
                why: "This prints 1 to 9 because the stop value is excluded. To include 10, the stop must be 11.",
                right: "for i in range(1, 11):\n    print(i)"
            },
            {
                title: "Resetting the accumulator inside the loop",
                wrong: "for n in range(1, 4):\n    total = 0\n    total += n\nprint(total)",
                why: "total is set back to 0 on every round, so only the last number survives and 3 is printed instead of 6.",
                right: "total = 0\nfor n in range(1, 4):\n    total += n\nprint(total)"
            },
            {
                title: "Printing inside the loop by accident",
                wrong: "total = 0\nfor n in range(1, 4):\n    total += n\n    print(total)",
                why: "Because print is indented, it runs on every round and shows 1, 3, 6. Un-indent it to print only the final total.",
                right: "total = 0\nfor n in range(1, 4):\n    total += n\nprint(total)"
            }
        ],
        practice: [
            {
                question: "How many numbers does range(3, 8) produce?",
                options: ["5", "6", "8", "3"],
                correct: 0,
                explanation: "It produces 3, 4, 5, 6 and 7: five numbers."
            },
            {
                question: "What is printed?",
                code: "total = 0\nfor i in range(4):\n    total += i\nprint(total)",
                options: ["6", "10", "4", "3"],
                correct: 0,
                explanation: "range(4) is 0, 1, 2, 3 and their sum is 6."
            },
            {
                question: "Which range gives 2, 4, 6, 8?",
                options: ["range(2, 10, 2)", "range(2, 8, 2)", "range(2, 8)", "range(0, 8, 2)"],
                correct: 0,
                explanation: "Start at 2, step by 2, and stop before 10."
            }
        ],
        tryIt: {
            prompt: "Read a whole number n and print the sum of all even numbers from 1 to n (n included). For n = 10 the sum is 2 + 4 + 6 + 8 + 10.",
            input: "10",
            expected: "30",
            starter: "n = int(input())\ntotal = 0\n# loop over the even numbers and add them\n\nprint(total)",
            solution: "n = int(input())\ntotal = 0\nfor number in range(2, n + 1, 2):\n    total += number\nprint(total)"
        }
    },

    "while-loops": {
        paragraphs: [
            "Use a while loop when you do not know in advance how many rounds are needed: keep asking until the input is valid, keep halving until a value is small enough, keep playing until the player quits.",
            "Every while loop has three parts: a variable set before the loop, a condition that checks it, and an update inside the loop that moves it towards making the condition False. If any part is missing, the loop either never runs or never stops.",
            "break exits the loop immediately. A common pattern is while True: with a break when a stop condition is met. continue skips the rest of the current round and jumps to the next check of the condition.",
            "A for loop is usually simpler when you are visiting items or counting a known number of times. Choose while when the stopping point depends on what happens inside the loop.",
            "If a program seems to hang, look for a missing update. In the coding workspace a time limit stops runaway loops so you can fix them."
        ],
        keyPoints: [
            "Set the variable, check the condition, update inside the loop.",
            "A while loop can run zero times.",
            "break leaves the loop; continue skips to the next round.",
            "Prefer for when the number of rounds is known."
        ],
        examples: [
            {
                title: "Doubling until a target",
                explain: "The number of rounds depends on the values, which is a good fit for while.",
                code: "savings = 100\nyears = 0\nwhile savings < 1000:\n    savings *= 2\n    years += 1\nprint(f\"{years} years, {savings} JOD\")",
                output: "4 years, 1600 JOD"
            },
            {
                title: "Reading until the user types stop",
                explain: "while True repeats until break. Each value is read, checked and added.",
                code: "total = 0\nwhile True:\n    text = input()\n    if text == \"stop\":\n        break\n    total += int(text)\nprint(f\"Sum: {total}\")",
                input: "4\n6\n10\nstop",
                output: "Sum: 20"
            },
            {
                title: "Skipping values with continue",
                explain: "continue jumps back to the condition, so odd numbers are never printed.",
                code: "n = 0\nwhile n < 6:\n    n += 1\n    if n % 2 == 1:\n        continue\n    print(n)",
                output: "2\n4\n6"
            }
        ],
        mistakes: [
            {
                title: "Forgetting the update",
                wrong: "count = 3\nwhile count > 0:\n    print(count)",
                why: "count never changes, so the condition is always True and the loop never ends.",
                right: "count = 3\nwhile count > 0:\n    print(count)\n    count -= 1"
            },
            {
                title: "Updating after continue",
                wrong: "n = 0\nwhile n < 5:\n    if n == 2:\n        continue\n    n += 1",
                why: "When n is 2, continue skips the update, so n stays 2 forever. Update before continue.",
                right: "n = 0\nwhile n < 5:\n    n += 1\n    if n == 2:\n        continue"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "n = 1\nwhile n < 20:\n    n *= 3\nprint(n)",
                options: ["27", "9", "20", "3"],
                correct: 0,
                explanation: "n goes 1, 3, 9, 27. 27 is not below 20, so the loop stops and prints 27."
            },
            {
                question: "What does break do inside a loop?",
                options: ["Leaves the loop immediately", "Skips to the next round", "Restarts the program", "Pauses for one second"],
                correct: 0,
                explanation: "break exits the loop; continue is the one that skips to the next round."
            },
            {
                question: "How many lines does this print?",
                code: "x = 10\nwhile x > 10:\n    print(x)\n    x -= 1",
                options: ["0", "1", "10", "It never stops"],
                correct: 0,
                explanation: "10 > 10 is False at the start, so the body never runs."
            }
        ],
        tryIt: {
            prompt: "Read numbers one per line until the user types 0. Then print how many numbers were entered (not counting the 0) and their largest value, as: Count: 3, Max: 9",
            input: "4\n9\n2\n0",
            expected: "Count: 3, Max: 9",
            starter: "count = 0\nlargest = 0\nwhile True:\n    number = int(input())\n    # stop on 0, otherwise update count and largest\n\nprint(f\"Count: {count}, Max: {largest}\")",
            solution: "count = 0\nlargest = 0\nwhile True:\n    number = int(input())\n    if number == 0:\n        break\n    count += 1\n    if count == 1 or number > largest:\n        largest = number\nprint(f\"Count: {count}, Max: {largest}\")",
            note: "Starting largest from the first number (count == 1) keeps the answer correct even when every number is negative."
        }
    }
};
