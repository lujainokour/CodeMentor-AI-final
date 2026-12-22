/* Versioned banks. Python order/options remain compatible with legacy attempts. */
(function(root){
"use strict";
const python = [
    {
        topic: "Variables and data types",
        title: "What is the type of this value?",
        code: 'name = "Lujain"',
        options: ["int", "str", "float", "bool"],
        correct: 1
    },
    {
        topic: "Variables and data types",
        title: "What does this code print?",
        code: "x = 3\nx = 7\nprint(x)",
        options: ["3", "7", "10", "An error"],
        correct: 1
    },
    {
        topic: "Variables and data types",
        title: "What does this code print?",
        code: "print(2 + 3 * 4)",
        options: ["20", "14", "24", "9"],
        correct: 1
    },
    {
        topic: "Variables and data types",
        title: "What is the type returned by input()?",
        code: 'age = input("Enter your age: ")',
        options: ["int", "float", "str", "bool"],
        correct: 2
    },
    {
        topic: "Conditions and logic",
        title: "What does this code print?",
        code: 'score = 70\nif score >= 70:\n    print("Passed")\nelse:\n    print("Try again")',
        options: ["Passed", "Try again", "Both messages", "Nothing"],
        correct: 0
    },
    {
        topic: "Conditions and logic",
        title: "What does this expression evaluate to?",
        code: "True and False",
        options: ["True", "False", "None", "An error"],
        correct: 1
    },
    {
        topic: "Loops and iteration",
        title: "Which values does this loop print?",
        code: "for number in range(1, 4):\n    print(number)",
        options: ["1, 2, 3", "1, 2, 3, 4", "0, 1, 2, 3", "4"],
        correct: 0
    },
    {
        topic: "Loops and iteration",
        title: "What is the final printed value?",
        code: "total = 0\nfor number in [1, 2, 3]:\n    total += number\nprint(total)",
        options: ["3", "5", "6", "0"],
        correct: 2
    },
    {
        topic: "Functions and code reading",
        title: "What does this code print?",
        code: "def double(number):\n    return number * 2\n\nprint(double(4))",
        options: ["4", "6", "8", "An error"],
        correct: 2
    },
    {
        topic: "Functions and code reading",
        title: "What does this code print?",
        code: 'def greet(name):\n    return "Hello, " + name\n\nprint(greet("Lujain"))',
        options: [
            "Hello, name",
            "Hello, Lujain",
            "greet",
            "Nothing"
        ],
        correct: 1
    }
];
const levels=[1,1,1,1,2,2,2,2,3,3];
const pythonQuestions=python.map((question,index)=>({...question,id:"python-placement-"+(index+1),level:levels[index]}));
const javascriptQuestions=[
  {
    "id": "javascript-placement-1",
    "level": 1,
    "topic": "Values and input",
    "title": "What is the type of this value?",
    "code": "const value = \"21\";\nconsole.log(typeof value);",
    "options": [
      "number",
      "string",
      "boolean"
    ],
    "correct": 1
  },
  {
    "id": "javascript-placement-2",
    "level": 1,
    "topic": "Values and input",
    "title": "What is printed?",
    "code": "let count = 2;\ncount += 3;\nconsole.log(count);",
    "options": [
      "2",
      "5",
      "23"
    ],
    "correct": 1
  },
  {
    "id": "javascript-placement-3",
    "level": 1,
    "topic": "Values and input",
    "title": "What is printed for input 4?",
    "code": "console.log(Number(input()) + 1);",
    "options": [
      "5",
      "41",
      "NaN"
    ],
    "correct": 0
  },
  {
    "id": "javascript-placement-4",
    "level": 1,
    "topic": "Values and input",
    "title": "What is printed?",
    "code": "console.log((1.5 * 2).toFixed(2));",
    "options": [
      "3",
      "3.00",
      "1.52"
    ],
    "correct": 1
  },
  {
    "id": "javascript-placement-5",
    "level": 2,
    "topic": "Conditions and logic",
    "title": "What is printed?",
    "code": "const score = 70;\nif (score > 70) console.log(\"A\");\nelse console.log(\"B\");",
    "options": [
      "A",
      "B",
      "Both"
    ],
    "correct": 1
  },
  {
    "id": "javascript-placement-6",
    "level": 2,
    "topic": "Conditions and logic",
    "title": "What does this evaluate to?",
    "code": "true && false",
    "options": [
      "true",
      "false",
      "undefined"
    ],
    "correct": 1
  },
  {
    "id": "javascript-placement-7",
    "level": 2,
    "topic": "Loops and iteration",
    "title": "Which values are printed?",
    "code": "for (let i = 1; i < 4; i++) console.log(i);",
    "options": [
      "1, 2, 3",
      "1, 2, 3, 4",
      "0, 1, 2, 3"
    ],
    "correct": 0
  },
  {
    "id": "javascript-placement-8",
    "level": 2,
    "topic": "Loops and iteration",
    "title": "What is printed?",
    "code": "let total = 0;\nfor (const value of [1, 2, 3]) total += value;\nconsole.log(total);",
    "options": [
      "3",
      "5",
      "6"
    ],
    "correct": 2
  },
  {
    "id": "javascript-placement-9",
    "level": 3,
    "topic": "Functions and collections",
    "title": "What is printed?",
    "code": "function double(value) { return value * 2; }\nconsole.log(double(4));",
    "options": [
      "4",
      "6",
      "8"
    ],
    "correct": 2
  },
  {
    "id": "javascript-placement-10",
    "level": 3,
    "topic": "Functions and collections",
    "title": "What is printed?",
    "code": "const values = [2, 4];\nvalues.push(6);\nconsole.log(values.length);",
    "options": [
      "2",
      "3",
      "6"
    ],
    "correct": 1
  },
  {
    "id": "javascript-placement-11",
    "level": 3,
    "topic": "Functions and collections",
    "title": "What is printed?",
    "code": "const task = {done: false};\ntask.done = true;\nconsole.log(task.done);",
    "options": [
      "true",
      "false",
      "undefined"
    ],
    "correct": 0
  },
  {
    "id": "javascript-placement-12",
    "level": 3,
    "topic": "Functions and collections",
    "title": "What does this return?",
    "code": "function countDone(tasks) { return tasks.filter(task => task.done).length; }\ncountDone([]);",
    "options": [
      "0",
      "1",
      "undefined"
    ],
    "correct": 0
  }
];
// C# shares the existing placement policy and learning records; it is not a separate student cycle.
const csharpQuestions = [
    { id: "csharp-placement-1", level: 1, topic: "Variables and types", title: "Which type stores a whole number?", code: "// Store the number of students", options: ["int", "bool", "string"], correct: 0 },
    { id: "csharp-placement-2", level: 1, topic: "Input and output", title: "What is printed?", code: 'Console.WriteLine("Hello");', options: ["Hello", '"Hello"', "Nothing"], correct: 0 },
    { id: "csharp-placement-3", level: 1, topic: "Decisions", title: "What is printed?", code: 'int age = 18;\nif (age >= 18) Console.WriteLine("Adult");\nelse Console.WriteLine("Child");', options: ["Child", "Adult", "Both"], correct: 1 },
    { id: "csharp-placement-4", level: 2, topic: "Loops", title: "How many times does the loop print?", code: 'for (int i = 0; i < 3; i++)\n{\n    Console.WriteLine(i);\n}', options: ["2", "3", "4"], correct: 1 },
    { id: "csharp-placement-5", level: 2, topic: "Arrays", title: "What is printed?", code: 'int[] scores = { 4, 7, 9 };\nConsole.WriteLine(scores[1]);', options: ["4", "7", "9"], correct: 1 },
    { id: "csharp-placement-6", level: 2, topic: "Methods", title: "What value does this method return?", code: 'static int Double(int value)\n{\n    return value * 2;\n}\n// Double(4)', options: ["2", "4", "8"], correct: 2 },
    { id: "csharp-placement-7", level: 3, topic: "Classes", title: "What does new create here?", code: 'Student learner = new Student();', options: ["An instance of Student", "A new programming language", "A loop"], correct: 0 },
    { id: "csharp-placement-8", level: 3, topic: "Collections", title: "What is the list count?", code: 'var names = new List<string>();\nnames.Add("Maya");\nnames.Add("Omar");\n// names.Count', options: ["0", "1", "2"], correct: 2 },
    { id: "csharp-placement-9", level: 3, topic: "Exceptions", title: "Which block handles the invalid number?", code: 'try { int.Parse("hello"); }\ncatch (FormatException) { Console.WriteLine("Invalid number"); }', options: ["The catch block", "A for loop", "Neither block"], correct: 0 }
];
const entries={python:Object.freeze({id:"python",version:1,levelCount:6,questions:pythonQuestions}),javascript:Object.freeze({id:"javascript",version:1,levelCount:3,questions:javascriptQuestions}),csharp:Object.freeze({id:"csharp",version:1,levelCount:3,questions:csharpQuestions})};
const csharpArabic = [
    ["أي نوع يخزّن عدداً صحيحاً؟", "المتغيرات والأنواع", ["int", "bool", "string"]],
    ["ما النص الذي يُطبع؟", "الإدخال والإخراج", ["Hello", '"Hello"', "لا شيء"]],
    ["ما النص الذي يُطبع؟", "القرارات", ["Child", "Adult", "كلاهما"]],
    ["كم مرة تطبع الحلقة؟", "الحلقات", ["2", "3", "4"]],
    ["ما القيمة التي تُطبع؟", "المصفوفات", ["4", "7", "9"]],
    ["ما القيمة التي تعيدها هذه الدالة؟", "الدوال", ["2", "4", "8"]],
    ["ماذا تنشئ new هنا؟", "الأصناف", ["كائناً من الصنف Student", "لغة برمجة جديدة", "حلقة"]],
    ["ما عدد عناصر القائمة؟", "المجموعات", ["0", "1", "2"]],
    ["أي كتلة تعالج العدد غير الصالح؟", "الاستثناءات", ["كتلة catch", "حلقة for", "لا واحدة منهما"]]
];
function present(question, language) {
    const index = csharpQuestions.indexOf(question), translation = language === "ar" && index >= 0 ? csharpArabic[index] : null;
    return translation ? { ...question, title: translation[0], topic: translation[1], options: translation[2] } : question;
}
const api=Object.freeze({get:id=>entries[id]||null,all:()=>Object.values(entries),present});
root.placementBanks=api;
if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
