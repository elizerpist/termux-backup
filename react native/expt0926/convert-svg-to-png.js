const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

async function convertSvgToPng() {
  const assets = [
    { name: 'broccoli', input: './assets/broccoli.svg', output: './assets/broccoli.png' },
    { name: 'hamburger', input: './assets/hamburger.svg', output: './assets/hamburger.png' },
    { name: 'mushroom', input: './assets/mushroom.svg', output: './assets/mushroom.png' }
  ];

  for (const asset of assets) {
    try {
      console.log(`Converting ${asset.name}...`);
      
      await sharp(asset.input)
        .resize(64, 64) // Size for icons
        .png()
        .toFile(asset.output);
      
      console.log(`✅ Converted ${asset.name} to PNG`);
    } catch (error) {
      console.error(`❌ Error converting ${asset.name}:`, error);
    }
  }
  
  console.log('🎨 SVG to PNG conversion completed!');
}

convertSvgToPng();