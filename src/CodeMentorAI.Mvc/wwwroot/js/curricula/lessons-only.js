/* Lessons-and-quiz learning paths (no in-browser code runner): Java, C#, C++, TypeScript, C, PHP and Ruby.
   Same curriculum schema as python.js / javascript.js, with runner "none" and no coding tasks yet. */
(() => {
    "use strict";
    const lesson = (id, title, goal, paragraphs, code, output, question, options, correct, explanation) => ({
        id, title, conceptTitle: goal, intro: paragraphs[0], paragraphs, code, output, question, options, correct, explanation,
        minutes: 15, objectives: [goal]
    });
    const quiz = (question, code, options, correct, explanation) => ({ question, code, options, correct, explanation });
    // finish(id, name, docs, level1, level2, ...): a path can have one or more levels (Java and C# have three).
    function csharpTasks() {
        const tasks = {
            "student-profile": {title:"Create a C# learner profile",description:"Read a name and age, then print a labelled learner profile.",requirements:["Read a name and an integer age on separate lines.","Print Name, Age and Track on separate lines exactly as shown.","Use C# as the track; do not print input prompts."],input:"Maya\n20",output:"Name: Maya\nAge: 20\nTrack: C#\n",starter:'using System;\nstring name = Console.ReadLine() ?? "";\nint age = int.Parse(Console.ReadLine() ?? "0");\n// Print the three labelled lines.\n',solution:'using System;\nstring name = Console.ReadLine() ?? "";\nint age = int.Parse(Console.ReadLine() ?? "0");\nConsole.WriteLine("Name: " + name);\nConsole.WriteLine("Age: " + age);\nConsole.WriteLine("Track: C#");',explanation:"ReadLine returns text. Parse converts the age to an integer. WriteLine prints each labelled value on its own line.",topics:["variables","input-output"],hints:["Read the name before reading the age.","Use Console.WriteLine with the exact labels and spaces."],tests:[{input:"Maya\n20",output:"Name: Maya\nAge: 20\nTrack: C#\n"},{input:"Omar\n0",output:"Name: Omar\nAge: 0\nTrack: C#\n"}]},
            "number-summary": {title:"Summarize numbers in C#",description:"Use a loop to sum numbers and count positive values.",requirements:["Read n, then n integer values, one per line.","Print Sum: X and Positive: Y on separate lines.","Handle n = 0 without reading another value."],input:"3\n2\n-1\n4",output:"Sum: 5\nPositive: 2\n",starter:'using System;\nint n = int.Parse(Console.ReadLine() ?? "0");\nint total = 0, positive = 0;\n// Read the values and print the summary.\n',solution:'using System;\nint n = int.Parse(Console.ReadLine() ?? "0");\nint total = 0, positive = 0;\nfor (int i = 0; i < n; i++)\n{\n    int value = int.Parse(Console.ReadLine() ?? "0");\n    total += value;\n    if (value > 0) positive++;\n}\nConsole.WriteLine("Sum: " + total);\nConsole.WriteLine("Positive: " + positive);',explanation:"The for loop reads exactly n values. An accumulator stores the sum and an if statement counts strictly positive values.",topics:["for-loops","boolean-logic"],hints:["Declare both counters before the loop.","Zero is not positive; use value > 0."],tests:[{input:"3\n2\n-1\n4",output:"Sum: 5\nPositive: 2\n"},{input:"0",output:"Sum: 0\nPositive: 0\n"},{input:"2\n-3\n0",output:"Sum: -3\nPositive: 0\n"}]},
            "task-manager": {title:"Build a C# Study Task Manager",description:"A console project that stores study tasks and reports completion.",requirements:["Read n, then n title,status lines, where status is done or todo.","Store the records in a List and use a method to count done records.","Print Completed: X/N and handle an empty list."],input:"2\nRead,done\nCode,todo",output:"Completed: 1/2\n",starter:'using System;\nusing System.Collections.Generic;\nint n = int.Parse(Console.ReadLine() ?? "0");\nvar tasks = new List<(string Title, bool Done)>();\n// Read records, count completed tasks and print the summary.\n',solution:'using System;\nusing System.Collections.Generic;\nint n = int.Parse(Console.ReadLine() ?? "0");\nvar tasks = new List<(string Title, bool Done)>();\nfor (int i = 0; i < n; i++)\n{\n    string[] parts = (Console.ReadLine() ?? "").Split(\',\', 2);\n    tasks.Add((parts[0], parts[1] == "done"));\n}\nstatic int CountDone(List<(string Title, bool Done)> items)\n{\n    int count = 0;\n    foreach (var item in items) if (item.Done) count++;\n    return count;\n}\nConsole.WriteLine($"Completed: {CountDone(tasks)}/{tasks.Count}");',explanation:"A list stores the task records. CountDone visits each record and returns the number whose Done value is true. The empty list naturally produces zero.",topics:["methods","lists"],hints:["Split each input record at the first comma.","Count only records whose status is done.","An empty list must produce Completed: 0/0."],tests:[{input:"2\nRead,done\nCode,todo",output:"Completed: 1/2\n"},{input:"0",output:"Completed: 0/0\n"},{input:"2\nLearn,done\nBuild,done",output:"Completed: 2/2\n"}]}
        };
        for (const [id, task] of Object.entries(tasks)) task.id = id;
        return tasks;
    }
    const finish = (id, name, docs, ...levels) => {
        for (const level of levels) {
            level.objectives = level.lessons.map(item => item.conceptTitle);
            level.progression = "Complete all four lessons, then score at least 70% on the level quiz.";
        }
        const sources = Object.fromEntries(levels.flatMap(level => level.lessons).map(item => [item.id, [{ title: `${name} documentation`, url: docs, type: "Documentation", language: "English" }]]));
        const tasks = id === "csharp" ? csharpTasks() : {};
        if (id === "csharp") levels.forEach((level, index) => { level.tasks = [["student-profile"], ["number-summary"], ["task-manager"]][index]; });
        window.curriculumRegistry.register({ id, name, runner: id === "csharp" ? "csharp" : "none", extension: id === "csharp" ? "cs" : undefined, status: "ready", lessonsOnly: id !== "csharp", levels, tasks, guides: tasks, sources, projectTask: id === "csharp" ? "task-manager" : null });
    };

    // ---------------- Java ----------------
    finish("java", "Java", "https://dev.java/learn/", {
        id: 1, title: "Java Foundations", stage: "Foundations", goal: "Write a first Java program with variables, input, arithmetic and decisions.", tasks: [], lessons: [
            lesson("variables", "Variables and types", "Declare typed variables and print them.",
                ["Every Java program starts from a class with a main method: public static void main(String[] args). Statements end with a semicolon.",
                 "Java is statically typed: each variable has a type that is fixed when it is declared, such as int for whole numbers, double for decimals, boolean for true/false and String for text.",
                 "System.out.println prints a value and moves to a new line. final makes a variable a constant that cannot be reassigned."],
                'public class Main {\n    public static void main(String[] args) {\n        String name = "Maya";\n        int age = 19;\n        age = age + 1;\n        System.out.println(name);\n        System.out.println(age);\n    }\n}', "Maya\n20",
                "Which type should store the value 3.75?", ["int", "double", "boolean"], 1, "double stores numbers with a fractional part; int only stores whole numbers."),
            lesson("input-output", "Input and output", "Read input with Scanner and format output.",
                ["Scanner reads text typed by the user. Import it with import java.util.Scanner; and create it with new Scanner(System.in).",
                 "nextLine() reads a whole line as a String, nextInt() reads an int and nextDouble() reads a double.",
                 "Join text and values with +, or use System.out.printf with placeholders such as %d, %.2f and %s for formatted output."],
                'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        String name = in.nextLine();\n        System.out.println("Hello, " + name + "!");\n    }\n}', "Hello, Maya!",
                "Which Scanner method reads a whole line of text?", ["nextInt()", "nextLine()", "next()"], 1, "nextLine() returns everything up to the end of the line as a String."),
            lesson("numbers", "Operators and arithmetic", "Calculate with integer and decimal division correctly.",
                ["Java supports +, -, *, / and % (remainder). The type of the operands decides the type of the result.",
                 "Dividing two int values performs integer division: 7 / 2 is 3, and the fractional part is dropped. Use a double operand, as in 7 / 2.0, to get 3.5.",
                 "Compound operators such as += and ++ update a variable in place: count += 2 adds two, count++ adds one."],
                'int a = 7, b = 2;\nSystem.out.println(a / b);\nSystem.out.println(a % b);\nSystem.out.println(a / 2.0);', "3\n1\n3.5",
                "What does 7 / 2 print when both values are int?", ["3.5", "3", "4"], 1, "Integer division drops the fractional part, so the result is 3."),
            lesson("conditions", "Conditions and decisions", "Choose a branch with if, else if and else.",
                ["An if statement runs its block only when the condition in parentheses is true. Blocks are grouped with curly braces { }.",
                 "Add else if for more cases and else for everything else. Comparison operators are ==, !=, <, <=, > and >=; combine conditions with && (and), || (or) and ! (not).",
                 "Compare String contents with equals(), not ==: name.equals(\"Maya\")."],
                'int score = 72;\nif (score >= 90) {\n    System.out.println("Excellent");\n} else if (score >= 70) {\n    System.out.println("Passed");\n} else {\n    System.out.println("Try again");\n}', "Passed",
                "How should you compare the contents of two Strings in Java?", ["a == b", "a.equals(b)", "a = b"], 1, "equals() compares the characters; == compares object references.")
        ],
        quiz: [
            quiz("What is printed?", 'int count = 2;\ncount += 3;\nSystem.out.println(count);', ["2", "5", "23"], 1, "count += 3 adds three to 2, giving 5."),
            quiz("What is printed?", 'System.out.println(9 / 4);', ["2.25", "2", "3"], 1, "Both operands are int, so integer division gives 2."),
            quiz("What is printed?", 'int x = 10;\nif (x > 10) {\n    System.out.println("A");\n} else {\n    System.out.println("B");\n}', ["A", "B", "A and B"], 1, "> excludes equality, so 10 > 10 is false and the else branch runs."),
            quiz("Which line declares a constant?", "", ['final int MAX = 5;', 'int MAX == 5;', 'const MAX = 5'], 0, "In Java the final keyword prevents a variable from being reassigned.")
        ]
    }, {
        id: 2, title: "Decisions and Loops", stage: "Control flow", goal: "Combine conditions, choose between many cases and repeat work with loops.", tasks: [], lessons: [
            lesson("boolean-logic", "Boolean logic", "Combine conditions with &&, || and !.",
                ["&& (and) is true only when both conditions are true, || (or) is true when at least one is true, and ! (not) reverses a boolean.",
                 "&& and || short-circuit: Java stops as soon as the answer is known, so in (count > 0 && total / count > 5) the division never runs when count is 0.",
                 "The ternary operator picks one of two values in a single expression: String label = score >= 50 ? \"Pass\" : \"Fail\";"],
                'int age = 16;\nboolean hasTicket = true;\nSystem.out.println(age >= 12 && hasTicket);\nSystem.out.println(age < 12 || !hasTicket);\nString label = age >= 18 ? "Adult" : "Minor";\nSystem.out.println(label);', "true\nfalse\nMinor",
                "When is a && b true?", ["When at least one is true", "Only when both are true", "When both are false"], 1, "&& requires both sides to be true."),
            lesson("switch", "Switch statements", "Choose between many fixed values with switch.",
                ["switch compares one value against several case labels. It suits fixed choices such as menu options, days or grade letters.",
                 "The arrow form (Java 14 and later) runs only the matching case: case 1 -> System.out.println(\"Start\");. Several labels can share one case: case 6, 7 -> ....",
                 "default handles every value that no case matches. A switch expression can also produce a value: String name = switch (day) { case 1 -> \"Sun\"; default -> \"Other\"; };"],
                'int option = 2;\nswitch (option) {\n    case 1 -> System.out.println("Start");\n    case 2 -> System.out.println("Settings");\n    case 3 -> System.out.println("Exit");\n    default -> System.out.println("Unknown option");\n}', "Settings",
                "Which part of a switch runs when no case matches?", ["The first case", "default", "Nothing ever runs"], 1, "default handles values that no case label matches."),
            lesson("for-loops", "For loops", "Repeat work a known number of times with for.",
                ["A for loop has three parts: for (int i = 0; i < 5; i++). The start runs once, the condition is checked before every round and the update runs after every round.",
                 "Use < n to run n times from 0 and <= n to include n when starting from 1. Getting this boundary wrong is the most common loop bug.",
                 "Declare accumulators such as int total = 0; before the loop and update them inside it."],
                'int total = 0;\nfor (int i = 1; i <= 4; i++) {\n    total += i;\n}\nSystem.out.println(total);', "10",
                "How many times does for (int i = 0; i < 3; i++) run its body?", ["2", "3", "4"], 1, "i takes the values 0, 1 and 2."),
            lesson("while-loops", "While loops", "Repeat until a condition changes with while and do-while.",
                ["while repeats its body as long as the condition is true. It can run zero times when the condition is false from the start.",
                 "Something inside the loop must move the condition towards false; otherwise the loop never ends. break exits a loop early and continue skips to the next round.",
                 "do { ... } while (condition); checks the condition after the body, so the body always runs at least once."],
                'int count = 3;\nwhile (count > 0) {\n    System.out.println(count);\n    count--;\n}\nSystem.out.println("Go");', "3\n2\n1\nGo",
                "How many times does a do-while body run when the condition is false from the start?", ["Zero times", "Once", "Forever"], 1, "The condition is checked only after the first run.")
        ],
        quiz: [
            quiz("What is printed?", 'int x = 5;\nSystem.out.println(x > 3 && x < 5);', ["true", "false", "5"], 1, "x < 5 is false because x equals 5, so && gives false."),
            quiz("What is printed?", 'int sum = 0;\nfor (int i = 0; i < 4; i++) {\n    sum += i;\n}\nSystem.out.println(sum);', ["6", "10", "4"], 0, "i takes 0, 1, 2 and 3, and their sum is 6."),
            quiz("What is printed?", 'int n = 1;\nwhile (n < 10) {\n    n *= 2;\n}\nSystem.out.println(n);', ["8", "16", "10"], 1, "n goes 1, 2, 4, 8, 16; 16 is not below 10, so the loop stops."),
            quiz("What is printed?", 'int day = 7;\nString type = switch (day) {\n    case 6, 7 -> "Weekend";\n    default -> "Weekday";\n};\nSystem.out.println(type);', ["Weekday", "Weekend", "7"], 1, "7 matches the case 6, 7 label.")
        ]
    }, {
        id: 3, title: "Functions and Collections", stage: "Structure", goal: "Organise code in methods and store many values in arrays, lists and maps.", tasks: [], lessons: [
            lesson("methods", "Methods", "Write methods with parameters and return values.",
                ["A method groups reusable steps under a name. static int square(int n) { return n * n; } declares the return type (int), the name and the parameters.",
                 "return sends a value back to the caller and ends the method. A method declared void returns nothing and is used only for its effect, such as printing.",
                 "Methods with the same name but different parameter lists can exist side by side (overloading), for example add(int, int) and add(double, double)."],
                'public class Main {\n    static int square(int n) {\n        return n * n;\n    }\n\n    public static void main(String[] args) {\n        int result = square(4) + square(2);\n        System.out.println(result);\n    }\n}', "20",
                "What does a method declared with void return?", ["An int", "Nothing", "A String"], 1, "void means the method does not return a value."),
            lesson("arrays", "Arrays", "Store a fixed number of values in an array.",
                ["An array holds a fixed number of values of one type: int[] scores = {70, 85, 90};. Its size cannot change after it is created.",
                 "Indexes start at 0, so the last item is scores[scores.length - 1]. Reading an index outside the array throws ArrayIndexOutOfBoundsException.",
                 "The enhanced for loop visits every value: for (int score : scores). Arrays.toString(scores) prints the whole array, and Arrays.sort(scores) sorts it."],
                'int[] scores = {70, 85, 90};\nint total = 0;\nfor (int score : scores) {\n    total += score;\n}\nSystem.out.println(scores.length);\nSystem.out.println(total);', "3\n245",
                "What is the index of the first element of an array?", ["1", "0", "-1"], 1, "Java arrays start counting at index 0."),
            lesson("lists", "ArrayList", "Use ArrayList for a collection that grows and shrinks.",
                ["ArrayList<String> names = new ArrayList<>(); creates a list that can grow. Import it with import java.util.ArrayList;.",
                 "add appends an item, get(i) reads one, set(i, value) replaces one, remove deletes one and size() returns the number of items.",
                 "Lists hold objects, so whole numbers are stored as Integer: ArrayList<Integer>. Java converts between int and Integer automatically."],
                'ArrayList<String> tasks = new ArrayList<>();\ntasks.add("Read");\ntasks.add("Code");\ntasks.add("Test");\ntasks.remove("Code");\nSystem.out.println(tasks.size());\nSystem.out.println(tasks.get(1));', "2\nTest",
                "Which method returns the number of items in an ArrayList?", ["length", "size()", "count()"], 1, "ArrayList uses size(); arrays use the length field."),
            lesson("maps", "HashMap", "Store key-value pairs in a HashMap.",
                ["A HashMap stores values by key: HashMap<String, Integer> stock = new HashMap<>();. Import it with import java.util.HashMap;.",
                 "put(key, value) adds or replaces a value, get(key) reads it and returns null when the key is missing, and containsKey(key) checks whether it exists.",
                 "getOrDefault(key, 0) is handy for counting: counts.put(word, counts.getOrDefault(word, 0) + 1);. A HashMap does not keep any particular order."],
                'HashMap<String, Integer> stock = new HashMap<>();\nstock.put("pens", 12);\nstock.put("books", 3);\nstock.put("pens", 10);\nSystem.out.println(stock.get("pens"));\nSystem.out.println(stock.getOrDefault("bags", 0));', "10\n0",
                "What does put do when the key already exists?", ["It throws an exception", "It replaces the old value", "It adds a second entry"], 1, "A key appears only once; put replaces its value.")
        ],
        quiz: [
            quiz("What is printed?", 'int[] a = {4, 8, 15};\nSystem.out.println(a[a.length - 1]);', ["8", "15", "3"], 1, "length is 3, so index 2 holds the last value, 15."),
            quiz("What is printed?", 'static int twice(int n) {\n    return n * 2;\n}\n// in main:\nSystem.out.println(twice(twice(3)));', ["6", "12", "9"], 1, "twice(3) is 6, and twice(6) is 12."),
            quiz("What is printed?", 'ArrayList<Integer> list = new ArrayList<>();\nlist.add(5);\nlist.add(7);\nlist.add(0, 1);\nSystem.out.println(list);', ["[5, 7, 1]", "[1, 5, 7]", "[1, 7]"], 1, "add(0, 1) inserts 1 at the front."),
            quiz("What does map.get(\"missing\") return for a HashMap<String, Integer> without that key?", "", ["0", "null", "An empty String"], 1, "get returns null when the key is missing; use getOrDefault for a default.")
        ]
    });

    // ---------------- C# ----------------
    finish("csharp", "C#", "https://learn.microsoft.com/dotnet/csharp/", {
        id: 1, title: "C# Foundations", stage: "Foundations", goal: "Write a first C# program with variables, input, arithmetic and decisions.", tasks: [], lessons: [
            lesson("variables", "Variables and types", "Declare typed variables and print them.",
                ["Modern C# programs can start with top-level statements: the statements in Program.cs run from top to bottom. Each statement ends with a semicolon.",
                 "C# is statically typed. Common types are int, double, bool and string. var lets the compiler infer the type from the value, but the type is still fixed.",
                 "Console.WriteLine prints a value followed by a new line. const declares a value that never changes."],
                'string name = "Maya";\nint age = 19;\nage = age + 1;\nConsole.WriteLine(name);\nConsole.WriteLine(age);', "Maya\n20",
                "What does var count = 5; give count?", ["No type", "The type int, inferred by the compiler", "The type string"], 1, "var asks the compiler to infer the type; 5 is an int, so count is an int."),
            lesson("input-output", "Input and output", "Read input with Console.ReadLine and use string interpolation.",
                ["Console.ReadLine() reads one line typed by the user and returns it as a string.",
                 "Convert text to a number with int.Parse(text) or double.Parse(text). int.TryParse is safer because it does not throw on invalid input.",
                 "String interpolation puts values inside text: $\"Hello, {name}!\". Format numbers with {price:F2} for two decimals."],
                'string name = Console.ReadLine();\nConsole.WriteLine($"Hello, {name}!");', "Hello, Maya!",
                "What does Console.ReadLine() return?", ["An int", "A string", "Nothing"], 1, "ReadLine returns the typed line as a string; convert it before doing arithmetic."),
            lesson("numbers", "Operators and arithmetic", "Calculate with integer and decimal division correctly.",
                ["C# supports +, -, *, / and % (remainder). The operand types decide the result type.",
                 "Dividing two int values gives an int: 7 / 2 is 3. Use a double, as in 7 / 2.0, to get 3.5.",
                 "Compound operators such as += and ++ update a variable in place. Math.Round and Math.Max help with common calculations."],
                'int a = 7, b = 2;\nConsole.WriteLine(a / b);\nConsole.WriteLine(a % b);\nConsole.WriteLine(a / 2.0);', "3\n1\n3.5",
                "What is 7 % 2?", ["3", "1", "3.5"], 1, "% gives the remainder of the division: 7 = 2 × 3 + 1."),
            lesson("conditions", "Conditions and decisions", "Choose a branch with if, else if and else.",
                ["if runs its block when the condition is true. Blocks use curly braces { }.",
                 "Use else if for more cases and else for the rest. Combine conditions with && (and), || (or) and ! (not).",
                 "In C#, == compares string contents directly: name == \"Maya\" is true when the text matches."],
                'int score = 72;\nif (score >= 90)\n{\n    Console.WriteLine("Excellent");\n}\nelse if (score >= 70)\n{\n    Console.WriteLine("Passed");\n}\nelse\n{\n    Console.WriteLine("Try again");\n}', "Passed",
                "Which operator means \"and\" in a C# condition?", ["&&", "and", "||"], 0, "&& is true only when both conditions are true.")
        ],
        quiz: [
            quiz("What is printed?", 'int count = 2;\ncount += 3;\nConsole.WriteLine(count);', ["2", "5", "23"], 1, "count += 3 adds three to 2, giving 5."),
            quiz("What is printed?", 'Console.WriteLine(9 / 4);', ["2.25", "2", "3"], 1, "Both operands are int, so integer division gives 2."),
            quiz("What is printed?", 'string name = "Maya";\nConsole.WriteLine($"Hi {name}");', ["Hi {name}", "Hi Maya", "Hi name"], 1, "The $ prefix makes {name} insert the variable's value."),
            quiz("Which converts the text \"42\" into a number?", "", ['int.Parse("42")', '"42".ToString()', 'Console.ReadLine("42")'], 0, "int.Parse converts numeric text to an int.")
        ]
    }, {
        id: 2, title: "Decisions and Loops", stage: "Control flow", goal: "Combine conditions, choose between many cases and repeat work with loops.", tasks: [], lessons: [
            lesson("boolean-logic", "Boolean logic", "Combine conditions with &&, || and !.",
                ["&& (and) is true only when both conditions are true, || (or) is true when at least one is true, and ! (not) reverses a bool.",
                 "&& and || short-circuit: C# stops as soon as the answer is known, so in (count > 0 && total / count > 5) the division never runs when count is 0.",
                 "The conditional operator picks one of two values in a single expression: string label = score >= 50 ? \"Pass\" : \"Fail\";"],
                'int age = 16;\nbool hasTicket = true;\nConsole.WriteLine(age >= 12 && hasTicket);\nConsole.WriteLine(age < 12 || !hasTicket);\nstring label = age >= 18 ? "Adult" : "Minor";\nConsole.WriteLine(label);', "True\nFalse\nMinor",
                "When is a && b true?", ["When at least one is true", "Only when both are true", "When both are false"], 1, "&& requires both sides to be true."),
            lesson("switch", "Switch statements and expressions", "Choose between many fixed values with switch.",
                ["A switch statement compares one value against several case labels. In C# every case section must end with break (or return), so execution never falls through by accident.",
                 "A switch expression produces a value in one compact form: string name = day switch { 6 or 7 => \"Weekend\", _ => \"Weekday\" };. The underscore _ is the default case.",
                 "Patterns make switch expressions powerful: score switch { >= 90 => \"A\", >= 80 => \"B\", _ => \"C\" } chooses by range."],
                'int option = 2;\nswitch (option)\n{\n    case 1:\n        Console.WriteLine("Start");\n        break;\n    case 2:\n        Console.WriteLine("Settings");\n        break;\n    default:\n        Console.WriteLine("Unknown option");\n        break;\n}', "Settings",
                "What does _ mean in a C# switch expression?", ["An error", "The default case that matches anything", "An empty string"], 1, "_ is the discard pattern; it matches every remaining value."),
            lesson("for-loops", "For and foreach loops", "Repeat work a known number of times with for and foreach.",
                ["A for loop has three parts: for (int i = 0; i < 5; i++). The start runs once, the condition is checked before every round and the update runs after every round.",
                 "Use < n to run n times from 0 and <= n to include n when starting from 1. Getting this boundary wrong is the most common loop bug.",
                 "foreach visits every item of a collection without an index: foreach (var letter in \"code\"). Declare accumulators before the loop."],
                'int total = 0;\nfor (int i = 1; i <= 4; i++)\n{\n    total += i;\n}\nConsole.WriteLine(total);', "10",
                "How many times does for (int i = 0; i < 3; i++) run its body?", ["2", "3", "4"], 1, "i takes the values 0, 1 and 2."),
            lesson("while-loops", "While loops", "Repeat until a condition changes with while and do-while.",
                ["while repeats its body as long as the condition is true. It can run zero times when the condition is false from the start.",
                 "Something inside the loop must move the condition towards false; otherwise the loop never ends. break exits a loop early and continue skips to the next round.",
                 "do { ... } while (condition); checks the condition after the body, so the body always runs at least once."],
                'int count = 3;\nwhile (count > 0)\n{\n    Console.WriteLine(count);\n    count--;\n}\nConsole.WriteLine("Go");', "3\n2\n1\nGo",
                "How many times does a do-while body run when the condition is false from the start?", ["Zero times", "Once", "Forever"], 1, "The condition is checked only after the first run.")
        ],
        quiz: [
            quiz("What is printed?", 'int x = 5;\nConsole.WriteLine(x > 3 && x < 5);', ["True", "False", "5"], 1, "x < 5 is false because x equals 5, so && gives False."),
            quiz("What is printed?", 'int sum = 0;\nfor (int i = 0; i < 4; i++)\n{\n    sum += i;\n}\nConsole.WriteLine(sum);', ["6", "10", "4"], 0, "i takes 0, 1, 2 and 3, and their sum is 6."),
            quiz("What is printed?", 'int n = 1;\nwhile (n < 10)\n{\n    n *= 2;\n}\nConsole.WriteLine(n);', ["8", "16", "10"], 1, "n goes 1, 2, 4, 8, 16; 16 is not below 10, so the loop stops."),
            quiz("What is printed?", 'int day = 7;\nstring type = day switch\n{\n    6 or 7 => "Weekend",\n    _ => "Weekday"\n};\nConsole.WriteLine(type);', ["Weekday", "Weekend", "7"], 1, "7 matches the 6 or 7 pattern.")
        ]
    }, {
        id: 3, title: "Functions and Collections", stage: "Structure", goal: "Organise code in methods and store many values in arrays, lists and dictionaries.", tasks: [], lessons: [
            lesson("methods", "Methods", "Write methods with parameters and return values.",
                ["A method groups reusable steps under a name. int Square(int n) { return n * n; } declares the return type (int), the name and the parameters. In top-level programs such local functions can be written below the code that calls them.",
                 "return sends a value back to the caller and ends the method. A method declared void returns nothing and is used only for its effect, such as printing.",
                 "Short methods can use expression bodies: int Square(int n) => n * n;. Parameters can have default values: string Greet(string name = \"Guest\")."],
                'int result = Square(4) + Square(2);\nConsole.WriteLine(result);\n\nint Square(int n)\n{\n    return n * n;\n}', "20",
                "What does a method declared with void return?", ["An int", "Nothing", "A string"], 1, "void means the method does not return a value."),
            lesson("arrays", "Arrays", "Store a fixed number of values in an array.",
                ["An array holds a fixed number of values of one type: int[] scores = { 70, 85, 90 };. Its size cannot change after it is created.",
                 "Indexes start at 0, so the last item is scores[scores.Length - 1] (or scores[^1]). Reading an index outside the array throws IndexOutOfRangeException.",
                 "foreach visits every value, and Array.Sort(scores) sorts the array in place. string.Join(\", \", scores) turns it into readable text."],
                'int[] scores = { 70, 85, 90 };\nint total = 0;\nforeach (int score in scores)\n{\n    total += score;\n}\nConsole.WriteLine(scores.Length);\nConsole.WriteLine(total);', "3\n245",
                "What is the index of the first element of an array?", ["1", "0", "-1"], 1, "C# arrays start counting at index 0."),
            lesson("lists", "List<T>", "Use List<T> for a collection that grows and shrinks.",
                ["List<string> names = new List<string>(); creates a list that can grow. With the usual implicit usings in .NET 6 and later, no extra using is needed.",
                 "Add appends an item, the indexer names[i] reads or replaces one, Remove deletes one, Insert puts one at a position and Count returns the number of items.",
                 "Contains checks whether a value exists, and Sort sorts the list in place."],
                'List<string> tasks = new List<string>();\ntasks.Add("Read");\ntasks.Add("Code");\ntasks.Add("Test");\ntasks.Remove("Code");\nConsole.WriteLine(tasks.Count);\nConsole.WriteLine(tasks[1]);', "2\nTest",
                "Which property returns the number of items in a List<T>?", ["Length", "Count", "Size()"], 1, "List<T> uses Count; arrays use Length."),
            lesson("dictionaries", "Dictionary<TKey, TValue>", "Store key-value pairs in a Dictionary.",
                ["A Dictionary stores values by key: var stock = new Dictionary<string, int>();. Each key appears only once.",
                 "stock[key] = value adds or replaces a value. Reading stock[key] for a missing key throws KeyNotFoundException, so check with ContainsKey or use TryGetValue.",
                 "GetValueOrDefault(key) returns the default (0 for int) when the key is missing, which is handy for counting."],
                'var stock = new Dictionary<string, int>();\nstock["pens"] = 12;\nstock["books"] = 3;\nstock["pens"] = 10;\nConsole.WriteLine(stock["pens"]);\nConsole.WriteLine(stock.GetValueOrDefault("bags"));', "10\n0",
                "What happens when you read dict[\"missing\"] for a key that does not exist?", ["It returns null", "It throws KeyNotFoundException", "It returns 0"], 1, "The indexer throws; use TryGetValue or GetValueOrDefault for missing keys.")
        ],
        quiz: [
            quiz("What is printed?", 'int[] a = { 4, 8, 15 };\nConsole.WriteLine(a[a.Length - 1]);', ["8", "15", "3"], 1, "Length is 3, so index 2 holds the last value, 15."),
            quiz("What is printed?", 'Console.WriteLine(Twice(Twice(3)));\n\nint Twice(int n) => n * 2;', ["6", "12", "9"], 1, "Twice(3) is 6, and Twice(6) is 12."),
            quiz("What is printed?", 'var list = new List<int> { 5, 7 };\nlist.Insert(0, 1);\nConsole.WriteLine(string.Join(", ", list));', ["5, 7, 1", "1, 5, 7", "1, 7"], 1, "Insert(0, 1) puts 1 at the front."),
            quiz("Which call reads a Dictionary value safely when the key may be missing?", "", ["dict[key]", "dict.TryGetValue(key, out var value)", "dict.Get(key)"], 1, "TryGetValue returns false instead of throwing when the key is missing.")
        ]
    });

    // ---------------- C++ ----------------
    finish("cpp", "C++", "https://en.cppreference.com/w/cpp", {
        id: 1, title: "C++ Foundations", stage: "Foundations", goal: "Write a first C++ program with variables, input, arithmetic and decisions.", tasks: [], lessons: [
            lesson("variables", "Variables and types", "Declare typed variables and print them.",
                ["A C++ program starts in int main(). Include <iostream> to use input and output, and end each statement with a semicolon.",
                 "C++ is statically typed: int stores whole numbers, double stores decimals, bool stores true/false and std::string (from <string>) stores text.",
                 "std::cout << value prints a value; std::endl or \"\\n\" ends the line. const makes a value read-only."],
                '#include <iostream>\n#include <string>\n\nint main() {\n    std::string name = "Maya";\n    int age = 19;\n    age = age + 1;\n    std::cout << name << "\\n";\n    std::cout << age << "\\n";\n    return 0;\n}', "Maya\n20",
                "Which header do you include to use std::cout?", ["<string>", "<iostream>", "<cmath>"], 1, "std::cout and std::cin are declared in <iostream>."),
            lesson("input-output", "Input and output", "Read input with std::cin and print with std::cout.",
                ["std::cin >> variable reads the next value, separated by spaces, into a variable of the right type.",
                 "std::getline(std::cin, line) reads a whole line, including spaces, into a std::string.",
                 "Chain several values in one statement: std::cout << \"Hello, \" << name << \"!\\n\";"],
                '#include <iostream>\n#include <string>\n\nint main() {\n    std::string name;\n    std::getline(std::cin, name);\n    std::cout << "Hello, " << name << "!\\n";\n}', "Hello, Maya!",
                "Which reads a full line that may contain spaces?", ["std::cin >> line", "std::getline(std::cin, line)", "std::cout << line"], 1, "std::getline reads up to the end of the line; >> stops at the first space."),
            lesson("numbers", "Operators and arithmetic", "Calculate with integer and decimal division correctly.",
                ["C++ supports +, -, *, / and % (remainder, for integers). The operand types decide the result type.",
                 "Dividing two int values performs integer division: 7 / 2 is 3. Use a double, as in 7 / 2.0, to get 3.5.",
                 "Compound operators such as += and ++ update a variable in place."],
                'int a = 7, b = 2;\nstd::cout << a / b << "\\n";\nstd::cout << a % b << "\\n";\nstd::cout << a / 2.0 << "\\n";', "3\n1\n3.5",
                "What does 7 / 2.0 produce?", ["3", "3.5", "4"], 1, "One double operand makes the division produce a double, 3.5."),
            lesson("conditions", "Conditions and decisions", "Choose a branch with if, else if and else.",
                ["if runs its block when the condition is true. Blocks use curly braces { }.",
                 "Use else if for more cases and else for the rest. Combine conditions with && (and), || (or) and ! (not).",
                 "Be careful: = assigns while == compares. if (x = 5) assigns 5 and is always true, which is a common bug."],
                'int score = 72;\nif (score >= 90) {\n    std::cout << "Excellent\\n";\n} else if (score >= 70) {\n    std::cout << "Passed\\n";\n} else {\n    std::cout << "Try again\\n";\n}', "Passed",
                "Which operator compares two values for equality?", ["=", "==", "!="], 1, "== compares; a single = assigns a value.")
        ],
        quiz: [
            quiz("What is printed?", 'int count = 2;\ncount += 3;\nstd::cout << count;', ["2", "5", "23"], 1, "count += 3 adds three to 2, giving 5."),
            quiz("What is printed?", 'std::cout << 9 / 4;', ["2.25", "2", "3"], 1, "Both operands are int, so integer division gives 2."),
            quiz("What is printed?", 'int x = 10;\nif (x > 10) {\n    std::cout << "A";\n} else {\n    std::cout << "B";\n}', ["A", "B", "AB"], 1, "> excludes equality, so the else branch runs."),
            quiz("Input is: Maya Ali. What does std::cin >> name store?", "", ["Maya Ali", "Maya", "Nothing"], 1, ">> stops reading at the first space, so name holds Maya.")
        ]
    });

    // ---------------- TypeScript ----------------
    finish("typescript", "TypeScript", "https://www.typescriptlang.org/docs/handbook/intro.html", {
        id: 1, title: "TypeScript Foundations", stage: "Foundations", goal: "Write typed TypeScript with variables, functions, arithmetic and decisions.", tasks: [], lessons: [
            lesson("variables", "Variables and type annotations", "Declare variables with explicit or inferred types.",
                ["TypeScript is JavaScript with static types. The compiler checks types before the code runs, then outputs plain JavaScript.",
                 "Add a type after a colon: let age: number = 19. Basic types are number, string and boolean. When you assign a value directly, TypeScript usually infers the type for you.",
                 "Use const for a binding that never changes and let for one that does. Assigning a value of the wrong type, such as age = \"twenty\", is a compile error."],
                'const name: string = "Maya";\nlet age: number = 19;\nage += 1;\nconsole.log(name);\nconsole.log(age);', "Maya\n20",
                "What happens with let age: number = 19; age = \"twenty\";?", ["It runs and prints twenty", "The compiler reports a type error", "age becomes 0"], 1, "A string cannot be assigned to a variable declared as number."),
            lesson("functions", "Typed functions", "Annotate parameters and return types.",
                ["Give each parameter a type and, optionally, the return type: function add(a: number, b: number): number { return a + b; }.",
                 "Calling a function with the wrong argument types or the wrong number of arguments is a compile error, which catches many bugs early.",
                 "Mark a parameter optional with ?, as in greet(name?: string). A function that returns nothing has the return type void."],
                'function add(a: number, b: number): number {\n  return a + b;\n}\nconsole.log(add(3, 4));', "7",
                "What does the : number after the parentheses describe?", ["The first parameter", "The return type", "The function name"], 1, "The annotation after the parameter list is the type the function returns."),
            lesson("numbers", "Operators and template strings", "Calculate and format results.",
                ["TypeScript uses JavaScript's operators: +, -, *, / and %. There is one number type, so 7 / 2 is 3.5.",
                 "Use Math.floor(7 / 2) for whole-number division. toFixed(2) formats a number with two decimals as a string.",
                 "Template strings use backticks and ${}: `Total: ${price * qty}`. The + operator joins text when either side is a string."],
                'const price: number = 2.5;\nconst qty: number = 3;\nconsole.log(7 / 2);\nconsole.log(`Total: ${(price * qty).toFixed(2)}`);', "3.5\nTotal: 7.50",
                "What does 7 / 2 produce in TypeScript?", ["3", "3.5", "4"], 1, "TypeScript has a single number type, so division keeps the fractional part."),
            lesson("conditions", "Conditions and union types", "Choose a branch and narrow a union type.",
                ["if, else if and else choose a branch. Prefer === and !== because they compare without type conversion.",
                 "A union type allows several types: let id: number | string. Inside if (typeof id === \"string\") TypeScript knows id is a string; this is called narrowing.",
                 "Combine conditions with && (and), || (or) and ! (not)."],
                'const score: number = 72;\nif (score >= 90) {\n  console.log("Excellent");\n} else if (score >= 70) {\n  console.log("Passed");\n} else {\n  console.log("Try again");\n}', "Passed",
                "Which type lets a variable hold either a number or a string?", ["number & string", "number | string", "any[]"], 1, "The | operator creates a union type.")
        ],
        quiz: [
            quiz("Which declaration has an explicit type annotation?", "", ['let count = 5;', 'let count: number = 5;', 'let count == 5;'], 1, "The : number part is an explicit type annotation."),
            quiz("What is printed?", 'const total: number = 2;\nconsole.log(`Items: ${total + 3}`);', ["Items: 23", "Items: 5", "Items: ${total + 3}"], 1, "The expression inside ${} is evaluated to 5."),
            quiz("When are TypeScript type errors reported?", "", ["Only when the program crashes", "When the code is compiled or checked", "Never"], 1, "The compiler checks types before the JavaScript runs."),
            quiz("What is printed?", 'function half(n: number): number {\n  return n / 2;\n}\nconsole.log(half(5));', ["2", "2.5", "3"], 1, "number division keeps the fraction, so 5 / 2 is 2.5.")
        ]
    });

    // ---------------- C ----------------
    finish("c", "C", "https://en.cppreference.com/w/c", {
        id: 1, title: "C Foundations", stage: "Foundations", goal: "Write a first C program with variables, input, arithmetic and decisions.", tasks: [], lessons: [
            lesson("variables", "Variables and types", "Declare typed variables and print them with printf.",
                ["A C program starts in int main(void). Include <stdio.h> for input and output, and end each statement with a semicolon.",
                 "Common types are int for whole numbers, double for decimals and char for a single character. Text is stored as an array of char, such as char name[] = \"Maya\".",
                 "printf prints formatted text using placeholders: %d for int, %f for double, %c for char and %s for text. \\n ends the line."],
                '#include <stdio.h>\n\nint main(void) {\n    char name[] = "Maya";\n    int age = 19;\n    age = age + 1;\n    printf("%s\\n", name);\n    printf("%d\\n", age);\n    return 0;\n}', "Maya\n20",
                "Which placeholder prints an int with printf?", ["%s", "%d", "%c"], 1, "%d formats a signed integer."),
            lesson("input-output", "Input with scanf", "Read values with scanf and the address operator.",
                ["scanf reads formatted input: scanf(\"%d\", &age) reads an int into age.",
                 "The & operator passes the variable's address so scanf can store the value there. For a char array, the array name is already an address: scanf(\"%19s\", name).",
                 "%s in scanf stops at the first space. Use a width such as %19s so the input cannot overflow a 20-character array."],
                '#include <stdio.h>\n\nint main(void) {\n    int age;\n    scanf("%d", &age);\n    printf("Next year: %d\\n", age + 1);\n    return 0;\n}', "Next year: 20",
                "Why is &age used in scanf(\"%d\", &age)?", ["To print age", "To give scanf the address where it should store the value", "To convert age to text"], 1, "scanf needs the variable's address to write the input into it."),
            lesson("numbers", "Operators and arithmetic", "Calculate with integer and decimal division correctly.",
                ["C supports +, -, *, / and % (remainder, for integers). The operand types decide the result type.",
                 "Dividing two int values performs integer division: 7 / 2 is 3. Use a double, as in 7 / 2.0, to get 3.5, and print it with %.1f or %.2f.",
                 "Compound operators such as += and ++ update a variable in place."],
                'int a = 7, b = 2;\nprintf("%d\\n", a / b);\nprintf("%d\\n", a % b);\nprintf("%.1f\\n", a / 2.0);', "3\n1\n3.5",
                "What does printf(\"%d\", 7 / 2) print?", ["3.5", "3", "4"], 1, "Both operands are int, so integer division gives 3."),
            lesson("conditions", "Conditions and decisions", "Choose a branch with if, else if and else.",
                ["if runs its block when the condition is true. In C, any nonzero value counts as true and 0 counts as false.",
                 "Use else if for more cases and else for the rest. Combine conditions with && (and), || (or) and ! (not).",
                 "= assigns while == compares. if (x = 5) assigns 5 and is always true, a common bug."],
                'int score = 72;\nif (score >= 90) {\n    printf("Excellent\\n");\n} else if (score >= 70) {\n    printf("Passed\\n");\n} else {\n    printf("Try again\\n");\n}', "Passed",
                "In a C condition, what does the value 0 mean?", ["true", "false", "an error"], 1, "0 is false; any nonzero value is true.")
        ],
        quiz: [
            quiz("What is printed?", 'int count = 2;\ncount += 3;\nprintf("%d", count);', ["2", "5", "23"], 1, "count += 3 adds three to 2, giving 5."),
            quiz("What is printed?", 'printf("%d", 9 / 4);', ["2.25", "2", "3"], 1, "Both operands are int, so integer division gives 2."),
            quiz("Which header provides printf and scanf?", "", ["<stdlib.h>", "<stdio.h>", "<string.h>"], 1, "Standard input and output functions are declared in <stdio.h>."),
            quiz("Which call reads an int correctly?", "", ['scanf("%d", n);', 'scanf("%d", &n);', 'scanf(n);'], 1, "scanf needs the address of n, written &n.")
        ]
    });

    // ---------------- PHP ----------------
    finish("php", "PHP", "https://www.php.net/manual/en/langref.php", {
        id: 1, title: "PHP Foundations", stage: "Foundations", goal: "Write first PHP scripts with variables, output, arithmetic and decisions.", tasks: [], lessons: [
            lesson("variables", "Variables and types", "Store values in $variables and print them.",
                ["PHP code is written between <?php and ?>. Each statement ends with a semicolon.",
                 "Variable names start with $, as in $name = \"Maya\";. PHP is dynamically typed: the value decides the type (int, float, string, bool).",
                 "echo prints text. Use \"\\n\" for a new line in the command line, or <br> in a web page."],
                '<?php\n$name = "Maya";\n$age = 19;\n$age = $age + 1;\necho $name . "\\n";\necho $age . "\\n";', "Maya\n20",
                "How does every PHP variable name start?", ["With @", "With $", "With #"], 1, "PHP variables always start with the $ sign."),
            lesson("input-output", "Strings and output", "Join and interpolate strings.",
                ["The dot operator joins strings: \"Hello, \" . $name.",
                 "Inside double quotes, variables are replaced by their values: \"Hello, $name!\". Single quotes print the text exactly as written.",
                 "In a web page, form values arrive in $_GET or $_POST. Always escape them with htmlspecialchars before printing them in HTML."],
                '<?php\n$name = "Maya";\necho "Hello, $name!\\n";\necho \'Hello, $name!\';', "Hello, Maya!\nHello, $name!",
                "Which operator joins two strings in PHP?", ["+", ".", "&"], 1, "PHP uses the dot operator for string concatenation."),
            lesson("numbers", "Operators and arithmetic", "Calculate and format numbers.",
                ["PHP supports +, -, *, / and % (remainder). ** raises to a power.",
                 "/ always gives the exact result: 7 / 2 is 3.5. Use intdiv(7, 2) for whole-number division, which gives 3.",
                 "number_format($value, 2) formats a number with two decimals. Compound operators such as += and ++ also work."],
                '<?php\necho 7 / 2 . "\\n";\necho intdiv(7, 2) . "\\n";\necho 7 % 2 . "\\n";\necho number_format(2.5 * 3, 2);', "3.5\n3\n1\n7.50",
                "What does intdiv(7, 2) return?", ["3.5", "3", "4"], 1, "intdiv performs integer division and drops the fraction."),
            lesson("conditions", "Conditions and decisions", "Choose a branch with if, elseif and else.",
                ["if runs its block when the condition is true. PHP writes the middle case as elseif.",
                 "== compares values after type conversion, while === also requires the same type. Prefer === to avoid surprises: \"5\" == 5 is true but \"5\" === 5 is false.",
                 "Combine conditions with && (and), || (or) and ! (not)."],
                '<?php\n$score = 72;\nif ($score >= 90) {\n    echo "Excellent";\n} elseif ($score >= 70) {\n    echo "Passed";\n} else {\n    echo "Try again";\n}', "Passed",
                "What is the value of \"5\" === 5?", ["true", "false", "an error"], 1, "=== requires the same type; a string and an int are different types.")
        ],
        quiz: [
            quiz("What is printed?", '<?php\n$count = 2;\n$count += 3;\necho $count;', ["2", "5", "23"], 1, "$count += 3 adds three to 2, giving 5."),
            quiz("What is printed?", '<?php\n$name = "Ali";\necho "Hi $name";', ["Hi $name", "Hi Ali", "Hi name"], 1, "Double-quoted strings replace variables with their values."),
            quiz("What is printed?", '<?php\necho 9 / 4;', ["2", "2.25", "3"], 1, "PHP's / operator returns the exact result, 2.25."),
            quiz("Which keyword is used for the middle branch in PHP?", "", ["elif", "elseif", "else if only"], 1, "PHP uses elseif (else if also works, but elseif is the standard form).")
        ]
    });

    // ---------------- Ruby ----------------
    finish("ruby", "Ruby", "https://www.ruby-lang.org/en/documentation/", {
        id: 1, title: "Ruby Foundations", stage: "Foundations", goal: "Write first Ruby programs with variables, input, arithmetic and decisions.", tasks: [], lessons: [
            lesson("variables", "Variables and values", "Store values and print them with puts.",
                ["Ruby needs no type declarations or semicolons: name = \"Maya\" creates a variable.",
                 "Everything in Ruby is an object, including numbers. Common values are Integer, Float, String, true/false and nil (no value).",
                 "puts prints a value followed by a new line; print does not add a new line."],
                'name = "Maya"\nage = 19\nage += 1\nputs name\nputs age', "Maya\n20",
                "Which method prints a value and then moves to a new line?", ["print", "puts", "echo"], 1, "puts adds a newline after the value; print does not."),
            lesson("input-output", "Input and interpolation", "Read a line with gets and insert values into text.",
                ["gets reads one line typed by the user, including the newline at the end. gets.chomp removes that newline.",
                 "Convert text to numbers with to_i (Integer) or to_f (Float): gets.chomp.to_i.",
                 "Interpolation puts values inside double-quoted strings: \"Hello, #{name}!\"."],
                'name = gets.chomp\nputs "Hello, #{name}!"', "Hello, Maya!",
                "Why is chomp used after gets?", ["To convert the text to a number", "To remove the newline at the end of the input", "To print the input"], 1, "gets keeps the newline the user typed; chomp removes it."),
            lesson("numbers", "Operators and arithmetic", "Calculate with Integer and Float division correctly.",
                ["Ruby supports +, -, *, / and % (remainder), plus ** for powers.",
                 "Dividing two Integers gives an Integer: 7 / 2 is 3. Use a Float, as in 7 / 2.0 or 7.fdiv(2), to get 3.5.",
                 "round(2) rounds a Float to two decimals; format(\"%.2f\", value) returns a formatted string."],
                'puts 7 / 2\nputs 7 % 2\nputs 7 / 2.0\nputs format("%.2f", 2.5 * 3)', "3\n1\n3.5\n7.50",
                "What does 7 / 2 print in Ruby?", ["3.5", "3", "4"], 1, "Both values are Integers, so Ruby performs integer division."),
            lesson("conditions", "Conditions and decisions", "Choose a branch with if, elsif and else.",
                ["if runs its block when the condition is true and the block ends with end. The middle case is written elsif.",
                 "Only false and nil are falsy in Ruby; 0 and empty strings count as true.",
                 "Combine conditions with && (and), || (or) and ! (not). A short check can be written after a statement: puts \"Passed\" if score >= 70."],
                'score = 72\nif score >= 90\n  puts "Excellent"\nelsif score >= 70\n  puts "Passed"\nelse\n  puts "Try again"\nend', "Passed",
                "Which values are falsy in Ruby?", ["0 and \"\"", "false and nil", "Only 0"], 1, "In Ruby only false and nil are falsy; 0 is truthy.")
        ],
        quiz: [
            quiz("What is printed?", 'count = 2\ncount += 3\nputs count', ["2", "5", "23"], 1, "count += 3 adds three to 2, giving 5."),
            quiz("What is printed?", 'puts 9 / 4', ["2.25", "2", "3"], 1, "Both values are Integers, so the result is 2."),
            quiz("What is printed?", 'name = "Ali"\nputs "Hi #{name}"', ["Hi #{name}", "Hi Ali", "Hi name"], 1, "#{} inserts the value of name into the double-quoted string."),
            quiz("What is printed?", 'puts "yes" if 0', ["yes", "Nothing", "An error"], 0, "0 is truthy in Ruby, so the message is printed.")
        ]
    });
})();
