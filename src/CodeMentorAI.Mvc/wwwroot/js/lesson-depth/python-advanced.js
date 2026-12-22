/* Python lesson depth (Levels 3-6). Merged into window.lessonDepth.python; see js/lesson-depth.js. Every example's output was checked by running it. */
window.lessonDepth = window.lessonDepth || {};
window.lessonDepth.python = Object.assign(window.lessonDepth.python || {}, {
    "functions": {
        paragraphs: [
            "A function is a named, reusable block of steps. def starts the definition, the parameters go in parentheses, and the indented body runs only when the function is called.",
            "return sends a value back and ends the function immediately. A function that finishes without return gives back None. Printing inside a function is not the same as returning: a printed value cannot be stored or used in a later calculation.",
            "Parameters can have default values: def greet(name=\"Guest\"). Callers can also pass arguments by name, as in greet(name=\"Sara\"), which makes calls with several arguments easier to read.",
            "Variables created inside a function are local: they exist only while the function runs and are not visible outside it. Pass data in through parameters and get results out with return.",
            "A good function does one job, has a verb as its name (calculate_total, is_valid) and returns its result. Such functions are easy to test, reuse and combine."
        ],
        keyPoints: [
            "return ends the function and gives back a value.",
            "No return means None.",
            "Default parameters cover missing arguments.",
            "Variables inside a function are local."
        ],
        examples: [
            {
                title: "Reusing a calculation",
                explain: "Because the function returns its result, the caller can combine the results.",
                code: "def calculate_total(price, quantity):\n    return price * quantity\n\nfirst = calculate_total(2.5, 4)\nsecond = calculate_total(3, 2)\nprint(first + second)",
                output: "16.0"
            },
            {
                title: "Defaults and keyword arguments",
                explain: "The default is used when the argument is left out.",
                code: "def greet(name=\"Guest\", greeting=\"Hello\"):\n    return f\"{greeting}, {name}!\"\n\nprint(greet())\nprint(greet(\"Sara\"))\nprint(greet(greeting=\"Welcome\", name=\"Omar\"))",
                output: "Hello, Guest!\nHello, Sara!\nWelcome, Omar!"
            },
            {
                title: "Early return for invalid input",
                explain: "return stops the function, so the rest is skipped for invalid scores.",
                code: "def grade(score):\n    if score < 0 or score > 100:\n        return \"Invalid\"\n    return \"Pass\" if score >= 50 else \"Fail\"\n\nprint(grade(120))\nprint(grade(64))",
                output: "Invalid\nPass"
            }
        ],
        mistakes: [
            {
                title: "Printing instead of returning",
                wrong: "def double(n):\n    print(n * 2)\n\nresult = double(4) + 1",
                why: "double returns None, so None + 1 raises TypeError: unsupported operand type(s) for +: 'NoneType' and 'int'.",
                right: "def double(n):\n    return n * 2\n\nresult = double(4) + 1"
            },
            {
                title: "Calling before defining",
                wrong: "print(square(3))\n\ndef square(n):\n    return n * n",
                why: "Python runs top to bottom, so square does not exist yet: NameError.",
                right: "def square(n):\n    return n * n\n\nprint(square(3))"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "def f(x):\n    x * 2\n\nprint(f(5))",
                options: ["None", "10", "5", "An error"],
                correct: 0,
                explanation: "There is no return, so the function returns None."
            },
            {
                question: "What is printed?",
                code: "def add(a, b=10):\n    return a + b\n\nprint(add(2))",
                options: ["12", "2", "None", "An error"],
                correct: 0,
                explanation: "b uses its default value of 10."
            },
            {
                question: "What is printed?",
                code: "def triple(n):\n    return n * 3\n\nprint(triple(triple(2)))",
                options: ["18", "6", "12", "9"],
                correct: 0,
                explanation: "triple(2) is 6, and triple(6) is 18."
            }
        ],
        tryIt: {
            prompt: "Write a function is_even(n) that returns True or False. Read a number and print Even or Odd using the function.",
            input: "7",
            expected: "Odd",
            starter: "def is_even(n):\n    # return True or False\n    pass\n\nnumber = int(input())\n# print Even or Odd\n",
            solution: "def is_even(n):\n    return n % 2 == 0\n\nnumber = int(input())\nprint(\"Even\" if is_even(number) else \"Odd\")"
        }
    },

    "lists": {
        paragraphs: [
            "A list keeps values in order: scores = [70, 85, 90]. Indexes start at 0, and negative indexes count from the end, so scores[-1] is the last item. Reading an index that does not exist raises IndexError.",
            "Lists can change. append adds one item to the end, insert puts an item at a position, remove deletes the first matching value and pop removes and returns an item (the last one by default).",
            "Slicing copies part of a list: scores[1:3] gives the items at index 1 and 2. The stop index is excluded, just like range. scores[:2] takes the first two and scores[::-1] gives a reversed copy.",
            "Built-in functions work on whole lists: len, sum, min, max and sorted. sorted(list) returns a new sorted list, while list.sort() sorts the list itself and returns None.",
            "Loop over items directly with for item in items. When you need the position as well, use for index, item in enumerate(items)."
        ],
        keyPoints: [
            "Indexes start at 0; -1 is the last item.",
            "append, insert, remove and pop change the list.",
            "Slices exclude the stop index.",
            "sorted() returns a new list; .sort() changes the list and returns None."
        ],
        examples: [
            {
                title: "Changing a list",
                explain: "Each method changes the same list object.",
                code: "scores = [70, 85]\nscores.append(90)\nscores.insert(0, 60)\nprint(scores)\nlast = scores.pop()\nprint(last, scores)\nprint(scores[-1], len(scores))",
                output: "[60, 70, 85, 90]\n90 [60, 70, 85]\n85 3"
            },
            {
                title: "Slices and built-in functions",
                explain: "Slicing never changes the original list.",
                code: "marks = [40, 75, 90, 55, 81]\nprint(marks[1:3])\nprint(marks[:2], marks[-2:])\nprint(sum(marks), min(marks), max(marks))\nprint(sorted(marks, reverse=True))",
                output: "[75, 90]\n[40, 75] [55, 81]\n341 40 90\n[90, 81, 75, 55, 40]"
            },
            {
                title: "enumerate for positions",
                explain: "enumerate gives the index and the item together; start=1 numbers from 1.",
                code: "tasks = [\"Read\", \"Code\", \"Test\"]\nfor number, task in enumerate(tasks, start=1):\n    print(f\"{number}. {task}\")",
                output: "1. Read\n2. Code\n3. Test"
            }
        ],
        mistakes: [
            {
                title: "Storing the result of sort()",
                wrong: "values = [3, 1, 2]\nvalues = values.sort()\nprint(values)",
                why: "sort() changes the list in place and returns None, so values becomes None.",
                right: "values = [3, 1, 2]\nvalues.sort()\nprint(values)"
            },
            {
                title: "Index out of range",
                wrong: "items = [\"a\", \"b\", \"c\"]\nprint(items[3])",
                why: "The last index is len(items) - 1, which is 2, so items[3] raises IndexError.",
                right: "items = [\"a\", \"b\", \"c\"]\nprint(items[-1])"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "a = [3, 6, 9, 12]\nprint(a[1:3])",
                options: ["[6, 9]", "[3, 6, 9]", "[6, 9, 12]", "[9, 12]"],
                correct: 0,
                explanation: "The slice includes index 1 and 2 but not 3."
            },
            {
                question: "What is printed?",
                code: "a = [5, 2, 8]\nb = sorted(a)\nprint(a[0], b[0])",
                options: ["5 2", "2 2", "5 5", "2 5"],
                correct: 0,
                explanation: "sorted returns a new list and leaves a unchanged."
            },
            {
                question: "What does [1, 2, 3][-1] give?",
                options: ["3", "1", "-1", "An error"],
                correct: 0,
                explanation: "-1 is the last item."
            }
        ],
        tryIt: {
            prompt: "Read marks on one line separated by spaces. Print the average with one decimal place and how many marks are 50 or more.",
            input: "40 75 90 55",
            expected: "Average: 65.0\nPassed: 3",
            starter: "marks = [int(m) for m in input().split()]\n# calculate the average and count the passes\n",
            solution: "marks = [int(m) for m in input().split()]\naverage = sum(marks) / len(marks)\npassed = 0\nfor mark in marks:\n    if mark >= 50:\n        passed += 1\nprint(f\"Average: {average:.1f}\")\nprint(f\"Passed: {passed}\")"
        }
    },

    "dictionaries": {
        paragraphs: [
            "A dictionary stores key and value pairs: student = {\"name\": \"Maya\", \"score\": 85}. You look values up by key instead of by position, which is fast and readable.",
            "student[\"score\"] reads a value and raises KeyError when the key is missing. student.get(\"level\", 1) returns the default instead, which is safer for optional data.",
            "Assigning to a key adds it or updates it: student[\"level\"] = 2. del student[\"level\"] removes it, and \"name\" in student checks whether a key exists.",
            "Loop over a dictionary with for key, value in student.items(). keys() and values() give just the keys or just the values. Dictionaries keep the order in which keys were added.",
            "Keys must be immutable values such as strings, numbers or tuples. A list cannot be a key. Values can be anything, including lists and other dictionaries."
        ],
        keyPoints: [
            "d[key] raises KeyError if missing; d.get(key, default) does not.",
            "Assigning to a key adds or updates it.",
            "Use .items() to loop over keys and values.",
            "Keys must be immutable."
        ],
        examples: [
            {
                title: "Reading, updating and checking keys",
                explain: "get supplies a default for a missing key.",
                code: "student = {\"name\": \"Maya\", \"score\": 85}\nstudent[\"score\"] = 90\nstudent[\"level\"] = 2\nprint(student[\"name\"], student[\"score\"])\nprint(student.get(\"email\", \"no email\"))\nprint(\"level\" in student, len(student))",
                output: "Maya 90\nno email\nTrue 3"
            },
            {
                title: "Looping with items()",
                explain: "Each round gives one key and its value.",
                code: "stock = {\"pens\": 12, \"books\": 3, \"bags\": 0}\nfor item, count in stock.items():\n    status = \"out of stock\" if count == 0 else f\"{count} left\"\n    print(f\"{item}: {status}\")",
                output: "pens: 12 left\nbooks: 3 left\nbags: out of stock"
            },
            {
                title: "Counting words",
                explain: "get(word, 0) starts each new word at zero.",
                code: "words = \"red blue red green blue red\".split()\ncounts = {}\nfor word in words:\n    counts[word] = counts.get(word, 0) + 1\nprint(counts)",
                output: "{'red': 3, 'blue': 2, 'green': 1}"
            }
        ],
        mistakes: [
            {
                title: "Reading a missing key",
                wrong: "student = {\"name\": \"Maya\"}\nprint(student[\"age\"])",
                why: "The key does not exist, so Python raises KeyError: 'age'.",
                right: "student = {\"name\": \"Maya\"}\nprint(student.get(\"age\", \"unknown\"))"
            },
            {
                title: "Looping gives keys only",
                wrong: "for pair in stock:\n    print(pair[1])",
                why: "Looping over a dictionary gives its keys, so pair is a string and pair[1] is its second letter.",
                right: "for item, count in stock.items():\n    print(count)"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "d = {\"a\": 1, \"b\": 2}\nd[\"a\"] = 5\nprint(d[\"a\"] + d[\"b\"])",
                options: ["7", "3", "6", "An error"],
                correct: 0,
                explanation: "a is updated to 5, and 5 + 2 is 7."
            },
            {
                question: "What is printed?",
                code: "d = {\"x\": 1}\nprint(d.get(\"y\", 0))",
                options: ["0", "None", "1", "KeyError"],
                correct: 0,
                explanation: "y is missing, so get returns the default 0."
            },
            {
                question: "Which of these can be a dictionary key?",
                options: ["(1, 2)", "[1, 2]", "{\"a\": 1}", "None of them"],
                correct: 0,
                explanation: "Tuples are immutable; lists and dictionaries are not."
            }
        ],
        tryIt: {
            prompt: "Read lines of the form name:score until the user types end. Print the name with the highest score and that score.",
            input: "Sara:82\nOmar:91\nLina:77\nend",
            expected: "Top: Omar (91)",
            starter: "scores = {}\nwhile True:\n    line = input()\n    if line == \"end\":\n        break\n    # split the line and store the score\n\n# find the best name\n",
            solution: "scores = {}\nwhile True:\n    line = input()\n    if line == \"end\":\n        break\n    name, score = line.split(\":\")\n    scores[name] = int(score)\nbest = max(scores, key=scores.get)\nprint(f\"Top: {best} ({scores[best]})\")",
            note: "max(scores, key=scores.get) compares the keys by their values and returns the key with the largest value."
        }
    },

    "problem-solving": {
        paragraphs: [
            "Start by describing the input and the output in plain words and solving one small example by hand. If the steps are not clear on paper, writing code will not make them clearer.",
            "Split the work into small functions: one reads and parses input, one calculates, one formats the result. Each can be tested separately.",
            "Choose the data shape before the algorithm. A list of records is a list of dictionaries; a lookup by name is a dictionary; a collection of unique values is a set.",
            "Plan the edge cases: an empty list, a single item, all or none matching, and unusual values. Most bugs appear at these boundaries, for example dividing by zero when there are no items.",
            "When the program works, reread it: clear names and small functions are worth more than clever one-line tricks."
        ],
        keyPoints: [
            "Define input, output and one worked example first.",
            "One function per job.",
            "Pick the data shape before the algorithm.",
            "Test empty, single and boundary cases."
        ],
        examples: [
            {
                title: "A task summary from small functions",
                explain: "Each function does one job; the empty list is handled without dividing by zero.",
                code: "def count_done(tasks):\n    return sum(1 for task in tasks if task[\"done\"])\n\ndef percent(part, whole):\n    return 0 if whole == 0 else round(part / whole * 100)\n\ndef summary(tasks):\n    done = count_done(tasks)\n    return f\"{done}/{len(tasks)} done ({percent(done, len(tasks))}%)\"\n\nprint(summary([{\"done\": True}, {\"done\": False}, {\"done\": True}]))\nprint(summary([]))",
                output: "2/3 done (67%)\n0/0 done (0%)"
            },
            {
                title: "Checking edge cases with assert",
                explain: "assert stops the program with AssertionError if a check is false, so reaching the last line means every check passed.",
                code: "def average(values):\n    if not values:\n        return 0\n    return sum(values) / len(values)\n\nassert average([]) == 0\nassert average([4]) == 4\nassert average([2, 4]) == 3\nprint(\"All checks passed\")",
                output: "All checks passed"
            }
        ],
        mistakes: [
            {
                title: "Forgetting the empty case",
                wrong: "def average(values):\n    return sum(values) / len(values)\n\nprint(average([]))",
                why: "len([]) is 0, so this raises ZeroDivisionError.",
                right: "def average(values):\n    return sum(values) / len(values) if values else 0\n\nprint(average([]))"
            },
            {
                title: "Mixing input, logic and printing",
                wrong: "def report():\n    marks = input().split()\n    # 40 lines of calculation and printing",
                why: "Logic that reads input itself cannot be tested with fixed values. Pass the data in and return the result.",
                right: "def pass_count(marks):\n    return sum(1 for mark in marks if mark >= 50)"
            }
        ],
        practice: [
            {
                question: "Which test case is most likely to reveal a division-by-zero bug in an average function?",
                options: ["An empty list", "A list of two numbers", "A sorted list", "A list of large numbers"],
                correct: 0,
                explanation: "An empty list has length 0."
            },
            {
                question: "What is printed?",
                code: "tasks = [{\"done\": True}, {\"done\": False}, {\"done\": False}]\nprint(sum(1 for t in tasks if not t[\"done\"]))",
                options: ["2", "1", "3", "0"],
                correct: 0,
                explanation: "Two tasks are not done."
            },
            {
                question: "Which data shape suits looking up a price by product name?",
                options: ["A dictionary", "A list", "A tuple", "A string"],
                correct: 0,
                explanation: "A dictionary maps each name to its price."
            }
        ],
        tryIt: {
            prompt: "The first line is the number of tasks; each following line is title:done or title:todo. Print how many are done out of the total, then the titles still to do.",
            input: "4\nRead:done\nCode:todo\nTest:done\nDeploy:todo",
            expected: "2/4 done\nTo do: Code, Deploy",
            starter: "count = int(input())\ntasks = []\nfor _ in range(count):\n    line = input()\n    # split the line and add a dictionary\n\n# print the summary\n",
            solution: "count = int(input())\ntasks = []\nfor _ in range(count):\n    title, state = input().split(\":\")\n    tasks.append({\"title\": title, \"done\": state == \"done\"})\ndone = sum(1 for task in tasks if task[\"done\"])\ntodo = [task[\"title\"] for task in tasks if not task[\"done\"]]\nprint(f\"{done}/{len(tasks)} done\")\nprint(\"To do: \" + \", \".join(todo))"
        }
    },

    "string-methods": {
        paragraphs: [
            "Strings have many built-in methods. strip removes spaces from both ends, lower and upper change case, and title capitalises each word. Strings are immutable, so each method returns a new string and leaves the original unchanged.",
            "split breaks text into a list of words (or on any separator you give), and \"sep\".join(list) does the reverse. Together they are the main tools for reading structured text such as \"name,score\".",
            "replace swaps one piece of text for another, find returns the position of some text (or -1), and count counts how often it appears. startswith and endswith check the beginning or end.",
            "Indexing and slicing work on strings exactly like on lists: text[0] is the first character, text[-3:] the last three, and text[::-1] the reversed string.",
            "Check user input before using it: isdigit tells you whether a string contains only digits, and comparing text.lower() avoids problems with capital letters."
        ],
        keyPoints: [
            "Strings are immutable; methods return new strings.",
            "split turns text into a list; join turns a list into text.",
            "strip, lower and replace clean text.",
            "Slicing works on strings like on lists."
        ],
        examples: [
            {
                title: "Cleaning user text",
                explain: "Each method returns a new string, so they can be chained.",
                code: "raw = \"   Learn PYTHON today   \"\nclean = raw.strip().lower()\nprint(clean)\nprint(clean.title())\nprint(clean.replace(\"today\", \"daily\"))",
                output: "learn python today\nLearn Python Today\nlearn python daily"
            },
            {
                title: "split and join",
                explain: "split on a comma reads a simple CSV line; join rebuilds text with another separator.",
                code: "line = \"Maya,85,Amman\"\nname, score, city = line.split(\",\")\nprint(name, int(score) + 5, city)\nwords = [\"code\", \"test\", \"ship\"]\nprint(\" -> \".join(words))",
                output: "Maya 90 Amman\ncode -> test -> ship"
            },
            {
                title: "Searching inside text",
                explain: "find gives a position; count, startswith and in answer yes/no style questions.",
                code: "email = \"sara.ali@example.com\"\nprint(email.find(\"@\"))\nprint(email[:email.find(\"@\")])\nprint(email.endswith(\".com\"), \"ali\" in email)\nprint(\"banana\".count(\"a\"))",
                output: "8\nsara.ali\nTrue True\n3"
            }
        ],
        mistakes: [
            {
                title: "Expecting a method to change the string",
                wrong: "name = \"  maya \"\nname.strip()\nprint(f\"[{name}]\")",
                why: "strip returns a new string, but the result is thrown away, so [  maya ] is printed.",
                right: "name = \"  maya \"\nname = name.strip()\nprint(f\"[{name}]\")"
            },
            {
                title: "Joining numbers",
                wrong: "print(\", \".join([1, 2, 3]))",
                why: "join only accepts strings: TypeError: sequence item 0: expected str instance, int found.",
                right: "print(\", \".join(str(n) for n in [1, 2, 3]))"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "print(\"a-b-c\".split(\"-\"))",
                options: ["['a', 'b', 'c']", "abc", "['a-b-c']", "a b c"],
                correct: 0,
                explanation: "split returns a list of the parts between the separators."
            },
            {
                question: "What is printed?",
                code: "s = \"Python\"\nprint(s[1:4])",
                options: ["yth", "Pyt", "ytho", "tho"],
                correct: 0,
                explanation: "Indexes 1, 2 and 3 are y, t and h."
            },
            {
                question: "What does \"hello\".find(\"z\") return?",
                options: ["-1", "0", "None", "An error"],
                correct: 0,
                explanation: "find returns -1 when the text is not found."
            }
        ],
        tryIt: {
            prompt: "Read a sentence and print it with the words in reverse order and the number of words.",
            input: "practice makes code better",
            expected: "better code makes practice\n4 words",
            starter: "sentence = input()\n# split, reverse, join\n",
            solution: "sentence = input()\nwords = sentence.split()\nprint(\" \".join(reversed(words)))\nprint(f\"{len(words)} words\")"
        }
    },

    "exceptions": {
        paragraphs: [
            "An exception is Python's way of reporting that something went wrong while the program was running: converting \"abc\" to int raises ValueError, dividing by zero raises ZeroDivisionError and a missing dictionary key raises KeyError.",
            "try runs code that might fail; except catches a specific exception and runs recovery code instead of crashing. Always name the exception you expect. A bare except: also hides real bugs, such as a typo in a variable name.",
            "else runs only when the try block succeeded, and finally always runs, whether there was an error or not. finally is used to release resources, although with blocks usually do that for you.",
            "Combine try with a loop to keep asking until the user enters a valid value. This is the standard pattern for reliable input.",
            "Your own functions can raise exceptions with raise ValueError(\"message\") when they receive invalid data. This stops bad data early with a clear message, instead of producing a wrong result later."
        ],
        keyPoints: [
            "Catch specific exceptions: except ValueError.",
            "else runs on success; finally always runs.",
            "A loop with try gives reliable input.",
            "raise reports invalid data from your own functions."
        ],
        examples: [
            {
                title: "Catching a conversion error",
                explain: "The except block runs instead of a crash; else runs only on success.",
                code: "for text in [\"42\", \"forty\"]:\n    try:\n        number = int(text)\n    except ValueError:\n        print(f\"'{text}' is not a whole number\")\n    else:\n        print(f\"Double: {number * 2}\")",
                output: "Double: 84\n'forty' is not a whole number"
            },
            {
                title: "Asking until the input is valid",
                explain: "The loop only ends when int() succeeds and the value is in range.",
                code: "while True:\n    try:\n        age = int(input())\n        if age < 0:\n            raise ValueError(\"negative\")\n        break\n    except ValueError:\n        print(\"Please enter a valid age\")\nprint(f\"Age saved: {age}\")",
                input: "abc\n-5\n21",
                output: "Please enter a valid age\nPlease enter a valid age\nAge saved: 21"
            },
            {
                title: "Raising your own error",
                explain: "The function refuses invalid data with a clear message, and the caller decides what to do.",
                code: "def withdraw(balance, amount):\n    if amount > balance:\n        raise ValueError(\"Insufficient balance\")\n    return balance - amount\n\ntry:\n    print(withdraw(100, 30))\n    print(withdraw(100, 300))\nexcept ValueError as error:\n    print(f\"Error: {error}\")\nfinally:\n    print(\"Done\")",
                output: "70\nError: Insufficient balance\nDone"
            }
        ],
        mistakes: [
            {
                title: "A bare except",
                wrong: "try:\n    total = int(text) + bonnus\nexcept:\n    print(\"Invalid number\")",
                why: "The misspelt name bonnus raises NameError, but the bare except reports it as an invalid number and hides the bug.",
                right: "try:\n    total = int(text) + bonus\nexcept ValueError:\n    print(\"Invalid number\")"
            },
            {
                title: "Too much code inside try",
                wrong: "try:\n    # 30 lines of code\nexcept ValueError:\n    print(\"Bad input\")",
                why: "With a large try block you cannot tell which line failed. Keep only the line that may raise the exception inside try.",
                right: "try:\n    age = int(text)\nexcept ValueError:\n    print(\"Bad input\")"
            }
        ],
        practice: [
            {
                question: "Which exception does int(\"3.5\") raise?",
                options: ["ValueError", "TypeError", "ZeroDivisionError", "KeyError"],
                correct: 0,
                explanation: "The text is not a valid int literal, which is a ValueError."
            },
            {
                question: "What is printed?",
                code: "try:\n    print(10 / 0)\nexcept ZeroDivisionError:\n    print(\"zero\")\nfinally:\n    print(\"end\")",
                options: ["zero\nend", "end", "zero", "An error"],
                correct: 0,
                explanation: "except handles the error and finally always runs."
            },
            {
                question: "When does an else block after try run?",
                options: ["Only when no exception occurred", "Always", "Only after an exception", "Never"],
                correct: 0,
                explanation: "else runs when the try block finished without an exception."
            }
        ],
        tryIt: {
            prompt: "Read two lines and divide the first number by the second. Print the result with two decimals, or Not a number / Cannot divide by zero for the matching error.",
            input: "10\n0",
            expected: "Cannot divide by zero",
            starter: "try:\n    a = float(input())\n    b = float(input())\n    # divide and print\nexcept ValueError:\n    pass\n",
            solution: "try:\n    a = float(input())\n    b = float(input())\n    print(f\"{a / b:.2f}\")\nexcept ValueError:\n    print(\"Not a number\")\nexcept ZeroDivisionError:\n    print(\"Cannot divide by zero\")"
        }
    },

    "text-files": {
        paragraphs: [
            "Files let a program keep data after it stops. open(path, mode) opens a file: \"r\" reads (the default), \"w\" writes and replaces the whole file, and \"a\" appends to the end.",
            "Always open files with a with block: with open(\"notes.txt\", encoding=\"utf-8\") as file:. The file is closed automatically when the block ends, even if an error happens.",
            "Give an encoding, normally utf-8, so text with Arabic letters or other symbols is read and written correctly on every operating system.",
            "read() returns the whole file as one string, and iterating with for line in file reads it line by line, which also works for very large files. Each line keeps its newline character, so use strip() before printing or comparing.",
            "write() does not add a newline for you; add \"\\n\" yourself. Opening a missing file for reading raises FileNotFoundError, which you can catch with try."
        ],
        keyPoints: [
            "Modes: r reads, w replaces, a appends.",
            "with closes the file automatically.",
            "Always set encoding=\"utf-8\".",
            "Lines keep their \\n; use strip()."
        ],
        examples: [
            {
                title: "Write, append and read",
                explain: "w creates the file, a adds to it, and the final read shows everything. (The browser runner uses a temporary file system, so this is safe to run.)",
                code: "with open(\"notes.txt\", \"w\", encoding=\"utf-8\") as file:\n    file.write(\"Learn\\n\")\n    file.write(\"Practise\\n\")\nwith open(\"notes.txt\", \"a\", encoding=\"utf-8\") as file:\n    file.write(\"Build\\n\")\nwith open(\"notes.txt\", encoding=\"utf-8\") as file:\n    for number, line in enumerate(file, start=1):\n        print(number, line.strip())",
                output: "1 Learn\n2 Practise\n3 Build"
            },
            {
                title: "Saving and totalling scores",
                explain: "Each line holds one record; strip and split turn it back into data.",
                code: "rows = [(\"Sara\", 82), (\"Omar\", 91)]\nwith open(\"scores.txt\", \"w\", encoding=\"utf-8\") as file:\n    for name, score in rows:\n        file.write(f\"{name},{score}\\n\")\ntotal = 0\nwith open(\"scores.txt\", encoding=\"utf-8\") as file:\n    for line in file:\n        name, score = line.strip().split(\",\")\n        total += int(score)\nprint(f\"Total: {total}\")",
                output: "Total: 173"
            },
            {
                title: "Handling a missing file",
                explain: "FileNotFoundError is caught and reported clearly.",
                code: "try:\n    with open(\"missing.txt\", encoding=\"utf-8\") as file:\n        print(file.read())\nexcept FileNotFoundError:\n    print(\"The file does not exist yet\")",
                output: "The file does not exist yet"
            }
        ],
        mistakes: [
            {
                title: "Using w when you meant a",
                wrong: "with open(\"log.txt\", \"w\", encoding=\"utf-8\") as file:\n    file.write(\"new entry\\n\")",
                why: "w empties the file first, so all earlier entries are lost. Use a to add to the end.",
                right: "with open(\"log.txt\", \"a\", encoding=\"utf-8\") as file:\n    file.write(\"new entry\\n\")"
            },
            {
                title: "Comparing lines without strip",
                wrong: "for line in file:\n    if line == \"done\":\n        print(\"found\")",
                why: "Each line ends with \\n, so \"done\\n\" never equals \"done\".",
                right: "for line in file:\n    if line.strip() == \"done\":\n        print(\"found\")"
            }
        ],
        practice: [
            {
                question: "Which mode adds text to the end of an existing file?",
                options: ["\"a\"", "\"w\"", "\"r\"", "\"x\""],
                correct: 0,
                explanation: "a appends; w would replace the file."
            },
            {
                question: "Why use with open(...)?",
                options: ["It closes the file automatically", "It makes reading faster", "It creates a backup", "It encrypts the file"],
                correct: 0,
                explanation: "The file is closed when the block ends, even after an error."
            },
            {
                question: "What does write(\"Hi\") add to the end of the text?",
                options: ["Nothing extra", "A newline", "A space", "A comma"],
                correct: 0,
                explanation: "write adds exactly the text you give it; add \\n yourself."
            }
        ],
        tryIt: {
            prompt: "Write three shopping items to items.txt (one per line), then read the file back and print the items numbered, followed by the count.",
            expected: "1. milk\n2. bread\n3. eggs\n3 items",
            starter: "items = [\"milk\", \"bread\", \"eggs\"]\n# write the file\n\n# read it back and print\n",
            solution: "items = [\"milk\", \"bread\", \"eggs\"]\nwith open(\"items.txt\", \"w\", encoding=\"utf-8\") as file:\n    for item in items:\n        file.write(item + \"\\n\")\ncount = 0\nwith open(\"items.txt\", encoding=\"utf-8\") as file:\n    for line in file:\n        count += 1\n        print(f\"{count}. {line.strip()}\")\nprint(f\"{count} items\")"
        }
    },

    "json-data": {
        paragraphs: [
            "JSON is a text format for structured data, used by almost every web API and many configuration files. It looks like Python dictionaries and lists, but strings must use double quotes and the values true, false and null are lowercase.",
            "json.loads(text) turns JSON text into Python objects (objects become dicts, arrays become lists), and json.dumps(value) turns Python data into JSON text. json.load and json.dump do the same with files.",
            "json.dumps(data, indent=2) produces readable, indented output, which is useful for saving files that people will read.",
            "Invalid JSON raises json.JSONDecodeError (a kind of ValueError). Data from outside your program should be loaded inside try and checked before use, for example with .get for optional keys.",
            "Only basic types convert directly: dict, list, str, int, float, bool and None. Other objects, such as dates or your own classes, must be turned into these types first."
        ],
        keyPoints: [
            "loads/dumps work with strings; load/dump with files.",
            "JSON uses double quotes and true / false / null.",
            "indent=2 makes output readable.",
            "Catch json.JSONDecodeError for invalid input."
        ],
        examples: [
            {
                title: "From JSON text to Python",
                explain: "JSON true becomes Python True, and arrays become lists.",
                code: "import json\ntext = '{\"name\": \"Maya\", \"scores\": [80, 95], \"active\": true}'\nrecord = json.loads(text)\nprint(record[\"name\"], max(record[\"scores\"]))\nprint(record[\"active\"], type(record[\"scores\"]).__name__)",
                output: "Maya 95\nTrue list"
            },
            {
                title: "From Python to JSON",
                explain: "dumps converts True to true and None to null.",
                code: "import json\ndata = {\"course\": \"Python\", \"level\": 4, \"done\": True, \"mentor\": None}\nprint(json.dumps(data))\nprint(json.dumps([1, 2], indent=2))",
                output: "{\"course\": \"Python\", \"level\": 4, \"done\": true, \"mentor\": null}\n[\n  1,\n  2\n]"
            },
            {
                title: "Rejecting invalid JSON",
                explain: "Single quotes are not valid JSON, so the error is caught.",
                code: "import json\ntry:\n    json.loads(\"{'name': 'Maya'}\")\nexcept json.JSONDecodeError:\n    print(\"Invalid JSON\")",
                output: "Invalid JSON"
            }
        ],
        mistakes: [
            {
                title: "Writing JSON by hand with str()",
                wrong: "text = str({\"done\": True})",
                why: "str gives {'done': True}, with single quotes and a capital T, which is not valid JSON.",
                right: "import json\ntext = json.dumps({\"done\": True})"
            },
            {
                title: "Assuming every key exists",
                wrong: "print(record[\"email\"])",
                why: "Data from outside may be missing keys, which raises KeyError.",
                right: "print(record.get(\"email\", \"no email\"))"
            }
        ],
        practice: [
            {
                question: "What does json.loads(\"[1, 2, 3]\") return?",
                options: ["A list", "A string", "A tuple", "A dictionary"],
                correct: 0,
                explanation: "A JSON array becomes a Python list."
            },
            {
                question: "What is printed?",
                code: "import json\nprint(json.dumps({\"ok\": False}))",
                options: ["{\"ok\": false}", "{'ok': False}", "{\"ok\": False}", "{ok: false}"],
                correct: 0,
                explanation: "JSON uses double quotes and lowercase false."
            },
            {
                question: "Which text is valid JSON?",
                options: ["{\"a\": null}", "{'a': None}", "{a: 1}", "{\"a\": True}"],
                correct: 0,
                explanation: "Keys need double quotes and the null value is lowercase."
            }
        ],
        tryIt: {
            prompt: "Read one line of JSON describing a list of students with name and score. Print the average score with one decimal, then the names of students who scored 80 or more.",
            input: "[{\"name\": \"Sara\", \"score\": 82}, {\"name\": \"Omar\", \"score\": 74}, {\"name\": \"Lina\", \"score\": 91}]",
            expected: "Average: 82.3\nTop: Sara, Lina",
            starter: "import json\nstudents = json.loads(input())\n# calculate the average and find the top students\n",
            solution: "import json\nstudents = json.loads(input())\naverage = sum(s[\"score\"] for s in students) / len(students)\ntop = [s[\"name\"] for s in students if s[\"score\"] >= 80]\nprint(f\"Average: {average:.1f}\")\nprint(\"Top: \" + \", \".join(top))"
        }
    },

    "classes": {
        paragraphs: [
            "A class is a blueprint for objects that keep data and behaviour together. Each object (instance) has its own data, called attributes, and shares the functions defined in the class, called methods.",
            "__init__ runs when an object is created and sets its starting attributes. self refers to the object being created or used, so self.name = name stores the name on that particular object.",
            "Methods are functions defined inside the class with self as the first parameter. Calling learner.greeting() passes learner as self automatically.",
            "Methods can change the object's state, for example add_points can increase self.points. Keeping these rules inside the class keeps the data consistent.",
            "__str__ controls how an object is shown by print. Without it, print shows something like <__main__.Learner object at 0x...>, which is not useful."
        ],
        keyPoints: [
            "A class is a blueprint; an instance is one object.",
            "__init__ sets the starting attributes.",
            "self is the object the method is working on.",
            "__str__ controls what print shows."
        ],
        examples: [
            {
                title: "A class with state",
                explain: "Each object keeps its own points.",
                code: "class Learner:\n    def __init__(self, name):\n        self.name = name\n        self.points = 0\n\n    def add_points(self, amount):\n        self.points += amount\n\n    def __str__(self):\n        return f\"{self.name}: {self.points} points\"\n\nmaya = Learner(\"Maya\")\nomar = Learner(\"Omar\")\nmaya.add_points(10)\nmaya.add_points(5)\nomar.add_points(7)\nprint(maya)\nprint(omar)",
                output: "Maya: 15 points\nOmar: 7 points"
            },
            {
                title: "Protecting the rules",
                explain: "The method refuses invalid changes, so the balance can never go below zero.",
                code: "class Wallet:\n    def __init__(self, balance=0):\n        self.balance = balance\n\n    def spend(self, amount):\n        if amount > self.balance:\n            return False\n        self.balance -= amount\n        return True\n\nwallet = Wallet(50)\nprint(wallet.spend(20), wallet.balance)\nprint(wallet.spend(100), wallet.balance)",
                output: "True 30\nFalse 30"
            },
            {
                title: "A list of objects",
                explain: "Objects can be stored and processed like any other value.",
                code: "class Task:\n    def __init__(self, title, done=False):\n        self.title = title\n        self.done = done\n\ntasks = [Task(\"Read\", True), Task(\"Code\"), Task(\"Test\", True)]\nfinished = [task.title for task in tasks if task.done]\nprint(finished)",
                output: "['Read', 'Test']"
            }
        ],
        mistakes: [
            {
                title: "Forgetting self",
                wrong: "class Counter:\n    def __init__(self):\n        count = 0",
                why: "count is only a local variable inside __init__, so the object has no count attribute afterwards. Use self.count.",
                right: "class Counter:\n    def __init__(self):\n        self.count = 0"
            },
            {
                title: "Missing self in the method definition",
                wrong: "class Counter:\n    def increase():\n        pass",
                why: "Calling counter.increase() passes the object automatically, so Python raises TypeError: increase() takes 0 positional arguments but 1 was given.",
                right: "class Counter:\n    def increase(self):\n        pass"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "class Box:\n    def __init__(self, size):\n        self.size = size\n\na = Box(3)\nb = Box(5)\na.size = 4\nprint(a.size + b.size)",
                options: ["9", "8", "7", "10"],
                correct: 0,
                explanation: "a.size is 4 and b.size is 5; each object has its own attribute."
            },
            {
                question: "When does __init__ run?",
                options: ["When an object is created", "When the program ends", "When print is called", "Only when called directly"],
                correct: 0,
                explanation: "Creating Box(3) calls __init__ automatically."
            },
            {
                question: "What does self refer to inside a method?",
                options: ["The object the method was called on", "The class itself", "The previous object", "The module"],
                correct: 0,
                explanation: "self is the instance, such as a in a.method()."
            }
        ],
        tryIt: {
            prompt: "Create a class Rectangle with width and height, and methods area() and perimeter(). Read the width and height and print both values.",
            input: "4\n3",
            expected: "Area: 12\nPerimeter: 14",
            starter: "class Rectangle:\n    def __init__(self, width, height):\n        pass\n\n    # add area and perimeter\n\nw = int(input())\nh = int(input())\n",
            solution: "class Rectangle:\n    def __init__(self, width, height):\n        self.width = width\n        self.height = height\n\n    def area(self):\n        return self.width * self.height\n\n    def perimeter(self):\n        return 2 * (self.width + self.height)\n\nw = int(input())\nh = int(input())\nbox = Rectangle(w, h)\nprint(f\"Area: {box.area()}\")\nprint(f\"Perimeter: {box.perimeter()}\")"
        }
    },

    "modules": {
        paragraphs: [
            "A module is a Python file whose functions and values you can reuse. import math loads the math module, and you then use math.sqrt and math.pi. from math import sqrt imports just one name so you can call sqrt directly.",
            "The standard library comes with Python and covers many everyday needs: math, statistics, random, datetime, json, collections and many more. Check it before writing a helper yourself.",
            "import module as alias gives a shorter name, which is common for large libraries (import statistics as st). Avoid from module import *, because it hides where names come from and can overwrite your own names.",
            "Your own files are modules too: put functions in helpers.py and write import helpers in another file in the same folder. The block if __name__ == \"__main__\": runs only when the file is run directly, not when it is imported.",
            "Packages installed with pip, such as requests or pandas, are imported the same way once installed. In this browser runner only the standard library and a few bundled packages are available."
        ],
        keyPoints: [
            "import math then math.sqrt; or from math import sqrt.",
            "Check the standard library before writing helpers.",
            "Avoid from module import *.",
            "if __name__ == \"__main__\": runs only when executed directly."
        ],
        examples: [
            {
                title: "math and statistics",
                explain: "Two standard modules used in different import styles.",
                code: "import math\nfrom statistics import mean, median\nprint(math.sqrt(49), math.ceil(4.1), math.floor(4.9))\nprint(round(math.pi, 3))\nmarks = [70, 85, 90, 55]\nprint(mean(marks), median(marks))",
                output: "7.0 5 4\n3.142\n75 77.5"
            },
            {
                title: "collections.Counter",
                explain: "Counter counts items for you, and most_common sorts the counts.",
                code: "from collections import Counter\nwords = \"red blue red green blue red\".split()\ncounts = Counter(words)\nprint(counts[\"red\"])\nprint(counts.most_common(2))",
                output: "3\n[('red', 3), ('blue', 2)]"
            },
            {
                title: "Dates with datetime",
                explain: "date objects support arithmetic, so differences between dates are easy.",
                code: "from datetime import date\nstart = date(2026, 12, 4)\ndeadline = date(2026, 12, 24)\nprint((deadline - start).days, \"days left\")\nprint(start.strftime(\"%d/%m/%Y\"))",
                output: "20 days left\n04/12/2026"
            }
        ],
        mistakes: [
            {
                title: "Naming your file like a module",
                wrong: "# file saved as random.py\nimport random\nprint(random.randint(1, 6))",
                why: "import random loads your own random.py instead of the standard module, which leads to AttributeError. Never name files after modules you use.",
                right: "# file saved as dice.py\nimport random\nprint(random.randint(1, 6))"
            },
            {
                title: "Calling a function without the module name",
                wrong: "import math\nprint(sqrt(16))",
                why: "import math only makes the name math available, so sqrt alone raises NameError.",
                right: "import math\nprint(math.sqrt(16))"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "from math import floor\nprint(floor(7.8))",
                options: ["7", "8", "7.8", "An error"],
                correct: 0,
                explanation: "floor rounds down."
            },
            {
                question: "Which import lets you call mean() directly?",
                options: ["from statistics import mean", "import statistics", "import mean", "from mean import statistics"],
                correct: 0,
                explanation: "from module import name brings that name into your file."
            },
            {
                question: "What is printed?",
                code: "from collections import Counter\nprint(Counter(\"banana\")[\"a\"])",
                options: ["3", "2", "1", "6"],
                correct: 0,
                explanation: "banana contains three letter a."
            }
        ],
        tryIt: {
            prompt: "Read marks on one line separated by spaces. Using the statistics module, print the mean (one decimal), the median and the highest mark.",
            input: "60 85 72 90 85",
            expected: "Mean: 78.4\nMedian: 85\nHighest: 90",
            starter: "from statistics import mean, median\nmarks = [int(m) for m in input().split()]\n",
            solution: "from statistics import mean, median\nmarks = [int(m) for m in input().split()]\nprint(f\"Mean: {mean(marks):.1f}\")\nprint(f\"Median: {median(marks)}\")\nprint(f\"Highest: {max(marks)}\")"
        }
    },

    "sets-tuples": {
        paragraphs: [
            "A tuple is an ordered collection that cannot change after it is created: point = (4, 7). Use tuples for fixed groups of values, such as coordinates or a record returned from a function.",
            "Tuples unpack neatly: x, y = point. A function can return several values as a tuple and the caller can unpack them in one line.",
            "A set holds unique values with no order: {3, 1, 2}. Adding a value that is already present has no effect, which makes set(list) the easiest way to remove duplicates.",
            "Checking value in a_set is very fast even for large sets, much faster than searching a list. Sets also support maths-style operations: | (union), & (intersection) and - (difference).",
            "Because sets have no order, you cannot index them (a_set[0] fails). Use sorted(a_set) when you need the values in order."
        ],
        keyPoints: [
            "Tuples are ordered and cannot change.",
            "Unpack tuples with a, b = pair.",
            "Sets keep only unique values and have no order.",
            "| union, & intersection, - difference."
        ],
        examples: [
            {
                title: "Returning and unpacking a tuple",
                explain: "The function returns two values as a tuple.",
                code: "def min_max(values):\n    return min(values), max(values)\n\nlow, high = min_max([7, 2, 9, 4])\nprint(low, high)\npoint = (4, 7)\nx, y = point\nprint(f\"x={x}, y={y}\")",
                output: "2 9\nx=4, y=7"
            },
            {
                title: "Removing duplicates",
                explain: "The set removes repeats; sorted gives a predictable order for printing.",
                code: "visits = [\"amman\", \"irbid\", \"amman\", \"aqaba\", \"irbid\"]\nunique = set(visits)\nprint(len(visits), len(unique))\nprint(sorted(unique))",
                output: "5 3\n['amman', 'aqaba', 'irbid']"
            },
            {
                title: "Set operations",
                explain: "Compare two groups of students quickly.",
                code: "python = {\"Sara\", \"Omar\", \"Lina\"}\njava = {\"Omar\", \"Huda\"}\nprint(sorted(python & java))\nprint(sorted(python | java))\nprint(sorted(python - java))",
                output: "['Omar']\n['Huda', 'Lina', 'Omar', 'Sara']\n['Lina', 'Sara']"
            }
        ],
        mistakes: [
            {
                title: "Creating an empty set with {}",
                wrong: "seen = {}\nseen.add(3)",
                why: "{} creates an empty dictionary, which has no add method: AttributeError.",
                right: "seen = set()\nseen.add(3)"
            },
            {
                title: "Changing a tuple",
                wrong: "point = (4, 7)\npoint[0] = 5",
                why: "Tuples cannot be changed: TypeError: 'tuple' object does not support item assignment.",
                right: "point = (4, 7)\npoint = (5, point[1])"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "print(len({1, 2, 2, 3, 3, 3}))",
                options: ["3", "6", "4", "1"],
                correct: 0,
                explanation: "A set keeps only 1, 2 and 3."
            },
            {
                question: "What is printed?",
                code: "a = {1, 2, 3}\nb = {2, 3, 4}\nprint(sorted(a & b))",
                options: ["[2, 3]", "[1, 2, 3, 4]", "[1]", "[4]"],
                correct: 0,
                explanation: "& keeps the values found in both sets."
            },
            {
                question: "Which is a tuple with one item?",
                options: ["(5,)", "(5)", "[5]", "{5}"],
                correct: 0,
                explanation: "The comma makes it a tuple; (5) is just the number 5."
            }
        ],
        tryIt: {
            prompt: "Read two lines of words. Print the words that appear in both lines, in alphabetical order, separated by spaces.",
            input: "python java sql html\nhtml css python",
            expected: "html python",
            starter: "first = set(input().split())\nsecond = set(input().split())\n",
            solution: "first = set(input().split())\nsecond = set(input().split())\nprint(\" \".join(sorted(first & second)))"
        }
    },

    "testing": {
        paragraphs: [
            "A test runs your code with a known input and checks the result automatically. Once written, tests can be run after every change, so you find out immediately when something breaks.",
            "The simplest test is assert condition, \"message\". If the condition is false, Python raises AssertionError with your message. Real projects use frameworks such as unittest (built in) or pytest, which run many tests and report each failure.",
            "Good tests cover normal cases, boundaries and invalid input. For a function that grades marks, test 49, 50 and 51, an empty list, and a negative value.",
            "Write functions that take input as parameters and return results. Such pure functions are easy to test, because the result depends only on the arguments.",
            "When you fix a bug, first add a test that fails because of it, then fix the code until the test passes. The test then protects you from the same bug coming back."
        ],
        keyPoints: [
            "assert checks a condition and fails loudly.",
            "Test normal, boundary and invalid cases.",
            "Pure functions are easy to test.",
            "Add a failing test before fixing a bug."
        ],
        examples: [
            {
                title: "Boundary tests with assert",
                explain: "The tests check both sides of the pass mark. Reaching the print means every assert passed.",
                code: "def grade(mark):\n    if mark < 0 or mark > 100:\n        raise ValueError(\"mark out of range\")\n    return \"Pass\" if mark >= 50 else \"Fail\"\n\nassert grade(49) == \"Fail\"\nassert grade(50) == \"Pass\"\nassert grade(100) == \"Pass\"\ntry:\n    grade(-1)\n    assert False, \"expected ValueError\"\nexcept ValueError:\n    pass\nprint(\"All grade tests passed\")",
                output: "All grade tests passed"
            },
            {
                title: "A failing test shows the problem",
                explain: "The message explains which case failed and what was returned.",
                code: "def average(values):\n    return sum(values) / len(values) if values else 0\n\ncases = [([], 0), ([4], 4), ([1, 2], 1.5), ([1, 2, 4], 2)]\nfor values, expected in cases:\n    result = average(values)\n    status = \"PASS\" if result == expected else f\"FAIL (got {result:.2f})\"\n    print(values, status)",
                output: "[] PASS\n[4] PASS\n[1, 2] PASS\n[1, 2, 4] FAIL (got 2.33)"
            },
            {
                title: "unittest",
                explain: "unittest groups tests in a class; each method that starts with test runs separately.",
                code: "import unittest\n\ndef add(a, b):\n    return a + b\n\nclass AddTests(unittest.TestCase):\n    def test_positive(self):\n        self.assertEqual(add(2, 3), 5)\n\n    def test_negative(self):\n        self.assertEqual(add(-2, -3), -5)\n\nresult = unittest.TextTestRunner(verbosity=0).run(unittest.defaultTestLoader.loadTestsFromTestCase(AddTests))\nprint(\"Tests run:\", result.testsRun, \"Failures:\", len(result.failures))",
                output: "Tests run: 2 Failures: 0"
            }
        ],
        mistakes: [
            {
                title: "Testing only the happy path",
                wrong: "assert average([2, 4]) == 3",
                why: "One normal case does not check empty lists, single values or decimals, where bugs usually are.",
                right: "assert average([]) == 0\nassert average([5]) == 5\nassert average([1, 2]) == 1.5"
            },
            {
                title: "Comparing decimals with ==",
                wrong: "assert 0.1 + 0.2 == 0.3",
                why: "Binary rounding makes this fail. Compare with a tolerance.",
                right: "import math\nassert math.isclose(0.1 + 0.2, 0.3)"
            }
        ],
        practice: [
            {
                question: "What happens when assert 2 + 2 == 5 runs?",
                options: ["AssertionError is raised", "It prints False", "Nothing", "It prints 4"],
                correct: 0,
                explanation: "A false assert raises AssertionError."
            },
            {
                question: "For a rule \"pass at 50 or more\", which set of tests checks the boundary best?",
                options: ["49, 50 and 51", "10, 20 and 30", "100 only", "50 only"],
                correct: 0,
                explanation: "Test just below, at and just above the boundary."
            },
            {
                question: "Why are pure functions easy to test?",
                options: ["Their result depends only on their arguments", "They never return a value", "They print their result", "They are always short"],
                correct: 0,
                explanation: "The same input always gives the same output."
            }
        ],
        tryIt: {
            prompt: "Write a function is_strong(password) that returns True when the password has at least 8 characters and contains a digit. Make the four asserts pass, then print Tests passed.",
            expected: "Tests passed",
            starter: "def is_strong(password):\n    pass\n\nassert is_strong(\"abc12345\") == True\nassert is_strong(\"abcdefgh\") == False\nassert is_strong(\"a1\") == False\nassert is_strong(\"\") == False\nprint(\"Tests passed\")",
            solution: "def is_strong(password):\n    has_digit = any(char.isdigit() for char in password)\n    return len(password) >= 8 and has_digit\n\nassert is_strong(\"abc12345\") == True\nassert is_strong(\"abcdefgh\") == False\nassert is_strong(\"a1\") == False\nassert is_strong(\"\") == False\nprint(\"Tests passed\")"
        }
    },

    "complexity": {
        paragraphs: [
            "Complexity describes how the work a program does grows as the input grows. It is written in Big O notation: O(1) means constant work, O(n) grows in step with the input, and O(n²) grows with the square of the input.",
            "A single loop over n items is O(n). A loop inside another loop over the same items is O(n²): for 1,000 items that is about a million steps, and for 100,000 items about ten billion.",
            "The data structure matters. value in a_list checks items one by one (O(n)), while value in a_set or key in a_dict uses hashing and takes roughly constant time (O(1)) on average.",
            "Sorting with sorted takes O(n log n), which is usually much better than a nested loop. Many problems become easy after sorting the data once.",
            "You do not need exact step counts. Ask: how many times does the innermost line run as the input grows? Then pick the structure that avoids repeated searching."
        ],
        keyPoints: [
            "One loop: O(n). Nested loops: O(n²).",
            "in on a list is O(n); on a set or dict about O(1).",
            "Sorting costs O(n log n).",
            "Count how often the innermost line runs."
        ],
        examples: [
            {
                title: "Counting steps",
                explain: "The nested loop runs its body n * n times.",
                code: "n = 100\nsingle = 0\nfor i in range(n):\n    single += 1\nnested = 0\nfor i in range(n):\n    for j in range(n):\n        nested += 1\nprint(single, nested)",
                output: "100 10000"
            },
            {
                title: "Finding duplicates two ways",
                explain: "Both give the same answer; the set version checks each item once instead of comparing every pair.",
                code: "values = [4, 8, 1, 4, 9, 8]\n\ndef has_duplicate_slow(items):\n    for i in range(len(items)):\n        for j in range(i + 1, len(items)):\n            if items[i] == items[j]:\n                return True\n    return False\n\ndef has_duplicate_fast(items):\n    seen = set()\n    for item in items:\n        if item in seen:\n            return True\n        seen.add(item)\n    return False\n\nprint(has_duplicate_slow(values), has_duplicate_fast(values))",
                output: "True True"
            },
            {
                title: "Lookup by key instead of searching",
                explain: "Building a dictionary once makes every later lookup fast.",
                code: "students = [(\"s1\", \"Sara\"), (\"s2\", \"Omar\"), (\"s3\", \"Lina\")]\nby_id = {student_id: name for student_id, name in students}\nprint(by_id[\"s2\"])\nprint(\"s9\" in by_id)",
                output: "Omar\nFalse"
            }
        ],
        mistakes: [
            {
                title: "Searching a list inside a loop",
                wrong: "for order in orders:\n    if order.customer in customer_list:\n        process(order)",
                why: "Each in scans the whole list, so the total work is orders x customers.",
                right: "customers = set(customer_list)\nfor order in orders:\n    if order.customer in customers:\n        process(order)"
            },
            {
                title: "Rebuilding the same data in a loop",
                wrong: "for name in names:\n    if name in set(allowed):\n        print(name)",
                why: "set(allowed) is rebuilt on every round, which costs as much as the search it was meant to save.",
                right: "allowed_set = set(allowed)\nfor name in names:\n    if name in allowed_set:\n        print(name)"
            }
        ],
        practice: [
            {
                question: "What is the complexity of one loop over n items with constant work inside?",
                options: ["O(n)", "O(1)", "O(n²)", "O(log n)"],
                correct: 0,
                explanation: "The body runs once per item."
            },
            {
                question: "Which check is fastest for a large collection?",
                options: ["x in a_set", "x in a_list", "a_list.count(x) > 0", "a_list.index(x)"],
                correct: 0,
                explanation: "Sets use hashing, so membership is about constant time."
            },
            {
                question: "How many times does the inner line run for n = 50?",
                code: "for i in range(n):\n    for j in range(n):\n        count += 1",
                options: ["2500", "100", "50", "1225"],
                correct: 0,
                explanation: "50 x 50 = 2500."
            }
        ],
        tryIt: {
            prompt: "Read a line of numbers and a target. Print Yes if any two different positions add up to the target, otherwise No. Aim for one pass using a set.",
            input: "3 9 14 5 2\n11",
            expected: "Yes",
            starter: "numbers = [int(n) for n in input().split()]\ntarget = int(input())\nseen = set()\n# for each number, check whether target - number was seen\n",
            solution: "numbers = [int(n) for n in input().split()]\ntarget = int(input())\nseen = set()\nfound = False\nfor number in numbers:\n    if target - number in seen:\n        found = True\n        break\n    seen.add(number)\nprint(\"Yes\" if found else \"No\")",
            note: "9 + 2 = 11. Each number is checked against the numbers seen before it, so the work is O(n)."
        }
    },

    "comprehensions": {
        paragraphs: [
            "A list comprehension builds a list in one expression: [expression for item in items]. It replaces the common pattern of creating an empty list and appending inside a loop.",
            "Add a condition to keep only some items: [n * n for n in values if n > 0]. The if at the end filters; it does not need an else.",
            "To choose between two values for every item, put a conditional expression at the front: [\"even\" if n % 2 == 0 else \"odd\" for n in values]. Here else is required.",
            "The same idea builds dictionaries and sets: {name: len(name) for name in names} and {word.lower() for word in words}.",
            "Comprehensions are best when they stay short and readable. If you need several conditions, nested loops or side effects such as printing, a normal for loop is clearer."
        ],
        keyPoints: [
            "[expr for item in items] builds a list.",
            "A trailing if filters items.",
            "a if condition else b at the front transforms every item.",
            "Dict and set comprehensions use { }."
        ],
        examples: [
            {
                title: "Loop versus comprehension",
                explain: "Both build the same list; the comprehension is shorter.",
                code: "values = [-2, 0, 3, 4]\nsquares = []\nfor value in values:\n    if value > 0:\n        squares.append(value * value)\nprint(squares)\nprint([value * value for value in values if value > 0])",
                output: "[9, 16]\n[9, 16]"
            },
            {
                title: "Transforming every item",
                explain: "The conditional expression decides the label for each number.",
                code: "numbers = [1, 2, 3, 4]\nlabels = [\"even\" if n % 2 == 0 else \"odd\" for n in numbers]\nprint(labels)",
                output: "['odd', 'even', 'odd', 'even']"
            },
            {
                title: "Dictionary and set comprehensions",
                explain: "Braces build a dictionary (key: value) or a set (just values).",
                code: "names = [\"Sara\", \"Omar\", \"Lina\"]\nlengths = {name: len(name) for name in names}\nprint(lengths)\nletters = {name[0] for name in names}\nprint(sorted(letters))",
                output: "{'Sara': 4, 'Omar': 4, 'Lina': 4}\n['L', 'O', 'S']"
            }
        ],
        mistakes: [
            {
                title: "if ... else in the filter position",
                wrong: "[n for n in values if n > 0 else 0]",
                why: "A trailing if cannot have else, so this is a SyntaxError. Move the conditional to the front.",
                right: "[n if n > 0 else 0 for n in values]"
            },
            {
                title: "Using a comprehension for side effects",
                wrong: "[print(name) for name in names]",
                why: "This builds a useless list of None values. Use a normal loop when you only want to do something.",
                right: "for name in names:\n    print(name)"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "print([n * 2 for n in range(4)])",
                options: ["[0, 2, 4, 6]", "[2, 4, 6, 8]", "[0, 1, 2, 3]", "8"],
                correct: 0,
                explanation: "range(4) is 0 to 3, each doubled."
            },
            {
                question: "What is printed?",
                code: "print([w for w in [\"hi\", \"hello\", \"yo\"] if len(w) > 2])",
                options: ["['hello']", "['hi', 'yo']", "['hi', 'hello', 'yo']", "[]"],
                correct: 0,
                explanation: "Only hello has more than two letters."
            },
            {
                question: "What does {x % 3 for x in range(6)} produce?",
                options: ["{0, 1, 2}", "{0, 1, 2, 0, 1, 2}", "[0, 1, 2]", "{3, 6}"],
                correct: 0,
                explanation: "A set keeps only the unique remainders."
            }
        ],
        tryIt: {
            prompt: "Read a line of words. Using comprehensions, print a list of the words with more than 3 letters in upper case, then a dictionary of each such word and its length.",
            input: "code is fun and python rocks",
            expected: "['CODE', 'PYTHON', 'ROCKS']\n{'code': 4, 'python': 6, 'rocks': 5}",
            starter: "words = input().split()\n",
            solution: "words = input().split()\nlong_words = [w for w in words if len(w) > 3]\nprint([w.upper() for w in long_words])\nprint({w: len(w) for w in long_words})"
        }
    },

    "generators": {
        paragraphs: [
            "A generator produces values one at a time, only when they are asked for, instead of building a whole list in memory. This is called lazy evaluation.",
            "A function that contains yield is a generator function. Calling it does not run the body; it returns a generator object. Each time a value is requested, the body runs until the next yield, hands back that value and pauses there.",
            "for loops, sum, max, list and many other functions ask for values automatically. You can also ask for one value with next(generator); when the generator is finished, next raises StopIteration.",
            "Generator expressions look like list comprehensions with parentheses: sum(n * n for n in range(1_000_000)) adds a million squares without storing them.",
            "A generator can be used only once. After it has produced all its values it is empty, so create a new one if you need to loop again."
        ],
        keyPoints: [
            "yield produces one value and pauses.",
            "Generators compute values lazily and save memory.",
            "(expr for x in items) is a generator expression.",
            "A generator can be consumed only once."
        ],
        examples: [
            {
                title: "Pausing at yield",
                explain: "Each next() call runs the body until the next yield.",
                code: "def countdown(n):\n    while n > 0:\n        yield n\n        n -= 1\n\ngen = countdown(3)\nprint(next(gen))\nprint(next(gen))\nprint(list(gen))\nprint(sum(countdown(4)))",
                output: "3\n2\n[1]\n10"
            },
            {
                title: "Lazy work with a generator expression",
                explain: "Only the needed values are calculated; nothing is stored in a list.",
                code: "total = sum(n * n for n in range(1, 1001))\nprint(total)\nevens = (n for n in range(10) if n % 2 == 0)\nprint(next(evens), next(evens))",
                output: "333833500\n0 2"
            },
            {
                title: "An endless sequence, taken safely",
                explain: "The generator never ends by itself, so the loop stops it with break.",
                code: "def powers_of_two():\n    value = 1\n    while True:\n        yield value\n        value *= 2\n\ntaken = []\nfor power in powers_of_two():\n    if power > 100:\n        break\n    taken.append(power)\nprint(taken)",
                output: "[1, 2, 4, 8, 16, 32, 64]"
            }
        ],
        mistakes: [
            {
                title: "Reusing a used-up generator",
                wrong: "squares = (n * n for n in range(3))\nprint(sum(squares))\nprint(sum(squares))",
                why: "The first sum uses all values, so the second prints 0.",
                right: "squares = [n * n for n in range(3)]\nprint(sum(squares))\nprint(sum(squares))"
            },
            {
                title: "Expecting a generator to show its values",
                wrong: "print(n * n for n in range(3))",
                why: "This prints <generator object ...>. Convert it with list() when you need to see every value.",
                right: "print(list(n * n for n in range(3)))"
            }
        ],
        practice: [
            {
                question: "What is printed?",
                code: "def gen():\n    yield 1\n    yield 2\n\nprint(list(gen()))",
                options: ["[1, 2]", "[1]", "<generator>", "3"],
                correct: 0,
                explanation: "list collects every yielded value."
            },
            {
                question: "What does calling a generator function return?",
                options: ["A generator object", "The first value", "A list", "None"],
                correct: 0,
                explanation: "The body only runs when values are requested."
            },
            {
                question: "What is printed?",
                code: "g = (x for x in range(3))\nprint(sum(g), sum(g))",
                options: ["3 0", "3 3", "0 0", "An error"],
                correct: 0,
                explanation: "The generator is empty after the first sum."
            }
        ],
        tryIt: {
            prompt: "Write a generator even_numbers(limit) that yields even numbers from 0 up to limit (included). Read the limit and print the numbers separated by spaces, then their sum.",
            input: "10",
            expected: "0 2 4 6 8 10\nSum: 30",
            starter: "def even_numbers(limit):\n    # use yield\n    pass\n\nlimit = int(input())\n",
            solution: "def even_numbers(limit):\n    n = 0\n    while n <= limit:\n        yield n\n        n += 2\n\nlimit = int(input())\nprint(\" \".join(str(n) for n in even_numbers(limit)))\nprint(f\"Sum: {sum(even_numbers(limit))}\")"
        }
    },

    "binary-search-topic": {
        paragraphs: [
            "Binary search finds a value in a sorted list by repeatedly halving the part that could contain it. Compare the target with the middle item: if it is smaller, search the left half; if it is larger, search the right half.",
            "Each step removes half of the remaining items, so a list of one million items needs at most about 20 comparisons. This is O(log n), compared with O(n) for checking items one by one.",
            "The list must be sorted. On unsorted data binary search can miss values that are present, so sort first if you will search many times.",
            "Keep two indexes, left and right, and loop while left <= right. Compute mid = (left + right) // 2, and move left = mid + 1 or right = mid - 1. Forgetting the + 1 or - 1 creates an infinite loop.",
            "Python's bisect module implements binary search for you: bisect_left(values, target) gives the position where target is or would be inserted."
        ],
        keyPoints: [
            "Works only on sorted data.",
            "Each step halves the search range: O(log n).",
            "Loop while left <= right; move to mid + 1 or mid - 1.",
            "bisect does it for you."
        ],
        examples: [
            {
                title: "Binary search with step tracing",
                explain: "The printed ranges show how quickly the search space shrinks.",
                code: "def binary_search(values, target):\n    left, right = 0, len(values) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        print(f\"checking index {mid} ({values[mid]})\")\n        if values[mid] == target:\n            return mid\n        if values[mid] < target:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1\n\nvalues = [2, 5, 8, 11, 14, 17, 20, 23]\nprint(\"found at\", binary_search(values, 17))",
                output: "checking index 3 (11)\nchecking index 5 (17)\nfound at 5"
            },
            {
                title: "Missing values return -1",
                explain: "When left passes right, the value is not in the list.",
                code: "def binary_search(values, target):\n    left, right = 0, len(values) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if values[mid] == target:\n            return mid\n        if values[mid] < target:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1\n\nprint(binary_search([1, 3, 5, 7], 4))\nprint(binary_search([], 4))",
                output: "-1\n-1"
            },
            {
                title: "Using bisect",
                explain: "bisect_left returns the index where the value is, or where it would go.",
                code: "from bisect import bisect_left\nvalues = [10, 20, 30, 40]\nprint(bisect_left(values, 30))\nprint(bisect_left(values, 25))",
                output: "2\n2"
            }
        ],
        mistakes: [
            {
                title: "Searching unsorted data",
                wrong: "values = [9, 2, 7, 4]\nbinary_search(values, 2)",
                why: "With unsorted data the halving rule is wrong, and values that exist can be reported as missing.",
                right: "values = sorted([9, 2, 7, 4])\nbinary_search(values, 2)"
            },
            {
                title: "Not moving past mid",
                wrong: "left = mid",
                why: "If mid is not the target and left becomes mid again, the range may never shrink, causing an infinite loop.",
                right: "left = mid + 1"
            }
        ],
        practice: [
            {
                question: "About how many comparisons does binary search need for 1,000 sorted items in the worst case?",
                options: ["10", "1000", "500", "100"],
                correct: 0,
                explanation: "2 to the power 10 is 1024, so about 10 halvings."
            },
            {
                question: "What must be true before using binary search?",
                options: ["The data is sorted", "The data has no duplicates", "The data has an even length", "The data contains only integers"],
                correct: 0,
                explanation: "Halving relies on order."
            },
            {
                question: "In [2, 4, 6, 8, 10], which index is checked first?",
                options: ["2", "0", "4", "1"],
                correct: 0,
                explanation: "mid = (0 + 4) // 2 = 2."
            }
        ],
        tryIt: {
            prompt: "Read a sorted line of numbers and a target. Use binary search to print the index of the target and the number of comparisons, or Not found.",
            input: "3 8 15 21 34 42 57\n42",
            expected: "Index: 5\nComparisons: 2",
            starter: "values = [int(v) for v in input().split()]\ntarget = int(input())\nleft, right = 0, len(values) - 1\ncomparisons = 0\n",
            solution: "values = [int(v) for v in input().split()]\ntarget = int(input())\nleft, right = 0, len(values) - 1\ncomparisons = 0\nindex = -1\nwhile left <= right:\n    mid = (left + right) // 2\n    comparisons += 1\n    if values[mid] == target:\n        index = mid\n        break\n    if values[mid] < target:\n        left = mid + 1\n    else:\n        right = mid - 1\nif index == -1:\n    print(\"Not found\")\nelse:\n    print(f\"Index: {index}\")\n    print(f\"Comparisons: {comparisons}\")",
            note: "The first check is index 3 (21); 42 is larger, so the search moves right and finds it at index 5."
        }
    }
});
