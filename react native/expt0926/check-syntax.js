const babel = require('@babel/parser');
const fs = require('fs');

const code = fs.readFileSync('./notificationmanager.js', 'utf-8');

try {
  const ast = babel.parse(code, {
    sourceType: 'module',
    plugins: ['jsx', 'typescript']
  });
  console.log('✓ No syntax errors found!');
} catch (error) {
  console.log('✗ Syntax error found:');
  console.log(`Line ${error.loc.line}, Column ${error.loc.column}: ${error.message}`);
  
  // Show the problematic line
  const lines = code.split('\n');
  const errorLine = error.loc.line - 1;
  
  console.log('\nProblematic code:');
  for (let i = Math.max(0, errorLine - 2); i <= Math.min(lines.length - 1, errorLine + 2); i++) {
    const lineNum = i + 1;
    const marker = i === errorLine ? '>' : ' ';
    console.log(`${marker} ${lineNum.toString().padStart(4, ' ')} | ${lines[i]}`);
  }
}