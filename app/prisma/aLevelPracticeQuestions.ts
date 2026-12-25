// Original auto-gradable 9618 practice for A Level topics the bank covered
// thinly: recursion, trees, hashing, random-access files, postfix (RPN)
// evaluation and polymorphism. Not tied to a paper, so no year or session.

export const aLevelPracticeQuestions = [
  {
    title: 'Reverse Polish Calculator',
    description: `Evaluate an expression written in Reverse Polish Notation (RPN) with a stack. The numbers are whole numbers of 0 or more, the operators are \`+\`, \`-\` and \`*\`, and the parts are separated by single spaces.

Go through the expression from left to right:

- push each number
- for an operator, pop two values, apply it and push the result

The value popped **first** is the right-hand one, so \`9 4 -\` is 9 - 4.

**Input:** One valid RPN expression.
**Output:** Its value.

**Example:**
\`\`\`
Input:  3 4 + 2 *
Output: 14
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'Stacks',
    tags: ['AS & A Level', '9618', 'Original Practice', 'Stacks', 'RPN', 'ADT'],
    marks: 10,
    starterCode: `DECLARE Stack : ARRAY[1:50] OF INTEGER
DECLARE TopOfStack : INTEGER

PROCEDURE Push(Value : INTEGER)
    // Add Value to the top of the stack
ENDPROCEDURE

FUNCTION Pop() RETURNS INTEGER
    // Remove and return the top value
ENDFUNCTION

DECLARE Expression : STRING
TopOfStack <- 0
INPUT Expression

// Split the expression at the spaces and process each part`,
    hints: [
      'Add a space to the end of the expression. Then every part, including the last, ends with a space.',
      'Build up a Token one character at a time. When you reach a space, process the Token and set it back to "".',
      'Pop into RightValue first and then into LeftValue. The order matters for subtraction.',
    ],
    solution: `DECLARE Stack : ARRAY[1:50] OF INTEGER
DECLARE TopOfStack : INTEGER

PROCEDURE Push(Value : INTEGER)
    TopOfStack <- TopOfStack + 1
    Stack[TopOfStack] <- Value
ENDPROCEDURE

FUNCTION Pop() RETURNS INTEGER
    TopOfStack <- TopOfStack - 1
    RETURN Stack[TopOfStack + 1]
ENDFUNCTION

PROCEDURE ProcessToken(Token : STRING)
    DECLARE LeftValue, RightValue : INTEGER
    IF Token = "+" OR Token = "-" OR Token = "*" THEN
        RightValue <- Pop()
        LeftValue <- Pop()
        CASE OF Token
            "+" : CALL Push(LeftValue + RightValue)
            "-" : CALL Push(LeftValue - RightValue)
            "*" : CALL Push(LeftValue * RightValue)
        ENDCASE
    ELSE
        CALL Push(STRING_TO_NUM(Token))
    ENDIF
ENDPROCEDURE

DECLARE Expression, CurrentToken, Ch : STRING
DECLARE Index : INTEGER

TopOfStack <- 0
INPUT Expression
Expression <- Expression & " "
CurrentToken <- ""

FOR Index <- 1 TO LENGTH(Expression)
    Ch <- MID(Expression, Index, 1)
    IF Ch = " " THEN
        CALL ProcessToken(CurrentToken)
        CurrentToken <- ""
    ELSE
        CurrentToken <- CurrentToken & Ch
    ENDIF
NEXT Index

OUTPUT Pop()`,
    solutionExplanation: 'RPN needs no brackets or precedence rules, because the operands of each operator are always the two values on top of the stack. When a valid expression ends, one value is left: the answer.',
    testCases: [
      { inputs: ['3 4 + 2 *'], expectedOutput: '14', description: '(3 + 4) * 2', sortOrder: 0 },
      { inputs: ['9 4 -'], expectedOutput: '5', description: 'Order of subtraction', sortOrder: 1 },
      { inputs: ['10 2 8 * + 3 -'], expectedOutput: '23', description: 'Numbers with two digits', sortOrder: 2, isHidden: true },
      { inputs: ['2 3 4 * -'], expectedOutput: '-10', description: 'Negative result', sortOrder: 3, isHidden: true },
      { inputs: ['7'], expectedOutput: '7', description: 'A single number', sortOrder: 4, isHidden: true },
    ],
  },

  {
    title: 'Recursive Binary Search',
    description: `The array \`Numbers\` holds 10 integers in ascending order. Write a **recursive** function \`BinarySearch(Target, Low, High)\` that returns the position of \`Target\`, or \`-1\` if it is not there.

Use \`(Low + High) DIV 2\` as the middle position. Add 1 to the global variable \`Calls\` at the start of every call, including the first and any call where \`Low > High\`.

**Input:** The number to find.
**Output:** \`Position: <position>\` or \`Not found\`, then \`Calls: <count>\`.

**Example:**
\`\`\`
Input:  44
Output: Position: 7
        Calls: 4
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Recursion',
    tags: ['AS & A Level', '9618', 'Original Practice', 'Recursion', 'Binary Search'],
    marks: 9,
    starterCode: `DECLARE Numbers : ARRAY[1:10] OF INTEGER
DECLARE Calls : INTEGER

FUNCTION BinarySearch(Target : INTEGER, Low : INTEGER, High : INTEGER) RETURNS INTEGER
    // Count the call, deal with the base cases, then call again on one half
ENDFUNCTION

DECLARE SearchValue, Result : INTEGER

Numbers[1] <- 3
Numbers[2] <- 8
Numbers[3] <- 12
Numbers[4] <- 19
Numbers[5] <- 25
Numbers[6] <- 31
Numbers[7] <- 44
Numbers[8] <- 52
Numbers[9] <- 67
Numbers[10] <- 90
Calls <- 0

INPUT SearchValue
Result <- BinarySearch(SearchValue, 1, 10)

// Output the result and the number of calls`,
    hints: [
      'There are two base cases: Low > High (return -1) and the middle item equal to Target (return its position).',
      'RETURN the recursive call. If you call the function without returning its result, the answer is lost.',
      'Search the right half with Middle + 1 as the new Low, and the left half with Middle - 1 as the new High.',
    ],
    solution: `DECLARE Numbers : ARRAY[1:10] OF INTEGER
DECLARE Calls : INTEGER

FUNCTION BinarySearch(Target : INTEGER, Low : INTEGER, High : INTEGER) RETURNS INTEGER
    DECLARE Middle : INTEGER
    Calls <- Calls + 1
    IF Low > High THEN
        RETURN -1
    ENDIF
    Middle <- (Low + High) DIV 2
    IF Numbers[Middle] = Target THEN
        RETURN Middle
    ENDIF
    IF Target > Numbers[Middle] THEN
        RETURN BinarySearch(Target, Middle + 1, High)
    ELSE
        RETURN BinarySearch(Target, Low, Middle - 1)
    ENDIF
ENDFUNCTION

DECLARE SearchValue, Result : INTEGER

Numbers[1] <- 3
Numbers[2] <- 8
Numbers[3] <- 12
Numbers[4] <- 19
Numbers[5] <- 25
Numbers[6] <- 31
Numbers[7] <- 44
Numbers[8] <- 52
Numbers[9] <- 67
Numbers[10] <- 90
Calls <- 0

INPUT SearchValue
Result <- BinarySearch(SearchValue, 1, 10)

IF Result = -1 THEN
    OUTPUT "Not found"
ELSE
    OUTPUT "Position: ", Result
ENDIF
OUTPUT "Calls: ", Calls`,
    solutionExplanation: 'Each call halves the part still to be searched, so 10 items never need more than five calls. Low > High is the base case that stops the recursion when the value is missing. Each RETURN passes the answer back through all the earlier calls.',
    testCases: [
      { inputs: ['44'], expectedOutput: 'Position: 7\nCalls: 4', description: 'In the right half', sortOrder: 0 },
      { inputs: ['25'], expectedOutput: 'Position: 5\nCalls: 1', description: 'Found at the first middle', sortOrder: 1 },
      { inputs: ['4'], expectedOutput: 'Not found\nCalls: 4', description: 'Missing value', sortOrder: 2 },
      { inputs: ['90'], expectedOutput: 'Position: 10\nCalls: 4', description: 'Last item', sortOrder: 3, isHidden: true },
      { inputs: ['8'], expectedOutput: 'Position: 2\nCalls: 2', description: 'In the left half', sortOrder: 4, isHidden: true },
    ],
  },

  {
    title: 'Reverse a String Recursively',
    description: `Write a **recursive** function \`Reverse(Text)\` that returns \`Text\` backwards. Do not use a loop.

- A string of 0 or 1 characters is already reversed (the base case).
- Otherwise, the answer is the reverse of everything after the first character, followed by the first character.

**Input:** One string.
**Output:** The string reversed.

**Example:**
\`\`\`
Input:  loop
Output: pool
\`\`\``,
    difficulty: 'EASY' as const,
    topic: 'Recursion',
    tags: ['AS & A Level', '9618', 'Original Practice', 'Recursion', 'String Processing'],
    marks: 5,
    starterCode: `FUNCTION Reverse(Text : STRING) RETURNS STRING
    // Base case first, then the recursive call
ENDFUNCTION

DECLARE Word : STRING
INPUT Word
OUTPUT Reverse(Word)`,
    hints: [
      'The base case is IF LENGTH(Text) <= 1 THEN RETURN Text.',
      'RIGHT(Text, LENGTH(Text) - 1) is everything after the first character.',
      'RETURN Reverse(the rest) & LEFT(Text, 1). Putting the first character at the front would give the same word back.',
    ],
    solution: `FUNCTION Reverse(Text : STRING) RETURNS STRING
    IF LENGTH(Text) <= 1 THEN
        RETURN Text
    ELSE
        RETURN Reverse(RIGHT(Text, LENGTH(Text) - 1)) & LEFT(Text, 1)
    ENDIF
ENDFUNCTION

DECLARE Word : STRING
INPUT Word
OUTPUT Reverse(Word)`,
    solutionExplanation: 'Each call works on a string one character shorter, so it always reaches the base case. The first characters are joined on as the calls return (unwind), which is why they come out in reverse order.',
    testCases: [
      { inputs: ['loop'], expectedOutput: 'pool', description: 'Four letters', sortOrder: 0 },
      { inputs: ['a'], expectedOutput: 'a', description: 'Base case', sortOrder: 1 },
      { inputs: ['recursion'], expectedOutput: 'noisrucer', description: 'Odd length', sortOrder: 2, isHidden: true },
      { inputs: ['A Level 9618'], expectedOutput: '8169 leveL A', description: 'Spaces and digits', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Stock Records in a Random File',
    description: `A shop stores its stock in the random-access file \`stock.dat\`. Each product has an ID from 1 to 20, and its record is stored at the file position equal to its ID.

Use a record type \`Product\` with the fields \`Name\` and \`Quantity\`. Your program should:

1. put an empty record (\`Name\` is \`""\`, \`Quantity\` is 0) in all 20 positions
2. input products and store each one with \`SEEK\` and \`PUTRECORD\`. A repeated ID replaces the earlier record.
3. input IDs to look up, reading only that record with \`SEEK\` and \`GETRECORD\`

**Input:** The number of products, then the ID, name and quantity of each. Then the number of lookups and the IDs.
**Output:** For each lookup, \`<Name>: <Quantity>\`, or \`No record\`.

**Example:**
\`\`\`
Input:  2
        7
        Lamp
        12
        3
        Desk
        4
        2
        3
        5
Output: Desk: 4
        No record
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'File Handling',
    tags: ['AS & A Level', '9618', 'Original Practice', 'File Handling', 'Random Files', 'Records'],
    marks: 11,
    starterCode: `TYPE Product
    DECLARE Name : STRING
    DECLARE Quantity : INTEGER
ENDTYPE

DECLARE Item : Product
DECLARE Position, Count, Index : INTEGER

OPENFILE "stock.dat" FOR RANDOM

// Create the empty records, store the products, then do the lookups

CLOSEFILE "stock.dat"`,
    hints: [
      'SEEK "stock.dat", Position moves to a record. Do it before every PUTRECORD and every GETRECORD.',
      'PUTRECORD "stock.dat", Item writes the whole record at once.',
      'After GETRECORD, an empty Name means nothing has been stored at that position.',
    ],
    solution: `TYPE Product
    DECLARE Name : STRING
    DECLARE Quantity : INTEGER
ENDTYPE

DECLARE Item : Product
DECLARE Position, Count, Index : INTEGER

OPENFILE "stock.dat" FOR RANDOM

Item.Name <- ""
Item.Quantity <- 0
FOR Position <- 1 TO 20
    SEEK "stock.dat", Position
    PUTRECORD "stock.dat", Item
NEXT Position

INPUT Count
FOR Index <- 1 TO Count
    INPUT Position
    INPUT Item.Name
    INPUT Item.Quantity
    SEEK "stock.dat", Position
    PUTRECORD "stock.dat", Item
NEXT Index

INPUT Count
FOR Index <- 1 TO Count
    INPUT Position
    SEEK "stock.dat", Position
    GETRECORD "stock.dat", Item
    IF Item.Name = "" THEN
        OUTPUT "No record"
    ELSE
        OUTPUT Item.Name, ": ", Item.Quantity
    ENDIF
NEXT Index

CLOSEFILE "stock.dat"`,
    solutionExplanation: 'Random access goes straight to a record, so a lookup never reads the records before it. Filling the file with empty records first gives every position something safe to read, and the empty name marks it as unused.',
    testCases: [
      { inputs: ['2', '7', 'Lamp', '12', '3', 'Desk', '4', '2', '3', '5'], expectedOutput: 'Desk: 4\nNo record', description: 'One stored, one empty', sortOrder: 0 },
      { inputs: ['1', '20', 'Chair', '0', '2', '20', '1'], expectedOutput: 'Chair: 0\nNo record', description: 'Last position, quantity of 0', sortOrder: 1 },
      { inputs: ['3', '1', 'Pen', '5', '2', 'Ink', '8', '1', 'Quill', '9', '2', '1', '2'], expectedOutput: 'Quill: 9\nInk: 8', description: 'A record is replaced', sortOrder: 2, isHidden: true },
    ],
  },

  {
    title: 'Binary Search Tree Search Path',
    description: `A binary search tree is stored in three arrays: \`TreeData\`, \`LeftPointer\` and \`RightPointer\`. A pointer of \`0\` means there is no child. The first value stored is the root, at index 1.

Write:

- procedure \`Insert(Value)\` that adds a value to the tree. Smaller values go left and larger values go right.
- procedure \`FindPath(Target)\` that starts at the root and outputs each value it visits, then \`Found\` or \`Not found\`

**Input:** The number of values (1 to 20), the values (all different), then the target.
**Output:** The values visited in order, then \`Found\` or \`Not found\`.

**Example:**
\`\`\`
Input:  5
        50
        26
        120
        2
        67
        67
Output: 50
        120
        67
        Found
\`\`\``,
    difficulty: 'HARD' as const,
    topic: 'Trees',
    tags: ['AS & A Level', '9618', 'Original Practice', 'Binary Trees', 'ADT'],
    marks: 12,
    starterCode: `DECLARE TreeData, LeftPointer, RightPointer : ARRAY[1:20] OF INTEGER
DECLARE NextFree : INTEGER

PROCEDURE Insert(Value : INTEGER)
    // Store Value in the next free node and link it to its parent
ENDPROCEDURE

PROCEDURE FindPath(Target : INTEGER)
    // Output each value visited, then Found or Not found
ENDPROCEDURE

DECLARE NumValues, Index, NewValue, SearchValue : INTEGER
NextFree <- 1

INPUT NumValues
FOR Index <- 1 TO NumValues
    INPUT NewValue
    CALL Insert(NewValue)
NEXT Index

INPUT SearchValue
CALL FindPath(SearchValue)`,
    hints: [
      'Always set both pointers of a new node to 0. The first value needs nothing else, because it has no parent.',
      'To find the parent, follow the pointers down and remember the last node before the pointer became 0.',
      'FindPath follows the same left or right decisions as Insert, so it only visits one node on each level.',
    ],
    solution: `DECLARE TreeData, LeftPointer, RightPointer : ARRAY[1:20] OF INTEGER
DECLARE NextFree : INTEGER

PROCEDURE Insert(Value : INTEGER)
    DECLARE Current, Parent : INTEGER
    TreeData[NextFree] <- Value
    LeftPointer[NextFree] <- 0
    RightPointer[NextFree] <- 0
    IF NextFree > 1 THEN
        Current <- 1
        WHILE Current <> 0 DO
            Parent <- Current
            IF Value < TreeData[Current] THEN
                Current <- LeftPointer[Current]
            ELSE
                Current <- RightPointer[Current]
            ENDIF
        ENDWHILE
        IF Value < TreeData[Parent] THEN
            LeftPointer[Parent] <- NextFree
        ELSE
            RightPointer[Parent] <- NextFree
        ENDIF
    ENDIF
    NextFree <- NextFree + 1
ENDPROCEDURE

PROCEDURE FindPath(Target : INTEGER)
    DECLARE Current : INTEGER
    DECLARE Found : BOOLEAN
    Current <- 1
    Found <- FALSE
    WHILE Current <> 0 AND Found = FALSE DO
        OUTPUT TreeData[Current]
        IF TreeData[Current] = Target THEN
            Found <- TRUE
        ELSE
            IF Target < TreeData[Current] THEN
                Current <- LeftPointer[Current]
            ELSE
                Current <- RightPointer[Current]
            ENDIF
        ENDIF
    ENDWHILE
    IF Found THEN
        OUTPUT "Found"
    ELSE
        OUTPUT "Not found"
    ENDIF
ENDPROCEDURE

DECLARE NumValues, Index, NewValue, SearchValue : INTEGER
NextFree <- 1

INPUT NumValues
FOR Index <- 1 TO NumValues
    INPUT NewValue
    CALL Insert(NewValue)
NEXT Index

INPUT SearchValue
CALL FindPath(SearchValue)`,
    solutionExplanation: 'Every comparison discards a whole subtree, so a balanced tree is searched in about log2(n) steps. If the values arrive already sorted, each node has only a right child and the search is no better than a linear search, as one of the tests shows.',
    testCases: [
      { inputs: ['5', '50', '26', '120', '2', '67', '67'], expectedOutput: '50\n120\n67\nFound', description: 'Right, then left', sortOrder: 0 },
      { inputs: ['5', '50', '26', '120', '2', '67', '30'], expectedOutput: '50\n26\nNot found', description: 'Missing value', sortOrder: 1 },
      { inputs: ['1', '10', '10'], expectedOutput: '10\nFound', description: 'Only a root', sortOrder: 2, isHidden: true },
      { inputs: ['4', '1', '2', '3', '4', '4'], expectedOutput: '1\n2\n3\n4\nFound', description: 'Sorted input gives a one-sided tree', sortOrder: 3, isHidden: true },
      { inputs: ['6', '40', '20', '60', '10', '30', '25', '25'], expectedOutput: '40\n20\n30\n25\nFound', description: 'Four levels deep', sortOrder: 4, isHidden: true },
    ],
  },

  {
    title: 'Hash Table with Linear Probing',
    description: `A hash table has 7 slots, numbered 0 to 6. The hash function is \`Key MOD 7\`. If the slot is taken by another key, try the next slot, going back to slot 0 after slot 6.

Write:

- function \`InsertKey(Key)\` that stores the key and returns \`TRUE\`, or returns \`FALSE\` if the table is full
- function \`FindKey(Key)\` that returns the slot holding the key, or \`-1\`. It must stop at an empty slot, and must also stop if the table is full and the key is not there.

An empty slot holds \`-1\`. All keys are 0 or more, and no key is inserted twice.

**Input:** The number of keys, the keys, the number of lookups, then the keys to find.
**Output:** \`Table full\` for each key that does not fit, then the slot number or \`Not found\` for each lookup.

**Example:**
\`\`\`
Input:  3
        10
        17
        3
        3
        17
        3
        5
Output: 4
        5
        Not found
\`\`\`
(10, 17 and 3 all hash to 3, so they are stored in slots 3, 4 and 5.)`,
    difficulty: 'HARD' as const,
    topic: 'Hashing',
    tags: ['AS & A Level', '9618', 'Original Practice', 'Hashing', 'Collisions', 'Arrays'],
    marks: 12,
    starterCode: `DECLARE Table : ARRAY[0:6] OF INTEGER

FUNCTION InsertKey(Key : INTEGER) RETURNS BOOLEAN
    // Probe from Key MOD 7 until an empty slot is found
ENDFUNCTION

FUNCTION FindKey(Key : INTEGER) RETURNS INTEGER
    // Return the slot holding Key, or -1
ENDFUNCTION

DECLARE Count, Index, Key, Slot : INTEGER

FOR Index <- 0 TO 6
    Table[Index] <- -1
NEXT Index

// Insert the keys, then do the lookups`,
    hints: [
      'Slot <- (Slot + 1) MOD 7 moves to the next slot and wraps round from 6 to 0.',
      'Try at most 7 slots, using a FOR loop from 1 TO 7. That stops a full table causing an infinite loop.',
      'In FindKey, an empty slot means the key was never stored, because InsertKey would have used that slot.',
    ],
    solution: `DECLARE Table : ARRAY[0:6] OF INTEGER

FUNCTION InsertKey(Key : INTEGER) RETURNS BOOLEAN
    DECLARE Position, Tries : INTEGER
    Position <- Key MOD 7
    FOR Tries <- 1 TO 7
        IF Table[Position] = -1 THEN
            Table[Position] <- Key
            RETURN TRUE
        ENDIF
        Position <- (Position + 1) MOD 7
    NEXT Tries
    RETURN FALSE
ENDFUNCTION

FUNCTION FindKey(Key : INTEGER) RETURNS INTEGER
    DECLARE Position, Tries : INTEGER
    Position <- Key MOD 7
    FOR Tries <- 1 TO 7
        IF Table[Position] = Key THEN
            RETURN Position
        ENDIF
        IF Table[Position] = -1 THEN
            RETURN -1
        ENDIF
        Position <- (Position + 1) MOD 7
    NEXT Tries
    RETURN -1
ENDFUNCTION

DECLARE Count, Index, Key, Slot : INTEGER

FOR Index <- 0 TO 6
    Table[Index] <- -1
NEXT Index

INPUT Count
FOR Index <- 1 TO Count
    INPUT Key
    IF NOT InsertKey(Key) THEN
        OUTPUT "Table full"
    ENDIF
NEXT Index

INPUT Count
FOR Index <- 1 TO Count
    INPUT Key
    Slot <- FindKey(Key)
    IF Slot = -1 THEN
        OUTPUT "Not found"
    ELSE
        OUTPUT Slot
    ENDIF
NEXT Index`,
    solutionExplanation: 'Linear probing (open hashing) resolves a collision by using the next free slot. A search follows the same route as the insert, so an empty slot proves the key is missing. Limiting both loops to 7 tries covers a full table, where there is no empty slot to stop at.',
    testCases: [
      { inputs: ['3', '10', '17', '3', '3', '17', '3', '5'], expectedOutput: '4\n5\nNot found', description: 'Three keys collide', sortOrder: 0 },
      { inputs: ['2', '6', '13', '2', '6', '13'], expectedOutput: '6\n0', description: 'Wraps round to slot 0', sortOrder: 1 },
      { inputs: ['8', '0', '1', '2', '3', '4', '5', '6', '7', '2', '6', '14'], expectedOutput: 'Table full\n6\nNot found', description: 'Full table', sortOrder: 2, isHidden: true },
      { inputs: ['4', '5', '12', '19', '26', '3', '19', '26', '33'], expectedOutput: '0\n1\nNot found', description: 'A run that crosses the end', sortOrder: 3, isHidden: true },
    ],
  },

  {
    title: 'Parcel Charges with Polymorphism',
    description: `A delivery company sends two kinds of parcel.

\`Parcel\` stores a weight in whole kilograms. \`GetCharge()\` returns 2 dollars for each kilogram.

\`ExpressParcel\` **inherits** from \`Parcel\`. It overrides \`GetCharge()\` to return the ordinary charge plus 5 dollars. It should use the parent's method for the ordinary charge, not repeat the calculation.

Store all the parcels in **one** array of \`Parcel\`, then use a single loop that calls \`GetCharge()\` on each object without testing which kind it is.

**Input:** The number of parcels (1 to 10), then for each a kind (\`S\` for standard, \`E\` for express) and a weight.
**Output:** The charge for each parcel, then \`Total: <total>\`.

**Example:**
\`\`\`
Input:  2
        S
        3
        E
        2
Output: 6
        9
        Total: 15
\`\`\``,
    difficulty: 'MEDIUM' as const,
    topic: 'Object-Oriented Programming',
    tags: ['AS & A Level', '9618', 'Original Practice', 'OOP', 'Inheritance', 'Polymorphism'],
    marks: 11,
    starterCode: `CLASS Parcel
    PRIVATE Weight : INTEGER
    // Constructor and GetCharge
ENDCLASS

CLASS ExpressParcel INHERITS Parcel
    // Constructor and an overridden GetCharge
ENDCLASS

DECLARE Parcels : ARRAY[1:10] OF Parcel
DECLARE NumParcels, Index, ThisWeight, Total : INTEGER
DECLARE Kind : STRING

INPUT NumParcels

// Create the objects, then output each charge and the total`,
    hints: [
      'The ExpressParcel constructor passes the weight on with SUPER.NEW(W).',
      'Inside the overridden method, SUPER.GetCharge() runs the version in Parcel.',
      'Create either a NEW Parcel or a NEW ExpressParcel in the input loop. After that, the kind never needs checking again.',
    ],
    solution: `CLASS Parcel
    PRIVATE Weight : INTEGER

    PUBLIC PROCEDURE NEW(W : INTEGER)
        Weight <- W
    ENDPROCEDURE

    PUBLIC FUNCTION GetCharge() RETURNS INTEGER
        RETURN Weight * 2
    ENDFUNCTION
ENDCLASS

CLASS ExpressParcel INHERITS Parcel
    PUBLIC PROCEDURE NEW(W : INTEGER)
        SUPER.NEW(W)
    ENDPROCEDURE

    PUBLIC FUNCTION GetCharge() RETURNS INTEGER
        RETURN SUPER.GetCharge() + 5
    ENDFUNCTION
ENDCLASS

DECLARE Parcels : ARRAY[1:10] OF Parcel
DECLARE NumParcels, Index, ThisWeight, Total : INTEGER
DECLARE Kind : STRING

INPUT NumParcels
FOR Index <- 1 TO NumParcels
    INPUT Kind
    INPUT ThisWeight
    IF Kind = "E" THEN
        Parcels[Index] <- NEW ExpressParcel(ThisWeight)
    ELSE
        Parcels[Index] <- NEW Parcel(ThisWeight)
    ENDIF
NEXT Index

Total <- 0
FOR Index <- 1 TO NumParcels
    OUTPUT Parcels[Index].GetCharge()
    Total <- Total + Parcels[Index].GetCharge()
NEXT Index
OUTPUT "Total: ", Total`,
    solutionExplanation: 'The same call, GetCharge(), runs different code depending on the object: that is polymorphism. Weight is private to Parcel, so ExpressParcel has to go through SUPER to use it. Adding a third kind of parcel would not change the output loop.',
    testCases: [
      { inputs: ['2', 'S', '3', 'E', '2'], expectedOutput: '6\n9\nTotal: 15', description: 'One of each', sortOrder: 0 },
      { inputs: ['1', 'E', '10'], expectedOutput: '25\nTotal: 25', description: 'One express parcel', sortOrder: 1 },
      { inputs: ['4', 'E', '1', 'S', '1', 'E', '4', 'S', '20'], expectedOutput: '7\n2\n13\n40\nTotal: 62', description: 'Mixed kinds', sortOrder: 2, isHidden: true },
    ],
  },
];
