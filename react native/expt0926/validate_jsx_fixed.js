const fs = require('fs');

// Read the file
const content = fs.readFileSync('backheader-stage0.js', 'utf8');
const lines = content.split('\n');

// Track View tags
const stack = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const lineNum = i + 1;
  
  // Look for View tags (including multi-line ones)
  if (line.includes('<View') && !line.includes('</View>')) {
    // Check if it's self-closing by looking ahead
    let fullTag = line;
    let j = i;
    
    // Collect lines until we find the closing
    while (j < lines.length && !fullTag.includes('/>') && !fullTag.includes('>')) {
      j++;
      if (j < lines.length) {
        fullTag += ' ' + lines[j];
      }
    }
    
    if (fullTag.includes('/>')) {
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
  
  // Handle Animated.View
  if (line.includes('<Animated.View') && !line.includes('/>')) {
    console.log(`Line ${lineNum}: Opening Animated.View: ${line.trim()}`);
    stack.push({ line: lineNum, type: 'Animated.View', context: line.trim() });
  }
  
  if (line.includes('</Animated.View>')) {
    console.log(`Line ${lineNum}: Closing Animated.View: ${line.trim()}`);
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