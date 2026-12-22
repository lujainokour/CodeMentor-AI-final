/* JavaScript lesson depth (Levels 1-3). Display only; see js/lesson-depth.js. Every example's output was checked by running it.
   input() is the learning runner's helper: each call returns the next input line as a string. */
window.lessonDepth = window.lessonDepth || {};
window.lessonDepth.javascript = {
    "variables": {
        paragraphs: [
            "A variable (JavaScript also calls it a binding) connects a name to a value. Modern code declares variables with const or let. You will still see var in older code, but its scoping rules cause surprises, so avoid it in new code.",
            "Prefer const by default. It means the name will always point to the same value, which makes code easier to follow. Switch to let only when the variable really needs a new value later, such as a counter or a running total.",
            "A variable declared with let or const exists only inside the block { } where it was declared. Using it before its declaration line throws a ReferenceError.",
            "Names may contain letters, digits, _ and $, cannot start with a digit and are case-sensitive. The JavaScript convention is camelCase: totalPrice, isLoggedIn.",
            "const protects the binding, not the contents. A const array can still get new items with push, and a const object can still have its properties changed; you just cannot point the name at a different array or object."
        ],
        keyPoints: [
            "Use const by default and let when the value must change.",
            "let and const are block-scoped.",
            "Names are case-sensitive and use camelCase.",
            "const stops reassignment, not changes inside objects and arrays."
        ],
        examples: [
            {
                title: "Updating a let variable",
                explain: "Each line reads the current value and stores the new one. += and *= are shortcuts.",
                code: "let points = 10;\npoints = points + 5;\npoints *= 2;\nconsole.log(points);",
                output: "30"
            },
            {
                title: "const with an array",
                explain: "The array itself can change, because the name still points to the same array.",
                code: "const skills = [\"HTML\"];\nskills.push(\"CSS\");\nskills.push(\"JavaScript\");\nconsole.log(skills.length);\nconsole.log(skills.join(\", \"));",
                output: "3\nHTML, CSS, JavaScript"
            },
            {
                title: "Swapping two values",
                explain: "Destructuring assigns both names at once, so no temporary variable is needed.",
                code: "let a = 3;\nlet b = 5;\n[a, b] = [b, a];\nconsole.log(a, b);",
                output: "5 3"
            }
        ],
        mistakes: [
            {
                title: "Reassigning a const",
                wrong: "const year = 2026;\nyear = 2027;",
                why: "This throws TypeError: Assignment to constant variable. Use let when the value must change.",
                right: "let year = 2026;\nyear = 2027;"
            },
            {
                title: "Using a variable before declaring it",
                wrong: "console.log(total);\nlet total = 50;",
                why: "let and const variables cannot be used before their declaration line: ReferenceError: Cannot access 'total' before initialization.",
                right: "let total = 50;\nconsole.log(total);"
            },
            {
                title: "Different capitalisation",
                wrong: "const userName = \"Omar\";\nconsole.log(username);",
                why: "userName and username are different names, so this throws ReferenceError: username is not defined.",
                right: "const userName = \"Omar\";\nconsole.log(userName);"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "let x = 4;\nconst y = x;\nx = 10;\nconsole.log(y);",
                options: ["4", "10", "undefined", "An error"],
                correct: 0,
                explanation: "y received the value 4. Changing x afterwards does not change y."
            },
            {
                question: "Which declaration should you use for a counter that increases in a loop?",
                options: ["let", "const", "Either one", "Neither"],
                correct: 0,
                explanation: "A counter gets a new value, so it needs let."
            },
            {
                question: "What happens here?",
                code: "const list = [1, 2];\nlist.push(3);\nconsole.log(list.length);",
                options: ["It prints 3", "TypeError: Assignment to constant variable", "It prints 2", "It prints undefined"],
                correct: 0,
                explanation: "push changes the array's contents, which const allows."
            }
        ],
        tryIt: {
            prompt: "Create a const city with the value \"Amman\" and a let year with 2026. Print the city, add 1 to year and print it.",
            expected: "Amman\n2027",
            starter: "// declare city and year\n\n// print city, then increase year and print it\n",
            solution: "const city = \"Amman\";\nlet year = 2026;\nconsole.log(city);\nyear += 1;\nconsole.log(year);"
        }
    },

    "data-types": {
        paragraphs: [
            "JavaScript's basic types are string (text), number (both whole and decimal numbers), boolean (true or false), undefined (no value assigned yet) and null (an intentional \"no value\"). typeof value returns the type name as a string.",
            "There is only one number type, so 3 and 3.5 are both numbers. Calculations that make no sense produce the special number NaN (Not a Number), and dividing by zero gives Infinity rather than an error.",
            "JavaScript converts types automatically in some operations, which can surprise beginners. + with a string joins text (\"5\" + 1 is \"51\"), but -, * and / convert to numbers (\"5\" - 1 is 4). Convert explicitly so the code says what you mean.",
            "Number(text) converts text to a number and returns NaN when the text is not numeric. parseInt(text) and parseFloat(text) read a number from the start of the text and ignore the rest. Check a failed conversion with Number.isNaN(value).",
            "String(value) or a template literal converts any value to text. Boolean(value) shows whether a value is truthy: 0, \"\" (empty string), null, undefined and NaN are falsy; almost everything else is truthy."
        ],
        keyPoints: [
            "typeof shows a value's type.",
            "+ joins text if either side is a string.",
            "Number() converts text and gives NaN on failure.",
            "Use Number.isNaN() to detect NaN."
        ],
        examples: [
            {
                title: "typeof for each type",
                explain: "Each value reports its type name. Note that whole and decimal numbers share one type.",
                code: "console.log(typeof \"hello\");\nconsole.log(typeof 42);\nconsole.log(typeof 3.5);\nconsole.log(typeof true);\nconsole.log(typeof undefined);",
                output: "string\nnumber\nnumber\nboolean\nundefined"
            },
            {
                title: "Automatic conversion",
                explain: "+ joins when a string is involved; - always calculates. Explicit conversion avoids surprises.",
                code: "console.log(\"5\" + 1);\nconsole.log(\"5\" - 1);\nconsole.log(Number(\"5\") + 1);",
                output: "51\n4\n6"
            },
            {
                title: "Checking a failed conversion",
                explain: "Number returns NaN for text that is not a number, and Number.isNaN detects it.",
                code: "const value = Number(\"12abc\");\nconsole.log(value);\nconsole.log(Number.isNaN(value));\nconsole.log(parseInt(\"12abc\"));",
                output: "NaN\ntrue\n12"
            }
        ],
        mistakes: [
            {
                title: "Adding numeric text",
                wrong: "const a = \"10\";\nconst b = \"5\";\nconsole.log(a + b);",
                why: "Both values are strings, so + joins them and prints 105.",
                right: "const a = \"10\";\nconst b = \"5\";\nconsole.log(Number(a) + Number(b));"
            },
            {
                title: "Comparing with NaN",
                wrong: "if (value === NaN) { }",
                why: "NaN is never equal to anything, including itself, so this is always false.",
                right: "if (Number.isNaN(value)) { }"
            }
        ],
        practice: [
            {
                question: "What does typeof 7.5 return?",
                options: ["\"number\"", "\"float\"", "\"double\"", "\"decimal\""],
                correct: 0,
                explanation: "JavaScript has a single number type for whole and decimal numbers."
            },
            {
                question: "What is printed?",
                code: "console.log(\"3\" * \"4\");",
                options: ["12", "\"34\"", "NaN", "An error"],
                correct: 0,
                explanation: "* converts both strings to numbers, so the result is 12."
            },
            {
                question: "What does Number(\"abc\") return?",
                options: ["NaN", "0", "undefined", "An error is thrown"],
                correct: 0,
                explanation: "Text that is not a number converts to NaN."
            }
        ],
        tryIt: {
            prompt: "Read two numbers (one per line), convert them and print their sum. If either line is not a number, print Invalid number instead.",
            input: "8\n4.5",
            expected: "12.5",
            starter: "const a = Number(input());\nconst b = Number(input());\n// check with Number.isNaN, then print\n",
            solution: "const a = Number(input());\nconst b = Number(input());\nif (Number.isNaN(a) || Number.isNaN(b)) {\n  console.log(\"Invalid number\");\n} else {\n  console.log(a + b);\n}"
        }
    },

    "input-output": {
        paragraphs: [
            "Programs follow a simple shape: read input, process it, print output. In this learning runner, input() (or readLine()) reads the next line, and console.log prints. In a real web page, input usually comes from form fields instead, and in Node.js from the readline module.",
            "input() always returns a string. Convert it with Number() before calculating, otherwise + will join text.",
            "console.log accepts several values and separates them with a space: console.log(\"Total:\", 5) prints Total: 5. Each call ends with a new line.",
            "Template literals use backticks (`) instead of quotes. Anything inside ${ } is evaluated and inserted, so `${a} + ${b} = ${a + b}` shows the calculation. They can also span several lines.",
            "When you need text without a new line between parts, build the whole line first, then print it once, for example with join or a template literal."
        ],
        keyPoints: [
            "input() returns a string; convert it for maths.",
            "console.log(a, b) separates values with a space.",
            "Template literals use backticks and ${expression}.",
            "Build a line first, then print it once."
        ],
        examples: [
            {
                title: "Reading two lines",
                explain: "Each input() call returns the next line.",
                code: "const name = input();\nconst city = input();\nconsole.log(`${name} lives in ${city}.`);",
                input: "Lina\nIrbid",
                output: "Lina lives in Irbid."
            },
            {
                title: "Calculating with input",
                explain: "Number() converts the text so + adds instead of joining.",
                code: "const a = Number(input());\nconst b = Number(input());\nconsole.log(`${a} + ${b} = ${a + b}`);",
                input: "7\n5",
                output: "7 + 5 = 12"
            },
            {
                title: "Several values in one console.log",
                explain: "Values are separated by single spaces; join gives full control over the separator.",
                code: "console.log(\"Score:\", 9, \"of\", 10);\nconsole.log([\"2026\", \"12\", \"04\"].join(\"-\"));",
                output: "Score: 9 of 10\n2026-12-04"
            }
        ],
        mistakes: [
            {
                title: "Using quotes instead of backticks",
                wrong: "console.log(\"Hello, ${name}!\");",
                why: "${ } only works inside backticks. With quotes it is printed literally.",
                right: "console.log(`Hello, ${name}!`);"
            },
            {
                title: "Adding input without converting",
                wrong: "const age = input();\nconsole.log(age + 1);",
                why: "age is text, so \"19\" + 1 prints 191.",
                right: "const age = Number(input());\nconsole.log(age + 1);"
            }
        ],
        practice: [
            {
                question: "The user types 4. What is printed?",
                code: "const x = input();\nconsole.log(x + x);",
                options: ["44", "8", "x + x", "NaN"],
                correct: 0,
                explanation: "x is the string \"4\", so + joins two strings."
            },
            {
                question: "What does this print?",
                code: "const n = 3;\nconsole.log(`${n} x 2 = ${n * 2}`);",
                options: ["3 x 2 = 6", "${n} x 2 = ${n * 2}", "3 x 2 = n * 2", "32"],
                correct: 0,
                explanation: "Each ${ } is evaluated inside the template literal."
            },
            {
                question: "What does console.log(\"a\", \"b\") print?",
                options: ["a b", "ab", "a,b", "a\nb"],
                correct: 0,
                explanation: "console.log separates multiple values with one space."
            }
        ],
        tryIt: {
            prompt: "Read a name and a favourite language, then print: <name> is learning <language>!",
            input: "Huda\nJavaScript",
            expected: "Huda is learning JavaScript!",
            starter: "const name = input();\nconst language = input();\n// print with a template literal\n",
            solution: "const name = input();\nconst language = input();\nconsole.log(`${name} is learning ${language}!`);"
        }
    },

    "numbers": {
        paragraphs: [
            "The arithmetic operators are +, -, *, /, % (remainder) and ** (power). Unlike some languages, / never drops decimals: 7 / 2 is 3.5.",
            "% gives the remainder: 17 % 5 is 2. Use it to test even numbers (n % 2 === 0) and to split values. Math.floor(17 / 5) gives the whole-number part, 3.",
            "The Math object provides helpers: Math.round, Math.floor (down), Math.ceil (up), Math.max, Math.min, Math.abs and Math.sqrt. Math.round(2.5) is 3.",
            "Numbers are stored in binary floating point, so 0.1 + 0.2 is 0.30000000000000004. For display, use toFixed(2), which returns a string with exactly two decimals. For money in real systems, calculate in whole cents.",
            "Multiplication, division and remainder happen before addition and subtraction. Use parentheses for averages: (a + b + c) / 3."
        ],
        keyPoints: [
            "/ keeps decimals; use Math.floor for whole-number division.",
            "% gives the remainder; ** is power.",
            "toFixed(2) returns a string with two decimals.",
            "Use parentheses to control the order."
        ],
        examples: [
            {
                title: "Minutes into hours",
                explain: "Math.floor gives whole hours; % gives the minutes left over.",
                code: "const minutes = 135;\nconst hours = Math.floor(minutes / 60);\nconst rest = minutes % 60;\nconsole.log(`${hours} h ${rest} min`);",
                output: "2 h 15 min"
            },
            {
                title: "Rounding helpers",
                explain: "Each Math function rounds in a different direction.",
                code: "const x = 4.6;\nconsole.log(Math.round(x), Math.floor(x), Math.ceil(x));\nconsole.log(Math.max(3, 9, 4));\nconsole.log(2 ** 5);",
                output: "5 4 5\n9\n32"
            },
            {
                title: "Floating point and toFixed",
                explain: "The raw sum shows a tiny error; toFixed formats it for display.",
                code: "const sum = 0.1 + 0.2;\nconsole.log(sum);\nconsole.log(sum.toFixed(2));\nconsole.log(typeof sum.toFixed(2));",
                output: "0.30000000000000004\n0.30\nstring"
            }
        ],
        mistakes: [
            {
                title: "Missing parentheses in an average",
                wrong: "const average = a + b + c / 3;",
                why: "Only c is divided by 3 because / runs before +.",
                right: "const average = (a + b + c) / 3;"
            },
            {
                title: "Doing more maths on toFixed",
                wrong: "const total = (2.5).toFixed(2) + 1;",
                why: "toFixed returns a string, so + 1 joins text and gives \"2.501\". Format only at the end, when printing.",
                right: "const total = 2.5 + 1;\nconsole.log(total.toFixed(2));"
            }
        ],
        practice: [
            {
                question: "What does console.log(7 / 2) print?",
                options: ["3.5", "3", "4", "3.0"],
                correct: 0,
                explanation: "JavaScript division keeps the decimal part."
            },
            {
                question: "What is Math.floor(-2.5)?",
                options: ["-3", "-2", "-2.5", "2"],
                correct: 0,
                explanation: "floor always rounds down, and down from -2.5 is -3."
            },
            {
                question: "What does this print?",
                code: "console.log(2 + 3 * 4 % 5);",
                options: ["4", "0", "14", "5"],
                correct: 0,
                explanation: "3 * 4 is 12, 12 % 5 is 2, then 2 + 2 is 4."
            }
        ],
        tryIt: {
            prompt: "Read a number of seconds and print it as M:SS, for example 125 becomes 2:05.",
            input: "125",
            expected: "2:05",
            starter: "const seconds = Number(input());\n// use Math.floor and %\n",
            solution: "const seconds = Number(input());\nconst minutes = Math.floor(seconds / 60);\nconst rest = seconds % 60;\nconsole.log(`${minutes}:${String(rest).padStart(2, \"0\")}`);",
            note: "padStart(2, \"0\") adds a leading zero when the seconds have only one digit."
        }
    },

    "conditions": {
        paragraphs: [
            "if runs its block when the condition is truthy, and else if / else handle other cases. Only the first matching branch runs, so check the strictest condition first.",
            "Use === (strict equality) and !== (strict inequality). They compare both value and type, so 5 === \"5\" is false. The loose == converts types first (5 == \"5\" is true), which hides bugs, so avoid it.",
            "Conditions do not have to be booleans. JavaScript treats 0, \"\", null, undefined and NaN as false (falsy) and everything else as true (truthy). if (name) is a common way to check that a string is not empty.",
            "The ternary operator chooses between two values in one expression: const label = score >= 50 ? \"Pass\" : \"Fail\";. Use it for short value choices, not for long logic.",
            "Always use braces { } around blocks. For many fixed values of one variable, switch is another option you will meet in real projects."
        ],
        keyPoints: [
            "Use === and !==, not == and !=.",
            "Only the first true branch runs.",
            "0, \"\", null, undefined and NaN are falsy.",
            "condition ? a : b picks one of two values."
        ],
        examples: [
            {
                title: "Grade bands",
                explain: "85 fails the first test and passes the second.",
                code: "const score = 85;\nif (score >= 90) {\n  console.log(\"A\");\n} else if (score >= 80) {\n  console.log(\"B\");\n} else if (score >= 70) {\n  console.log(\"C\");\n} else {\n  console.log(\"Needs more practice\");\n}",
                output: "B"
            },
            {
                title: "Strict and loose equality",
                explain: "=== also compares types, which is what you normally want.",
                code: "console.log(5 === \"5\");\nconsole.log(5 == \"5\");\nconsole.log(0 === false);",
                output: "false\ntrue\nfalse"
            },
            {
                title: "Truthy check and ternary",
                explain: "An empty string is falsy, so the default name is used.",
                code: "const name = \"\";\nconst shown = name ? name : \"Guest\";\nconsole.log(`Hello, ${shown}`);\nconst age = 20;\nconsole.log(age >= 18 ? \"Adult\" : \"Minor\");",
                output: "Hello, Guest\nAdult"
            }
        ],
        mistakes: [
            {
                title: "Using = in a condition",
                wrong: "if (score = 100) {\n  console.log(\"Perfect\");\n}",
                why: "= assigns 100 to score, and 100 is truthy, so this always prints Perfect and changes score.",
                right: "if (score === 100) {\n  console.log(\"Perfect\");\n}"
            },
            {
                title: "Comparing input text to a number",
                wrong: "const answer = input();\nif (answer === 5) { }",
                why: "input() returns the string \"5\", and \"5\" === 5 is false. Convert first.",
                right: "const answer = Number(input());\nif (answer === 5) { }"
            }
        ],
        practice: [
            {
                question: "What is printed when x is 7?",
                code: "if (x > 10) {\n  console.log(\"big\");\n} else if (x > 5) {\n  console.log(\"medium\");\n} else {\n  console.log(\"small\");\n}",
                options: ["medium", "big", "small", "medium and small"],
                correct: 0,
                explanation: "7 > 10 is false and 7 > 5 is true."
            },
            {
                question: "What does \"10\" === 10 evaluate to?",
                options: ["false", "true", "NaN", "An error"],
                correct: 0,
                explanation: "The types differ (string and number), so strict equality is false."
            },
            {
                question: "Which value is truthy?",
                options: ["\"0\"", "0", "\"\"", "null"],
                correct: 0,
                explanation: "\"0\" is a non-empty string, so it is truthy. The others are falsy."
            }
        ],
        tryIt: {
            prompt: "Read a temperature. Print Cold below 10, Warm from 10 to 25 (25 included) and Hot above 25.",
            input: "25",
            expected: "Warm",
            starter: "const temp = Number(input());\n// write the if / else if / else chain\n",
            solution: "const temp = Number(input());\nif (temp < 10) {\n  console.log(\"Cold\");\n} else if (temp <= 25) {\n  console.log(\"Warm\");\n} else {\n  console.log(\"Hot\");\n}"
        }
    },

    "boolean-logic": {
        paragraphs: [
            "&& is true when both sides are true, || when at least one side is true, and ! reverses a value. ! runs first, then &&, then ||, so use parentheses when you mix them.",
            "&& and || short-circuit: they stop as soon as the answer is known. In count > 0 && total / count > 5, the division only runs when count is positive.",
            "With non-boolean values, && and || return one of the operands rather than true or false. name || \"Guest\" gives name when it is truthy and \"Guest\" otherwise. This is a common way to supply a default.",
            "?? (nullish coalescing) is similar but only falls back for null or undefined, so a real value of 0 or \"\" is kept: 0 ?? 10 is 0, while 0 || 10 is 10.",
            "Write full comparisons on each side: x === 1 || x === 2. Writing x === 1 || 2 is always truthy, because 2 on its own is truthy."
        ],
        keyPoints: [
            "&& both, || at least one, ! reverses.",
            "Use parentheses when mixing && and ||.",
            "value || fallback gives a default for any falsy value.",
            "value ?? fallback only replaces null or undefined."
        ],
        examples: [
            {
                title: "Truth table",
                explain: "Every combination of && and ||.",
                code: "console.log(true && true, true && false);\nconsole.log(true || false, false || false);\nconsole.log(!true, !false);",
                output: "true false\ntrue false\nfalse true"
            },
            {
                title: "Range and access checks",
                explain: "Parentheses make it clear which conditions belong together.",
                code: "const age = 16;\nconst hasTicket = true;\nconst isStaff = false;\nconsole.log(age >= 12 && age <= 60);\nconsole.log((age >= 12 && hasTicket) || isStaff);",
                output: "true\ntrue"
            },
            {
                title: "Defaults with || and ??",
                explain: "|| replaces any falsy value; ?? only replaces null and undefined.",
                code: "const score = 0;\nconsole.log(score || 50);\nconsole.log(score ?? 50);\nconst nickname = undefined;\nconsole.log(nickname ?? \"No nickname\");",
                output: "50\n0\nNo nickname"
            }
        ],
        mistakes: [
            {
                title: "Incomplete comparison",
                wrong: "if (day === \"Fri\" || \"Sat\") { }",
                why: "\"Sat\" alone is truthy, so the condition is true for every day.",
                right: "if (day === \"Fri\" || day === \"Sat\") { }"
            },
            {
                title: "Using || when 0 is a valid value",
                wrong: "const volume = savedVolume || 50;",
                why: "If the saved volume is 0, || treats it as missing and uses 50. ?? keeps the 0.",
                right: "const volume = savedVolume ?? 50;"
            }
        ],
        practice: [
            {
                question: "What does true || false && false evaluate to?",
                options: ["true", "false", "undefined", "An error"],
                correct: 0,
                explanation: "&& runs first: false && false is false; then true || false is true."
            },
            {
                question: "What is printed?",
                code: "console.log(\"\" || \"default\");",
                options: ["default", "\"\"", "true", "false"],
                correct: 0,
                explanation: "The empty string is falsy, so || returns the right side."
            },
            {
                question: "What is printed?",
                code: "console.log(0 ?? 7);",
                options: ["0", "7", "null", "false"],
                correct: 0,
                explanation: "?? only falls back for null or undefined, and 0 is neither."
            }
        ],
        tryIt: {
            prompt: "Read an age and the word yes or no (has a ticket). Print Allowed when the age is at least 12 and the answer is yes; otherwise print Not allowed.",
            input: "14\nyes",
            expected: "Allowed",
            starter: "const age = Number(input());\nconst ticket = input();\n// combine the two conditions with &&\n",
            solution: "const age = Number(input());\nconst ticket = input();\nif (age >= 12 && ticket === \"yes\") {\n  console.log(\"Allowed\");\n} else {\n  console.log(\"Not allowed\");\n}"
        }
    },

    "for-loops": {
        paragraphs: [
            "A classic for loop has three parts in its parentheses: for (let i = 0; i < 5; i++). The first runs once at the start, the second is checked before every round, and the third runs after every round.",
            "Use < n to run n times starting from 0, and <= n to include n when starting from 1. Getting this boundary wrong (an off-by-one error) is the most common loop bug.",
            "for...of visits each value of an array or each character of a string without an index: for (const letter of \"code\"). Use it whenever you do not need the position.",
            "Accumulators (let total = 0) and counters (let count = 0) are declared before the loop and updated inside it. Declare them inside the loop and they are reset every round.",
            "break stops the loop early, and continue skips to the next round. Use them sparingly; a clear condition is usually easier to read."
        ],
        keyPoints: [
            "for (start; condition; update) runs while the condition is true.",
            "Check the boundary: < n or <= n.",
            "for...of visits values directly.",
            "Declare accumulators before the loop."
        ],
        examples: [
            {
                title: "Multiplication table",
                explain: "i takes the values 1 to 5.",
                code: "const n = 7;\nfor (let i = 1; i <= 5; i++) {\n  console.log(`${n} x ${i} = ${n * i}`);\n}",
                output: "7 x 1 = 7\n7 x 2 = 14\n7 x 3 = 21\n7 x 4 = 28\n7 x 5 = 35"
            },
            {
                title: "Counting vowels with for...of",
                explain: "The loop visits each character; includes checks whether it is a vowel.",
                code: "const word = \"programming\";\nlet vowels = 0;\nfor (const letter of word) {\n  if (\"aeiou\".includes(letter)) {\n    vowels++;\n  }\n}\nconsole.log(`${word} has ${vowels} vowels`);",
                output: "programming has 3 vowels"
            },
            {
                title: "Counting down by three",
                explain: "The update can be any expression, including subtraction.",
                code: "for (let n = 10; n > 0; n -= 3) {\n  console.log(n);\n}\nconsole.log(\"Done\");",
                output: "10\n7\n4\n1\nDone"
            }
        ],
        mistakes: [
            {
                title: "Off-by-one boundary",
                wrong: "for (let i = 1; i < 10; i++) { console.log(i); }",
                why: "This prints 1 to 9. To include 10, use <= 10.",
                right: "for (let i = 1; i <= 10; i++) { console.log(i); }"
            },
            {
                title: "Resetting the total inside the loop",
                wrong: "for (let n = 1; n <= 3; n++) {\n  let total = 0;\n  total += n;\n}",
                why: "total is recreated every round, and it is not even visible after the loop.",
                right: "let total = 0;\nfor (let n = 1; n <= 3; n++) {\n  total += n;\n}\nconsole.log(total);"
            }
        ],
        practice: [
            {
                question: "How many times does this loop body run?",
                code: "for (let i = 0; i < 4; i++) { }",
                options: ["4", "3", "5", "0"],
                correct: 0,
                explanation: "i takes 0, 1, 2 and 3."
            },
            {
                question: "What is printed?",
                code: "let total = 0;\nfor (let i = 1; i <= 4; i++) {\n  total += i;\n}\nconsole.log(total);",
                options: ["10", "6", "4", "15"],
                correct: 0,
                explanation: "1 + 2 + 3 + 4 = 10."
            },
            {
                question: "What does for...of give you on each round of an array?",
                options: ["The value", "The index", "The length", "A copy of the whole array"],
                correct: 0,
                explanation: "for...of gives values; for...in would give keys (indexes)."
            }
        ],
        tryIt: {
            prompt: "Read a whole number n and print the sum of the even numbers from 1 to n (n included).",
            input: "10",
            expected: "30",
            starter: "const n = Number(input());\nlet total = 0;\n// loop over the even numbers\n\nconsole.log(total);",
            solution: "const n = Number(input());\nlet total = 0;\nfor (let i = 2; i <= n; i += 2) {\n  total += i;\n}\nconsole.log(total);"
        }
    },

    "while-loops": {
        paragraphs: [
            "Use while when the number of rounds depends on what happens inside the loop: keep reading until the user types stop, keep doubling until a target is reached.",
            "Every while loop needs a starting value, a condition and an update that moves towards ending the loop. Without the update, the loop never ends.",
            "while (true) with a break inside is a common pattern when the stop decision is made in the middle of the loop.",
            "do { } while (condition) runs its body at least once, because the condition is checked after the body. It suits menus and input that must be asked at least once.",
            "If the runner stops your program after five seconds, look for a missing or wrong update."
        ],
        keyPoints: [
            "Start value, condition and update are all required.",
            "while can run zero times; do...while runs at least once.",
            "break exits; continue skips to the next check.",
            "Use for when the number of rounds is known."
        ],
        examples: [
            {
                title: "Doubling until a target",
                explain: "The number of rounds depends on the values.",
                code: "let savings = 100;\nlet years = 0;\nwhile (savings < 1000) {\n  savings *= 2;\n  years++;\n}\nconsole.log(`${years} years, ${savings} JOD`);",
                output: "4 years, 1600 JOD"
            },
            {
                title: "Reading until stop",
                explain: "while (true) repeats until break.",
                code: "let total = 0;\nwhile (true) {\n  const text = input();\n  if (text === \"stop\") {\n    break;\n  }\n  total += Number(text);\n}\nconsole.log(`Sum: ${total}`);",
                input: "4\n6\n10\nstop",
                output: "Sum: 20"
            },
            {
                title: "do...while runs once",
                explain: "The condition is false from the start, yet the body still runs one time.",
                code: "let n = 10;\ndo {\n  console.log(`n is ${n}`);\n  n++;\n} while (n < 5);",
                output: "n is 10"
            }
        ],
        mistakes: [
            {
                title: "Missing update",
                wrong: "let count = 3;\nwhile (count > 0) {\n  console.log(count);\n}",
                why: "count never changes, so the loop never ends.",
                right: "let count = 3;\nwhile (count > 0) {\n  console.log(count);\n  count--;\n}"
            },
            {
                title: "continue before the update",
                wrong: "let n = 0;\nwhile (n < 5) {\n  if (n === 2) continue;\n  n++;\n}",
                why: "When n is 2, continue skips n++, so n stays 2 forever.",
                right: "let n = 0;\nwhile (n < 5) {\n  n++;\n  if (n === 2) continue;\n}"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "let n = 1;\nwhile (n < 20) {\n  n *= 3;\n}\nconsole.log(n);",
                options: ["27", "9", "20", "3"],
                correct: 0,
                explanation: "n goes 1, 3, 9, 27; 27 ends the loop."
            },
            {
                question: "How many times does a do...while body run if the condition is false from the start?",
                options: ["Once", "Zero times", "Forever", "Twice"],
                correct: 0,
                explanation: "The condition is checked after the first run."
            },
            {
                question: "What does break do?",
                options: ["Exits the loop", "Skips to the next round", "Pauses the loop", "Restarts the loop"],
                correct: 0,
                explanation: "break leaves the loop immediately."
            }
        ],
        tryIt: {
            prompt: "Read numbers one per line until 0. Print how many numbers were entered (not counting 0) and the largest, as: Count: 3, Max: 9",
            input: "4\n9\n2\n0",
            expected: "Count: 3, Max: 9",
            starter: "let count = 0;\nlet largest = 0;\nwhile (true) {\n  const number = Number(input());\n  // stop on 0, otherwise update count and largest\n}\nconsole.log(`Count: ${count}, Max: ${largest}`);",
            solution: "let count = 0;\nlet largest = 0;\nwhile (true) {\n  const number = Number(input());\n  if (number === 0) {\n    break;\n  }\n  count++;\n  if (count === 1 || number > largest) {\n    largest = number;\n  }\n}\nconsole.log(`Count: ${count}, Max: ${largest}`);"
        }
    },

    "functions": {
        paragraphs: [
            "A function packages steps under a name so you can reuse them. Parameters are the names in the definition; arguments are the values you pass when calling it.",
            "return sends a value back to the caller and ends the function immediately. A function without return gives back undefined. Printing with console.log inside a function is not the same as returning a value: a printed value cannot be used in later calculations.",
            "Arrow functions are a shorter syntax: const square = n => n * n;. With one expression after =>, the value is returned automatically. With braces, you must write return yourself.",
            "Parameters can have default values: function greet(name = \"Guest\"). If the caller leaves the argument out, the default is used.",
            "Good functions do one job, have a clear name (a verb such as calculateTotal) and return their result instead of printing it. Such functions are easy to test and reuse."
        ],
        keyPoints: [
            "return ends the function and gives back a value.",
            "No return means undefined.",
            "n => n * n returns automatically; with braces you need return.",
            "Default parameters cover missing arguments."
        ],
        examples: [
            {
                title: "A reusable calculation",
                explain: "The function returns a value, so the caller can use it in further work.",
                code: "function calculateTotal(price, quantity) {\n  return price * quantity;\n}\nconst first = calculateTotal(2.5, 4);\nconst second = calculateTotal(3, 2);\nconsole.log(first + second);",
                output: "16"
            },
            {
                title: "Arrow functions and defaults",
                explain: "The arrow function returns its expression; the default fills the missing argument.",
                code: "const square = n => n * n;\nfunction greet(name = \"Guest\") {\n  return `Hello, ${name}`;\n}\nconsole.log(square(6));\nconsole.log(greet());\nconsole.log(greet(\"Sara\"));",
                output: "36\nHello, Guest\nHello, Sara"
            },
            {
                title: "Early return",
                explain: "return stops the function, so later lines do not run for invalid values.",
                code: "function grade(score) {\n  if (score < 0 || score > 100) {\n    return \"Invalid\";\n  }\n  return score >= 50 ? \"Pass\" : \"Fail\";\n}\nconsole.log(grade(120));\nconsole.log(grade(64));",
                output: "Invalid\nPass"
            }
        ],
        mistakes: [
            {
                title: "Printing instead of returning",
                wrong: "function double(n) {\n  console.log(n * 2);\n}\nconst result = double(4) + 1;",
                why: "double returns undefined, so result is NaN.",
                right: "function double(n) {\n  return n * 2;\n}\nconst result = double(4) + 1;"
            },
            {
                title: "Braces in an arrow function without return",
                wrong: "const square = n => { n * n; };",
                why: "With braces the body is a block, so nothing is returned and square(3) is undefined.",
                right: "const square = n => n * n;"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "function f(x) {\n  x * 2;\n}\nconsole.log(f(5));",
                options: ["undefined", "10", "5", "NaN"],
                correct: 0,
                explanation: "There is no return statement, so the function returns undefined."
            },
            {
                question: "What does add(2) return?",
                code: "function add(a, b = 10) {\n  return a + b;\n}",
                options: ["12", "NaN", "2", "undefined"],
                correct: 0,
                explanation: "b uses its default of 10."
            },
            {
                question: "What is printed?",
                code: "const triple = n => n * 3;\nconsole.log(triple(triple(2)));",
                options: ["18", "6", "12", "9"],
                correct: 0,
                explanation: "triple(2) is 6, and triple(6) is 18."
            }
        ],
        tryIt: {
            prompt: "Write a function isEven(n) that returns true or false. Then read a number and print Even or Odd using your function.",
            input: "7",
            expected: "Odd",
            starter: "function isEven(n) {\n  // return true or false\n}\n\nconst number = Number(input());\n// print Even or Odd\n",
            solution: "function isEven(n) {\n  return n % 2 === 0;\n}\n\nconst number = Number(input());\nconsole.log(isEven(number) ? \"Even\" : \"Odd\");"
        }
    },

    "lists": {
        paragraphs: [
            "An array keeps values in order. Indexes start at 0, so the last item is at array.length - 1. Reading an index that does not exist gives undefined, not an error.",
            "push adds to the end and pop removes from the end. includes checks whether a value exists, and indexOf returns its position or -1.",
            "Array methods let you transform data without writing a loop: map creates a new array by changing each item, filter keeps the items that pass a test, and reduce combines all items into one value, such as a total.",
            "map and filter return new arrays and leave the original unchanged. sort, by contrast, changes the array in place, and without a compare function it sorts as text: [10, 9, 1].sort() gives [1, 10, 9]. For numbers use sort((a, b) => a - b).",
            "Use for...of when you need to visit every item and do something for each one, and map or filter when you are building a new array."
        ],
        keyPoints: [
            "Indexes start at 0; the last is length - 1.",
            "push / pop work at the end.",
            "map transforms, filter selects, reduce combines.",
            "Sort numbers with (a, b) => a - b."
        ],
        examples: [
            {
                title: "Basic array operations",
                explain: "push adds, pop removes, and includes checks membership.",
                code: "const scores = [70, 85];\nscores.push(90);\nconsole.log(scores.join(\", \"));\nconsole.log(scores[scores.length - 1]);\nconst removed = scores.pop();\nconsole.log(removed, scores.length);\nconsole.log(scores.includes(85));",
                output: "70, 85, 90\n90\n90 2\ntrue"
            },
            {
                title: "map, filter and reduce",
                explain: "Each method returns a new value; the original array is unchanged.",
                code: "const prices = [4, 12, 7, 20];\nconst withTax = prices.map(p => p * 1.5);\nconst expensive = prices.filter(p => p > 10);\nconst total = prices.reduce((sum, p) => sum + p, 0);\nconsole.log(withTax.join(\" \"));\nconsole.log(expensive.join(\" \"));\nconsole.log(total);",
                output: "6 18 10.5 30\n12 20\n43"
            },
            {
                title: "Sorting numbers correctly",
                explain: "Without a compare function, numbers are sorted as text.",
                code: "const values = [10, 9, 1, 25];\nconsole.log([...values].sort().join(\" \"));\nconsole.log([...values].sort((a, b) => a - b).join(\" \"));",
                output: "1 10 25 9\n1 9 10 25"
            }
        ],
        mistakes: [
            {
                title: "Reading past the end",
                wrong: "const items = [\"a\", \"b\", \"c\"];\nconsole.log(items[items.length]);",
                why: "The last index is length - 1, so this prints undefined.",
                right: "console.log(items[items.length - 1]);"
            },
            {
                title: "Sorting numbers without a compare function",
                wrong: "[5, 40, 100].sort();",
                why: "The default sort compares text, giving [100, 40, 5].",
                right: "[5, 40, 100].sort((a, b) => a - b);"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "const a = [3, 6, 9];\nconsole.log(a[1]);",
                options: ["6", "3", "9", "undefined"],
                correct: 0,
                explanation: "Index 1 is the second item."
            },
            {
                question: "What does [1, 2, 3].map(n => n * 2) return?",
                options: ["[2, 4, 6]", "[1, 2, 3]", "12", "[2]"],
                correct: 0,
                explanation: "map applies the function to every item."
            },
            {
                question: "What is printed?",
                code: "const n = [5, 8, 3, 10].filter(x => x > 4).length;\nconsole.log(n);",
                options: ["3", "2", "4", "1"],
                correct: 0,
                explanation: "5, 8 and 10 pass the test."
            }
        ],
        tryIt: {
            prompt: "Read marks on one line separated by spaces. Print the average with one decimal place and how many marks are 50 or more.",
            input: "40 75 90 55",
            expected: "Average: 65.0\nPassed: 3",
            starter: "const marks = input().split(\" \").map(Number);\n// use reduce for the total and filter for the passes\n",
            solution: "const marks = input().split(\" \").map(Number);\nconst total = marks.reduce((sum, m) => sum + m, 0);\nconst passed = marks.filter(m => m >= 50).length;\nconsole.log(`Average: ${(total / marks.length).toFixed(1)}`);\nconsole.log(`Passed: ${passed}`);"
        }
    },

    "dictionaries": {
        paragraphs: [
            "An object groups related values under named keys: { name: \"Maya\", score: 85 }. Each key and value pair is called a property.",
            "Read a property with dot notation (student.name) when you know the key while writing the code. Use bracket notation (student[key]) when the key is in a variable or contains spaces.",
            "Assigning to a property updates it or creates it: student.level = 2. Reading a missing property gives undefined. Use the in operator or optional chaining (student.address?.city) to read safely.",
            "Object.keys, Object.values and Object.entries turn an object into arrays, so you can loop over it with for...of: for (const [key, value] of Object.entries(student)).",
            "Arrays of objects are how most real data looks: a list of tasks, products or students. You will combine them with map, filter and reduce constantly."
        ],
        keyPoints: [
            "object.key for known keys; object[variable] for dynamic keys.",
            "Missing properties are undefined.",
            "Object.entries lets you loop over keys and values.",
            "Real data is often an array of objects."
        ],
        examples: [
            {
                title: "Reading and updating properties",
                explain: "Dot and bracket notation reach the same property.",
                code: "const student = { name: \"Maya\", score: 85 };\nstudent.score = 90;\nstudent.level = 2;\nconst key = \"name\";\nconsole.log(student[key]);\nconsole.log(student.score, student.level);\nconsole.log(student.email);",
                output: "Maya\n90 2\nundefined"
            },
            {
                title: "Looping over an object",
                explain: "Object.entries gives [key, value] pairs.",
                code: "const stock = { pens: 12, books: 3, bags: 0 };\nfor (const [item, count] of Object.entries(stock)) {\n  console.log(`${item}: ${count}`);\n}",
                output: "pens: 12\nbooks: 3\nbags: 0"
            },
            {
                title: "An array of objects",
                explain: "filter selects matching objects and map extracts one property.",
                code: "const tasks = [\n  { title: \"Read\", done: true },\n  { title: \"Code\", done: false },\n  { title: \"Test\", done: true }\n];\nconst finished = tasks.filter(t => t.done).map(t => t.title);\nconsole.log(finished.join(\", \"));",
                output: "Read, Test"
            }
        ],
        mistakes: [
            {
                title: "Dot notation with a variable key",
                wrong: "const key = \"score\";\nconsole.log(student.key);",
                why: "student.key looks for a property literally called key, which gives undefined.",
                right: "console.log(student[key]);"
            },
            {
                title: "Reading a property of undefined",
                wrong: "console.log(user.address.city);",
                why: "If user has no address, this throws TypeError: Cannot read properties of undefined.",
                right: "console.log(user.address?.city);"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "const p = { x: 1, y: 2 };\np.x = 5;\nconsole.log(p.x + p.y);",
                options: ["7", "3", "6", "12"],
                correct: 0,
                explanation: "x becomes 5, and 5 + 2 is 7."
            },
            {
                question: "What does Object.keys({ a: 1, b: 2 }) return?",
                options: ["[\"a\", \"b\"]", "[1, 2]", "2", "{ a, b }"],
                correct: 0,
                explanation: "keys returns the property names."
            },
            {
                question: "What is printed?",
                code: "const book = { title: \"JS\" };\nconsole.log(book.author);",
                options: ["undefined", "null", "An error", "\"\""],
                correct: 0,
                explanation: "A missing property reads as undefined."
            }
        ],
        tryIt: {
            prompt: "Count how many times each word appears in a line of text and print each word with its count, in order of first appearance.",
            input: "red blue red green blue red",
            expected: "red: 3\nblue: 2\ngreen: 1",
            starter: "const words = input().split(\" \");\nconst counts = {};\n// update counts for each word, then print them\n",
            solution: "const words = input().split(\" \");\nconst counts = {};\nfor (const word of words) {\n  counts[word] = (counts[word] ?? 0) + 1;\n}\nfor (const [word, count] of Object.entries(counts)) {\n  console.log(`${word}: ${count}`);\n}"
        }
    },

    "problem-solving": {
        paragraphs: [
            "Before writing code, describe the input and the output in plain words, and work out one example by hand. If you cannot solve it on paper, the code will not help yet.",
            "Split the problem into small functions that each do one thing: parse the input, calculate, format the output. Each function can be tested on its own.",
            "Choose the data shape first. A list of tasks is naturally an array of objects; a lookup by name is naturally an object (or a Map).",
            "Test the edge cases: no items, one item, all items matching, none matching, and unusual values such as negative numbers or empty text. Most bugs hide at these boundaries.",
            "Finally, read your code as if someone else wrote it. Clear names and small functions are worth more than clever one-liners."
        ],
        keyPoints: [
            "Define input, output and one example first.",
            "One function per job.",
            "Pick the data shape before the algorithm.",
            "Test empty, single and boundary cases."
        ],
        examples: [
            {
                title: "A task summary from small functions",
                explain: "Each function does one job, and the summary combines them.",
                code: "const countDone = tasks => tasks.filter(t => t.done).length;\nconst percent = (part, whole) => whole === 0 ? 0 : Math.round(part / whole * 100);\nfunction summary(tasks) {\n  const done = countDone(tasks);\n  return `${done}/${tasks.length} done (${percent(done, tasks.length)}%)`;\n}\nconsole.log(summary([{ done: true }, { done: false }, { done: true }]));\nconsole.log(summary([]));",
                output: "2/3 done (67%)\n0/0 done (0%)"
            },
            {
                title: "Testing with simple checks",
                explain: "A tiny check helper reports each case, so a failing edge case is easy to spot.",
                code: "const countDone = tasks => tasks.filter(t => t.done).length;\nfunction check(name, actual, expected) {\n  console.log(`${actual === expected ? \"PASS\" : \"FAIL\"} ${name}`);\n}\ncheck(\"empty list\", countDone([]), 0);\ncheck(\"none done\", countDone([{ done: false }]), 0);\ncheck(\"all done\", countDone([{ done: true }, { done: true }]), 2);",
                output: "PASS empty list\nPASS none done\nPASS all done"
            }
        ],
        mistakes: [
            {
                title: "Dividing by zero for an empty list",
                wrong: "const percent = done / tasks.length * 100;",
                why: "With no tasks this is 0 / 0, which is NaN, and the page shows NaN%.",
                right: "const percent = tasks.length === 0 ? 0 : done / tasks.length * 100;"
            },
            {
                title: "One giant function",
                wrong: "function run() { /* read, calculate, format and print, 60 lines */ }",
                why: "A long function is hard to test and to change. Split it into parse, calculate and format steps.",
                right: "const result = format(calculate(parse(input())));"
            }
        ],
        practice: [
            {
                question: "Which test case is most likely to reveal a division-by-zero bug in an average function?",
                options: ["An empty list", "A list with two numbers", "A sorted list", "A list of large numbers"],
                correct: 0,
                explanation: "An empty list makes the length 0."
            },
            {
                question: "What is printed?",
                code: "const tasks = [{ done: true }, { done: true }, { done: false }, { done: false }];\nconsole.log(tasks.filter(t => !t.done).length);",
                options: ["2", "4", "0", "1"],
                correct: 0,
                explanation: "Two tasks are not done."
            },
            {
                question: "What should you do first when solving a new problem?",
                options: ["Describe the input and output and solve one example by hand", "Start typing the loop", "Search for a library", "Write the tests last"],
                correct: 0,
                explanation: "Understanding the problem comes before code."
            }
        ],
        tryIt: {
            prompt: "The first line is the number of tasks. Each following line has the form title:done or title:todo. Print the number done out of the total and the titles still to do.",
            input: "4\nRead:done\nCode:todo\nTest:done\nDeploy:todo",
            expected: "2/4 done\nTo do: Code, Deploy",
            starter: "const count = Number(input());\nconst tasks = [];\nfor (let i = 0; i < count; i++) {\n  const line = input();\n  // split the line and push an object\n}\n// print the summary\n",
            solution: "const count = Number(input());\nconst tasks = [];\nfor (let i = 0; i < count; i++) {\n  const line = input();\n  const [title, state] = line.split(\":\");\n  tasks.push({ title, done: state === \"done\" });\n}\nconst done = tasks.filter(t => t.done).length;\nconst todo = tasks.filter(t => !t.done).map(t => t.title);\nconsole.log(`${done}/${tasks.length} done`);\nconsole.log(`To do: ${todo.join(\", \")}`);"
        }
    }
};
