const fs = require('fs');

// Read the file
const content = fs.readFileSync('backheader-stage0.js', 'utf8');
const lines = content.split('\n');

// Track View tags
const stack = [];
let errors = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const lineNum = i + 1;
  
  // Look for opening View tags
  const openMatch = line.match(/<View[\s>]/);
  if (openMatch) {
    // Check if it's self-closing
    if (line.includes('/>')) {
      console.log(`Line ${lineNum}: Self-closing View`);
    } else {
      console.log(`Line ${lineNum}: Opening View`);
      stack.push({ line: lineNum, type: 'View' });
    }
  }
  
  // Look for closing View tags
  const closeMatch = line.match(/<\/View>/);
  if (closeMatch) {
    console.log(`Line ${lineNum}: Closing View`);
    if (stack.length === 0) {
      errors.push(`Line ${lineNum}: Closing View without opening tag`);
    } else {
      const last = stack.pop();
      if (last.type !== 'View') {
        errors.push(`Line ${lineNum}: Closing View but last opened was ${last.type} at line ${last.line}`);
      }
    }
  }
  
  // Look for opening Animated.View tags
  const animOpenMatch = line.match(/<Animated\.View[\s>]/);
  if (animOpenMatch && !line.includes('/>')) {
    console.log(`Line ${lineNum}: Opening Animated.View`);
    stack.push({ line: lineNum, type: 'Animated.View' });
  }
  
  // Look for closing Animated.View tags
  const animCloseMatch = line.match(/<\/Animated\.View>/);
  if (animCloseMatch) {
    console.log(`Line ${lineNum}: Closing Animated.View`);
    if (stack.length === 0) {
      errors.push(`Line ${lineNum}: Closing Animated.View without opening tag`);
    } else {
      const last = stack.pop();
      if (last.type !== 'Animated.View') {
        errors.push(`Line ${lineNum}: Closing Animated.View but last opened was ${last.type} at line ${last.line}`);
      }
    }
  }
}

console.log('\n=== FINAL RESULTS ===');
console.log(`Unclosed tags: ${stack.length}`);
if (stack.length > 0) {
  console.log('Unclosed tags:', stack);
}

if (errors.length > 0) {
  console.log('\nErrors found:');
  errors.forEach(error => console.log(error));
} else {
  console.log('No errors found!');
}