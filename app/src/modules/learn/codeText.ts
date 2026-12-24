/** The code with each `//` comment removed (a `//` inside a string is kept). */
export function withoutComments(code: string): string {
  return code
    .split('\n')
    .map((line) => {
      let inString = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') inString = !inString;
        else if (!inString && ch === '/' && line[i + 1] === '/') return line.slice(0, i);
      }
      return line;
    })
    .join('\n');
}
