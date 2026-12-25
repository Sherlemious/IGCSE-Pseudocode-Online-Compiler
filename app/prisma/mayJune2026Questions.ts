// Original auto-gradable practice on the skills in the May/June 2026 papers:
// 0478 Paper 2 (variants 21 to 23) and 9618 Papers 2 and 4. Scenarios, names
// and data are our own, not verbatim past-paper text. The 15-mark IGCSE
// scenarios from this session are in igcseRecentPaperQuestions.ts.

const session2026 = { year: 2026, session: 'May/June' };

export const mayJune2026Questions = [

  // ══════════════════════════════════════════════════════ 0478 PAPER 2 ═══

  {
    title: 'Username Builder',
    description: `A system builds a username from:

- the first letter of the first name
- the first two letters of the last name
- a number

The letters must be in upper case. The real system would pick the number at random; here it is input so your answer can be checked.

**Input:** First name, last name, then the number.
**Output:** The username.

**Example:**
\`\`\`
Input:  Priya
        Shah
        492
Output: PSH492
\`\`\``,
    difficulty: 'EASY' as const,
    topic: 'String Processing',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 21', 'Past Paper', 'Adapted', 'String Processing'],
    ...session2026,
    variant: 1,
    paper: '0478/21',
    questionNumber: 5,
    marks: 5,
    starterCode: `DECLARE FirstName, LastName, NewUsername : STRING
DECLARE GeneratedNumber : INTEGER

INPUT FirstName
INPUT LastName
INPUT GeneratedNumber

// Build NewUsername and output it`,
    hints: [
      'SUBSTRING(FirstName, 1, 1) gives the first letter. The last number is how many characters to take.',
      'Wrap the letters in UCASE( ) to change them to upper case.',
      'Join the parts with &, for example Letters & GeneratedNumber.',
    ],
    solution: `DECLARE FirstName, LastName, NewUsername : STRING
DECLARE GeneratedNumber : INTEGER

INPUT FirstName
INPUT LastName
INPUT GeneratedNumber

NewUsername <- UCASE(SUBSTRING(FirstName, 1, 1) & SUBSTRING(LastName, 1, 2))
NewUsername <- NewUsername & GeneratedNumber
OUTPUT NewUsername`,
    solutionExplanation: 'SUBSTRING takes the letters, UCASE changes them to capitals and & joins them to the number. In the exam the number would come from ROUND(RANDOM() * 999, 0) + 1, which gives a whole number from 1 to 1000.',
    testCases: [
      { inputs: ['Priya', 'Shah', '492'], expectedOutput: 'PSH492', description: 'Mixed-case names', sortOrder: 0 },
      { inputs: ['omar', 'nasser', '7'], expectedOutput: 'ONA7', description: 'Lower-case names', sortOrder: 1 },
      { inputs: ['Mei', 'Li', '1000'], expectedOutput: 'MLI1000', description: 'Two-letter last name', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'Average Until -1 or Array Full',
    description: `Read positive whole numbers into the array \`Values\`, which has space for 5 numbers. Stop when \`-1\` is input **or** when the array is full.

Then output the average of the stored numbers, rounded to 2 decimal places. If no numbers were stored, output \`No numbers\`.

The \`-1\` is not part of the data. Do not ask for another number once the array is full.

**Input:** Up to 5 positive whole numbers, ending with \`-1\` if there are fewer than 5.
**Output:** The average, or \`No numbers\`.

**Example:**
\`\`\`
Input:  4
        5
        8
        -1
Output: 5.67
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Arrays',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 21', 'Past Paper', 'Adapted', 'Arrays', 'Totalling'],
    ...session2026,
    variant: 1,
    paper: '0478/21',
    questionNumber: 7,
    marks: 6,
    starterCode: `DECLARE Values : ARRAY[1:5] OF INTEGER
DECLARE Counter, Total, Number : INTEGER

Counter <- 0
Total <- 0

// Read and store numbers until -1 or until 5 are stored
// Then output the average to 2 decimal places`,
    hints: [
      'Use a REPEAT loop that ends with UNTIL Number = -1 OR Counter = 5.',
      'Inside the loop, only store and add the number when it is not -1.',
      'Check Counter = 0 before dividing, because dividing by 0 is an error.',
    ],
    solution: `DECLARE Values : ARRAY[1:5] OF INTEGER
DECLARE Counter, Total, Number : INTEGER

Counter <- 0
Total <- 0

REPEAT
    INPUT Number
    IF Number <> -1 THEN
        Counter <- Counter + 1
        Values[Counter] <- Number
        Total <- Total + Number
    ENDIF
UNTIL Number = -1 OR Counter = 5

IF Counter = 0 THEN
    OUTPUT "No numbers"
ELSE
    OUTPUT ROUND(Total / Counter, 2)
ENDIF`,
    solutionExplanation: 'The loop has two ways to stop: the rogue value -1 and a full array. The rogue value is tested before storing, so it never reaches the total. The count is checked before dividing so an empty list does not cause a division by zero.',
    testCases: [
      { inputs: ['4', '5', '8', '-1'], expectedOutput: '5.67', description: 'Stopped by -1', sortOrder: 0 },
      { inputs: ['1', '2', '3', '4', '6'], expectedOutput: '3.2', description: 'Array filled, no -1', sortOrder: 1 },
      { inputs: ['-1'], expectedOutput: 'No numbers', description: 'No data at all', sortOrder: 2 },
      { inputs: ['10', '-1'], expectedOutput: '10', description: 'One number', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Raise to a Power Function',
    description: `Write a function \`RaiseTo(FirstNumber, SecondNumber)\` that returns \`FirstNumber\` raised to the power of \`SecondNumber\`. Use a loop, not the \`^\` operator.

Both parameters are integers and \`SecondNumber\` is 0 or more. Any number to the power 0 is 1.

The main program inputs \`A\` and \`B\`, calls the function, stores the result in \`Value\` and outputs it.

**Input:** Two integers.
**Output:** The first raised to the power of the second.

**Example:**
\`\`\`
Input:  2
        5
Output: 32
\`\`\``,
    difficulty: 'EASY' as const,
    topic: 'Procedures & Functions',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 21', 'Past Paper', 'Adapted', 'Functions', 'Loops'],
    ...session2026,
    variant: 1,
    paper: '0478/21',
    questionNumber: 11,
    marks: 5,
    starterCode: `FUNCTION RaiseTo(FirstNumber : INTEGER, SecondNumber : INTEGER) RETURNS INTEGER
    // Return FirstNumber to the power of SecondNumber
ENDFUNCTION

DECLARE A, B, Value : INTEGER
INPUT A
INPUT B

// Call the function, store the result in Value and output it`,
    hints: [
      'Start a local variable Result at 1, not 0.',
      'Multiply Result by FirstNumber once for each time round a FOR loop from 1 TO SecondNumber.',
      'Call it with Value <- RaiseTo(A, B). A function is used in an assignment, not with CALL.',
    ],
    solution: `FUNCTION RaiseTo(FirstNumber : INTEGER, SecondNumber : INTEGER) RETURNS INTEGER
    DECLARE Result, Count : INTEGER
    Result <- 1
    FOR Count <- 1 TO SecondNumber
        Result <- Result * FirstNumber
    NEXT Count
    RETURN Result
ENDFUNCTION

DECLARE A, B, Value : INTEGER
INPUT A
INPUT B

Value <- RaiseTo(A, B)
OUTPUT Value`,
    solutionExplanation: 'Repeated multiplication from a starting value of 1 gives the power. When SecondNumber is 0 the loop does not run at all, so the function correctly returns 1.',
    testCases: [
      { inputs: ['2', '5'], expectedOutput: '32', description: 'Two to the fifth', sortOrder: 0 },
      { inputs: ['7', '0'], expectedOutput: '1', description: 'Power of zero', sortOrder: 1 },
      { inputs: ['3', '4'], expectedOutput: '81', description: 'Three to the fourth', sortOrder: 2, isHidden: true },
      { inputs: ['-2', '3'], expectedOutput: '-8', description: 'Negative base', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Accept Whole Numbers Only',
    description: `Input numbers one at a time and store five **whole** numbers in the array \`Accepted\`.

If a number is not whole, output \`Whole numbers only\` and ask for it again. After five whole numbers are stored, output \`Check complete\` and then the five numbers in order.

**Input:** Numbers, some of which may have a decimal part.
**Output:** An error line for each rejected number, \`Check complete\`, then the five stored numbers.

**Example:**
\`\`\`
Input:  3
        4.5
        8
        2
        10
        6
Output: Whole numbers only
        Check complete
        3
        8
        2
        10
        6
\`\`\``,
    difficulty: 'EASY' as const,
    topic: 'Validation',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 22', 'Past Paper', 'Adapted', 'Validation', 'Arrays'],
    ...session2026,
    variant: 2,
    paper: '0478/22',
    questionNumber: 3,
    part: 'c',
    marks: 6,
    starterCode: `DECLARE Accepted : ARRAY[1:5] OF INTEGER
DECLARE Number : REAL
DECLARE Index : INTEGER

// Store five whole numbers, rejecting any with a decimal part`,
    hints: [
      'A number is whole when Number = INT(Number).',
      'Put a WHILE loop after the first INPUT: while the number is not whole, output the error and input it again.',
      'Declare Number as REAL, or a value such as 4.5 cannot be input at all.',
    ],
    solution: `DECLARE Accepted : ARRAY[1:5] OF INTEGER
DECLARE Number : REAL
DECLARE Index : INTEGER

FOR Index <- 1 TO 5
    INPUT Number
    WHILE Number <> INT(Number) DO
        OUTPUT "Whole numbers only"
        INPUT Number
    ENDWHILE
    Accepted[Index] <- INT(Number)
NEXT Index

OUTPUT "Check complete"
FOR Index <- 1 TO 5
    OUTPUT Accepted[Index]
NEXT Index`,
    solutionExplanation: 'Comparing a number with its integer part is a type check for whole numbers. The inner WHILE loop keeps asking for the same position, so exactly five whole numbers are stored however many are rejected.',
    testCases: [
      { inputs: ['3', '4.5', '8', '2', '10', '6'], expectedOutput: 'Whole numbers only\nCheck complete\n3\n8\n2\n10\n6', description: 'One rejected number', sortOrder: 0 },
      { inputs: ['1', '2', '3', '4', '5'], expectedOutput: 'Check complete\n1\n2\n3\n4\n5', description: 'All whole', sortOrder: 1 },
      { inputs: ['0.5', '0.25', '0', '-7', '-7.5', '12', '9', '100'], expectedOutput: 'Whole numbers only\nWhole numbers only\nWhole numbers only\nCheck complete\n0\n-7\n12\n9\n100', description: 'Several rejected, zero and negatives', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'Find a Customer by Account ID',
    description: `The 2D array \`Accounts\` holds four customers. Column 1 is the account ID and column 2 is the customer's name.

Input an account ID. Output \`Customer: \` and the matching name, or \`Account not found\` if the ID is not in the array.

**Input:** One account ID.
**Output:** The customer's name, or \`Account not found\`.

**Example:**
\`\`\`
Input:  CD456
Output: Customer: Tom Reyes
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: '2D Arrays',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 22', 'Past Paper', 'Adapted', '2D Arrays', 'Linear Search'],
    ...session2026,
    variant: 2,
    paper: '0478/22',
    questionNumber: 5,
    marks: 6,
    starterCode: `DECLARE Accounts : ARRAY[1:4, 1:2] OF STRING
DECLARE AccountID : STRING
DECLARE Row : INTEGER
DECLARE Found : BOOLEAN

Accounts[1, 1] <- "AB123"
Accounts[1, 2] <- "Layla Haddad"
Accounts[2, 1] <- "CD456"
Accounts[2, 2] <- "Tom Reyes"
Accounts[3, 1] <- "EF789"
Accounts[3, 2] <- "Mei Lin"
Accounts[4, 1] <- "GH012"
Accounts[4, 2] <- "Omar Nasser"

INPUT AccountID

// Search column 1, then output the name or "Account not found"`,
    hints: [
      'Set Found to FALSE before the loop.',
      'Compare AccountID with Accounts[Row, 1], and output Accounts[Row, 2] when they match.',
      'Output "Account not found" after the loop, not inside it, or it appears once for every row that does not match.',
    ],
    solution: `DECLARE Accounts : ARRAY[1:4, 1:2] OF STRING
DECLARE AccountID : STRING
DECLARE Row : INTEGER
DECLARE Found : BOOLEAN

Accounts[1, 1] <- "AB123"
Accounts[1, 2] <- "Layla Haddad"
Accounts[2, 1] <- "CD456"
Accounts[2, 2] <- "Tom Reyes"
Accounts[3, 1] <- "EF789"
Accounts[3, 2] <- "Mei Lin"
Accounts[4, 1] <- "GH012"
Accounts[4, 2] <- "Omar Nasser"

INPUT AccountID

Found <- FALSE
FOR Row <- 1 TO 4
    IF Accounts[Row, 1] = AccountID THEN
        OUTPUT "Customer: ", Accounts[Row, 2]
        Found <- TRUE
    ENDIF
NEXT Row

IF Found = FALSE THEN
    OUTPUT "Account not found"
ENDIF`,
    solutionExplanation: 'This is a linear search down one column of a 2D array that outputs from the other column of the same row. The Found flag records whether any row matched, so the not-found message is output once, after every row has been checked.',
    testCases: [
      { inputs: ['CD456'], expectedOutput: 'Customer: Tom Reyes', description: 'Second customer', sortOrder: 0 },
      { inputs: ['ZZ999'], expectedOutput: 'Account not found', description: 'Unknown account', sortOrder: 1 },
      { inputs: ['AB123'], expectedOutput: 'Customer: Layla Haddad', description: 'First row', sortOrder: 2, isHidden: true },
      { inputs: ['GH012'], expectedOutput: 'Customer: Omar Nasser', description: 'Last row', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Double Letter Counter',
    description: `For each word, count how many times a letter is the same as the letter after it. After each word the user enters \`Y\` to try another word; anything else ends the program.

For example, \`committee\` has three: \`mm\`, \`tt\` and \`ee\`.

**Input:** A word, then a choice, repeated until the choice is not \`Y\`.
**Output:** The count for each word.

**Example:**
\`\`\`
Input:  post
        Y
        committee
        N
Output: 0
        3
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'String Processing',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 22', 'Past Paper', 'Adapted', 'String Processing', 'Counting'],
    ...session2026,
    variant: 2,
    paper: '0478/22',
    questionNumber: 6,
    marks: 6,
    starterCode: `DECLARE Word, Choice : STRING
DECLARE Count, Position : INTEGER

REPEAT
    INPUT Word
    // Count the letters that match the next letter, then output the count

    INPUT Choice
UNTIL Choice <> "Y"`,
    hints: [
      'Set Count back to 0 for every new word, inside the REPEAT loop.',
      'Compare SUBSTRING(Word, Position, 1) with SUBSTRING(Word, Position + 1, 1).',
      'The loop must stop at LENGTH(Word) - 1, because the last letter has nothing after it.',
    ],
    solution: `DECLARE Word, Choice : STRING
DECLARE Count, Position : INTEGER

REPEAT
    INPUT Word
    Count <- 0
    FOR Position <- 1 TO LENGTH(Word) - 1
        IF SUBSTRING(Word, Position, 1) = SUBSTRING(Word, Position + 1, 1) THEN
            Count <- Count + 1
        ENDIF
    NEXT Position
    OUTPUT Count
    INPUT Choice
UNTIL Choice <> "Y"`,
    solutionExplanation: 'Each letter is compared with its neighbour, stopping one before the end. Resetting Count inside the outer loop stops one word adding to the next. The paper gives this as a flowchart to trace; here you write it.',
    testCases: [
      { inputs: ['post', 'Y', 'committee', 'N'], expectedOutput: '0\n3', description: 'Two words', sortOrder: 0 },
      { inputs: ['balloon', 'N'], expectedOutput: '2', description: 'One word', sortOrder: 1 },
      { inputs: ['bookkeeper', 'Y', 'a', 'Y', 'aaa', 'N'], expectedOutput: '3\n0\n2', description: 'One letter, and three in a row', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'New Password Typed Twice',
    description: `A new password must be checked in two ways:

1. Input the password. While it has fewer than 10 characters, output \`Too short\` and input it again.
2. Input it a second time. If the two match, output \`Password accepted\`. If not, output \`Passwords do not match\` and go back to step 1.

**Input:** Passwords, until one is accepted.
**Output:** A message for each problem, then \`Password accepted\`.

**Example:**
\`\`\`
Input:  river
        riverbank2026
        riverbank2026
Output: Too short
        Password accepted
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Validation',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 23', 'Past Paper', 'Adapted', 'Validation', 'Verification'],
    ...session2026,
    variant: 3,
    paper: '0478/23',
    questionNumber: 3,
    part: 'c',
    marks: 6,
    starterCode: `DECLARE Password, SecondEntry : STRING

// Length check first, then double entry, repeated until both pass`,
    hints: [
      'You need two loops: an outer REPEAT for the whole process and an inner WHILE for the length check.',
      'The outer loop ends with UNTIL Password = SecondEntry.',
      'Do not check the length of the second entry. It only has to match the first.',
    ],
    solution: `DECLARE Password, SecondEntry : STRING

REPEAT
    INPUT Password
    WHILE LENGTH(Password) < 10 DO
        OUTPUT "Too short"
        INPUT Password
    ENDWHILE
    INPUT SecondEntry
    IF Password = SecondEntry THEN
        OUTPUT "Password accepted"
    ELSE
        OUTPUT "Passwords do not match"
    ENDIF
UNTIL Password = SecondEntry`,
    solutionExplanation: 'The inner loop is a length check (validation). The second input is double entry (verification). A mismatch sends the user back to the start of the outer loop, where the length is checked again.',
    testCases: [
      { inputs: ['river', 'riverbank2026', 'riverbank2026'], expectedOutput: 'Too short\nPassword accepted', description: 'Short first try', sortOrder: 0 },
      { inputs: ['mountains9', 'mountains8', 'mountains9', 'mountains9'], expectedOutput: 'Passwords do not match\nPassword accepted', description: 'Mismatch, exactly 10 characters', sortOrder: 1 },
      { inputs: ['a', 'ninechars', 'tencharsok', 'tencharsno', 'short', 'longenough1', 'longenough1'], expectedOutput: 'Too short\nToo short\nPasswords do not match\nToo short\nPassword accepted', description: 'Length checked again after a mismatch', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'Race Times in Minutes and Seconds',
    description: `Record the finish times of a race. Input the number of runners (1 to 250). For each runner, input their name and their time in seconds.

A time must be from 1 to 3600 inclusive. While it is not, output \`Invalid time\` and input the time again.

After each runner, output their name and time in minutes and seconds. At the end, output the winner: the runner with the lowest time (the first one entered if there is a tie).

**Input:** The number of runners, then a name and a time for each.
**Output:** One line per runner, then the winner.

**Example:**
\`\`\`
Input:  2
        Ada
        605
        Ben
        3700
        598
Output: Ada: 10 min 5 sec
        Invalid time
        Ben: 9 min 58 sec
        Winner: Ben
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Arrays',
    tags: ['IGCSE', '0478', 'May/June 2026', 'Paper 23', 'Past Paper', 'Adapted', 'Arrays', 'Validation', 'DIV and MOD'],
    ...session2026,
    variant: 3,
    paper: '0478/23',
    questionNumber: 4,
    marks: 8,
    starterCode: `DECLARE Runners : ARRAY[1:250] OF STRING
DECLARE Times : ARRAY[1:250] OF INTEGER
DECLARE NumRunners, Index, RunMins, RunSecs, Best : INTEGER

INPUT NumRunners

// Input, validate, store and output each runner, then find the winner`,
    hints: [
      'DIV(Times[Index], 60) gives the minutes and MOD(Times[Index], 60) gives the seconds left over.',
      'Validate with WHILE Times[Index] < 1 OR Times[Index] > 3600 DO.',
      'Keep the index of the fastest runner in Best, so you can output Runners[Best] at the end.',
    ],
    solution: `DECLARE Runners : ARRAY[1:250] OF STRING
DECLARE Times : ARRAY[1:250] OF INTEGER
DECLARE NumRunners, Index, RunMins, RunSecs, Best : INTEGER

INPUT NumRunners

Best <- 1
FOR Index <- 1 TO NumRunners
    INPUT Runners[Index]
    INPUT Times[Index]
    WHILE Times[Index] < 1 OR Times[Index] > 3600 DO
        OUTPUT "Invalid time"
        INPUT Times[Index]
    ENDWHILE
    RunMins <- DIV(Times[Index], 60)
    RunSecs <- MOD(Times[Index], 60)
    OUTPUT Runners[Index], ": ", RunMins, " min ", RunSecs, " sec"
    IF Times[Index] < Times[Best] THEN
        Best <- Index
    ENDIF
NEXT Index

OUTPUT "Winner: ", Runners[Best]`,
    solutionExplanation: 'DIV and MOD split seconds into minutes and seconds. Storing the index of the best time, rather than the time itself, means the matching name is available from the parallel array. The strict < keeps the first runner on a tie.',
    testCases: [
      { inputs: ['2', 'Ada', '605', 'Ben', '3700', '598'], expectedOutput: 'Ada: 10 min 5 sec\nInvalid time\nBen: 9 min 58 sec\nWinner: Ben', description: 'One invalid time', sortOrder: 0 },
      { inputs: ['1', 'Cy', '3600'], expectedOutput: 'Cy: 60 min 0 sec\nWinner: Cy', description: 'Upper boundary', sortOrder: 1 },
      { inputs: ['3', 'Dee', '0', '-5', '1', 'Eli', '59', 'Fay', '1'], expectedOutput: 'Invalid time\nInvalid time\nDee: 0 min 1 sec\nEli: 0 min 59 sec\nFay: 0 min 1 sec\nWinner: Dee', description: 'Lower boundary and a tie', sortOrder: 2, isHidden: true },
    ],
  },

  // ══════════════════════════════════════════════════════ 9618 PAPER 2 ═══

  {
    title: 'Battery Pack Price Function',
    description: `Batteries cost \`$1.25\` each, or \`$10.00\` for a pack of 10. Customers are charged for as many full packs as possible, and the single price for the rest.

Write a function \`PackCost(Quantity)\` that returns the total cost. The main program inputs the quantity and outputs \`$\` followed by the cost.

**Input:** The number of batteries (1 or more).
**Output:** The total cost. A whole number of dollars is shown without decimals, for example \`$10\`.

**Example:**
\`\`\`
Input:  23
Output: $23.75
\`\`\``,
    difficulty: 'EASY' as const,
    topic: 'Procedures & Functions',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 21', 'Past Paper', 'Adapted', 'Functions', 'DIV and MOD'],
    ...session2026,
    variant: 1,
    paper: '9618/21',
    questionNumber: 5,
    marks: 6,
    starterCode: `FUNCTION PackCost(Quantity : INTEGER) RETURNS REAL
    // Full packs at 10.00, the rest at 1.25 each
ENDFUNCTION

DECLARE NumberBought : INTEGER
DECLARE TotalCost : REAL

INPUT NumberBought

// Call PackCost and output the result`,
    hints: [
      'Quantity DIV 10 is the number of full packs.',
      'Quantity MOD 10 is the number of single batteries left.',
      'RETURN one expression that adds the cost of the packs to the cost of the singles.',
    ],
    solution: `FUNCTION PackCost(Quantity : INTEGER) RETURNS REAL
    DECLARE Packs, Singles : INTEGER
    Packs <- Quantity DIV 10
    Singles <- Quantity MOD 10
    RETURN Packs * 10.00 + Singles * 1.25
ENDFUNCTION

DECLARE NumberBought : INTEGER
DECLARE TotalCost : REAL

INPUT NumberBought

TotalCost <- PackCost(NumberBought)
OUTPUT "$", TotalCost`,
    solutionExplanation: 'DIV counts the full packs and MOD counts what is left, so no loop or IF is needed. The function returns REAL because the single price has a decimal part.',
    testCases: [
      { inputs: ['23'], expectedOutput: '$23.75', description: 'Two packs and three singles', sortOrder: 0 },
      { inputs: ['10'], expectedOutput: '$10', description: 'Exactly one pack', sortOrder: 1 },
      { inputs: ['9'], expectedOutput: '$11.25', description: 'Singles only', sortOrder: 2, isHidden: true },
      { inputs: ['37'], expectedOutput: '$38.75', description: 'Three packs and seven singles', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Rejected Parts File Search',
    description: `Each line of \`rejects.txt\` describes one rejected part:

\`<length>/<machine>/<fault>\`

- \`length\` is a whole number of millimetres. It can have any number of digits.
- \`machine\` is one character: \`A\`, \`B\` or \`C\`.
- \`fault\` is text of any length. It never contains \`/\`.

Output the fault for every part that is longer than 560 mm **and** was made on machine \`B\` or \`C\`. If there are none, output \`No matches\`.

**Input:** None. Read \`rejects.txt\`.
**Output:** One fault per line, or \`No matches\`.

**Example:** with this file
\`\`\`
563/B/too long
571/A/bent
602/C/warped
\`\`\`
the output is
\`\`\`
too long
warped
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'File Handling',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 21', 'Past Paper', 'Adapted', 'File Handling', 'String Processing'],
    ...session2026,
    variant: 1,
    paper: '9618/21',
    questionNumber: 6,
    marks: 9,
    starterCode: `DECLARE DataPacket, Machine, Fault : STRING
DECLARE PartLength, Position : INTEGER
DECLARE AnyFound : BOOLEAN

OPENFILE "rejects.txt" FOR READ

// Read each line, split it at the "/" characters and test it

CLOSEFILE "rejects.txt"`,
    hints: [
      'Loop with WHILE NOT EOF("rejects.txt") DO and READFILE one line at a time.',
      'Move Position along until MID(DataPacket, Position, 1) = "/". The length is everything to the left of it.',
      'The machine is the character after the first "/", and the fault starts 3 characters after that "/". Put brackets round the OR part of your condition.',
    ],
    solution: `DECLARE DataPacket, Machine, Fault : STRING
DECLARE PartLength, Position : INTEGER
DECLARE AnyFound : BOOLEAN

AnyFound <- FALSE
OPENFILE "rejects.txt" FOR READ

WHILE NOT EOF("rejects.txt") DO
    READFILE "rejects.txt", DataPacket
    Position <- 1
    WHILE MID(DataPacket, Position, 1) <> "/" DO
        Position <- Position + 1
    ENDWHILE
    PartLength <- STRING_TO_NUM(LEFT(DataPacket, Position - 1))
    Machine <- MID(DataPacket, Position + 1, 1)
    Fault <- RIGHT(DataPacket, LENGTH(DataPacket) - Position - 2)
    IF PartLength > 560 AND (Machine = "B" OR Machine = "C") THEN
        OUTPUT Fault
        AnyFound <- TRUE
    ENDIF
ENDWHILE

CLOSEFILE "rejects.txt"

IF AnyFound = FALSE THEN
    OUTPUT "No matches"
ENDIF`,
    solutionExplanation: 'Only the first delimiter has to be searched for, because the machine is always one character. The length is converted to a number before comparing: as strings, "98" would count as greater than "560". Brackets are needed because AND is evaluated before OR.',
    testCases: [
      { inputs: [], expectedOutput: 'too long\nwarped', description: 'Two of three parts match', sortOrder: 0, initialFiles: JSON.stringify({ 'rejects.txt': '563/B/too long\n571/A/bent\n602/C/warped' }) },
      { inputs: [], expectedOutput: 'No matches', description: 'Boundary length and machine A', sortOrder: 1, initialFiles: JSON.stringify({ 'rejects.txt': '560/B/chipped edge\n900/A/cracked' }) },
      { inputs: [], expectedOutput: 'far too long\nend not square', description: 'Lengths with 2 and 4 digits', sortOrder: 2, isHidden: true, initialFiles: JSON.stringify({ 'rejects.txt': '98/C/too short\n1020/B/far too long\n561/C/end not square' }) },
    ],
  },

  {
    title: 'Free Desks on a Floor',
    description: `An office has three floors (0 to 2) with six desks on each (1 to 6). The 2D array \`Desks\` stores \`A\` for a desk that is available and \`B\` for one that is booked.

Read one line of six characters for each floor and store them in \`Desks\`. Then input a floor number and output every available desk number on that floor, followed by the number of desks that are free.

**Input:** Three strings of six characters (floor 0, then 1, then 2), then a floor number.
**Output:** Each free desk number, then \`<count> desk(s) free\`.

**Example:**
\`\`\`
Input:  ABBAAB
        BBBBBB
        AAAAAA
        0
Output: 1
        4
        5
        3 desk(s) free
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: '2D Arrays',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 21', 'Past Paper', 'Adapted', '2D Arrays', 'Counting'],
    ...session2026,
    variant: 1,
    paper: '9618/21',
    questionNumber: 9,
    part: 'b',
    marks: 7,
    starterCode: `DECLARE Desks : ARRAY[0:2, 1:6] OF CHAR
DECLARE FloorNumber, DeskNumber, FreeCount : INTEGER
DECLARE FloorData : STRING

// Fill the array, then report the free desks on the chosen floor`,
    hints: [
      'Use MID(FloorData, DeskNumber, 1) to get the character for one desk.',
      'The report only needs one loop, over the desks. The floor index stays the same.',
      'Set FreeCount to 0 and add 1 each time a desk number is output.',
    ],
    solution: `DECLARE Desks : ARRAY[0:2, 1:6] OF CHAR
DECLARE FloorNumber, DeskNumber, FreeCount : INTEGER
DECLARE FloorData : STRING

FOR FloorNumber <- 0 TO 2
    INPUT FloorData
    FOR DeskNumber <- 1 TO 6
        Desks[FloorNumber, DeskNumber] <- MID(FloorData, DeskNumber, 1)
    NEXT DeskNumber
NEXT FloorNumber

INPUT FloorNumber
FreeCount <- 0
FOR DeskNumber <- 1 TO 6
    IF Desks[FloorNumber, DeskNumber] = 'A' THEN
        OUTPUT DeskNumber
        FreeCount <- FreeCount + 1
    ENDIF
NEXT DeskNumber
OUTPUT FreeCount, " desk(s) free"`,
    solutionExplanation: 'Filling the array takes nested loops, but the enquiry fixes the first index and loops over the second only. The first dimension starts at 0 to match the floor numbers.',
    testCases: [
      { inputs: ['ABBAAB', 'BBBBBB', 'AAAAAA', '0'], expectedOutput: '1\n4\n5\n3 desk(s) free', description: 'Ground floor', sortOrder: 0 },
      { inputs: ['ABBAAB', 'BBBBBB', 'AAAAAA', '1'], expectedOutput: '0 desk(s) free', description: 'Fully booked floor', sortOrder: 1 },
      { inputs: ['BBBBBB', 'ABBBBB', 'BBBBBA', '2'], expectedOutput: '6\n1 desk(s) free', description: 'Only the last desk', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'Match a Room to a Request',
    description: `A small hotel has two floors (0 and 1) with three rooms on each (1 to 3). Define a record type \`RoomData\` with these fields:

| Field | Data |
|---|---|
| \`Available\` | \`TRUE\` if the room is free |
| \`SeaView\` | \`TRUE\` if it has a sea view |
| \`RoomType\` | \`S\`, \`D\` or \`F\` |
| \`Grade\` | \`ST\` or \`DL\` |

Read the four fields for every room into a 2D array of \`RoomData\`, then read a customer's request: room type, whether they need a sea view, and grade.

Output the floor and room number of each available room that matches. A customer who enters \`FALSE\` for the view will accept a room with **or** without one. If nothing matches, output \`No matching rooms\`.

**Input:** Four values per room (floor 0 rooms 1 to 3, then floor 1), then the three request values.
**Output:** \`<floor> <room>\` for each match, or \`No matching rooms\`.

**Example:** the rooms (in order) are \`TRUE TRUE F DL\`, \`TRUE FALSE F DL\`, \`FALSE FALSE F DL\`, \`TRUE FALSE S ST\`, \`TRUE TRUE D ST\`, \`TRUE TRUE F DL\` and the request is \`F\`, \`TRUE\`, \`DL\`.
\`\`\`
Output: 0 1
        1 3
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'Data Types',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 21', 'Past Paper', 'Adapted', 'Records', '2D Arrays'],
    ...session2026,
    variant: 1,
    paper: '9618/21',
    questionNumber: 9,
    part: 'c',
    marks: 10,
    starterCode: `TYPE RoomData
    DECLARE Available : BOOLEAN
    // Add the other three fields
ENDTYPE

DECLARE Rooms : ARRAY[0:1, 1:3] OF RoomData
DECLARE FloorNumber, RoomNumber : INTEGER

// Read the rooms, read the request, then output the matches`,
    hints: [
      'Read straight into a field with INPUT Rooms[FloorNumber, RoomNumber].SeaView.',
      'The view test is (NeedView = FALSE OR Rooms[FloorNumber, RoomNumber].SeaView = TRUE).',
      'Join all the tests with AND, starting with Available. Use a flag for the "No matching rooms" message.',
    ],
    solution: `TYPE RoomData
    DECLARE Available : BOOLEAN
    DECLARE SeaView : BOOLEAN
    DECLARE RoomType : CHAR
    DECLARE Grade : STRING
ENDTYPE

DECLARE Rooms : ARRAY[0:1, 1:3] OF RoomData
DECLARE FloorNumber, RoomNumber : INTEGER
DECLARE NeedType : CHAR
DECLARE NeedView, Found, ViewOk : BOOLEAN
DECLARE NeedGrade : STRING
DECLARE ThisRoom : RoomData

FOR FloorNumber <- 0 TO 1
    FOR RoomNumber <- 1 TO 3
        INPUT Rooms[FloorNumber, RoomNumber].Available
        INPUT Rooms[FloorNumber, RoomNumber].SeaView
        INPUT Rooms[FloorNumber, RoomNumber].RoomType
        INPUT Rooms[FloorNumber, RoomNumber].Grade
    NEXT RoomNumber
NEXT FloorNumber

INPUT NeedType
INPUT NeedView
INPUT NeedGrade

Found <- FALSE
FOR FloorNumber <- 0 TO 1
    FOR RoomNumber <- 1 TO 3
        ThisRoom <- Rooms[FloorNumber, RoomNumber]
        ViewOk <- NeedView = FALSE OR ThisRoom.SeaView = TRUE
        IF ThisRoom.Available AND ViewOk AND ThisRoom.RoomType = NeedType AND ThisRoom.Grade = NeedGrade THEN
            OUTPUT FloorNumber, " ", RoomNumber
            Found <- TRUE
        ENDIF
    NEXT RoomNumber
NEXT FloorNumber

IF NOT Found THEN
    OUTPUT "No matching rooms"
ENDIF`,
    solutionExplanation: 'A record keeps the mixed data types for one room together, and the 2D array index gives its location. The view needs an OR because a customer who does not need a sea view should still be offered rooms that have one.',
    testCases: [
      { inputs: ['TRUE', 'TRUE', 'F', 'DL', 'TRUE', 'FALSE', 'F', 'DL', 'FALSE', 'FALSE', 'F', 'DL', 'TRUE', 'FALSE', 'S', 'ST', 'TRUE', 'TRUE', 'D', 'ST', 'TRUE', 'TRUE', 'F', 'DL', 'F', 'TRUE', 'DL'], expectedOutput: '0 1\n1 3', description: 'Sea view needed', sortOrder: 0 },
      { inputs: ['TRUE', 'TRUE', 'F', 'DL', 'TRUE', 'FALSE', 'F', 'DL', 'FALSE', 'FALSE', 'F', 'DL', 'TRUE', 'FALSE', 'S', 'ST', 'TRUE', 'TRUE', 'D', 'ST', 'TRUE', 'TRUE', 'F', 'DL', 'F', 'FALSE', 'DL'], expectedOutput: '0 1\n0 2\n1 3', description: 'View not needed', sortOrder: 1 },
      { inputs: ['TRUE', 'TRUE', 'F', 'DL', 'TRUE', 'FALSE', 'F', 'DL', 'FALSE', 'FALSE', 'F', 'DL', 'TRUE', 'FALSE', 'S', 'ST', 'TRUE', 'TRUE', 'D', 'ST', 'TRUE', 'TRUE', 'F', 'DL', 'D', 'TRUE', 'DL'], expectedOutput: 'No matching rooms', description: 'Right type, wrong grade', sortOrder: 2, isHidden: true },
      { inputs: ['FALSE', 'TRUE', 'S', 'ST', 'FALSE', 'TRUE', 'S', 'ST', 'FALSE', 'TRUE', 'S', 'ST', 'FALSE', 'TRUE', 'S', 'ST', 'FALSE', 'TRUE', 'S', 'ST', 'TRUE', 'FALSE', 'S', 'ST', 'S', 'TRUE', 'ST'], expectedOutput: 'No matching rooms', description: 'Matches are booked or have no view', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Alarm Code Rules',
    description: `A code for a house alarm is made of upper-case letters and digits only. It must follow three rules, checked in this order:

1. It has 6 to 8 characters.
2. It has at least one letter and at least one digit.
3. No character appears more than once.

Output the message for the **first** rule that fails, or \`Code accepted\`:

- rule 1: \`Length must be 6 to 8\`
- rule 2: \`Needs a letter and a digit\`
- rule 3: \`Characters must not repeat\`

**Input:** One code.
**Output:** One message.

**Example:**
\`\`\`
Input:  PASSWRD2
Output: Characters must not repeat
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Validation',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 22', 'Past Paper', 'Adapted', 'Validation', 'String Processing'],
    ...session2026,
    variant: 2,
    paper: '9618/22',
    questionNumber: 1,
    marks: 10,
    starterCode: `DECLARE Pass : STRING
DECLARE LetterFlag, DigitFlag, RepeatFlag : BOOLEAN
DECLARE Index, Other : INTEGER
DECLARE Character : CHAR

INPUT Pass

// Set the three flags, then output one message`,
    hints: [
      'Loop through the code once. If Character >= \'0\' AND Character <= \'9\', set DigitFlag, otherwise set LetterFlag.',
      'For repeats, use a second loop that compares the character with every later character.',
      'Work out all the flags first, then use one nested IF to choose the message in the right order.',
    ],
    solution: `DECLARE Pass : STRING
DECLARE LetterFlag, DigitFlag, RepeatFlag : BOOLEAN
DECLARE Index, Other : INTEGER
DECLARE Character : CHAR

INPUT Pass

LetterFlag <- FALSE
DigitFlag <- FALSE
RepeatFlag <- FALSE

FOR Index <- 1 TO LENGTH(Pass)
    Character <- MID(Pass, Index, 1)
    IF Character >= '0' AND Character <= '9' THEN
        DigitFlag <- TRUE
    ELSE
        LetterFlag <- TRUE
    ENDIF
    FOR Other <- Index + 1 TO LENGTH(Pass)
        IF MID(Pass, Other, 1) = Character THEN
            RepeatFlag <- TRUE
        ENDIF
    NEXT Other
NEXT Index

IF LENGTH(Pass) < 6 OR LENGTH(Pass) > 8 THEN
    OUTPUT "Length must be 6 to 8"
ELSE
    IF NOT LetterFlag OR NOT DigitFlag THEN
        OUTPUT "Needs a letter and a digit"
    ELSE
        IF RepeatFlag THEN
            OUTPUT "Characters must not repeat"
        ELSE
            OUTPUT "Code accepted"
        ENDIF
    ENDIF
ENDIF`,
    solutionExplanation: 'One pass sets a flag for each kind of character. The inner loop starts at Index + 1 so a character is never compared with itself. Keeping the messages in a single nested IF makes the order of the rules clear.',
    testCases: [
      { inputs: ['PASSWRD2'], expectedOutput: 'Characters must not repeat', description: 'Repeated S', sortOrder: 0 },
      { inputs: ['K7PLM2'], expectedOutput: 'Code accepted', description: 'Six characters, all rules met', sortOrder: 1 },
      { inputs: ['K7P'], expectedOutput: 'Length must be 6 to 8', description: 'Too short', sortOrder: 2 },
      { inputs: ['PASSWORD'], expectedOutput: 'Needs a letter and a digit', description: 'No digit, and also a repeat', sortOrder: 3, isHidden: true },
      { inputs: ['123456'], expectedOutput: 'Needs a letter and a digit', description: 'No letter', sortOrder: 4, isHidden: true },
      { inputs: ['ABCDEFG1'], expectedOutput: 'Code accepted', description: 'Eight characters', sortOrder: 5, isHidden: true },
      { inputs: ['ABCDEFGH1'], expectedOutput: 'Length must be 6 to 8', description: 'Nine characters', sortOrder: 6, isHidden: true },
      { inputs: ['7ABCD7'], expectedOutput: 'Characters must not repeat', description: 'First and last characters repeat', sortOrder: 7, isHidden: true },
    ],
  },

  {
    title: 'Word List Line Finder',
    description: `The file \`words.txt\` stores one lower-case word per line. Every word is different.

Input a word in any mix of capitals and find the line it is stored on. Stop reading the file as soon as the word is found.

**Input:** One word.
**Output:** \`Line <number>\`, or \`Not Found\`.

**Example:** with a file containing \`apple\`, \`river\`, \`stone\`, \`marble\`
\`\`\`
Input:  Stone
Output: Line 3
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'File Handling',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 22', 'Past Paper', 'Adapted', 'File Handling', 'Linear Search'],
    ...session2026,
    variant: 2,
    paper: '9618/22',
    questionNumber: 3,
    marks: 6,
    starterCode: `DECLARE SearchWord, FileWord : STRING
DECLARE LineCount : INTEGER
DECLARE Found : BOOLEAN

INPUT SearchWord
OPENFILE "words.txt" FOR READ

// Read until the word is found or the file ends

CLOSEFILE "words.txt"`,
    hints: [
      'Convert the input with LCASE( ) once, before the loop.',
      'The loop condition needs both parts: WHILE NOT EOF("words.txt") AND Found = FALSE DO.',
      'Add 1 to LineCount for every line you read, before comparing.',
    ],
    solution: `DECLARE SearchWord, FileWord : STRING
DECLARE LineCount : INTEGER
DECLARE Found : BOOLEAN

INPUT SearchWord
SearchWord <- LCASE(SearchWord)
LineCount <- 0
Found <- FALSE

OPENFILE "words.txt" FOR READ
WHILE NOT EOF("words.txt") AND Found = FALSE DO
    READFILE "words.txt", FileWord
    LineCount <- LineCount + 1
    IF FileWord = SearchWord THEN
        Found <- TRUE
    ENDIF
ENDWHILE
CLOSEFILE "words.txt"

IF Found THEN
    OUTPUT "Line ", LineCount
ELSE
    OUTPUT "Not Found"
ENDIF`,
    solutionExplanation: 'The search is efficient because the loop ends when the word is found, which also leaves LineCount on the right line. The paper asks for these steps in structured English; this is the same algorithm in pseudocode.',
    testCases: [
      { inputs: ['Stone'], expectedOutput: 'Line 3', description: 'Capital letter in the input', sortOrder: 0, initialFiles: JSON.stringify({ 'words.txt': 'apple\nriver\nstone\nmarble' }) },
      { inputs: ['granite'], expectedOutput: 'Not Found', description: 'Word not in the file', sortOrder: 1, initialFiles: JSON.stringify({ 'words.txt': 'apple\nriver\nstone\nmarble' }) },
      { inputs: ['MARBLE'], expectedOutput: 'Line 4', description: 'Last line', sortOrder: 2, isHidden: true, initialFiles: JSON.stringify({ 'words.txt': 'apple\nriver\nstone\nmarble' }) },
      { inputs: ['app'], expectedOutput: 'Not Found', description: 'Part of a word is not a match', sortOrder: 3, isHidden: true, initialFiles: JSON.stringify({ 'words.txt': 'apple' }) },
    ],
  },

  {
    title: 'Browser Back and Forward Stacks',
    description: `A web browser uses two stacks, \`BackStack\` and \`ForwardStack\`, and a variable for the page being displayed.

- \`VISIT\` then a page name: push the current page onto the back stack, **empty the forward stack**, and display the new page.
- \`BACK\`: push the current page onto the forward stack, then pop the back stack and display that page.
- \`FORWARD\`: push the current page onto the back stack, then pop the forward stack and display that page.

After each command, output the page now displayed. If the stack to be popped is empty, output \`Cannot go back\` or \`Cannot go forward\` instead and change nothing.

**Input:** The starting page, the number of commands (up to 20), then the commands. Each \`VISIT\` is followed by a page name on the next line.
**Output:** One line per command.

**Example:**
\`\`\`
Input:  home
        4
        VISIT
        news
        BACK
        FORWARD
        FORWARD
Output: news
        home
        news
        Cannot go forward
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'Stacks',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 22', 'Past Paper', 'Adapted', 'Stacks', 'ADT'],
    ...session2026,
    variant: 2,
    paper: '9618/22',
    questionNumber: 4,
    marks: 10,
    starterCode: `DECLARE BackStack, ForwardStack : ARRAY[1:20] OF STRING
DECLARE BackTop, ForwardTop, NumCommands, Index : INTEGER
DECLARE CurrentPage, Command, NewPage : STRING

BackTop <- 0
ForwardTop <- 0

INPUT CurrentPage
INPUT NumCommands

// Carry out each command`,
    hints: [
      'To push, add 1 to the top pointer and then store. To pop, read the item and then take 1 from the pointer.',
      'You do not need to clear the array to empty a stack. Setting its top pointer to 0 is enough.',
      'Check whether the stack is empty before pushing the current page, or a failed BACK will change the forward stack.',
    ],
    solution: `DECLARE BackStack, ForwardStack : ARRAY[1:20] OF STRING
DECLARE BackTop, ForwardTop, NumCommands, Index : INTEGER
DECLARE CurrentPage, Command, NewPage : STRING

BackTop <- 0
ForwardTop <- 0

INPUT CurrentPage
INPUT NumCommands

FOR Index <- 1 TO NumCommands
    INPUT Command
    CASE OF Command
        "VISIT" : INPUT NewPage
                  BackTop <- BackTop + 1
                  BackStack[BackTop] <- CurrentPage
                  ForwardTop <- 0
                  CurrentPage <- NewPage
                  OUTPUT CurrentPage
        "BACK" : IF BackTop = 0 THEN
                     OUTPUT "Cannot go back"
                 ELSE
                     ForwardTop <- ForwardTop + 1
                     ForwardStack[ForwardTop] <- CurrentPage
                     CurrentPage <- BackStack[BackTop]
                     BackTop <- BackTop - 1
                     OUTPUT CurrentPage
                 ENDIF
        "FORWARD" : IF ForwardTop = 0 THEN
                        OUTPUT "Cannot go forward"
                    ELSE
                        BackTop <- BackTop + 1
                        BackStack[BackTop] <- CurrentPage
                        CurrentPage <- ForwardStack[ForwardTop]
                        ForwardTop <- ForwardTop - 1
                        OUTPUT CurrentPage
                    ENDIF
    ENDCASE
NEXT Index`,
    solutionExplanation: 'BACK and FORWARD mirror each other: push onto one stack, pop from the other. A stack fits because the page needed next is always the one stored most recently. Visiting a new page empties the forward stack because the old forward pages no longer follow from it.',
    testCases: [
      { inputs: ['home', '4', 'VISIT', 'news', 'BACK', 'FORWARD', 'FORWARD'], expectedOutput: 'news\nhome\nnews\nCannot go forward', description: 'Back, forward, then nothing left', sortOrder: 0 },
      { inputs: ['home', '3', 'BACK', 'VISIT', 'maps', 'FORWARD'], expectedOutput: 'Cannot go back\nmaps\nCannot go forward', description: 'Empty stacks', sortOrder: 1 },
      { inputs: ['home', '6', 'VISIT', 'a', 'VISIT', 'b', 'BACK', 'VISIT', 'c', 'FORWARD', 'BACK'], expectedOutput: 'a\nb\na\nc\nCannot go forward\na', description: 'A new visit clears the forward stack', sortOrder: 2, isHidden: true },
      { inputs: ['home', '7', 'VISIT', 'a', 'VISIT', 'b', 'BACK', 'BACK', 'FORWARD', 'FORWARD', 'BACK'], expectedOutput: 'a\nb\na\nhome\na\nb\na', description: 'All the way back and forward', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Grid Transposition Cipher',
    description: `A message of 1 to 25 characters is encrypted with a grid of five rows and five columns:

1. Pad the message with \`*\` on the end until it has exactly 25 characters.
2. Fill the grid **row by row**.
3. Read the grid **column by column** to make the cipher text.

Write these modules:

- \`AddPadding()\` inputs the plain text, returning the padded version. While the text has more than 25 characters it outputs \`Too long\` and inputs it again.
- \`PopulateGrid(PaddedText)\` fills the global array \`Grid\` and outputs it, one row per line.
- \`Encrypt()\` returns the cipher text.

**Input:** The message (no spaces).
**Output:** The five grid rows, then the cipher text.

**Example:**
\`\`\`
Input:  MEETATNOON
Output: MEETA
        TNOON
        *****
        *****
        *****
        MT***EN***EO***TO***AN***
\`\`\``,
    difficulty: 'HARD' as const,
    topic: '2D Arrays',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 22', 'Past Paper', 'Adapted', '2D Arrays', 'String Processing', 'Modules'],
    ...session2026,
    variant: 2,
    paper: '9618/22',
    questionNumber: 6,
    marks: 14,
    starterCode: `DECLARE Grid : ARRAY[1:5, 1:5] OF CHAR
DECLARE PlainText : STRING

FUNCTION AddPadding() RETURNS STRING
    // Input the text, check its length and pad it with "*"
ENDFUNCTION

PROCEDURE PopulateGrid(PaddedText : STRING)
    // Fill Grid row by row and output each row on one line
ENDPROCEDURE

FUNCTION Encrypt() RETURNS STRING
    // Read Grid column by column
ENDFUNCTION

PlainText <- AddPadding()
CALL PopulateGrid(PlainText)
OUTPUT Encrypt()`,
    hints: [
      'In AddPadding, use WHILE LENGTH(Text) < 25 DO to add one "*" at a time.',
      'Keep a separate Position variable that goes up by 1 for each cell, or work it out as (Row - 1) * 5 + Column.',
      'Encrypt is the same nested loop with the column as the outer loop and the row as the inner loop.',
    ],
    solution: `DECLARE Grid : ARRAY[1:5, 1:5] OF CHAR
DECLARE PlainText : STRING

FUNCTION AddPadding() RETURNS STRING
    DECLARE Text : STRING
    INPUT Text
    WHILE LENGTH(Text) > 25 DO
        OUTPUT "Too long"
        INPUT Text
    ENDWHILE
    WHILE LENGTH(Text) < 25 DO
        Text <- Text & "*"
    ENDWHILE
    RETURN Text
ENDFUNCTION

PROCEDURE PopulateGrid(PaddedText : STRING)
    DECLARE Row, Column, Position : INTEGER
    DECLARE RowText : STRING
    Position <- 1
    FOR Row <- 1 TO 5
        RowText <- ""
        FOR Column <- 1 TO 5
            Grid[Row, Column] <- MID(PaddedText, Position, 1)
            RowText <- RowText & Grid[Row, Column]
            Position <- Position + 1
        NEXT Column
        OUTPUT RowText
    NEXT Row
ENDPROCEDURE

FUNCTION Encrypt() RETURNS STRING
    DECLARE Row, Column : INTEGER
    DECLARE CipherText : STRING
    CipherText <- ""
    FOR Column <- 1 TO 5
        FOR Row <- 1 TO 5
            CipherText <- CipherText & Grid[Row, Column]
        NEXT Row
    NEXT Column
    RETURN CipherText
ENDFUNCTION

PlainText <- AddPadding()
CALL PopulateGrid(PlainText)
OUTPUT Encrypt()`,
    solutionExplanation: 'Padding first guarantees that all 25 cells get a character. The only difference between filling the grid and reading the cipher text is which loop is on the outside. Building each row in a string lets the whole row be output on one line.',
    testCases: [
      { inputs: ['MEETATNOON'], expectedOutput: 'MEETA\nTNOON\n*****\n*****\n*****\nMT***EN***EO***TO***AN***', description: 'Ten characters', sortOrder: 0 },
      { inputs: ['THISISAMESSAGEFORYOU'], expectedOutput: 'THISI\nSAMES\nSAGEF\nORYOU\n*****\nTSSO*HAAR*IMGY*SEEO*ISFU*', description: 'Twenty characters', sortOrder: 1 },
      { inputs: ['ABCDEFGHIJKLMNOPQRSTUVWXY'], expectedOutput: 'ABCDE\nFGHIJ\nKLMNO\nPQRST\nUVWXY\nAFKPUBGLQVCHMRWDINSXEJOTY', description: 'Exactly 25, no padding', sortOrder: 2, isHidden: true },
      { inputs: ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'HI'], expectedOutput: 'Too long\nHI***\n*****\n*****\n*****\n*****\nH****I*******************', description: 'Too long, then two characters', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Interview File Search',
    description: `Each line of \`jobapps.txt\` stores one interview as a single string with no separators:

\`<initial><first 5 letters of surname><office><summary>\`

The office is \`A\`, \`B\` or \`C\`. For example, Peter Watkins was seen at office B: \`PWatkiBSecond interview\`.

Write a function \`InterviewSummary(Packet)\` that returns the summary text. Then input an applicant's first name and surname, and search the file for the first line that matches their initial and shortened surname.

**Input:** First name, then surname (at least five letters).
**Output:** \`Office <office>: <summary>\`, or \`Name not found\`.

**Example:** if the file contains \`PWatkiBSecond interview\`
\`\`\`
Input:  Peter
        Watkins
Output: Office B: Second interview
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'File Handling',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 23', 'Past Paper', 'Adapted', 'File Handling', 'String Processing', 'Functions'],
    ...session2026,
    variant: 3,
    paper: '9618/23',
    questionNumber: 5,
    marks: 9,
    starterCode: `FUNCTION InterviewSummary(Packet : STRING) RETURNS STRING
    // Return everything after the office code
ENDFUNCTION

DECLARE FirstName, Surname, Packet, SearchKey : STRING
DECLARE Found : BOOLEAN

INPUT FirstName
INPUT Surname

// Search jobapps.txt for the applicant`,
    hints: [
      'The first 6 characters identify the person, the 7th is the office and the summary starts at the 8th.',
      'Build a search key: LEFT(FirstName, 1) & LEFT(Surname, 5). Compare it with LEFT(Packet, 6).',
      'RIGHT(Packet, LENGTH(Packet) - 7) gives the summary whatever its length.',
    ],
    solution: `FUNCTION InterviewSummary(Packet : STRING) RETURNS STRING
    RETURN RIGHT(Packet, LENGTH(Packet) - 7)
ENDFUNCTION

DECLARE FirstName, Surname, Packet, SearchKey : STRING
DECLARE Found : BOOLEAN

INPUT FirstName
INPUT Surname

SearchKey <- LEFT(FirstName, 1) & LEFT(Surname, 5)
Found <- FALSE

OPENFILE "jobapps.txt" FOR READ
WHILE NOT EOF("jobapps.txt") AND Found = FALSE DO
    READFILE "jobapps.txt", Packet
    IF LEFT(Packet, 6) = SearchKey THEN
        Found <- TRUE
        OUTPUT "Office ", MID(Packet, 7, 1), ": ", InterviewSummary(Packet)
    ENDIF
ENDWHILE
CLOSEFILE "jobapps.txt"

IF Found = FALSE THEN
    OUTPUT "Name not found"
ENDIF`,
    solutionExplanation: 'Every field except the summary has a fixed width, so positions can be used instead of separators. The summary length changes, so it is found from the length of the whole packet. The loop stops at the first match or the end of the file.',
    testCases: [
      { inputs: ['Peter', 'Watkins'], expectedOutput: 'Office B: Second interview', description: 'First line', sortOrder: 0, initialFiles: JSON.stringify({ 'jobapps.txt': 'PWatkiBSecond interview\nSYusufAOffer made\nMHarriCNot suitable' }) },
      { inputs: ['Paul', 'Watson'], expectedOutput: 'Name not found', description: 'Similar surname', sortOrder: 1, initialFiles: JSON.stringify({ 'jobapps.txt': 'PWatkiBSecond interview\nSYusufAOffer made\nMHarriCNot suitable' }) },
      { inputs: ['Mona', 'Harrison'], expectedOutput: 'Office C: Not suitable', description: 'Last line', sortOrder: 2, isHidden: true, initialFiles: JSON.stringify({ 'jobapps.txt': 'PWatkiBSecond interview\nSYusufAOffer made\nMHarriCNot suitable' }) },
      { inputs: ['Sara', 'Watkins'], expectedOutput: 'Office A: Call back in May', description: 'Same surname, different initial', sortOrder: 3, isHidden: true, initialFiles: JSON.stringify({ 'jobapps.txt': 'PWatkiBSecond interview\nSWatkiACall back in May' }) },
    ],
  },

  {
    title: 'Delete from an Ordered Linked List',
    description: `An alphabetical linked list is stored in two arrays: \`Data\` for the items and \`Pointer\` for the index of the next node. \`StartPointer\` is the first node and a pointer of \`0\` means the end. Unused nodes are linked in a free list that starts at \`FreePointer\`.

The program sets up the list \`BEAR → FOX → LYNX → OWL\`. Write procedure \`DeleteItem(Target)\` that:

- unlinks the node holding \`Target\`, including when it is the **first** or **last** node
- adds that node to the **front** of the free list
- outputs \`Not found\` and changes nothing if \`Target\` is not in the list

**Input:** The number of deletions, then the items to delete.
**Output:** Any \`Not found\` messages, then the remaining items in order (or \`List is empty\`), then \`Free: \` and the value of \`FreePointer\`.

**Example:**
\`\`\`
Input:  1
        FOX
Output: BEAR
        LYNX
        OWL
        Free: 1
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'Linked Lists',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 23', 'Past Paper', 'Adapted', 'Linked Lists', 'ADT'],
    ...session2026,
    variant: 3,
    paper: '9618/23',
    questionNumber: 6,
    marks: 12,
    starterCode: `DECLARE Data : ARRAY[1:6] OF STRING
DECLARE Pointer : ARRAY[1:6] OF INTEGER
DECLARE StartPointer, FreePointer : INTEGER

PROCEDURE DeleteItem(Target : STRING)
    // Find the node, unlink it and return it to the free list
ENDPROCEDURE

DECLARE NumDeletes, Index, Current : INTEGER
DECLARE Item : STRING

// BEAR (4) -> FOX (1) -> LYNX (5) -> OWL (2). Free list: 3 -> 6
Data[4] <- "BEAR"
Pointer[4] <- 1
Data[1] <- "FOX"
Pointer[1] <- 5
Data[5] <- "LYNX"
Pointer[5] <- 2
Data[2] <- "OWL"
Pointer[2] <- 0
StartPointer <- 4
Pointer[3] <- 6
Pointer[6] <- 0
FreePointer <- 3

INPUT NumDeletes
FOR Index <- 1 TO NumDeletes
    INPUT Item
    CALL DeleteItem(Item)
NEXT Index

IF StartPointer = 0 THEN
    OUTPUT "List is empty"
ENDIF
Current <- StartPointer
WHILE Current <> 0 DO
    OUTPUT Data[Current]
    Current <- Pointer[Current]
ENDWHILE
OUTPUT "Free: ", FreePointer`,
    hints: [
      'Walk the list with two variables, Previous and Current. Previous starts at 0.',
      'If Previous is still 0 when you find the item, it is the first node, so StartPointer must change. Otherwise change Pointer[Previous].',
      'Change Pointer[Current] to join the free list only after you have used its old value to unlink the node.',
    ],
    solution: `DECLARE Data : ARRAY[1:6] OF STRING
DECLARE Pointer : ARRAY[1:6] OF INTEGER
DECLARE StartPointer, FreePointer : INTEGER

PROCEDURE DeleteItem(Target : STRING)
    DECLARE Previous, ThisNode : INTEGER
    DECLARE Found : BOOLEAN
    Previous <- 0
    ThisNode <- StartPointer
    Found <- FALSE
    WHILE ThisNode <> 0 AND Found = FALSE DO
        IF Data[ThisNode] = Target THEN
            Found <- TRUE
        ELSE
            Previous <- ThisNode
            ThisNode <- Pointer[ThisNode]
        ENDIF
    ENDWHILE
    IF Found = FALSE THEN
        OUTPUT "Not found"
    ELSE
        IF Previous = 0 THEN
            StartPointer <- Pointer[ThisNode]
        ELSE
            Pointer[Previous] <- Pointer[ThisNode]
        ENDIF
        Pointer[ThisNode] <- FreePointer
        FreePointer <- ThisNode
    ENDIF
ENDPROCEDURE

DECLARE NumDeletes, Index, Current : INTEGER
DECLARE Item : STRING

// BEAR (4) -> FOX (1) -> LYNX (5) -> OWL (2). Free list: 3 -> 6
Data[4] <- "BEAR"
Pointer[4] <- 1
Data[1] <- "FOX"
Pointer[1] <- 5
Data[5] <- "LYNX"
Pointer[5] <- 2
Data[2] <- "OWL"
Pointer[2] <- 0
StartPointer <- 4
Pointer[3] <- 6
Pointer[6] <- 0
FreePointer <- 3

INPUT NumDeletes
FOR Index <- 1 TO NumDeletes
    INPUT Item
    CALL DeleteItem(Item)
NEXT Index

IF StartPointer = 0 THEN
    OUTPUT "List is empty"
ENDIF
Current <- StartPointer
WHILE Current <> 0 DO
    OUTPUT Data[Current]
    Current <- Pointer[Current]
ENDWHILE
OUTPUT "Free: ", FreePointer`,
    solutionExplanation: 'Deleting never moves data, it only changes pointers. The special cases are an empty list, the item not being there, and deleting the first node, where StartPointer changes instead of another node. Deleting the last node needs no special code, because the null pointer is copied back to the node before it.',
    testCases: [
      { inputs: ['1', 'FOX'], expectedOutput: 'BEAR\nLYNX\nOWL\nFree: 1', description: 'Middle node', sortOrder: 0 },
      { inputs: ['1', 'BEAR'], expectedOutput: 'FOX\nLYNX\nOWL\nFree: 4', description: 'First node', sortOrder: 1 },
      { inputs: ['2', 'OWL', 'CAT'], expectedOutput: 'Not found\nBEAR\nFOX\nLYNX\nFree: 2', description: 'Last node, then a missing item', sortOrder: 2, isHidden: true },
      { inputs: ['5', 'BEAR', 'FOX', 'LYNX', 'OWL', 'OWL'], expectedOutput: 'Not found\nList is empty\nFree: 2', description: 'Delete everything, then try again', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Largest Shared Factor from a List',
    description: `Input two integers, \`Num1\` and \`Num2\`, each from 2 to 200. Work in two stages:

1. Store every factor of \`Num1\` from 2 up to \`Num1\` itself in the array \`Data\`, in ascending order. Output how many were found.
2. Search \`Data\` **from the last factor backwards** for the first one that also divides \`Num2\`. Output it, or \`Nothing shared\` if there is none.

**Input:** \`Num1\`, then \`Num2\`.
**Output:** The number of factors, then the largest shared factor or \`Nothing shared\`.

**Example:**
\`\`\`
Input:  20
        8
Output: 5 factors
        4
\`\`\`
(The factors of 20 are 2, 4, 5, 10 and 20.)`,
    difficulty: 'MEDIUM' as const,
    topic: 'Algorithms',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 23', 'Past Paper', 'Adapted', 'Arrays', 'Algorithms', 'DIV and MOD'],
    ...session2026,
    variant: 3,
    paper: '9618/23',
    questionNumber: 7,
    marks: 8,
    starterCode: `DECLARE Data : ARRAY[1:100] OF INTEGER
DECLARE Num1, Num2, Index, Count : INTEGER
DECLARE Match : BOOLEAN

INPUT Num1
INPUT Num2

// Stage 1: store the factors of Num1

// Stage 2: search backwards for one that divides Num2`,
    hints: [
      'A number is a factor when Num1 MOD Count = 0.',
      'After stage 1, Index should be the number of factors stored, which is also the position of the largest.',
      'In stage 2, take 1 from Index until a match is found or Index reaches 0.',
    ],
    solution: `DECLARE Data : ARRAY[1:100] OF INTEGER
DECLARE Num1, Num2, Index, Count : INTEGER
DECLARE Match : BOOLEAN

INPUT Num1
INPUT Num2

// Stage 1: store the factors of Num1
Index <- 0
FOR Count <- 2 TO Num1
    IF Num1 MOD Count = 0 THEN
        Index <- Index + 1
        Data[Index] <- Count
    ENDIF
NEXT Count
OUTPUT Index, " factors"

// Stage 2: search backwards for one that divides Num2
Match <- FALSE
REPEAT
    IF Num2 MOD Data[Index] = 0 THEN
        Match <- TRUE
    ELSE
        Index <- Index - 1
    ENDIF
UNTIL Match = TRUE OR Index = 0

IF Match = TRUE THEN
    OUTPUT Data[Index]
ELSE
    OUTPUT "Nothing shared"
ENDIF`,
    solutionExplanation: 'The factors are stored in ascending order, so searching backwards means the first match is the largest: the highest common factor. Num1 is always a factor of itself, so there is at least one item and the REPEAT loop is safe to enter.',
    testCases: [
      { inputs: ['20', '8'], expectedOutput: '5 factors\n4', description: 'Highest common factor is 4', sortOrder: 0 },
      { inputs: ['9', '8'], expectedOutput: '2 factors\nNothing shared', description: 'No shared factor', sortOrder: 1 },
      { inputs: ['12', '6'], expectedOutput: '5 factors\n6', description: 'Second number divides the first', sortOrder: 2, isHidden: true },
      { inputs: ['13', '26'], expectedOutput: '1 factors\n13', description: 'Prime first number', sortOrder: 3, isHidden: true },
      { inputs: ['36', '24'], expectedOutput: '8 factors\n12', description: 'Many factors', sortOrder: 4, isHidden: true },
    ],
  },

  {
    title: 'First Suitable Storage Bin',
    description: `A warehouse has three levels (0 to 2) with two bins on each (1 and 2). Each bin is a record of type \`BinData\` with a \`Size\` (\`Small\`, \`Medium\` or \`Large\`) and \`InUse\` (\`TRUE\` or \`FALSE\`).

Write a function \`FindBin(SizeNeeded)\` that searches level 0 first, then level 1, then level 2. It returns the location of the first bin that is not in use and has exactly the size needed.

**Input:** The size and in-use value of each bin (level 0 bins 1 and 2, then levels 1 and 2), then the size needed.
**Output:** \`Level: <level> Bin: <bin>\`, or \`No bins available\`.

**Example:**
\`\`\`
Input:  Small
        TRUE
        Large
        FALSE
        Medium
        TRUE
        Small
        FALSE
        Large
        FALSE
        Medium
        FALSE
        Small
Output: Level: 1 Bin: 2
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Data Types',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 23', 'Past Paper', 'Adapted', 'Records', '2D Arrays', 'Functions'],
    ...session2026,
    variant: 3,
    paper: '9618/23',
    questionNumber: 8,
    part: 'b',
    marks: 9,
    starterCode: `TYPE BinData
    DECLARE Size : STRING
    DECLARE InUse : BOOLEAN
ENDTYPE

DECLARE Bins : ARRAY[0:2, 1:2] OF BinData
DECLARE Level, BinNumber : INTEGER
DECLARE SizeNeeded : STRING

FUNCTION FindBin(SizeWanted : STRING) RETURNS STRING
    // Return the location of the first suitable bin
ENDFUNCTION

// Read the bins, read the size needed, then output the result of FindBin`,
    hints: [
      'Use nested loops with the level on the outside so all of level 0 is searched first.',
      'RETURN ends the function straight away, so returning inside the loop gives you the first match.',
      'If the loops finish without returning, no bin was suitable. RETURN "No bins available" after them.',
    ],
    solution: `TYPE BinData
    DECLARE Size : STRING
    DECLARE InUse : BOOLEAN
ENDTYPE

DECLARE Bins : ARRAY[0:2, 1:2] OF BinData
DECLARE Level, BinNumber : INTEGER
DECLARE SizeNeeded : STRING

FUNCTION FindBin(SizeWanted : STRING) RETURNS STRING
    DECLARE L, B : INTEGER
    FOR L <- 0 TO 2
        FOR B <- 1 TO 2
            IF Bins[L, B].InUse = FALSE AND Bins[L, B].Size = SizeWanted THEN
                RETURN "Level: " & L & " Bin: " & B
            ENDIF
        NEXT B
    NEXT L
    RETURN "No bins available"
ENDFUNCTION

FOR Level <- 0 TO 2
    FOR BinNumber <- 1 TO 2
        INPUT Bins[Level, BinNumber].Size
        INPUT Bins[Level, BinNumber].InUse
    NEXT BinNumber
NEXT Level

INPUT SizeNeeded
OUTPUT FindBin(SizeNeeded)`,
    solutionExplanation: 'The outer loop over levels gives the search order the question asks for. Returning from inside the loops stops at the first suitable bin. A flag and a conditional loop would do the same job if you prefer a single RETURN.',
    testCases: [
      { inputs: ['Small', 'TRUE', 'Large', 'FALSE', 'Medium', 'TRUE', 'Small', 'FALSE', 'Large', 'FALSE', 'Medium', 'FALSE', 'Small'], expectedOutput: 'Level: 1 Bin: 2', description: 'Skips a bin in use', sortOrder: 0 },
      { inputs: ['Small', 'TRUE', 'Large', 'FALSE', 'Medium', 'TRUE', 'Small', 'FALSE', 'Large', 'FALSE', 'Medium', 'FALSE', 'Large'], expectedOutput: 'Level: 0 Bin: 2', description: 'First of two matches', sortOrder: 1 },
      { inputs: ['Small', 'TRUE', 'Large', 'FALSE', 'Medium', 'TRUE', 'Small', 'FALSE', 'Large', 'FALSE', 'Medium', 'FALSE', 'Medium'], expectedOutput: 'Level: 2 Bin: 2', description: 'Last bin of all', sortOrder: 2, isHidden: true },
      { inputs: ['Small', 'TRUE', 'Large', 'FALSE', 'Large', 'FALSE', 'Small', 'TRUE', 'Large', 'FALSE', 'Large', 'FALSE', 'Small'], expectedOutput: 'No bins available', description: 'Right size, all in use', sortOrder: 3, isHidden: true },
    ],
  },

  // ══════════════════════════════════════════════════════ 9618 PAPER 4 ═══

  {
    title: 'Filter Model Kits into a File',
    description: `Each line of \`kits.txt\` describes a model kit (at most 20 lines), with the fields separated by commas:

\`<name>,<pieces>,<level>,<theme>\`

Write a program that:

1. reads every kit into an array of records of type \`KitRecord\`
2. inputs a level until it is \`easy\`, \`medium\` or \`expert\` in any mix of capitals, outputting \`Invalid level\` for each bad value
3. writes every kit with that level to \`selected.txt\`, in the same comma-separated format
4. reads \`selected.txt\` back and outputs each line, then \`<count> kit(s) saved\`

**Input:** One or more levels.
**Output:** Any \`Invalid level\` messages, the lines saved, then the count.

**Example:** with a file containing
\`\`\`
Fire Boat,420,Medium,Town
Moon Base,1310,Expert,Space
\`\`\`
\`\`\`
Input:  hard
        EXPERT
Output: Invalid level
        Moon Base,1310,Expert,Space
        1 kit(s) saved
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'File Handling',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 41', 'Past Paper', 'Adapted', 'File Handling', 'Records', 'Validation'],
    ...session2026,
    variant: 1,
    paper: '9618/41',
    questionNumber: 2,
    marks: 14,
    starterCode: `TYPE KitRecord
    DECLARE KitName : STRING
    DECLARE Pieces : INTEGER
    DECLARE Level : STRING
    DECLARE Theme : STRING
ENDTYPE

DECLARE Kits : ARRAY[1:20] OF KitRecord
DECLARE NumKits : INTEGER

FUNCTION GetField(Line : STRING, FieldNumber : INTEGER) RETURNS STRING
    // Return one field from a comma-separated line
ENDFUNCTION

// Read the kits, validate the level, write the matches, read them back`,
    hints: [
      'In GetField, go through the line one character at a time. Count the commas, and build up the text while the count matches the field you want.',
      'Compare with LCASE( ) on both sides so capitals do not matter.',
      'Join the fields with & "," & when writing. Close selected.txt after writing, before you open it again to read.',
    ],
    solution: `TYPE KitRecord
    DECLARE KitName : STRING
    DECLARE Pieces : INTEGER
    DECLARE Level : STRING
    DECLARE Theme : STRING
ENDTYPE

DECLARE Kits : ARRAY[1:20] OF KitRecord
DECLARE NumKits, Index, Saved : INTEGER
DECLARE Line, Wanted : STRING

FUNCTION GetField(Line : STRING, FieldNumber : INTEGER) RETURNS STRING
    DECLARE Position, CurrentField : INTEGER
    DECLARE Ch, Field : STRING
    CurrentField <- 1
    Field <- ""
    FOR Position <- 1 TO LENGTH(Line)
        Ch <- MID(Line, Position, 1)
        IF Ch = "," THEN
            CurrentField <- CurrentField + 1
        ELSE
            IF CurrentField = FieldNumber THEN
                Field <- Field & Ch
            ENDIF
        ENDIF
    NEXT Position
    RETURN Field
ENDFUNCTION

NumKits <- 0
OPENFILE "kits.txt" FOR READ
WHILE NOT EOF("kits.txt") DO
    READFILE "kits.txt", Line
    NumKits <- NumKits + 1
    Kits[NumKits].KitName <- GetField(Line, 1)
    Kits[NumKits].Pieces <- STRING_TO_NUM(GetField(Line, 2))
    Kits[NumKits].Level <- GetField(Line, 3)
    Kits[NumKits].Theme <- GetField(Line, 4)
ENDWHILE
CLOSEFILE "kits.txt"

INPUT Wanted
Wanted <- LCASE(Wanted)
WHILE Wanted <> "easy" AND Wanted <> "medium" AND Wanted <> "expert" DO
    OUTPUT "Invalid level"
    INPUT Wanted
    Wanted <- LCASE(Wanted)
ENDWHILE

Saved <- 0
OPENFILE "selected.txt" FOR WRITE
FOR Index <- 1 TO NumKits
    IF LCASE(Kits[Index].Level) = Wanted THEN
        Line <- Kits[Index].KitName & "," & Kits[Index].Pieces & "," & Kits[Index].Level & "," & Kits[Index].Theme
        WRITEFILE "selected.txt", Line
        Saved <- Saved + 1
    ENDIF
NEXT Index
CLOSEFILE "selected.txt"

OPENFILE "selected.txt" FOR READ
FOR Index <- 1 TO Saved
    READFILE "selected.txt", Line
    OUTPUT Line
NEXT Index
CLOSEFILE "selected.txt"
OUTPUT Saved, " kit(s) saved"`,
    solutionExplanation: 'GetField does the job of a split function: it counts commas and keeps only the characters of the field asked for. Storing the data as records first means the filter works on named fields. The output file has to be closed after writing before it can be opened for reading.',
    testCases: [
      { inputs: ['hard', 'EXPERT'], expectedOutput: 'Invalid level\nMoon Base,1310,Expert,Space\n1 kit(s) saved', description: 'Invalid level first', sortOrder: 0, initialFiles: JSON.stringify({ 'kits.txt': 'Fire Boat,420,Medium,Town\nMoon Base,1310,Expert,Space' }) },
      { inputs: ['medium'], expectedOutput: 'Fire Boat,420,Medium,Town\nCastle Gate,610,Medium,History\n2 kit(s) saved', description: 'Two matches', sortOrder: 1, initialFiles: JSON.stringify({ 'kits.txt': 'Fire Boat,420,Medium,Town\nMoon Base,1310,Expert,Space\nCorner Shop,250,Easy,Town\nCastle Gate,610,Medium,History' }) },
      { inputs: ['Easy'], expectedOutput: '0 kit(s) saved', description: 'No kits at that level', sortOrder: 2, isHidden: true, initialFiles: JSON.stringify({ 'kits.txt': 'Moon Base,1310,Expert,Space' }) },
    ],
  },

  {
    title: 'Path of Rewards Classes',
    description: `A game path has a number of spaces, and each space can hold one reward. Write two classes.

\`Reward\` has a \`Kind\` (\`Money\` or \`Experience\`) and an \`Amount\`, both set by the constructor, with \`GetKind()\` and \`GetAmount()\`.

\`Path\` stores up to 10 \`Reward\` objects:

- the constructor takes the number of spaces on this path
- \`AddReward(NewReward)\` stores the object in the next space and returns \`TRUE\`, or returns \`FALSE\` if every space is used
- \`Describe()\` returns the rewards in order as \`<Kind>-<Amount>\`, separated by single spaces
- \`TotalOf(Kind)\` returns the sum of the amounts of one kind

Output \`Path full\` each time \`AddReward\` returns \`FALSE\`.

**Input:** The number of spaces, the number of rewards, then the kind and amount of each reward.
**Output:** Any \`Path full\` messages, the description, then \`Money total: <total>\`.

**Example:**
\`\`\`
Input:  3
        4
        Money
        50
        Experience
        100
        Money
        200
        Money
        20
Output: Path full
        Money-50 Experience-100 Money-200
        Money total: 250
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'Object-Oriented Programming',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 41', 'Past Paper', 'Adapted', 'OOP', 'Classes', 'Arrays'],
    ...session2026,
    variant: 1,
    paper: '9618/41',
    questionNumber: 3,
    marks: 14,
    starterCode: `CLASS Reward
    // Private Kind and Amount, constructor, GetKind, GetAmount
ENDCLASS

CLASS Path
    PRIVATE Spaces : ARRAY[1:10] OF Reward
    PRIVATE NumberSpaces : INTEGER
    PRIVATE Used : INTEGER
    // Constructor, AddReward, Describe, TotalOf
ENDCLASS

DECLARE NumSpaces, NumRewards, Index, Amount : INTEGER
DECLARE Kind : STRING

INPUT NumSpaces
INPUT NumRewards

// Create the path, add the rewards, then output the results`,
    hints: [
      'The Path constructor should store the number of spaces and set Used to 0.',
      'In AddReward, compare Used with NumberSpaces before adding, then RETURN TRUE or FALSE.',
      'In Describe, add a space before every reward except the first. Call the get methods on each object, for example Spaces[Index].GetKind().',
    ],
    solution: `CLASS Reward
    PRIVATE Kind : STRING
    PRIVATE Amount : INTEGER

    PUBLIC PROCEDURE NEW(K : STRING, A : INTEGER)
        Kind <- K
        Amount <- A
    ENDPROCEDURE

    PUBLIC FUNCTION GetKind() RETURNS STRING
        RETURN Kind
    ENDFUNCTION

    PUBLIC FUNCTION GetAmount() RETURNS INTEGER
        RETURN Amount
    ENDFUNCTION
ENDCLASS

CLASS Path
    PRIVATE Spaces : ARRAY[1:10] OF Reward
    PRIVATE NumberSpaces : INTEGER
    PRIVATE Used : INTEGER

    PUBLIC PROCEDURE NEW(Size : INTEGER)
        NumberSpaces <- Size
        Used <- 0
    ENDPROCEDURE

    PUBLIC FUNCTION AddReward(NewReward : Reward) RETURNS BOOLEAN
        IF Used = NumberSpaces THEN
            RETURN FALSE
        ENDIF
        Used <- Used + 1
        Spaces[Used] <- NewReward
        RETURN TRUE
    ENDFUNCTION

    PUBLIC FUNCTION Describe() RETURNS STRING
        DECLARE Position : INTEGER
        DECLARE Text : STRING
        Text <- ""
        FOR Position <- 1 TO Used
            IF Position > 1 THEN
                Text <- Text & " "
            ENDIF
            Text <- Text & Spaces[Position].GetKind() & "-" & Spaces[Position].GetAmount()
        NEXT Position
        RETURN Text
    ENDFUNCTION

    PUBLIC FUNCTION TotalOf(Wanted : STRING) RETURNS INTEGER
        DECLARE Position, Total : INTEGER
        Total <- 0
        FOR Position <- 1 TO Used
            IF Spaces[Position].GetKind() = Wanted THEN
                Total <- Total + Spaces[Position].GetAmount()
            ENDIF
        NEXT Position
        RETURN Total
    ENDFUNCTION
ENDCLASS

DECLARE NumSpaces, NumRewards, Index, Amount : INTEGER
DECLARE Kind : STRING
DECLARE Path1 : Path
DECLARE ThisReward : Reward

INPUT NumSpaces
INPUT NumRewards
Path1 <- NEW Path(NumSpaces)

FOR Index <- 1 TO NumRewards
    INPUT Kind
    INPUT Amount
    ThisReward <- NEW Reward(Kind, Amount)
    IF NOT Path1.AddReward(ThisReward) THEN
        OUTPUT "Path full"
    ENDIF
NEXT Index

OUTPUT Path1.Describe()
OUTPUT "Money total: ", Path1.TotalOf("Money")`,
    solutionExplanation: 'Path contains Reward objects, which is containment (aggregation) rather than inheritance. Its array and counters are private, so the only way to add a reward is AddReward, which can refuse. The private attributes of Reward are read through its get methods, even from inside Path.',
    testCases: [
      { inputs: ['3', '4', 'Money', '50', 'Experience', '100', 'Money', '200', 'Money', '20'], expectedOutput: 'Path full\nMoney-50 Experience-100 Money-200\nMoney total: 250', description: 'One reward too many', sortOrder: 0 },
      { inputs: ['5', '2', 'Experience', '30', 'Money', '20'], expectedOutput: 'Experience-30 Money-20\nMoney total: 20', description: 'Spaces left over', sortOrder: 1 },
      { inputs: ['1', '3', 'Experience', '5', 'Money', '10', 'Money', '15'], expectedOutput: 'Path full\nPath full\nExperience-5\nMoney total: 0', description: 'Rejected money is not counted', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'Longest, Shortest and Insertion Sort',
    description: `Input a number of lower-case words (2 to 20) into an array. Write:

- procedure \`FindLongestShortest()\` that outputs the longest and the shortest word. If words tie for length, use the one input first.
- procedure \`InsertionSort()\` that sorts the array into ascending alphabetical order with an insertion sort.

Call them in that order, then output the sorted words.

**Input:** The number of words, then the words.
**Output:** \`Longest: <word>\`, \`Shortest: <word>\`, then the sorted words, one per line.

**Example:**
\`\`\`
Input:  4
        laptop
        cable
        touchpad
        tv
Output: Longest: touchpad
        Shortest: tv
        cable
        laptop
        touchpad
        tv
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Algorithms',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 42', 'Past Paper', 'Adapted', 'Insertion Sort', 'String Processing', 'Arrays'],
    ...session2026,
    variant: 2,
    paper: '9618/42',
    questionNumber: 1,
    marks: 12,
    starterCode: `DECLARE TheData : ARRAY[1:20] OF STRING
DECLARE NumWords, Index : INTEGER

PROCEDURE FindLongestShortest()
    // Output the longest and shortest words
ENDPROCEDURE

PROCEDURE InsertionSort()
    // Sort TheData[1] to TheData[NumWords]
ENDPROCEDURE

INPUT NumWords
FOR Index <- 1 TO NumWords
    INPUT TheData[Index]
NEXT Index

CALL FindLongestShortest()
CALL InsertionSort()

FOR Index <- 1 TO NumWords
    OUTPUT TheData[Index]
NEXT Index`,
    hints: [
      'Start both Longest and Shortest as TheData[1], then compare lengths from the second word on. Use > and <, not >= and <=, to keep the first on a tie.',
      'Insertion sort: take the word at Pass (from 2), move larger words one place right, then drop it into the gap.',
      'Use a Boolean to stop the inner loop, so you never look at TheData[0].',
    ],
    solution: `DECLARE TheData : ARRAY[1:20] OF STRING
DECLARE NumWords, Index : INTEGER

PROCEDURE FindLongestShortest()
    DECLARE Longest, Shortest : STRING
    DECLARE Position : INTEGER
    Longest <- TheData[1]
    Shortest <- TheData[1]
    FOR Position <- 2 TO NumWords
        IF LENGTH(TheData[Position]) > LENGTH(Longest) THEN
            Longest <- TheData[Position]
        ENDIF
        IF LENGTH(TheData[Position]) < LENGTH(Shortest) THEN
            Shortest <- TheData[Position]
        ENDIF
    NEXT Position
    OUTPUT "Longest: ", Longest
    OUTPUT "Shortest: ", Shortest
ENDPROCEDURE

PROCEDURE InsertionSort()
    DECLARE Pass, Gap : INTEGER
    DECLARE Item : STRING
    DECLARE Placed : BOOLEAN
    FOR Pass <- 2 TO NumWords
        Item <- TheData[Pass]
        Gap <- Pass
        Placed <- FALSE
        WHILE Placed = FALSE DO
            IF Gap = 1 THEN
                Placed <- TRUE
            ELSE
                IF TheData[Gap - 1] > Item THEN
                    TheData[Gap] <- TheData[Gap - 1]
                    Gap <- Gap - 1
                ELSE
                    Placed <- TRUE
                ENDIF
            ENDIF
        ENDWHILE
        TheData[Gap] <- Item
    NEXT Pass
ENDPROCEDURE

INPUT NumWords
FOR Index <- 1 TO NumWords
    INPUT TheData[Index]
NEXT Index

CALL FindLongestShortest()
CALL InsertionSort()

FOR Index <- 1 TO NumWords
    OUTPUT TheData[Index]
NEXT Index`,
    solutionExplanation: 'Insertion sort keeps the left part of the array sorted and slides each new word left into place. It is efficient on data that is nearly in order, because the inner loop stops straight away. Strings compare alphabetically with the same < and > used for numbers.',
    testCases: [
      { inputs: ['4', 'laptop', 'cable', 'touchpad', 'tv'], expectedOutput: 'Longest: touchpad\nShortest: tv\ncable\nlaptop\ntouchpad\ntv', description: 'Four words', sortOrder: 0 },
      { inputs: ['3', 'red', 'tan', 'sky'], expectedOutput: 'Longest: red\nShortest: red\nred\nsky\ntan', description: 'All the same length', sortOrder: 1 },
      { inputs: ['5', 'zebra', 'yak', 'wombat', 'vole', 'ant'], expectedOutput: 'Longest: wombat\nShortest: yak\nant\nvole\nwombat\nyak\nzebra', description: 'Reverse order with a tie for shortest', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'Avatar Matching from a File',
    description: `Each line of \`avatars.txt\` (at most 30 lines) describes an avatar, with the values separated by single spaces:

\`<name> <True or False for glasses> <hair colour> <age>\`

Write a class \`Avatar\` with private attributes for the four values, a constructor, \`GetName()\`, \`GetAge()\` and \`MeetsCriteria(WantGlasses, WantHair)\`, which returns \`TRUE\` only if **both** match.

The program then:

1. loads the file into an array of \`Avatar\` objects
2. inputs a glasses choice until it is \`yes\` or \`no\`, then a hair colour until it is \`black\`, \`blonde\`, \`brown\`, \`pink\`, \`red\` or \`green\`, outputting \`Invalid choice\` for each bad value
3. outputs \`<count> match(es)\`, then the name and age of each match in file order

**Input:** The glasses choice, then the hair colour.
**Output:** Any \`Invalid choice\` messages, the count, then \`<name>, <age>\` for each match.

**Example:** with a file containing \`Kit True blonde 21\` and \`Lee True black 30\`
\`\`\`
Input:  yes
        blue
        black
Output: Invalid choice
        1 match(es)
        Lee, 30
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'Object-Oriented Programming',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 42', 'Past Paper', 'Adapted', 'OOP', 'Classes', 'File Handling', 'Validation'],
    ...session2026,
    variant: 2,
    paper: '9618/42',
    questionNumber: 2,
    marks: 14,
    starterCode: `CLASS Avatar
    PRIVATE TheName : STRING
    PRIVATE Glasses : BOOLEAN
    PRIVATE Hair : STRING
    PRIVATE Age : INTEGER
    // Constructor, GetName, GetAge, MeetsCriteria
ENDCLASS

DECLARE Avatars, Matches : ARRAY[1:30] OF Avatar
DECLARE NumAvatars, NumMatches : INTEGER

// Load the file, input the choices, then output the matches`,
    hints: [
      'Write a function that returns one space-separated value from a line, so the main program stays short.',
      'Glasses must be stored as a BOOLEAN. An assignment such as HasGlasses <- GetField(Line, 2) = "True" does the conversion.',
      'Count and store the matches in a second array first, because the count is output before the names.',
    ],
    solution: `CLASS Avatar
    PRIVATE TheName : STRING
    PRIVATE Glasses : BOOLEAN
    PRIVATE Hair : STRING
    PRIVATE Age : INTEGER

    PUBLIC PROCEDURE NEW(N : STRING, G : BOOLEAN, H : STRING, A : INTEGER)
        TheName <- N
        Glasses <- G
        Hair <- H
        Age <- A
    ENDPROCEDURE

    PUBLIC FUNCTION GetName() RETURNS STRING
        RETURN TheName
    ENDFUNCTION

    PUBLIC FUNCTION GetAge() RETURNS INTEGER
        RETURN Age
    ENDFUNCTION

    PUBLIC FUNCTION MeetsCriteria(WantGlasses : BOOLEAN, WantHair : STRING) RETURNS BOOLEAN
        RETURN Glasses = WantGlasses AND Hair = WantHair
    ENDFUNCTION
ENDCLASS

DECLARE Avatars, Matches : ARRAY[1:30] OF Avatar
DECLARE NumAvatars, NumMatches, Index, ThisAge : INTEGER
DECLARE Line, GlassesChoice, HairChoice : STRING
DECLARE HasGlasses, WantGlasses : BOOLEAN

FUNCTION GetField(Text : STRING, FieldNumber : INTEGER) RETURNS STRING
    DECLARE Position, CurrentField : INTEGER
    DECLARE Ch, Field : STRING
    CurrentField <- 1
    Field <- ""
    FOR Position <- 1 TO LENGTH(Text)
        Ch <- MID(Text, Position, 1)
        IF Ch = " " THEN
            CurrentField <- CurrentField + 1
        ELSE
            IF CurrentField = FieldNumber THEN
                Field <- Field & Ch
            ENDIF
        ENDIF
    NEXT Position
    RETURN Field
ENDFUNCTION

FUNCTION ValidHair(Colour : STRING) RETURNS BOOLEAN
    CASE OF Colour
        "black", "blonde", "brown", "pink", "red", "green" : RETURN TRUE
        OTHERWISE : RETURN FALSE
    ENDCASE
ENDFUNCTION

NumAvatars <- 0
OPENFILE "avatars.txt" FOR READ
WHILE NOT EOF("avatars.txt") DO
    READFILE "avatars.txt", Line
    NumAvatars <- NumAvatars + 1
    HasGlasses <- GetField(Line, 2) = "True"
    ThisAge <- STRING_TO_NUM(GetField(Line, 4))
    Avatars[NumAvatars] <- NEW Avatar(GetField(Line, 1), HasGlasses, GetField(Line, 3), ThisAge)
ENDWHILE
CLOSEFILE "avatars.txt"

INPUT GlassesChoice
WHILE GlassesChoice <> "yes" AND GlassesChoice <> "no" DO
    OUTPUT "Invalid choice"
    INPUT GlassesChoice
ENDWHILE
WantGlasses <- GlassesChoice = "yes"

INPUT HairChoice
WHILE NOT ValidHair(HairChoice) DO
    OUTPUT "Invalid choice"
    INPUT HairChoice
ENDWHILE

NumMatches <- 0
FOR Index <- 1 TO NumAvatars
    IF Avatars[Index].MeetsCriteria(WantGlasses, HairChoice) THEN
        NumMatches <- NumMatches + 1
        Matches[NumMatches] <- Avatars[Index]
    ENDIF
NEXT Index

OUTPUT NumMatches, " match(es)"
FOR Index <- 1 TO NumMatches
    OUTPUT Matches[Index].GetName(), ", ", Matches[Index].GetAge()
NEXT Index`,
    solutionExplanation: 'MeetsCriteria compares the private attributes inside the class, so the main program never needs to read the glasses or hair values. The text True in the file becomes a Boolean once, when the object is created. Matches go into a second array so the count can be output first.',
    testCases: [
      { inputs: ['yes', 'blue', 'black'], expectedOutput: 'Invalid choice\n1 match(es)\nLee, 30', description: 'Invalid hair colour first', sortOrder: 0, initialFiles: JSON.stringify({ 'avatars.txt': 'Kit True blonde 21\nLee True black 30' }) },
      { inputs: ['no', 'green'], expectedOutput: '0 match(es)', description: 'No matches', sortOrder: 1, initialFiles: JSON.stringify({ 'avatars.txt': 'Kit True blonde 21\nNoor False black 17\nLee True black 30\nAna True black 19' }) },
      { inputs: ['maybe', 'yes', 'black'], expectedOutput: 'Invalid choice\n2 match(es)\nLee, 30\nAna, 19', description: 'Two matches in file order', sortOrder: 2, isHidden: true, initialFiles: JSON.stringify({ 'avatars.txt': 'Kit True blonde 21\nNoor False black 17\nLee True black 30\nAna True black 19' }) },
      { inputs: ['no', 'black'], expectedOutput: '1 match(es)\nNoor, 17', description: 'Without glasses', sortOrder: 3, isHidden: true, initialFiles: JSON.stringify({ 'avatars.txt': 'Kit True blonde 21\nNoor False black 17\nLee True black 30' }) },
    ],
  },

  {
    title: 'Sort Words by Length',
    description: `Input a number of words (2 to 15). Convert each one to lower case and store it in \`DataArray\`. Then:

- \`FindWord()\` inputs a search word, converts it to lower case and outputs how many times it is stored
- \`SortLength()\` uses a bubble sort to put the array in ascending order of **length**, stopping as soon as a pass makes no swaps. Words of the same length must keep their order.
- \`OutputArray()\` outputs all the words on one line, separated by spaces

**Input:** The number of words, the words, then the search word.
**Output:** \`Found: <count>\`, then the sorted words on one line.

**Example:**
\`\`\`
Input:  5
        Three
        one
        ELEVEN
        One
        no
        ONE
Output: Found: 2
        no one one three eleven
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Algorithms',
    tags: ['AS & A Level', '9618', 'May/June 2026', 'Paper 43', 'Past Paper', 'Adapted', 'Bubble Sort', 'String Processing', 'Arrays'],
    ...session2026,
    variant: 3,
    paper: '9618/43',
    questionNumber: 1,
    marks: 13,
    starterCode: `DECLARE DataArray : ARRAY[1:15] OF STRING
DECLARE NumWords, Index : INTEGER

PROCEDURE FindWord()
    // Input a word and output how many times it is stored
ENDPROCEDURE

PROCEDURE SortLength()
    // Bubble sort by LENGTH, stopping early when sorted
ENDPROCEDURE

PROCEDURE OutputArray()
    // Output every word on one line
ENDPROCEDURE

// Input the words, then call the three procedures`,
    hints: [
      'Compare LENGTH(DataArray[Position]) with LENGTH(DataArray[Position + 1]), but swap the words themselves.',
      'Use > in the comparison. With >=, words of the same length would swap and the sort would never finish.',
      'Build the output line in a string, adding a space before every word except the first.',
    ],
    solution: `DECLARE DataArray : ARRAY[1:15] OF STRING
DECLARE NumWords, Index : INTEGER

PROCEDURE FindWord()
    DECLARE Wanted : STRING
    DECLARE Count, Position : INTEGER
    INPUT Wanted
    Wanted <- LCASE(Wanted)
    Count <- 0
    FOR Position <- 1 TO NumWords
        IF DataArray[Position] = Wanted THEN
            Count <- Count + 1
        ENDIF
    NEXT Position
    OUTPUT "Found: ", Count
ENDPROCEDURE

PROCEDURE SortLength()
    DECLARE Position, Boundary : INTEGER
    DECLARE Temp : STRING
    DECLARE NoSwaps : BOOLEAN
    Boundary <- NumWords - 1
    REPEAT
        NoSwaps <- TRUE
        FOR Position <- 1 TO Boundary
            IF LENGTH(DataArray[Position]) > LENGTH(DataArray[Position + 1]) THEN
                Temp <- DataArray[Position]
                DataArray[Position] <- DataArray[Position + 1]
                DataArray[Position + 1] <- Temp
                NoSwaps <- FALSE
            ENDIF
        NEXT Position
        Boundary <- Boundary - 1
    UNTIL NoSwaps
ENDPROCEDURE

PROCEDURE OutputArray()
    DECLARE Position : INTEGER
    DECLARE Line : STRING
    Line <- DataArray[1]
    FOR Position <- 2 TO NumWords
        Line <- Line & " " & DataArray[Position]
    NEXT Position
    OUTPUT Line
ENDPROCEDURE

INPUT NumWords
FOR Index <- 1 TO NumWords
    INPUT DataArray[Index]
    DataArray[Index] <- LCASE(DataArray[Index])
NEXT Index

CALL FindWord()
CALL SortLength()
CALL OutputArray()`,
    solutionExplanation: 'The sort key is the length, but it is the words that are swapped. NoSwaps ends the sort after the first pass that changes nothing, and the shrinking boundary skips words already in their final place. Using > rather than >= keeps equal-length words in their original order.',
    testCases: [
      { inputs: ['5', 'Three', 'one', 'ELEVEN', 'One', 'no', 'ONE'], expectedOutput: 'Found: 2\nno one one three eleven', description: 'Mixed capitals', sortOrder: 0 },
      { inputs: ['3', 'a', 'bb', 'ccc', 'dd'], expectedOutput: 'Found: 0\na bb ccc', description: 'Already in order', sortOrder: 1 },
      { inputs: ['6', 'twelve', 'house', 'green', 'four', 'two', 'x', 'green'], expectedOutput: 'Found: 1\nx two four house green twelve', description: 'Equal lengths keep their order', sortOrder: 2, isHidden: true },
    ],
  },
];
