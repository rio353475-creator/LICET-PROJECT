import fs from "node:fs";
import path from "node:path";
import type { PaperAiAnalysis } from "./store.ts";

export type SeedPaperSpec = {
  seedKey: string;
  assetFileName: string;
  storedPdfName: string;
  subject: string;
  dept: string;
  sem: number;
  type: "Internal" | "Semester" | "Full year";
  year: number;
  assignedBy: string;
  aiAnalysis: PaperAiAnalysis;
  questions: string[];
};

const ANALYZED_AT = "2026-12-30T12:00:00.000Z";

export const SEEDED_PDF_PAPERS: SeedPaperSpec[] = [
  {
    seedKey: "CS6101_AM_2019",
    assetFileName: "CS61012018AM2019_d406e1eb.pdf",
    storedPdfName: "CS6101_Apr_May_2019_CSE_Sem1.pdf",
    subject: "CS6101 Programming with C",
    dept: "Computer Science and Engineering",
    sem: 1,
    type: "Semester",
    year: 2019,
    assignedBy: "Portal Admin (CSE Vault)",
    aiAnalysis: {
      summary:
        "Anna University Regulation 2018 (RUSA) CS6101 Programming with C paper (Apr/May 2019, 100 Marks, 3 Hours). Combines 10 concise 2-mark code-tracing & syntax questions in Part A, 10 eight-mark problem-solving pairs in Part B (answer any 8), and 2 eight-mark Part C programming & debugging problems.",
      keyTopics: [
        "C Operators & Control Flow",
        "Arrays & Null-Terminated Strings",
        "Functions & Recursion",
        "Pointers & Dynamic Memory (malloc)",
        "Structures, Unions & Enums",
        "Preprocessor Directives & File Handling",
      ],
      repeatedPatterns: [
        "Code-output prediction and dangling semicolon / operator-precedence traps appear heavily in Part A.",
        "Recursive factorial, pointer arithmetic *(p+1), and dynamic memory allocation with malloc are core 8-mark favorites.",
        "Part C reliably tests debugging syntax errors and array/loop programming without library shortcuts.",
      ],
      analyzedAt: ANALYZED_AT,
    },
    questions: [
      "What is the exact command you need to type to copy a file A to a file B? (Or the exact steps you need to take, if a mouse is used.)",
      "Give examples to show the difference between \"<\" and \"<=\" operators.",
      "What does the following print? int i=5; if (i>3) printf(\"i > 3\\n\"); else; printf(\"i <= 3\\n\");",
      "Write the while loop which will count the number of occurrences of a given integer \"m\" in an integer array which has \"n\" integers.",
      "What is the value in variable n after the following: #define SIZE 5; int n = SIZE;?",
      "Consider the following program segment: int a[3]; int k, *p; a[0]=1; a[1]=2; a[2]=3; p=a; k = *(p+1); What will be the value of k?",
      "Declare a structure to store student roll number, age, and marks in mathematics, physics, and chemistry.",
      "What is the function which has to be used before you use the function fread to read from a file?",
      "Give examples of postfix and prefix operators.",
      "Give an example of using #include.",
      "(i) What are the different keys used while editing a C program and what does each one do? (ii) Describe the connection between a variable and a memory address.",
      "(i) Write a complete C program which accepts an integer from the user, adds 2 to it, and displays both values. (ii) Explain what / and % do on integers i and j, and give the expression to recover i from m=i/j, r=i%j, and j.",
      "(i) What is the difference between while and do-while? Give an example and explain. (ii) Show using an example how an enum can be used instead of a #define.",
      "(i) Declare an array of 3 integers, assign values, and display all 3 elements using a single printf. (ii) Declare a char array with 'a', 'b', 'c', and '\\0'; explain what happens when you call printf(\"s\");.",
      "(i) Trace the values printed by main() calling add(i,j) with i=5, j=6 where i=i+j; j=i-j; return (i+j). (ii) Explain what happens in the program segment calling mul(i,j,k) with mismatched parameter count.",
      "(i) Declare small int and char arrays with pointers int *p and char *q; explain what *p, *q, *(p+1), and *(q+1) display. (ii) Find the length of a string, use malloc to allocate space, copy the string, and print both strings.",
      "(i) Declare an array of structures (reg no, birth day, month, year), read input, and count students born in a given year. (ii) Give examples of union and structure and show the difference in their usage.",
      "(i) Show the program after preprocessing (#define DEBUG, #ifdef DEBUG, #ifdef OPTIMIZE). (ii) Compare two files passed via command line arguments and display whether they are the same or different.",
      "(i) What is displayed after i=3; printf(\"Result: %d\\n\", (i>0) ? 1 : 0);? (ii) Give examples showing the difference between break and continue statements.",
      "(i) Write a C program to multiply corresponding elements of two arrays into a third array and display all three arrays. (ii) Trace printf(\"Factorial of %d is %d\\n\", i, fact(i)); for i=5.",
      "(i) Find any four errors in the #include (stdio.h) void main() program segment. (ii) State the errors displayed for int i,i; and int i; j=5;.",
      "(i) Write a complete C program to check whether an entered integer is positive or negative. (ii) Write a complete C program to read positive integers until a negative number is entered, then display them in reverse order.",
    ],
  },
  {
    seedKey: "CS6101_ND_2024",
    assetFileName: "CS_6101_NOV_DEC_2024_ed11325f.pdf",
    storedPdfName: "CS6101_Nov_Dec_2024_CSE_Sem1.pdf",
    subject: "CS6101 Programming with C",
    dept: "Computer Science and Engineering",
    sem: 1,
    type: "Semester",
    year: 2024,
    assignedBy: "Portal Admin (CSE Vault)",
    aiAnalysis: {
      summary:
        "Anna University End Semester Examination (Nov/Dec 2024) for CS6101 Programming with C (RUSA R-2018, 100 Marks). Tests foundational C compilation pipeline, looping & series summation, array sorting, call-by-value/reference functions, pointers, dynamic memory allocation, and menu-driven structure & binary file handling.",
      keyTopics: [
        "Compilation Steps & Header Files",
        "Operator Precedence & Control Loops",
        "2D Arrays & Array Searching/Sorting",
        "Recursion & Parameter Passing",
        "Strings Without Library Functions",
        "Dynamic Memory Allocation & Binary Files",
      ],
      repeatedPatterns: [
        "Loop comparison (while vs do-while), recursive factorial, pointers, enum datatype, and preprocessor directives repeat directly across 2019, 2024, and 2025.",
        "Part B strongly favors full C programs (nested-loop patterns, series sum, second-largest element, swapping using pointers).",
        "Part C centers on real-world menu-driven structures with malloc and character-by-character file operations.",
      ],
      analyzedAt: ANALYZED_AT,
    },
    questions: [
      "What are the main steps involved in executing a program from source code to running application?",
      "State any four special features of C language.",
      "What is the purpose of the conditional operator (?:) in programming?",
      "What is the role of header files in C language?",
      "Predict the output: int arr[] = {10, 20, 30, 40, 50}; int *ptr = arr; printf(\"%d %d %d\\n\", *ptr, *(ptr + 2), *(arr + 4));",
      "How does a do-while loop differ from a while loop?",
      "Write a code snippet to declare a 2x3 multi-dimensional array and initialize it with values.",
      "State how a pointer variable differs from a normal variable.",
      "Write a function in C to calculate the factorial of a number using recursion.",
      "What is enumerated datatype?",
      "(i) What is meant by precedence and associativity of operators in C? Explain with an example. (ii) Exemplify the use of 'break' and 'continue' statements in C with suitable examples.",
      "(i) Explain how logical relationship is checked in C program. (ii) What are formatted input and output statements in C? Give suitable examples.",
      "(i) How do you store and access elements in a multi-dimensional array? Provide an example. (ii) Write a C program to print the Floyd's triangle (1 / 2 3 / 4 5 6 / 7 8 9 10) using nested loops.",
      "(i) Write a C program to print the sum of the series x - x^3/3! + x^5/5! - ... up to n terms. (ii) Write a C program to find and print the factorial of the first 'n' numbers that are not divisible by 2 or 3.",
      "Write a C program to sort the given list of elements and to find the second largest element in an array.",
      "Explain in detail how data is passed to a function by writing a function that takes a decimal number and base as arguments and returns the equivalent number in the given base.",
      "(i) Explain the use of string operators/functions in C with examples. (ii) Write a program that uses a function to concatenate a string to the end of another string without using any library function.",
      "Explain in detail about pointers in C and write a program to swap two numbers using pointers.",
      "Write a C program to find the maximum and minimum elements in a sorted array by passing the array pointer to a subroutine.",
      "Explain the use of various pre-processor directives with suitable examples.",
      "Brief about how files are handled in C programs with appropriate formats.",
      "Discuss in detail about dynamic memory allocation functions in C with examples.",
      "Write a C program using structures and dynamic memory allocation to store 'n' books with a menu to: (a) display min and max priced books, (b) sort alphabetically by title, (c) display by genre.",
      "Discuss how binary files are created and managed in C with a program to create source and destination files, copy character by character till EOF, and delete the source file.",
    ],
  },
  {
    seedKey: "CS6101_AM_2025",
    assetFileName: "CS_6101_APR_MAY_2025_64a7dac4.pdf",
    storedPdfName: "CS6101_Apr_May_2025_CSE_Sem1.pdf",
    subject: "CS6101 Programming with C",
    dept: "Computer Science and Engineering",
    sem: 1,
    type: "Semester",
    year: 2025,
    assignedBy: "Portal Admin (CSE Vault)",
    aiAnalysis: {
      summary:
        "Anna University End Semester Examination (April/May 2025) for CS6101 Programming with C (Regulation 2018, 100 Marks). Structured tabular layout covering C datatypes, pointer dereferencing, loops, arrays & matrices, user-defined functions, string vowels, binary search, selection sort, and electricity billing.",
      keyTopics: [
        "Preprocessor Directives & Datatypes",
        "Prefix vs Postfix Increment (++a vs a++)",
        "Arrays, Matrix Multiplication & Binary Search",
        "Call by Reference & User-Defined Functions",
        "Structures, Unions & Text File I/O",
        "Selection Sort & Applied Conditional Logic",
      ],
      repeatedPatterns: [
        "Prefix vs postfix operators, structures vs unions, recursive factorial, and swap using pointers appear consistently across 2019, 2024, and 2025 papers.",
        "Part B highlights classic algorithms: prime check, binary search, vowel count, matrix product, and pointer sum/mean.",
        "Part C evaluates full end-to-end programs (slab-based electricity bill calculation and selection sort algorithm + code).",
      ],
      analyzedAt: ANALYZED_AT,
    },
    questions: [
      "What are Preprocessor directives?",
      "What are the differences between '++a' and 'a++'?",
      "List the different datatypes with their size and range of values in 'C'.",
      "What is the output of: int a=30, b=10, c=15, d=5; int e = a+b*c/d; printf(\"Output=%d\\n\",e);?",
      "List any four functions that are performed on characters.",
      "Show how for loop is used in a 'C' program with an example.",
      "What is the output of: char *p; p=\"UNIVERSITY\"; printf(\"%d\", *&*p);?",
      "How do you declare arrays in 'C' programming?",
      "What is the use of structures in 'C'?",
      "Distinguish between Structures and Unions.",
      "Write a 'C' program to find the factorial of a number using recursion.",
      "Write a program in 'C' using functions to swap two numbers with global variables and call by reference.",
      "Explain different types of loops in 'C' with syntax and examples.",
      "Explain how a single-dimension and two-dimension arrays are declared and initialized.",
      "What is a function? Explain different classifications of user-defined functions based on types of arguments and return type with examples.",
      "Explain string manipulation library functions with their syntaxes. Write a program to count the number of vowels in a string.",
      "Write a 'C' program using function to check whether the given number is 'Prime' or not.",
      "Write an algorithm and develop a 'C' program to search an integer N in an array using binary searching technique.",
      "Write a program in 'C' to find the sum and mean of all elements in an array using pointers.",
      "Write a 'C' program to create a text file, store and retrieve text from the file.",
      "Write a 'C' program using structures to read, write, compute average marks, and display students scoring above and below average for a class of N students.",
      "Write a 'C' program to print the product of given two matrices.",
      "An electricity board charges: first 200 units 80 paise/unit, next 100 units 90 paise/unit, beyond 300 units Rs 1/unit, minimum Rs 100 meter charge, plus 15% surcharge if total exceeds Rs 400. Write a C program to read user name and units consumed and print charges.",
      "Write an algorithm and develop a 'C' program that reads N integer numbers and arranges them in ascending order using selection sort.",
    ],
  },
  {
    seedKey: "PH6151_ND_2025",
    assetFileName: "PH6151_NOV_DEC_2025_1997aa2e.pdf",
    storedPdfName: "PH6151_Nov_Dec_2025_CSE_Sem1.pdf",
    subject: "PH6151 Engineering Physics",
    dept: "Computer Science and Engineering",
    sem: 1,
    type: "Semester",
    year: 2025,
    assignedBy: "Portal Admin (CSE Vault)",
    aiAnalysis: {
      summary:
        "Anna University End Semester Examination (Nov/Dec 2025) for PH6151 Engineering Physics (Regulation 2018 - RUSA, CSE Semester I, 100 Marks). Covers elasticity & bending of beams, SHM, ultrasonics, thermal conductivity, optics/interferometry, fiber optics, quantum mechanics, and semiconductor physics.",
      keyTopics: [
        "Elasticity, Bending Moment & Young's Modulus",
        "Simple Harmonic Motion & Torsional Pendulum",
        "Ultrasonics (Magnetostriction & Detection)",
        "Thermal Conductivity (Forbes' Method)",
        "Wave Optics (Newton's Rings & Michelson Interferometer)",
        "Fiber Optics, Quantum Mechanics & Semiconductor Lasers",
      ],
      repeatedPatterns: [
        "Derivations carry full 8-mark weightage: bending moment, non-uniform bending, torsional couple, density of states, acceptance angle/NA, and Schrödinger time-independent wave equation.",
        "Part C combines a theoretical derivation/oscillator explanation with a numerical cantilever depression calculation.",
        "Part A focuses on crisp definitions: Fermi energy, stimulated emission, APF values (SC, BCC, FCC, HCP), and TIR conditions.",
      ],
      analyzedAt: ANALYZED_AT,
    },
    questions: [
      "What do you infer from the stress and strain diagram?",
      "Define simple harmonic motion.",
      "Mention the properties of ultrasonic waves.",
      "State the function of a bimetallic strip.",
      "What is the superposition principle and explain the interference of light.",
      "What do you mean by stimulated emission? Give an example.",
      "Give the conditions for total internal reflection to take place in fiber optics.",
      "What is the physical significance of the wave function?",
      "Mention the atomic packing factors for SC, BCC, FCC and HCP structures.",
      "What is called Fermi energy?",
      "What is meant by the bending moment of a beam? Derive the expression for the bending moment of a beam.",
      "How will you determine the Young's modulus of the material of a bar by the non-uniform bending method? Explain briefly the theory behind the determination of Young's modulus.",
      "(i) Derive the equations of motion for the system of mass and spring undergoing simple harmonic motion. (ii) An object executing SHM with angular frequency ω and amplitude A has its most negative position at t = 0; give an expression that describes its motion.",
      "Derive an expression for the torsional couple per unit angular twist when a cylinder is twisted.",
      "Describe Forbes' method of determining the thermal conductivity of a metallic bar. Deduce the necessary formula.",
      "Describe the principle, construction, and working of the Michelson interferometer.",
      "Describe the operation of a fiber optical communication system with a block diagram.",
      "Derive the expression for density of states in a metal.",
      "Explain the propagation of light in optical fibers and derive an expression for acceptance angle and numerical aperture.",
      "Mention the properties of ultrasonic waves. Explain the detection of ultrasonics using any one method.",
      "Discuss the theory of Newton's rings with a relevant diagram.",
      "Explain the principle, construction and working of a semiconductor laser.",
      "Explain the production of ultrasonic waves using magnetostriction oscillators. Why can't ultrasonic frequencies greater than 3 MHz be produced by the magnetostriction method?",
      "(i) Derive the Schrödinger time-independent wave equation. (ii) Calculate the Young's modulus in the cantilever depression method given L = 1 m, load = 150 g, depression = 4 cm, thickness = 5 mm, breadth = 3 cm.",
    ],
  },
  {
    seedKey: "MA6151_ND_2025",
    assetFileName: "MA6151_NOV_DEC_2025_d85502bc.pdf",
    storedPdfName: "MA6151_Nov_Dec_2025_CSE_Sem1.pdf",
    subject: "MA6151 Mathematics I",
    dept: "Computer Science and Engineering",
    sem: 1,
    type: "Semester",
    year: 2025,
    assignedBy: "Portal Admin (CSE Vault)",
    aiAnalysis: {
      summary:
        "Anna University End Semester Examination (Nov/Dec 2025) for MA6151 Mathematics I (Regulation 2018 - RUSA, CSE Semester I, 100 Marks). Balanced problem-focused paper spanning differential calculus, multivariable Taylor/Euler/maxima-minima, improper & multiple integrals, and higher-order Cauchy-Euler ODEs.",
      keyTopics: [
        "Limits, Continuity & Rolle's Theorem",
        "Partial Derivatives, Euler's Theorem & Jacobians",
        "Taylor Series & Constrained Optimization (Open Box)",
        "Improper Integrals & Trigonometric Substitution",
        "Double/Triple Integrals & Order of Integration",
        "Cauchy-Euler & Simultaneous Differential Equations",
      ],
      repeatedPatterns: [
        "Rolle's theorem, piecewise continuity for finding a & b, concavity/inflection of f(x)=x^4-4x^3, and minimum-surface open-top box of volume 32 cm^3 appear in BOTH 2024 and 2025 papers.",
        "Cauchy-Euler linear ODEs and variation of parameters consistently appear in Part B & Part C.",
        "Part C reliably assigns one Jacobian / triple-integral volume proof and one simultaneous differential equation or variation-of-parameters problem.",
      ],
      analyzedAt: ANALYZED_AT,
    },
    questions: [
      "Evaluate lim_{x -> ∞} (3x^2 - x - 2) / (5x^2 + 4x + 1).",
      "State Rolle's Theorem.",
      "If Z = x^2 - 3xy^2 where x = e^t and y = e^(-t), find dZ/dt.",
      "Find the critical points of the function f(x) = 3x^4 - 4x^3 - 12x^2 + 5.",
      "Using integration by parts, evaluate ∫ x^2 log x dx.",
      "Test the convergence of ∫_0^(π/2) sec x dx.",
      "Evaluate ∫_0^1 ∫_0^2 xy(x - y) dx dy.",
      "Evaluate ∫_0^(2π) ∫_0^1 ∫_(r^2)^r r dz dr dθ.",
      "Write down the trial solution for (D^2 + 1)y = sin x using the method of undetermined coefficients.",
      "Solve ((5 + 2x)^2 D^2 - 6(5 + 2x)D + 8)y = 0.",
      "Find the values of a and b that make f(x) continuous everywhere: f(x) = (x^2 - 4)/(x - 2) for x < 2; ax^2 - bx + 3 for 2 <= x < 3; 2x - a + b for x >= 3.",
      "Discuss the curve f(x) = x^4 - 4x^3 with respect to local maximum, local minimum, concavity, and points of inflection.",
      "If u = cos^(-1)((x + y) / (√x + √y)), show that x (∂u/∂x) + y (∂u/∂y) = -1/2 cot u.",
      "Expand e^x log(1 + y) in powers of x and y up to the third degree.",
      "Find the dimensions of a box open at the top with volume 32 cm^3 that requires the least material for construction.",
      "Find the maxima and minima for the function f(x, y) = x^2 - xy + y^2 - 2x + y.",
      "Evaluate ∫ (x / √(a^2 + x^2)) dx using trigonometric substitutions.",
      "Evaluate ∫ (x^2 + 2x - 1) / (2x^3 + 3x^2 - 2x) dx.",
      "Evaluate by changing the order of integration: ∫_0^∞ ∫_x^∞ (e^(-y) / y) dy dx.",
      "Find the volume of the tetrahedron bounded by x = 0, y = 0, z = 0 and x/a + y/b + z/c = 1.",
      "Solve: x^2 (d^2y/dx^2) - 3x (dy/dx) + 4y = x^2 cos(log x).",
      "Apply the method of variation of parameters to solve (D^2 + 4)y = cot 2x.",
      "Find the Jacobian of x = r sin θ cos φ, y = r sin θ sin φ, z = r cos θ.",
      "Solve the simultaneous differential equations: dx/dt + 2y = sin 2t and dy/dt - 2x = cos 2t.",
    ],
  },
  {
    seedKey: "MA6151_ND_2024",
    assetFileName: "MA_6151_NOV_DEC_2024_3d33914d.pdf",
    storedPdfName: "MA6151_Nov_Dec_2024_CSE_Sem1.pdf",
    subject: "MA6151 Mathematics I",
    dept: "Computer Science and Engineering",
    sem: 1,
    type: "Semester",
    year: 2024,
    assignedBy: "Portal Admin (CSE Vault)",
    aiAnalysis: {
      summary:
        "Anna University End Semester Examination (Nov/Dec 2024) for MA6151 Mathematics I (Regulation 2018 - RUSA, CSE Semester I, 100 Marks). Tests single & multivariable calculus, improper integrals, Jacobians, Taylor expansions, polar & double integration order-reversal, triple-integral sphere volume, and linear ODEs.",
      keyTopics: [
        "Domain, Rolle's Theorem & Stationary Points",
        "Continuity, Concavity & Inflection Points",
        "Cylindrical/Polar Jacobians & Taylor Expansion",
        "Change of Order & Polar Coordinate Double Integrals",
        "Triple Integrals (Volume of Sphere)",
        "Euler-Cauchy ODEs & Variation of Parameters",
      ],
      repeatedPatterns: [
        "High overlap with Nov/Dec 2025: Rolle's Theorem, piecewise continuity (x^2-4)/(x-2), concavity of f(x)=x^4-4x^3, and 32 cc open-top rectangular box appear verbatim.",
        "Both 2024 and 2025 Part B/C feature trigonometric substitution, changing order of integration, Legendre/Cauchy ODEs, simultaneous ODEs, and variation of parameters.",
      ],
      analyzedAt: ANALYZED_AT,
    },
    questions: [
      "Determine the domain and sketch the graph of f(x) = √x.",
      "State Rolle's theorem.",
      "Find du/dt when u = x^2 + y^2, x = at^2, y = 2at.",
      "Find the stationary points of f(x, y) = x^3 + y^3 - 12x - 3y + 20.",
      "Evaluate ∫_0^2 x(x^2 + 1)^3 dx.",
      "Test the convergence of ∫_0^1 dx / (1 - x).",
      "Evaluate ∫_0^a ∫_0^b e^(x+y) dx dy.",
      "Integrate ∫_0^1 ∫_0^2 ∫_0^3 xyz dz dy dx.",
      "When will the method of undetermined coefficients fail?",
      "Solve (x^2 D^2 + xD + 1)y = 0.",
      "Determine the values of a and b when f(x) = (x^2 - 4)/(x - 2) for x < 2; ax^2 - bx + 3 for 2 <= x < 3; 2x - a + b for x >= 3 is continuous for all real x.",
      "Find the intervals of increasing or decreasing for f(x) = x^4 - 4x^3, and also find the local maximum and minimum values, intervals of concavity, and inflection points.",
      "Find y' and y'' for x^4 + y^4 = 16.",
      "Prove that ∂(x, y, z) / ∂(ρ, φ, z) = ρ, where x = ρ cos φ, y = ρ sin φ, and z = z.",
      "A rectangular box open at the top is to have a volume of 32 cc. Find the dimensions of the box which requires least amount of material for its construction.",
      "Expand f(x, y) = e^x sin y at (0, 0) as a Taylor series up to second-degree terms.",
      "Evaluate ∫ (1 / √(a^2 - x^2)) dx using trigonometric substitution.",
      "Evaluate by changing the order of integration: ∫_0^(4a) ∫_(x^2/(4a))^(2√(ax)) dy dx.",
      "Find the area bounded by the curves y = x^2 and x + y - 2 = 0.",
      "Evaluate ∫_0^2 ∫_0^(√(2x - x^2)) (x^2 + y^2) dy dx by changing into polar coordinates.",
      "Solve [(x + 1)^2 D^2 + (x + 1)D + 1]y = 4 cos[log(x + 1)].",
      "Solve dx/dt + y = sin t and dy/dt + x = cos t.",
      "Find the volume of the sphere x^2 + y^2 + z^2 = a^2 using triple integrals.",
      "Apply the method of variation of parameters to solve (D^2 + 1)y = sec x.",
    ],
  },
];

export function ensureSeedPdfCopied(
  assetFileName: string,
  storedPdfName: string,
  uploadDir: string
): string | null {
  const assetsRoot = path.resolve(process.cwd(), "public", "assets", "aistudio");
  const srcPath = path.resolve(assetsRoot, path.basename(assetFileName));
  const destPath = path.resolve(uploadDir, path.basename(storedPdfName));
  if (!srcPath.startsWith(assetsRoot + path.sep) || !destPath.startsWith(uploadDir + path.sep)) {
    return null;
  }
  try {
    if (fs.existsSync(destPath)) return path.basename(destPath);
    if (!fs.existsSync(srcPath)) return null;
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.copyFileSync(srcPath, destPath);
    return path.basename(destPath);
  } catch (err) {
    console.warn("Could not copy seed PDF asset:", assetFileName, err);
    return null;
  }
}
