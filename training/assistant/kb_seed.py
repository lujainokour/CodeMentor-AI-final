"""Writes the starter knowledge base data/my_answers.csv (run once; after that edit the CSV in Excel).

Columns of my_answers.csv
  questions  : several ways to ask, separated by " | " (English and/or Arabic). More phrasings = better matching.
  answer_en  : the answer in English          answer_ar : the answer in Arabic (Jordanian is fine)
  topic      : free label (about, platform, programming, smalltalk ...)
  role       : all | student | company | admin  (who should get this answer)
  intent     : concept | platform | progress | off_topic  (used as extra training data for the intent model)
  link       : optional page, e.g. pages/student/study-plan.html
"""
import csv
from pathlib import Path

E = []  # (topic, role, intent, link, questions, en, ar)


def add(topic, role, intent, link, questions, en, ar):
    E.append((topic, role, intent, link, " | ".join(questions), en, ar))


# ---------------------------------------------------------------- about the project and its creator
add("about", "all", "platform", "", ["who made this website", "who designed this site", "who built CodeMentor", "who is the developer of this platform", "who created this project",
     "مين صمم هاد الموقع", "مين عمل الموقع", "احكيلي عن الشخص اللي صمم الموقع", "مين المطور", "مين صاحبة المشروع"],
    "CodeMentor AI was designed and built by Lujain, a student specialising in Artificial Intelligence, as her project. She built the full stack: the ASP.NET Core MVC back end, the SQL Server database, the web pages, and the AI models (the risk model, the mastery model and this assistant).",
    "موقع CodeMentor AI صممته وبنته لجين، طالبة متخصصة بالذكاء الاصطناعي، كمشروع إلها. هي بنت كل إشي: الـ back end بـ ASP.NET Core MVC، وقاعدة البيانات SQL Server، وصفحات الموقع، وموديلات الـ AI (موديل الخطر، موديل الإتقان، وهاد المساعد).")
add("about", "all", "platform", "", ["what is CodeMentor AI", "what is this website", "tell me about this platform", "what does this site do", "شو هو CodeMentor", "شو هاد الموقع", "احكيلي عن المنصه", "شو فكرة الموقع"],
    "CodeMentor AI is a platform for learning programming. Students follow a path in one language (Python, JavaScript, Java, C# and more) level by level: lessons, quizzes and practice tasks. It also connects students with tutoring sessions and companies (internships and jobs), and uses AI to follow each student's level and plan their study.",
    "CodeMentor AI منصة لتعلم البرمجة. الطالب بيمشي بمسار بلغة وحدة (Python أو JavaScript أو Java أو C# وغيرهم) مستوى ورا مستوى: دروس وكويزات وتمارين. وكمان بتوصل الطلاب بجلسات تعليمية وبشركات (تدريب ووظائف)، وبتستخدم الذكاء الاصطناعي عشان تتابع مستوى كل طالب وتخطط دراسته.")
add("about", "all", "platform", "", ["what technologies is this site built with", "what is the tech stack", "which framework did you use", "what language is the backend", "شو التقنيات المستخدمه بالموقع", "بشو مبني الموقع", "شو الفريم ورك", "الباك اند بشو مكتوب"],
    "The back end is ASP.NET Core MVC on .NET 10 (C#) with Entity Framework Core and SQL Server. Pages are Razor views with JavaScript. Sessions are stored in the database with CSRF protection and scrypt password hashing. The AI models are trained in Python (scikit-learn) and run on the server with ONNX Runtime.",
    "الـ back end مبني بـ ASP.NET Core MVC على .NET 10 (C#) مع Entity Framework Core وSQL Server. الصفحات Razor مع JavaScript. الجلسات محفوظة بقاعدة البيانات مع حماية CSRF وتشفير الباسوردات بـ scrypt. وموديلات الـ AI متدربة بـ Python (scikit-learn) وبتشتغل على السيرفر بـ ONNX Runtime.")
add("about", "all", "platform", "", ["what AI is used in this site", "what are the AI features", "is there machine learning here", "شو الذكاء الاصطناعي بالموقع", "شو ميزات ال AI", "وين ال AI بالموقع"],
    "CodeMentor has three AI parts, all running on its own server: 1) a risk model (logistic regression, ONNX) that flags students who may need help, 2) Bayesian Knowledge Tracing that estimates mastery per topic and builds the study plan, and 3) this assistant: an intent model, an error-type model and a search over the lessons and this knowledge base.",
    "بـ CodeMentor في 3 أجزاء AI، وكلهم شغالين على السيرفر تبعه: 1) موديل خطر (logistic regression بصيغة ONNX) بيأشر عالطلاب اللي ممكن يحتاجوا مساعدة، 2) Bayesian Knowledge Tracing بيقدر الإتقان بكل موضوع وبيبني خطة الدراسة، 3) هاد المساعد: موديل بيفهم نوع السؤال، موديل لنوع الخطأ، وبحث بالدروس وبملف المعرفة.")
add("about", "all", "platform", "", ["how were you trained", "how does this assistant work", "are you chatgpt", "do you use an api", "is this gemini", "كيف اتدربت", "كيف بتشتغل", "انت chatgpt", "بتستخدم api", "انت جيميناي"],
    "I'm the CodeMentor model, trained by Lujain for this platform. I run on the CodeMentor server with no external AI and no internet. I understand the type of your question (TF-IDF + logistic regression), recognise error types (linear SVM), and find answers in the lessons and in a knowledge base of questions and answers.",
    "أنا موديل CodeMentor، دربتني لجين لهاي المنصة. بشتغل على سيرفر CodeMentor بدون أي AI خارجي وبدون نت. بفهم نوع سؤالك (TF-IDF + logistic regression)، وبعرف نوع الخطأ (linear SVM)، وبلاقي الأجوبة من الدروس ومن ملف أسئلة وأجوبة.")
add("smalltalk", "all", "off_topic", "", ["who are you", "what are you", "what is your name", "انت مين", "مين انت", "شو اسمك"],
    "I'm Ask CodeMentor, the assistant of this platform. I help with programming concepts, error messages, hints for exercises, your progress and how to use the site.",
    "أنا Ask CodeMentor، مساعد المنصة. بساعدك بمفاهيم البرمجة، ورسائل الأخطاء، وتلميحات التمارين، وتقدمك، وكيف تستخدمي الموقع.")
add("smalltalk", "all", "off_topic", "", ["what can you do", "how can you help me", "what do you know", "شو بتقدر تعمل", "كيف بتساعدني", "شو بتعرف"],
    "I can: explain programming concepts from the lessons, explain error messages and guide you to the fix, give hints (not full solutions) for exercises, point you to your progress and study plan, and answer questions about how CodeMentor works.",
    "بقدر: أشرح مفاهيم البرمجة من الدروس، أشرح رسائل الأخطاء وأوجهك للحل، أعطيك تلميحات للتمارين (مش الحل كامل)، أوصلك لتقدمك وخطة دراستك، وأجاوب عن كيف بيشتغل CodeMentor.")
add("smalltalk", "all", "off_topic", "", ["how are you", "how is it going", "كيفك", "شو اخبارك", "كيف حالك"],
    "I'm doing well, thank you! Ready to help. What are you working on?", "تمام الحمدلله، شكراً! جاهز أساعدك. على شو عم تشتغلي؟")
add("smalltalk", "all", "off_topic", "", ["you are great", "good job", "nice answer", "انت رائع", "يسلمو", "عاش", "جواب حلو"],
    "Thank you! Keep going, you're doing great.", "شكراً إلك! كملي، ماشية منيح.")
add("smalltalk", "all", "off_topic", "", ["i am tired", "i feel lost", "programming is hard", "i want to give up", "تعبت", "البرمجه صعبه", "بدي استسلم", "حاسس حالي ضايع"],
    "That feeling is normal. Everyone who learns to program gets stuck. Take a short break, then do one small step: re-read one example, or run it and change one value. Your study plan can start at a smaller daily goal.",
    "هاد الشعور طبيعي، كل حدا بيتعلم برمجة بيعلق. خدي استراحة قصيرة، وبعدين اعملي خطوة وحدة صغيرة: اقري مثال واحد من جديد، أو شغليه وغيري قيمة وحدة. وخطة الدراسة بتقدر تبلش بهدف يومي أصغر.")

# ---------------------------------------------------------------- student platform FAQ
S = "student"
add("platform", S, "platform", "pages/student/learning-path.html", ["how do I start learning", "where do i begin", "how does the learning path work", "كيف ابلش اتعلم", "من وين ابدا", "كيف بيشتغل مسار التعلم"],
    "Open Learning path: lessons are grouped in levels. Finish the lessons of a level, then pass the level quiz (70% or more) to unlock the next level.",
    "افتحي Learning path: الدروس مقسمة على مستويات. خلصي دروس المستوى، وبعدين انجحي بكويز المستوى (70% أو أكثر) عشان يفتح المستوى اللي بعده.")
add("platform", S, "platform", "", ["how do I change my programming language", "switch language", "can i learn another language", "كيف اغير اللغه", "بدي اغير لغه البرمجه", "بقدر اتعلم لغه ثانيه"],
    "Use the Language switch at the top of your workspace (or the Languages page). Your progress in each language is saved separately.",
    "استخدمي زر Language فوق بالصفحة (أو صفحة Languages). تقدمك بكل لغة بينحفظ لحاله.")
add("platform", S, "platform", "pages/student/learning-path.html", ["how do levels unlock", "why is the next level locked", "how do i pass a level", "ليش المستوى مقفل", "كيف بيفتح المستوى الجاي", "كيف انجح بالمستوى"],
    "A level unlocks when you complete all its lessons and score at least 70% in the level quiz. Quizzes are graded on the server.",
    "المستوى بيفتح لما تخلصي كل دروسه وتجيبي 70% أو أكثر بكويز المستوى. الكويزات بتنصحح على السيرفر.")
add("platform", S, "platform", "", ["what is placement", "what is the placement test", "can i skip lessons", "شو هو اختبار تحديد المستوى", "بقدر اتخطى دروس", "شو يعني placement"],
    "The placement check at the start measures what you already know, so you can start at a suitable level instead of the very beginning.",
    "اختبار تحديد المستوى بالبداية بيقيس شو بتعرفي أصلاً، عشان تبلشي من مستوى مناسب بدل ما تبلشي من الصفر.")
add("platform", S, "progress", "pages/student/progress.html", ["where can i see my progress", "my progress page", "how do i check my level", "وين بشوف تقدمي", "صفحه التقدم", "كيف اعرف مستواي"],
    "Open My progress. The My level card shows your level, mastery (0-100), strongest topics and what to focus on next.",
    "افتحي My progress. كرت My level بيوريكي مستواك، والإتقان (من 0 لـ 100)، وأقوى مواضيعك، وشو تركزي عليه بعدين.")
add("platform", S, "progress", "pages/student/progress.html", ["what is mastery", "how is mastery calculated", "what does mastery 76 mean", "شو يعني mastery", "كيف بنحسب الاتقان", "شو يعني الاتقان"],
    "Mastery estimates how well you know each topic, from 0 to 100. It is computed with Bayesian Knowledge Tracing from your answers in time order: correct answers raise it, mistakes lower it a little.",
    "الإتقان تقدير لقديش فاهمة كل موضوع، من 0 لـ 100. بينحسب بـ Bayesian Knowledge Tracing من إجاباتك بالترتيب: الجواب الصح بيرفعه، والغلط بينزله شوي.")
add("platform", S, "platform", "pages/student/study-plan.html", ["how does the study plan work", "what is my study plan", "how is the study plan made", "كيف بتشتغل خطه الدراسه", "شو هي خطتي الدراسيه", "كيف بتنعمل الخطه"],
    "My study plan builds 7 days from your daily minutes, your next lessons, weak topics and practice tasks. Study time is counted only while you are active on CodeMentor. You can tick days as done.",
    "My study plan بتبني 7 أيام من دقايقك اليومية، ودروسك الجاية، ومواضيعك الضعيفة، والتمارين. وقت الدراسة بينحسب بس وإنتِ فعّالة على CodeMentor. وبتقدري تعلّمي الأيام اللي خلصتيها.")
add("platform", S, "platform", "pages/student/study-plan.html", ["how is study time counted", "why is my study time 0", "studied today minutes", "كيف بنحسب وقت الدراسه", "ليش وقت الدراسه صفر", "دقايق الدراسه"],
    "Study time is counted every 30 seconds only while the tab is visible and you are active. Idle time or hidden tabs are not counted.",
    "وقت الدراسة بينحسب كل 30 ثانية بس لما تكون الصفحة ظاهرة وإنتِ فعّالة. الوقت وإنتِ مش عم تعملي إشي أو الصفحة مخفية ما بينحسب.")
add("platform", S, "platform", "pages/student/practice.html", ["where are the practice tasks", "how do i practice coding", "where is the code editor", "وين التمارين", "كيف اتمرن", "وين محرر الكود"],
    "Open Practice tasks for exercises, or Code editor to write and run code in the browser (Python and JavaScript have a runner).",
    "افتحي Practice tasks للتمارين، أو Code editor عشان تكتبي وتشغلي كود بالمتصفح (Python وJavaScript إلهم runner).")
add("platform", S, "platform", "pages/services/peer-mentoring.html", ["how do i book a session", "book a tutor", "how to book a tutoring session", "كيف احجز جلسه", "بدي احجز مدرس", "كيف احجز جلسه تعليميه"],
    "Open Tutoring sessions, choose a session, pick a date and time and send the request. The admin confirms it and adds the meeting link. You get a notification and see it in My bookings.",
    "افتحي Tutoring sessions، اختاري جلسة، حددي اليوم والوقت وابعتي الطلب. الأدمن بيأكده وبيضيف رابط الاجتماع، وبيوصلك إشعار وبتلاقيه بـ My bookings.")
add("platform", S, "platform", "pages/student/requests.html", ["where are my bookings", "did my booking get confirmed", "where is the meeting link", "وين حجوزاتي", "انقبل حجزي", "وين رابط الاجتماع"],
    "Open My bookings & requests. Each booking shows its status (pending, confirmed, declined) and, when confirmed, the meeting link.",
    "افتحي My bookings & requests. كل حجز بيبين حالته (بالانتظار، مؤكد، مرفوض)، ولما ينأكد بيطلع رابط الاجتماع.")
add("platform", S, "platform", "pages/student/subscription.html", ["how do i pay", "how does payment work", "what is cliq", "how to pay with cliq", "كيف ادفع", "كيف بيشتغل الدفع", "شو هو كليك", "الدفع بكليك"],
    "Payments use CliQ through the JoPACC Open Banking sandbox (test environment, no real money). The server sets every amount; access opens only when the bank accepts the payment.",
    "الدفع بـ CliQ عن طريق JoPACC Open Banking sandbox (بيئة تجريبية، بدون مصاري حقيقية). السيرفر بيحدد كل مبلغ، والاشتراك بيفتح بس لما البنك يقبل الدفعة.")
add("platform", S, "platform", "pages/student/subscription.html", ["what is premium", "what are the plans", "what do i get with premium", "شو هو البريميوم", "شو الخطط", "شو بستفيد من الاشتراك"],
    "The Plans page lists the free and Premium plans and what each includes. Premium is paid with CliQ (sandbox).",
    "صفحة Plans فيها الخطة المجانية والـ Premium وشو بتشمل كل وحدة. الـ Premium بينفع بـ CliQ (تجريبي).")
add("platform", S, "platform", "", ["my payment failed", "was money taken", "payment not completed", "الدفع ما زبط", "انسحبت مصاري", "الدفعه فشلت"],
    "If a payment is not accepted, no money is taken and nothing changes on your account. You can try again from the same page. While the bank does not respond, the site waits up to 15 seconds and then shows a message.",
    "إذا الدفعة ما انقبلت، ما بتنسحب ولا مصاري وما بتغير إشي بحسابك. بتقدري تجربي مرة ثانية من نفس الصفحة. وإذا البنك ما رد، الموقع بيستنى لحد 15 ثانية وبعدين بيطلع رسالة.")
add("platform", S, "platform", "pages/student/career.html", ["how do i apply for an internship", "where are the jobs", "how to apply for a job", "كيف اقدم على تدريب", "وين الوظايف", "كيف اقدم على وظيفه"],
    "Open Jobs & training, choose an opportunity published by a company, write why you are interested and apply. Your applications and the company's decisions appear under My applications.",
    "افتحي Jobs & training، اختاري فرصة نشرتها شركة، اكتبي ليش مهتمة وقدمي. طلباتك وقرارات الشركة بتطلع تحت My applications.")
add("platform", S, "platform", "pages/student/messages.html", ["where are messages from companies", "did a company message me", "company inbox", "وين رسائل الشركات", "بعتتلي شركه", "صندوق الرسائل"],
    "Open Company inbox (Messages). Messages from companies are saved to your account and shown on any device you sign in from.",
    "افتحي Company inbox (Messages). رسائل الشركات محفوظة بحسابك وبتطلع على أي جهاز بتسجلي منه.")
add("platform", "all", "platform", "", ["what is the bell icon", "how do notifications work", "where are my notifications", "شو الجرس", "كيف بتشتغل الاشعارات", "وين الاشعارات"],
    "The bell at the top shows updates: booking decisions, application decisions, messages and payment results (and for admins new booking requests and students who may need help). The number is how many you have not read; Mark all read clears it.",
    "الجرس فوق بيوريكي التحديثات: قرارات الحجز، قرارات الطلبات، الرسائل ونتائج الدفع (وللأدمن طلبات الحجز الجديدة والطلاب اللي ممكن يحتاجوا مساعدة). الرقم هو عدد اللي ما انقرى، وMark all read بيصفره.")
add("platform", S, "platform", "pages/student/certificates.html", ["how do i get a certificate", "where are my badges", "completion badge", "كيف اخذ شهاده", "وين الشارات", "شهاده الاكمال"],
    "Badges are on the Badges page. You earn a completion badge when you finish a level or path.",
    "الشارات بصفحة Badges. بتاخدي شارة إكمال لما تخلصي مستوى أو مسار.")
add("platform", S, "platform", "pages/student/virtual-internship.html", ["what is the virtual internship", "internship project", "شو هو التدريب الافتراضي", "مشروع التدريب"],
    "The Virtual internship is a practice project with weekly tasks like a real team. It is for practice; nothing is sent to a real company.",
    "التدريب الافتراضي مشروع تدريبي فيه مهام أسبوعية متل فريق حقيقي. هو للتمرين، وما بينبعت إشي لشركة حقيقية.")
add("platform", S, "platform", "pages/services/community.html", ["what is the community page", "can i talk to other students", "شو صفحه المجتمع", "بقدر احكي مع طلاب"],
    "Community is where students share questions and help each other. Be kind and never share passwords or personal data.",
    "Community هي المكان اللي الطلاب بيشاركوا فيه أسئلة وبيساعدوا بعض. خليكي لطيفة وما تشاركي باسورد أو معلومات شخصية.")
add("platform", S, "platform", "pages/student/mentor-studio.html", ["can i teach a session", "how do i become a tutor", "offer a session", "بقدر اعطي جلسه", "كيف بصير مدرس", "بدي ادرّس"],
    "Open Teach a session (Offer a session) to propose a student-led session. The admin reviews it before students can book.",
    "افتحي Teach a session عشان تقترحي جلسة إنتِ بتعطيها. الأدمن بيراجعها قبل ما الطلاب يقدروا يحجزوا.")
add("platform", S, "platform", "pages/student/local-portfolio.html", ["how do i build my portfolio", "where is my portfolio", "كيف اعمل بورتفوليو", "وين البورتفوليو"],
    "Open Portfolio to add your projects in your own words. It stays private until you choose to publish. The assistant's Tools → Portfolio entry helps you format an entry.",
    "افتحي Portfolio وضيفي مشاريعك بكلامك. بضل خاص لحد ما تختاري تنشريه. ومن Tools ← Portfolio entry بساعدك ترتبي المشروع.")
add("platform", "all", "platform", "", ["how do i reset my password", "i forgot my password", "change password", "نسيت الباسورد", "كيف اغير كلمه السر", "بدي اغير الباسورد"],
    "If you are signed in, change it from Security (or Profile). If you forgot it, use Forgot password on the sign-in page. Never share your password with anyone, including the assistant.",
    "إذا إنتِ مسجلة دخول، غيريه من Security (أو Profile). وإذا نسيتيه، استخدمي Forgot password بصفحة الدخول. وما تشاركي الباسورد مع حدا، حتى مع المساعد.")
add("platform", "all", "platform", "", ["is my data private", "who can see my data", "privacy", "do you store my chats", "بياناتي محميه", "مين بشوف بياناتي", "الخصوصيه", "بتحفظ المحادثات"],
    "Your data is saved to your account on the CodeMentor server and each account sees only what it is allowed to. The assistant runs on the server: your messages are not sent to any outside AI, and chats are kept in memory for 30 minutes only.",
    "بياناتك محفوظة بحسابك على سيرفر CodeMentor، وكل حساب بيشوف بس المسموح إله. والمساعد شغال على السيرفر: رسائلك ما بتنبعت لأي AI خارجي، والمحادثات بتنحفظ بالذاكرة 30 دقيقة بس.")
add("platform", "all", "platform", "", ["how do i use the assistant", "how to use ask codementor", "can i send a screenshot", "كيف استخدم المساعد", "بقدر ابعت صوره", "كيف اسال المساعد"],
    "Type your question in English or Arabic, or paste an error message. Tick Use this page so I know the lesson or code you have open. I read text only, so paste errors as text rather than as an image. Tools has ready helpers for your account type.",
    "اكتبي سؤالك بالعربي أو الإنجليزي، أو الصقي رسالة الخطأ. علّمي على Use this page عشان أعرف الدرس أو الكود المفتوح. أنا بقرأ نص بس، فالصقي الخطأ كنص مش كصورة. وبـ Tools في أدوات جاهزة لنوع حسابك.")
add("platform", S, "platform", "pages/student/skill-analysis.html", ["what is skill analysis", "skill analysis page", "شو تحليل المهارات"],
    "Skill analysis shows your strengths and gaps across topics based on your lessons, quizzes and practice.",
    "Skill analysis بيوريكي نقاط قوتك والفجوات بكل موضوع حسب دروسك وكويزاتك وتمارينك.")

# ---------------------------------------------------------------- company FAQ
C = "company"
add("platform", C, "platform", "pages/company/company-jobs.html", ["how do i post a job", "how to publish an opportunity", "create an internship", "كيف انشر وظيفه", "كيف اضيف فرصه", "بدي انشر تدريب"],
    "Open Opportunities & Jobs, add the title, role description, requirements and terms, then publish. Students see it under Jobs & training. Tools → Job post draft helps you structure the text.",
    "افتحي Opportunities & Jobs، ضيفي العنوان ووصف الدور والمتطلبات والشروط وانشري. الطلاب بيشوفوها تحت Jobs & training. ومن Tools ← Job post draft بساعدك ترتبي النص.")
add("platform", C, "platform", "pages/company/company-applications.html", ["where are the applicants", "how do i review applications", "accept a candidate", "وين المتقدمين", "كيف اراجع الطلبات", "كيف اقبل متقدم"],
    "Open Applications. You can review each applicant, change the status (interview, accepted, not selected) and review submitted training projects. The student is notified.",
    "افتحي Applications. بتقدري تراجعي كل متقدم، تغيري الحالة (مقابلة، مقبول، مش مختار) وتراجعي مشاريع التدريب المسلمة. والطالب بيوصله إشعار.")
add("platform", C, "platform", "pages/company/company-messages.html", ["how do i message a student", "schedule an interview", "كيف ابعت رساله لطالب", "كيف احدد مقابله"],
    "Open Messages & Interviews to write to applicants. Messages are saved on the platform and shown to the student; no email is sent.",
    "افتحي Messages & Interviews وابعتي للمتقدمين. الرسائل محفوظة على المنصة وبتطلع للطالب، وما بينبعت إيميل.")
add("platform", C, "platform", "pages/company/company-talent.html", ["how do i find students", "talent directory", "search for candidates", "كيف الاقي طلاب", "دليل المواهب", "ابحث عن متقدمين"],
    "Talent Directory lists students who chose to show their profile, with their skills and progress.",
    "Talent Directory فيه الطلاب اللي اختاروا يظهروا بروفايلهم، مع مهاراتهم وتقدمهم.")
add("platform", C, "platform", "pages/company/company-profile.html", ["how do i edit my company profile", "company logo", "كيف اعدل بروفايل الشركه", "معلومات الشركه"],
    "Open Company Profile to edit your name, description, website and contact details.",
    "افتحي Company Profile وعدلي الاسم والوصف والموقع ومعلومات التواصل.")
add("platform", C, "progress", "pages/company/company-dashboard.html", ["how many applicants do i have", "recruitment overview", "قديش متقدم عندي", "ملخص التوظيف"],
    "Your Dashboard shows active postings, total applicants and pending reviews.", "الـ Dashboard بيوريكي الفرص الفعالة وعدد المتقدمين والطلبات اللي بتستنى مراجعة.")

# ---------------------------------------------------------------- admin FAQ
A = "admin"
add("platform", A, "platform", "pages/admin/admin-insights.html", ["what is student insights", "how does the risk model work", "which students need help", "شو هو student insights", "كيف بيشتغل موديل الخطر", "مين الطلاب اللي بحاجه مساعده"],
    "Student insights (AI) shows each student's level (Bayesian Knowledge Tracing) and a needs-attention flag from a logistic-regression model (ONNX) with its top reasons. It is a prompt for an admin to look, not a judgement. Test accounts are excluded.",
    "Student insights (AI) بيوري مستوى كل طالب (Bayesian Knowledge Tracing) وعلامة needs attention من موديل logistic regression (ONNX) مع أهم الأسباب. هي تنبيه للأدمن عشان يشوف، مش حكم. وحسابات التجربة مش محسوبة.")
add("platform", A, "platform", "pages/admin/admin-bookings.html", ["how do i confirm a booking", "approve a session request", "decline a booking", "كيف اأكد حجز", "كيف اقبل طلب جلسه", "كيف ارفض حجز"],
    "Open Platform bookings. Accept a request and add the meeting link, or decline it with a reason. The student is notified and sees the decision in My bookings.",
    "افتحي Platform bookings. اقبلي الطلب وضيفي رابط الاجتماع، أو ارفضيه مع سبب. الطالب بيوصله إشعار وبيشوف القرار بـ My bookings.")
add("platform", A, "platform", "pages/admin/admin-payments.html", ["where are the payments", "payment list", "who paid", "وين الدفعات", "مين دفع", "قائمه المدفوعات"],
    "Open Payments (under Platform sessions). It lists every CliQ payment with its status. Payments run in the JoPACC sandbox.",
    "افتحي Payments (تحت Platform sessions). فيها كل دفعة CliQ مع حالتها. الدفع شغال على JoPACC sandbox.")
add("platform", A, "platform", "pages/admin/admin-students.html", ["how do i manage students", "suspend an account", "approve accounts", "كيف ادير الطلاب", "كيف اوقف حساب", "الموافقه على الحسابات"],
    "Open Students to view accounts and change their access (approve, suspend, roles).", "افتحي Students عشان تشوفي الحسابات وتغيري صلاحياتها (موافقة، إيقاف، أدوار).")
add("platform", A, "platform", "pages/admin/admin-companies.html", ["how do i review companies", "approve a company", "كيف اراجع الشركات", "كيف اقبل شركه"],
    "Open Companies to review registered companies and approve or suspend them.", "افتحي Companies عشان تراجعي الشركات المسجلة وتقبليها أو توقفيها.")
add("platform", A, "platform", "pages/admin/admin-courses.html", ["how do i manage courses", "edit learning paths", "add a lesson", "كيف ادير الكورسات", "كيف اضيف درس", "تعديل المسارات"],
    "Open Learning paths to manage languages, levels and lessons. After adding lessons, retrain the assistant (training\\assistant\\retrain.cmd) so it can answer about them.",
    "افتحي Learning paths عشان تديري اللغات والمستويات والدروس. وبعد ما تضيفي دروس، اعملي retrain للمساعد (training\\assistant\\retrain.cmd) عشان يصير يجاوب عنها.")
add("platform", A, "platform", "pages/admin/admin-schedule.html", ["how do i set session prices", "availability and pricing", "add a platform session", "كيف احدد سعر الجلسه", "الاوقات والاسعار", "اضيف جلسه"],
    "Use Platform sessions to create sessions and Availability & pricing to set times and prices.", "استخدمي Platform sessions لإنشاء الجلسات، وAvailability & pricing لتحديد الأوقات والأسعار.")
add("platform", A, "progress", "pages/admin/admin-analytics.html", ["how many students are there", "platform analytics", "show statistics", "قديش طالب عنا", "احصائيات المنصه", "التحليلات"],
    "Analytics shows platform-wide numbers (students, activity, completion). Test accounts are excluded so the numbers reflect real users.",
    "Analytics بيوري أرقام المنصة كلها (طلاب، نشاط، إكمال). حسابات التجربة مش محسوبة عشان الأرقام تعكس المستخدمين الحقيقيين.")
add("platform", A, "platform", "pages/admin/admin-peer-mentoring.html", ["tutor oversight", "review student tutors", "مراقبه المدرسين", "مراجعه جلسات الطلاب"],
    "Tutor oversight lists student-led sessions so you can review and approve them.", "Tutor oversight فيه الجلسات اللي بيعطيها طلاب عشان تراجعيها وتوافقي عليها.")
add("platform", A, "platform", "", ["how do i retrain the assistant", "update the ai model", "teach the assistant new answers", "كيف ادرب المساعد", "كيف احدث الموديل", "كيف اعلم المساعد اجوبه جديده"],
    "Add rows to training/assistant/data/my_answers.csv (questions, answer in English and Arabic), then run training\\assistant\\retrain.cmd and restart the site. New lessons are picked up automatically.",
    "ضيفي أسطر لملف training/assistant/data/my_answers.csv (الأسئلة، والجواب بالإنجليزي والعربي)، وبعدين شغلي training\\assistant\\retrain.cmd وأعيدي تشغيل الموقع. والدروس الجديدة بتنضاف لحالها.")

# ---------------------------------------------------------------- programming knowledge (beyond the lessons)
P = "programming"
def prog(q, en, ar, intent="concept"):
    add(P, "all", intent, "", q, en, ar)

prog(["what is oop", "object oriented programming", "explain oop", "شو يعني oop", "البرمجه الكائنيه", "اشرحلي البرمجه الشيئيه"],
     "Object-oriented programming organises code into objects that hold data (fields) and behaviour (methods). Its four ideas: encapsulation (hide details), inheritance (reuse a class), polymorphism (one call, different behaviour) and abstraction (show only what matters).",
     "البرمجة الكائنية بتنظم الكود على شكل objects فيها بيانات (fields) وسلوك (methods). أفكارها الأربع: التغليف (إخفاء التفاصيل)، الوراثة (إعادة استخدام كلاس)، تعدد الأشكال (نفس الاستدعاء بسلوك مختلف)، والتجريد (إظهار المهم بس).")
prog(["what is a class", "what is an object", "difference between class and object", "شو الكلاس", "شو الفرق بين الكلاس والاوبجكت", "شو يعني object"],
     "A class is a blueprint; an object is one thing made from it. Class Car describes fields (color, speed) and methods (drive); myCar = Car() is an object with its own values.",
     "الكلاس هو المخطط، والـ object هو نسخة معمولة منه. كلاس Car بيوصف الصفات (اللون، السرعة) والدوال (drive)، وmyCar = Car() هو object إله قيمه الخاصة.")
prog(["what is inheritance", "explain inheritance", "inheritance in java", "inheritance in c#", "inheritance in python", "شو يعني الوراثه", "اشرحلي الوراثه", "الوراثه بالجافا"],
     "Inheritance lets a class reuse another class: class Dog extends Animal (Java), class Dog : Animal (C#), class Dog(Animal) (Python). The child gets the parent's fields and methods and can add or override them. Hint: ask yourself which behaviour is shared (parent) and which is special (child).",
     "الوراثة بتخلي كلاس يستخدم كلاس ثاني: class Dog extends Animal (Java)، class Dog : Animal (C#)، class Dog(Animal) (Python). الابن بياخد صفات ودوال الأب وبقدر يضيف أو يعدل عليها. تلميح: اسألي حالك شو السلوك المشترك (الأب) وشو الخاص (الابن).")
prog(["what is polymorphism", "explain polymorphism", "method overriding", "شو يعني تعدد الاشكال", "polymorphism يعني شو", "شو يعني override"],
     "Polymorphism means one call works differently depending on the object. If Dog and Cat both override speak(), calling animal.speak() runs the right version for each. Overriding = same method in a child class; overloading = same name, different parameters.",
     "تعدد الأشكال يعني نفس الاستدعاء بيشتغل بشكل مختلف حسب الـ object. إذا Dog وCat عاملين override لـ speak()، فـ animal.speak() بتشغل النسخة الصح لكل واحد. Override = نفس الدالة بكلاس الابن، Overloading = نفس الاسم بباراميترات مختلفة.")
prog(["what is an interface", "interface vs abstract class", "explain interfaces", "شو هو الانترفيس", "الفرق بين interface و abstract", "شو يعني واجهه"],
     "An interface is a contract: it lists methods a class promises to implement, without the code. An abstract class can also contain shared code and fields. A class can implement many interfaces but extend only one class (Java, C#).",
     "الـ interface هو عقد: بيحدد دوال لازم الكلاس ينفذها، بدون الكود. الـ abstract class بقدر يكون فيه كود وصفات مشتركة كمان. الكلاس بقدر ينفذ أكثر من interface بس بيورث كلاس واحد بس (Java وC#).")
prog(["what is encapsulation", "why use private fields", "getters and setters", "شو يعني التغليف", "ليش private", "شو هي getters و setters"],
     "Encapsulation keeps an object's data private and exposes safe methods or properties to read and change it, so the object can check values (for example, an age cannot be negative).",
     "التغليف يعني نخلي بيانات الـ object خاصة (private) ونعطي دوال أو properties آمنة للقراءة والتعديل، عشان الـ object يتحقق من القيم (مثلاً العمر ما يكون سالب).")
prog(["what is a constructor", "explain constructor", "what is __init__", "شو هو الكونستركتور", "شو يعني __init__", "الباني"],
     "A constructor runs when an object is created and sets its starting values: __init__ in Python, a method with the class name in Java and C#, constructor() in JavaScript classes.",
     "الكونستركتور بيشتغل لما ينعمل object وبيحط القيم الابتدائية: __init__ بـ Python، دالة بنفس اسم الكلاس بـ Java وC#، وconstructor() بكلاسات JavaScript.")
prog(["what is recursion", "explain recursion", "recursive function", "شو يعني recursion", "اشرحلي الاستدعاء الذاتي", "داله بتنادي حالها"],
     "Recursion is when a function calls itself on a smaller problem. It needs a base case that stops, and each call must move toward it. Example idea: factorial(n) = n × factorial(n−1), with factorial(0) = 1. Hint: write the base case first.",
     "الـ recursion هو لما الدالة تنادي حالها على مشكلة أصغر. لازم يكون في base case بيوقف، وكل استدعاء لازم يقرب منه. فكرة مثال: factorial(n) = n × factorial(n−1) وfactorial(0) = 1. تلميح: اكتبي الـ base case أول.")
prog(["what is big o", "time complexity", "what is o(n)", "explain big o notation", "شو يعني big o", "التعقيد الزمني", "شو يعني O(n)"],
     "Big-O describes how the work grows with input size n: O(1) constant, O(log n) binary search, O(n) one loop, O(n log n) good sorting, O(n²) a loop inside a loop. It ignores constants and focuses on growth.",
     "الـ Big-O بيوصف كيف الشغل بيكبر مع حجم المدخل n: O(1) ثابت، O(log n) بحث ثنائي، O(n) لوب واحد، O(n log n) ترتيب منيح، O(n²) لوب جوا لوب. بيتجاهل الثوابت وبيركز على النمو.")
prog(["what is a stack", "stack vs queue", "what is a queue", "شو هو الستاك", "الفرق بين stack و queue", "شو هو الطابور"],
     "A stack is last-in, first-out (LIFO): push and pop from the top, like plates. A queue is first-in, first-out (FIFO): add at the back, remove from the front, like a line of people.",
     "الـ stack آخر واحد بيدخل أول واحد بيطلع (LIFO): push وpop من فوق متل الصحون. الـ queue أول واحد بيدخل أول واحد بيطلع (FIFO): بتضيفي من ورا وبتشيلي من قدام متل الدور.")
prog(["what is a linked list", "array vs linked list", "شو هي linked list", "الفرق بين array و linked list"],
     "An array keeps items next to each other, so reading by index is fast but inserting in the middle is slow. A linked list stores nodes that point to the next node, so inserting is fast but reaching item i means walking the list.",
     "الـ array بيحط العناصر جنب بعض، فالقراءة بالـ index سريعة بس الإضافة بالنص بطيئة. الـ linked list عبارة عن nodes كل وحدة بتأشر عالتانية، فالإضافة سريعة بس عشان توصلي للعنصر i لازم تمشي عالقائمة.")
prog(["what is binary search", "how does binary search work", "شو هو البحث الثنائي", "كيف بيشتغل binary search"],
     "Binary search finds a value in a sorted list by checking the middle and discarding half each time, so it takes O(log n) steps. It only works when the list is sorted.",
     "البحث الثنائي بلاقي قيمة بقائمة مرتبة: بيفحص النص وبيشيل نص القائمة كل مرة، فبياخد O(log n) خطوات. بيشتغل بس إذا القائمة مرتبة.")
prog(["what is sorting", "which sorting algorithm is best", "bubble sort", "شو هو الترتيب", "احسن خوارزميه ترتيب", "bubble sort شو هو"],
     "Sorting puts items in order. Simple ones (bubble, selection, insertion) are O(n²); efficient ones (merge sort, quick sort) are O(n log n). In practice use the built-in sort: sorted() in Python, Arrays.sort in Java, .sort() in JavaScript, Array.Sort or LINQ OrderBy in C#.",
     "الترتيب بيحط العناصر بالترتيب. الخوارزميات البسيطة (bubble, selection, insertion) هي O(n²)، والسريعة (merge sort, quick sort) هي O(n log n). عملياً استخدمي الـ sort الجاهز: sorted() بـ Python، Arrays.sort بـ Java، .sort() بـ JavaScript، Array.Sort أو OrderBy بـ C#.")
prog(["what is git", "what is github", "git vs github", "شو هو git", "شو الفرق بين git و github", "ليش نستخدم git"],
     "Git is a version-control tool that records snapshots (commits) of your code so you can go back and work in branches. GitHub is a website that hosts Git repositories online for sharing and teamwork.",
     "Git أداة لإدارة النسخ بتسجل لقطات (commits) من كودك عشان ترجعي لورا وتشتغلي بـ branches. وGitHub موقع بيستضيف مستودعات Git أونلاين للمشاركة والشغل الجماعي.")
prog(["basic git commands", "how do i commit", "git add commit push", "اوامر git الاساسيه", "كيف اعمل commit", "شو يعني push"],
     "Typical flow: git status (see changes) → git add file (stage) → git commit -m \"message\" (save a snapshot) → git push (upload to GitHub). git pull downloads others' changes; git checkout -b name makes a branch.",
     "الطريقة المعتادة: git status (شوفي التغييرات) ← git add file (جهزي) ← git commit -m \"message\" (احفظي لقطة) ← git push (ارفعي على GitHub). وgit pull بنزل تغييرات غيرك، وgit checkout -b name بيعمل branch.")
prog(["what is a merge conflict", "how to fix merge conflict", "شو هو merge conflict", "كيف احل conflict"],
     "A merge conflict happens when two branches changed the same lines. Git marks them with <<<<<<< ======= >>>>>>>; choose or combine the lines, delete the markers, then git add and commit.",
     "الـ merge conflict بصير لما فرعين غيروا نفس السطور. Git بيعلمهم بـ <<<<<<< ======= >>>>>>>؛ اختاري أو ادمجي السطور، احذفي العلامات، وبعدين git add وcommit.")
prog(["what is sql", "what is a database", "sql basics", "شو هو sql", "شو هي قاعده البيانات", "اساسيات sql"],
     "A relational database stores data in tables (rows and columns). SQL is the language to use it: SELECT reads, INSERT adds, UPDATE changes, DELETE removes. Tables are linked with keys.",
     "قاعدة البيانات العلائقية بتخزن البيانات بجداول (صفوف وأعمدة). وSQL هي اللغة اللي بنتعامل فيها معها: SELECT للقراءة، INSERT للإضافة، UPDATE للتعديل، DELETE للحذف. والجداول بتترابط بالمفاتيح.")
prog(["how does select work", "sql where clause", "filter rows in sql", "كيف بيشتغل select", "شو يعني where", "كيف افلتر بال sql"],
     "SELECT columns FROM table WHERE condition ORDER BY column; reads the rows that match the condition, sorted. Example idea: SELECT name FROM Students WHERE score >= 70. Hint: start with SELECT * and add WHERE step by step.",
     "SELECT columns FROM table WHERE condition ORDER BY column بيقرأ الصفوف اللي بتحقق الشرط مرتبة. فكرة مثال: SELECT name FROM Students WHERE score >= 70. تلميح: ابدئي بـ SELECT * وضيفي WHERE خطوة خطوة.")
prog(["what is a join", "inner join vs left join", "sql join", "شو هو join", "الفرق بين inner و left join"],
     "A JOIN combines rows from two tables using a related column. INNER JOIN keeps only matching rows; LEFT JOIN keeps every row of the left table and fills missing matches with NULL.",
     "الـ JOIN بيدمج صفوف من جدولين عن طريق عمود مشترك. INNER JOIN بيخلي بس الصفوف المتطابقة، وLEFT JOIN بيخلي كل صفوف الجدول الأيسر وبيحط NULL للي ما إله تطابق.")
prog(["what is a primary key", "foreign key", "primary key vs foreign key", "شو هو primary key", "شو يعني foreign key"],
     "A primary key uniquely identifies each row (like StudentId). A foreign key is a column that points to a primary key in another table (like Enrollments.StudentId), which links the tables.",
     "الـ primary key بيميز كل صف (متل StudentId). والـ foreign key عمود بيأشر على primary key بجدول ثاني (متل Enrollments.StudentId)، وهيك الجداول بترتبط.")
prog(["what is sql injection", "how to prevent sql injection", "شو هو sql injection", "كيف امنع sql injection"],
     "SQL injection is when user input is pasted into a SQL string and changes the query. Prevent it with parameterised queries (or an ORM like Entity Framework), never by joining strings.",
     "الـ SQL injection هو لما مدخلات المستخدم تنلصق جوا جملة SQL وتغير الاستعلام. بنمنعه بالـ parameterised queries (أو ORM متل Entity Framework)، مش بدمج النصوص.")
prog(["what is an api", "what is a rest api", "explain api", "شو يعني api", "شو هو rest api", "اشرحلي ال api"],
     "An API is a set of rules that lets programs talk to each other. A REST API uses HTTP: the client sends a request to a URL with a method (GET, POST, PUT, DELETE) and gets a response, usually JSON.",
     "الـ API مجموعة قواعد بتخلي البرامج تحكي مع بعض. والـ REST API بيستخدم HTTP: الـ client بيبعت طلب لرابط مع method (GET, POST, PUT, DELETE) وبيرجعله رد، غالباً JSON.")
prog(["what is http", "http methods", "get vs post", "شو هو http", "الفرق بين get و post", "شو هي http methods"],
     "HTTP is the protocol of the web. GET reads data, POST creates or sends data, PUT/PATCH updates, DELETE removes. GET should not change anything on the server.",
     "HTTP هو بروتوكول الويب. GET بيقرأ، POST بيضيف أو بيبعت بيانات، PUT/PATCH بيعدل، DELETE بيحذف. والـ GET ما لازم يغير إشي على السيرفر.")
prog(["what are http status codes", "what does 404 mean", "what is error 500", "what is 401", "شو يعني 404", "شو يعني 500", "رموز الحاله"],
     "Status codes: 200 OK, 201 Created, 400 bad request, 401 not signed in, 403 not allowed, 404 not found, 429 too many requests, 500 server error. 4xx = the request's problem, 5xx = the server's problem.",
     "رموز الحالة: 200 تمام، 201 انعمل، 400 طلب غلط، 401 مش مسجل دخول، 403 مش مسموح، 404 مش موجود، 429 طلبات كثير، 500 خطأ بالسيرفر. 4xx مشكلة بالطلب، و5xx مشكلة بالسيرفر.")
prog(["what is json", "json format", "شو هو json", "شكل json"],
     "JSON is a text format for data: objects in { } with \"key\": value pairs, arrays in [ ], strings in double quotes, numbers, true/false and null. APIs use it to exchange data.",
     "JSON صيغة نصية للبيانات: objects بين { } فيها \"key\": value، ومصفوفات بين [ ]، ونصوص بعلامات تنصيص مزدوجة، وأرقام، وtrue/false وnull. الـ APIs بتستخدمه لتبادل البيانات.")
prog(["what is frontend and backend", "frontend vs backend", "what is full stack", "شو الفرق بين فرونت اند وباك اند", "شو يعني full stack", "شو هو الباك اند"],
     "The front end is what runs in the browser (HTML, CSS, JavaScript). The back end runs on the server (here ASP.NET Core with C#) and handles data, security and the database. Full stack means working on both.",
     "الـ front end هو اللي بيشتغل بالمتصفح (HTML, CSS, JavaScript). والـ back end بيشتغل على السيرفر (هون ASP.NET Core بـ C#) وبيتعامل مع البيانات والحماية وقاعدة البيانات. وFull stack يعني بتشتغلي على الاثنين.")
prog(["what is mvc", "model view controller", "explain mvc pattern", "شو هو mvc", "اشرحلي model view controller"],
     "MVC splits an app into Model (data and rules), View (what the user sees) and Controller (receives the request, uses the model, picks the view). CodeMentor's back end uses ASP.NET Core MVC.",
     "الـ MVC بيقسم التطبيق لـ Model (البيانات والقواعد)، View (اللي بيشوفه المستخدم)، وController (بيستقبل الطلب، بيستخدم الـ model، وبيختار الـ view). والـ back end تبع CodeMentor مبني بـ ASP.NET Core MVC.")
prog(["what is html", "what is css", "html vs css", "شو هو html", "شو هو css", "الفرق بين html و css"],
     "HTML gives a page its structure (headings, paragraphs, links, forms). CSS gives it style (colours, sizes, layout). JavaScript adds behaviour.",
     "الـ HTML بيعطي الصفحة هيكلها (عناوين، فقرات، روابط، فورمات). والـ CSS بيعطيها الشكل (ألوان، أحجام، ترتيب). والـ JavaScript بيضيف التفاعل.")
prog(["how do i debug my code", "debugging tips", "how to find a bug", "كيف اعمل debug", "كيف الاقي الغلط بالكود", "نصايح للديباغ"],
     "1) Read the error message: type, message and line. 2) Reproduce with a tiny input. 3) Print values (or use breakpoints) before the failing line. 4) Change one thing at a time. 5) Explain the code line by line out loud (rubber duck).",
     "1) اقري رسالة الخطأ: النوع والرسالة والسطر. 2) جربي بمدخل صغير. 3) اطبعي القيم (أو استخدمي breakpoints) قبل السطر اللي فيه المشكلة. 4) غيري إشي واحد كل مرة. 5) اشرحي الكود سطر سطر بصوت عالي (rubber duck).")
prog(["what is a breakpoint", "how to use the debugger", "شو هو breakpoint", "كيف استخدم الديباغر"],
     "A breakpoint pauses the program at a line so you can inspect variables and step through line by line. In Visual Studio click left of the line number (or F9), then run with F5.",
     "الـ breakpoint بيوقف البرنامج عند سطر عشان تشوفي قيم المتغيرات وتمشي سطر سطر. بـ Visual Studio اكبسي على يسار رقم السطر (أو F9) وشغلي بـ F5.")
prog(["what is an algorithm", "explain algorithm", "شو يعني خوارزميه", "شو هي الخوارزميه"],
     "An algorithm is a clear list of steps that solves a problem, like a recipe. Good algorithms are correct, finish, and are efficient. Hint: write the steps in plain words before coding.",
     "الخوارزمية قائمة خطوات واضحة بتحل مشكلة، متل وصفة الطبخ. الخوارزمية المنيحة صحيحة، بتخلص، وفعالة. تلميح: اكتبي الخطوات بكلام عادي قبل الكود.")
prog(["what is pseudocode", "شو هو pseudocode", "الكود الوهمي"],
     "Pseudocode describes an algorithm in plain, code-like steps without the exact syntax of a language. It helps you plan before coding.",
     "الـ pseudocode بيوصف الخوارزمية بخطوات بسيطة شبه الكود بدون قواعد لغة معينة. بساعدك تخططي قبل ما تكتبي.")
prog(["what is a compiler", "compiled vs interpreted", "what is an interpreter", "شو هو الكومبايلر", "الفرق بين compiled و interpreted"],
     "A compiler translates the whole program before it runs (C, C++, and Java/C# to bytecode). An interpreter runs it statement by statement (Python, JavaScript in principle). Compiled languages report many errors before running.",
     "الـ compiler بيترجم البرنامج كله قبل ما يشتغل (C وC++، وJava وC# لـ bytecode). والـ interpreter بيشغله جملة جملة (Python وJavaScript مبدئياً). اللغات المترجمة بتطلع أخطاء كثير قبل التشغيل.")
prog(["what is a variable scope", "local vs global variable", "شو يعني scope", "الفرق بين local و global"],
     "Scope is where a name can be used. A variable made inside a function is local to it; a global one is visible everywhere. Prefer passing values as parameters over global variables.",
     "الـ scope هو المكان اللي بنقدر نستخدم فيه الاسم. المتغير اللي ينعمل جوا دالة محلي إلها، والـ global بيبين بكل مكان. الأفضل تمرري القيم كباراميترات بدل المتغيرات العامة.")
prog(["what is the difference between == and ===", "== vs === in javascript", "الفرق بين == و ===", "شو يعني ==="],
     "In JavaScript, === compares value and type with no conversion (5 === \"5\" is false). == converts types first (5 == \"5\" is true). Use === by default.",
     "بـ JavaScript، الـ === بيقارن القيمة والنوع بدون تحويل (5 === \"5\" بتطلع false). والـ == بيحول الأنواع أول (5 == \"5\" بتطلع true). استخدمي === دايماً.")
prog(["difference between list and tuple", "list vs tuple python", "الفرق بين list و tuple", "شو هو tuple"],
     "A Python list [1, 2] can change (append, remove). A tuple (1, 2) cannot change after it is made, so it is safe for fixed data and can be a dictionary key.",
     "الـ list بـ Python [1, 2] بتتغير (append, remove). والـ tuple (1, 2) ما بتتغير بعد ما تنعمل، فهي آمنة للبيانات الثابتة وبتنفع تكون key بالـ dictionary.")
prog(["difference between is and == in python", "python is vs ==", "الفرق بين is و == ببايثون"],
     "== checks if two values are equal; is checks if they are the same object in memory. Use is only for None (x is None).",
     "الـ == بيفحص إذا القيمتين متساويات، والـ is بيفحص إذا هم نفس الـ object بالذاكرة. استخدمي is بس مع None (x is None).")
prog(["what is a list comprehension", "list comprehension python", "شو هو list comprehension"],
     "A list comprehension builds a list in one line: [x * 2 for x in numbers if x > 0]. It reads: for each x in numbers, if x > 0, keep x * 2.",
     "الـ list comprehension بيبني قائمة بسطر واحد: [x * 2 for x in numbers if x > 0]. بتنقرأ: لكل x بـ numbers، إذا x > 0، خلي x * 2.")
prog(["what is a lambda", "lambda function", "arrow function javascript", "شو هي lambda", "شو هي arrow function"],
     "A lambda (anonymous function) is a short function without a name: lambda x: x * 2 (Python), x => x * 2 (JavaScript, C#). Useful as an argument, for example to sort or map.",
     "الـ lambda دالة قصيرة بدون اسم: lambda x: x * 2 (Python)، وx => x * 2 (JavaScript وC#). مفيدة لما نمررها لدالة ثانية، مثلاً للترتيب أو الـ map.")
prog(["what is async await", "what is a promise", "asynchronous programming", "شو يعني async", "شو هو promise", "البرمجه غير المتزامنه"],
     "Asynchronous code starts slow work (a network call, a file) without freezing the program. A Promise (JavaScript) or Task (C#) represents the future result; await pauses that function until it is ready while the rest keeps running.",
     "الكود غير المتزامن بيبلش شغل بطيء (طلب على النت، ملف) بدون ما يجمد البرنامج. الـ Promise (JavaScript) أو Task (C#) بيمثل النتيجة الجاية، والـ await بيوقف الدالة لحد ما تجهز والباقي بضل شغال.")
prog(["what is exception handling", "try catch", "try except python", "شو هو try catch", "كيف اتعامل مع الاخطاء", "شو يعني exception"],
     "Exception handling catches errors so the program can react: try { ... } catch (e) { ... } in Java, C#, JavaScript; try: ... except ValueError: ... in Python. Catch only errors you expect and can handle, and keep the message useful.",
     "التعامل مع الاستثناءات بيمسك الأخطاء عشان البرنامج يتصرف: try { ... } catch (e) { ... } بـ Java وC# وJavaScript، وtry: ... except ValueError: ... بـ Python. امسكي بس الأخطاء المتوقعة اللي بتعرفي تتصرفي معها.")
prog(["what is null", "null vs undefined", "what is none in python", "شو يعني null", "الفرق بين null و undefined", "شو هو None"],
     "null / None means 'no value'. In JavaScript, undefined means a variable or property was never set, while null is set on purpose. Using a method on them causes errors, so check first.",
     "null أو None يعني 'ما في قيمة'. بـ JavaScript، الـ undefined يعني المتغير أو الخاصية ما انحطلها قيمة أبداً، والـ null انحطت عن قصد. استدعاء دالة عليهم بيعمل خطأ، فافحصي أول.")
prog(["what is a string", "string methods", "شو هو السترنج", "دوال النصوص"],
     "A string is text in quotes. Common operations: length, upper/lower case, split into parts, join, replace, and find a substring. Strings are immutable in Python, Java, C# and JavaScript: methods return a new string.",
     "الـ string هو نص بين علامات تنصيص. عمليات شائعة: الطول، تكبير وتصغير الحروف، التقسيم split، الدمج join، الاستبدال replace، والبحث. النصوص ما بتتغير (immutable) بـ Python وJava وC# وJavaScript، فالدوال بترجع نص جديد.")
prog(["what is the difference between parameter and argument", "parameter vs argument", "الفرق بين parameter و argument"],
     "A parameter is the name in the function definition (def greet(name)); an argument is the actual value you pass when calling it (greet(\"Lujain\")).",
     "الـ parameter هو الاسم بتعريف الدالة (def greet(name))، والـ argument هو القيمة اللي بتمرريها وقت الاستدعاء (greet(\"Lujain\")).")
prog(["what is break and continue", "break vs continue", "شو الفرق بين break و continue"],
     "break leaves the loop immediately; continue skips the rest of this round and goes to the next one.", "الـ break بيطلع من الحلقة فوراً، والـ continue بيتخطى باقي الدورة الحالية وبيروح للدورة اللي بعدها.")
prog(["what is a set", "set vs list", "شو هو set", "الفرق بين set و list"],
     "A set keeps unique items with no order; checking membership is fast. Use it to remove duplicates or test 'is x in here?'.",
     "الـ set بيخزن عناصر بدون تكرار وبدون ترتيب، وفحص إذا العنصر موجود سريع. استخدميه لشيل التكرار أو لسؤال 'x موجود؟'.")
prog(["what is linq", "linq in c#", "شو هو linq"],
     "LINQ lets C# query collections and databases with methods like Where (filter), Select (transform), OrderBy (sort), First and Count. Entity Framework turns LINQ into SQL.",
     "الـ LINQ بخلي C# يستعلم على المجموعات وقواعد البيانات بدوال متل Where (فلترة)، Select (تحويل)، OrderBy (ترتيب)، First وCount. وEntity Framework بيحول LINQ لـ SQL.")
prog(["what is entity framework", "what is an orm", "شو هو entity framework", "شو يعني orm"],
     "An ORM maps database tables to classes so you work with objects instead of writing SQL by hand. Entity Framework Core is the ORM CodeMentor uses with SQL Server; migrations change the database schema step by step.",
     "الـ ORM بيربط جداول قاعدة البيانات بكلاسات عشان تشتغلي على objects بدل ما تكتبي SQL بإيدك. وEntity Framework Core هو الـ ORM اللي CodeMentor بيستخدمه مع SQL Server، والـ migrations بتعدل شكل قاعدة البيانات خطوة خطوة.")
prog(["what is machine learning", "explain machine learning", "شو هو تعلم الاله", "اشرحلي machine learning"],
     "Machine learning lets a program learn patterns from examples instead of hand-written rules. You train a model on labelled data, check it on data it has not seen (test set), and measure it with metrics like accuracy and F1.",
     "تعلم الآلة بيخلي البرنامج يتعلم أنماط من أمثلة بدل قواعد مكتوبة باليد. بتدربي موديل على داتا معنونة، بتفحصيه على داتا ما شافها (test set)، وبتقيسيه بمقاييس متل accuracy وF1.")
prog(["what is overfitting", "overfitting vs underfitting", "شو هو overfitting"],
     "Overfitting is when a model memorises the training data and does badly on new data. Underfitting is when it is too simple to learn the pattern. Check with a held-out test set or cross-validation.",
     "الـ overfitting لما الموديل يحفظ داتا التدريب وما يزبط على داتا جديدة. والـ underfitting لما يكون بسيط زيادة وما يتعلم النمط. بنفحص بـ test set منفصل أو cross-validation.")
prog(["what is accuracy and f1 score", "precision and recall", "what is a confusion matrix", "شو يعني f1", "شو هي confusion matrix", "الفرق بين precision و recall"],
     "Accuracy = share of correct predictions. Precision = of the items predicted as X, how many were X. Recall = of the real X items, how many were found. F1 = the balance of precision and recall. A confusion matrix shows, for each true class, what the model predicted.",
     "الـ Accuracy نسبة التوقعات الصح. الـ Precision: من اللي توقعناهم X، قديش منهم فعلاً X. الـ Recall: من الـ X الحقيقيين، قديش لقينا. والـ F1 توازن بين الاثنين. والـ confusion matrix بتوري لكل صنف حقيقي شو توقع الموديل.")
prog(["what is tf-idf", "explain tf idf", "شو هو tf-idf"],
     "TF-IDF turns text into numbers: a word counts more if it appears often in this text (TF) and less if it appears in many texts (IDF). This assistant uses TF-IDF features to understand questions and search the lessons.",
     "الـ TF-IDF بيحول النص لأرقام: الكلمة بتاخد وزن أكبر إذا تكررت بهاد النص (TF) وأقل إذا موجودة بنصوص كثير (IDF). هاد المساعد بيستخدم TF-IDF عشان يفهم الأسئلة ويدور بالدروس.")
prog(["what is logistic regression", "شو هو logistic regression"],
     "Logistic regression is a classification model: it weighs the input features, adds them up and turns the score into a probability with the sigmoid function. CodeMentor's risk model and this assistant's intent model use it.",
     "الـ logistic regression موديل تصنيف: بيعطي وزن لكل ميزة، بيجمعهم، وبيحول النتيجة لاحتمال بدالة sigmoid. موديل الخطر بـ CodeMentor وموديل فهم الأسئلة بهاد المساعد بيستخدموه.")
prog(["what is onnx", "شو هو onnx"],
     "ONNX is an open format for trained models. CodeMentor trains its models in Python (scikit-learn), exports them to ONNX and runs them in the C# server with ONNX Runtime.",
     "الـ ONNX صيغة مفتوحة للموديلات المتدربة. CodeMentor بيدرب موديلاته بـ Python (scikit-learn)، بيصدرها ONNX، وبيشغلها بسيرفر C# بـ ONNX Runtime.")
prog(["what is clean code", "how to write clean code", "code style tips", "كيف اكتب كود نظيف", "شو هو clean code"],
     "Clean code is easy to read: clear names, small functions that do one thing, no repeated code, consistent formatting and comments that explain why (not what).",
     "الكود النظيف سهل القراءة: أسماء واضحة، دوال صغيرة كل وحدة بتعمل إشي واحد، بدون تكرار، تنسيق ثابت، وتعليقات بتشرح ليش مش شو.")
prog(["how do i become a better programmer", "how to learn programming fast", "tips for learning to code", "كيف اصير مبرمج شاطر", "كيف اتعلم برمجه بسرعه", "نصايح لتعلم البرمجه"],
     "Code a little every day, type examples yourself instead of copying, build small projects, read error messages carefully, and explain what you learned to someone else. Your study plan helps you keep a daily rhythm.",
     "برمجي شوي كل يوم، اكتبي الأمثلة بإيدك بدل النسخ، اعملي مشاريع صغيرة، اقري رسائل الأخطاء منيح، واشرحي اللي تعلمتيه لحدا ثاني. وخطة الدراسة بتساعدك تحافظي على روتين يومي.")
prog(["which programming language should i learn first", "best language for beginners", "python or java", "شو اول لغه اتعلمها", "احسن لغه للمبتدئين", "بايثون ولا جافا"],
     "Python is a great first language: simple syntax and quick results. JavaScript if you want websites. Java or C# if you want strongly typed languages used in large apps. The ideas (variables, conditions, loops, functions) transfer between them.",
     "الـ Python لغة أولى ممتازة: قواعدها بسيطة ونتائجها سريعة. JavaScript إذا بدك مواقع. Java أو C# إذا بدك لغات typed مستخدمة بتطبيقات كبيرة. والأفكار (متغيرات، شروط، حلقات، دوال) بتنتقل بين اللغات.")
prog(["what is the difference between java and javascript", "java vs javascript", "الفرق بين جافا وجافاسكربت"],
     "Despite the names they are different languages. Java is compiled and statically typed, used for apps and back ends. JavaScript runs in browsers (and Node.js) and is dynamically typed.",
     "رغم الأسماء هم لغتين مختلفات. Java مترجمة وأنواعها ثابتة، بتنستخدم للتطبيقات والـ back end. وJavaScript بتشتغل بالمتصفح (وNode.js) وأنواعها ديناميكية.")
prog(["what is typescript", "typescript vs javascript", "شو هي typescript"],
     "TypeScript is JavaScript with types. You write let age: number = 20 and the compiler catches type mistakes before running, then converts it to JavaScript.",
     "الـ TypeScript هي JavaScript مع أنواع. بتكتبي let age: number = 20 والـ compiler بيمسك أخطاء الأنواع قبل التشغيل، وبعدين بيحولها لـ JavaScript.")
prog(["what is a pointer", "pointers in c", "شو هو pointer", "المؤشرات بلغه سي"],
     "In C and C++, a pointer stores the memory address of a value: int *p = &x; *p reads x. Pointers allow arrays, dynamic memory and passing by reference, but a wrong pointer crashes the program.",
     "بـ C وC++، الـ pointer بيخزن عنوان قيمة بالذاكرة: int *p = &x و*p بتقرأ x. المؤشرات بتسمح بالمصفوفات والذاكرة الديناميكية والتمرير بالمرجع، بس المؤشر الغلط بيوقع البرنامج.")
prog(["pass by value vs pass by reference", "value type vs reference type", "الفرق بين by value و by reference"],
     "Pass by value copies the value, so changes inside the function do not affect the original. With references (objects, lists, arrays) the function gets a reference to the same object, so changing its contents is visible outside.",
     "التمرير بالقيمة بينسخ القيمة، فالتغيير جوا الدالة ما بأثر عالأصل. ومع المراجع (objects, lists, arrays) الدالة بتاخد مرجع لنفس الـ object، فتعديل محتواه بيبين برا.")
prog(["what is unit testing", "why write tests", "شو هو unit test", "ليش نكتب تستات"],
     "A unit test runs a small piece of code with known input and checks the output automatically. Tests catch mistakes early and let you change code safely. CodeMentor's back end has over 130 xUnit tests.",
     "الـ unit test بيشغل جزء صغير من الكود بمدخل معروف وبيفحص الناتج لحاله. التستات بتمسك الأخطاء بدري وبتخليكي تعدلي الكود بأمان. الـ back end تبع CodeMentor فيه أكثر من 130 تست xUnit.")
prog(["what is authentication", "authentication vs authorization", "شو الفرق بين authentication و authorization"],
     "Authentication checks who you are (sign in). Authorization checks what you may do (a student cannot open admin pages). CodeMentor checks both on the server for every request.",
     "الـ Authentication بيتأكد مين إنتِ (تسجيل الدخول). والـ Authorization بيتأكد شو مسموحلك (الطالب ما بيقدر يفتح صفحات الأدمن). وCodeMentor بيفحص الاثنين على السيرفر بكل طلب.")
prog(["what is hashing", "why hash passwords", "hashing vs encryption", "شو يعني hashing", "ليش نعمل hash للباسورد"],
     "Hashing turns a password into a fixed fingerprint that cannot be reversed; the server stores only the hash and compares hashes at sign-in. Encryption can be reversed with a key. CodeMentor hashes passwords with scrypt.",
     "الـ hashing بيحول الباسورد لبصمة ثابتة ما بترجع، والسيرفر بيخزن البصمة بس وبيقارن البصمات وقت الدخول. أما التشفير بنقدر نرجعه بمفتاح. وCodeMentor بيعمل hash للباسوردات بـ scrypt.")
prog(["what is csrf", "what is xss", "web security basics", "شو هو csrf", "شو هو xss", "اساسيات حمايه المواقع"],
     "XSS is when a site shows user input as code; prevent it by encoding output. CSRF is when another site makes your browser send a request; prevent it with CSRF tokens and same-site cookies. CodeMentor uses both protections.",
     "الـ XSS لما الموقع يعرض مدخلات المستخدم ككود، وبنمنعه بترميز المخرجات. والـ CSRF لما موقع ثاني يخلي متصفحك يبعت طلب، وبنمنعه بـ CSRF tokens وcookies من نفس الموقع. وCodeMentor بيستخدم الحمايتين.")
prog(["what is a framework", "library vs framework", "شو هو framework", "الفرق بين library و framework"],
     "A library is code you call when you need it. A framework calls your code and gives the app its structure (ASP.NET Core, Django, React). You fill in the parts it asks for.",
     "الـ library كود بتناديه وقت ما بدك. والـ framework هو اللي بينادي كودك وبيعطي التطبيق هيكله (ASP.NET Core, Django, React)، وإنتِ بتعبي الأجزاء اللي بيطلبها.")
prog(["what is an ide", "best code editor", "vs code vs visual studio", "شو هو ide", "احسن محرر كود"],
     "An IDE is an editor with tools to run, debug and test code. Visual Studio is great for C# / ASP.NET; VS Code is light and works for most languages.",
     "الـ IDE محرر فيه أدوات للتشغيل والـ debug والتستات. Visual Studio ممتاز لـ C# وASP.NET، وVS Code خفيف وبينفع لمعظم اللغات.")
# ---------------------------------------------------------------- write
out = Path(__file__).parent / "data" / "my_answers.csv"
import sys
if out.exists() and "--force" not in sys.argv:
    sys.exit("data/my_answers.csv already exists (it may hold your own edits). Run with --force to overwrite it with the starter set.")
with open(out, "w", newline="", encoding="utf-8-sig") as f:       # utf-8 with BOM so Excel shows Arabic correctly
    w = csv.writer(f)
    w.writerow(["questions", "answer_en", "answer_ar", "topic", "role", "intent", "link"])
    for topic, role, intent, link, q, en, ar in E:
        w.writerow([q, en, ar, topic, role, intent, link])
print(f"my_answers.csv: {len(E)} answers, {sum(len(e[4].split(' | ')) for e in E)} question phrasings")
