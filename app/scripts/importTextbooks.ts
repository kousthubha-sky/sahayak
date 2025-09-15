import { processAllRealTextbooks } from '../utils/processAllRealTextbooks';

// Process real textbooks
console.log('Starting textbook processing...');
processAllRealTextbooks()
  .then(() => {
    console.log('Textbook processing completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error processing textbooks:', error);
    process.exit(1);
  });