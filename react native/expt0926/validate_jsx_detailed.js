const fs = require('fs');

// Read the file
const content = fs.readFileSync('backheader-stage0.js', 'utf8');
const lines = content.split('\n');

// Track View tags
const stack = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const lineNum = i + 1;
  
  // Look for opening View tags
  const openMatch = line.match(/<View[\s>]/);
  if (openMatch) {
    // Check if it's self-closing
    if (line.includes('/>')) {
      console.log(`Line ${lineNum}: Self-closing View: ${line.trim()}`);
    } else {
      console.log(`Line ${lineNum}: Opening View: ${line.trim()}`);
      stack.push({ line: lineNum, type: 'View', context: line.trim() });
    }
  }
  
  // Look for closing View tags
  const closeMatch = line.match(/<\/View>/);
  if (closeMatch) {
    console.log(`Line ${lineNum}: Closing View: ${line.trim()}`);
    if (stack.length === 0) {
      console.log(`  ERROR: No opening tag to match`);
    } else {
      const last = stack.pop();
      console.log(`  Matches opening at line ${last.line}: ${last.context}`);
    }
  }
}

console.log('\n=== REMAINING UNCLOSED TAGS ===');
stack.forEach(tag => {
  console.log(`Line ${tag.line}: ${tag.context}`);
});