import { supabase } from '../lib/supabase.js';

interface TextbookData {
  class: number;
  subject: string;
  book_name: string;
  pdf_url: string;
  academic_year: string;
  language: string;
  part_number: number;
}

const CURRENT_ACADEMIC_YEAR = '2025-26';

// English Medium Textbook Structure
const ENGLISH_MEDIUM_TEXTBOOKS: Record<number, Array<{ subject: string, parts: number[] }>> = {
  1: [
    { subject: 'Environmental Studies', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  2: [
    { subject: 'Environmental Studies', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  3: [
    { subject: 'Environmental Studies', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  4: [
    { subject: 'Environmental Studies', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  5: [
    { subject: 'Environmental Studies', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  6: [
    { subject: 'Physical Education', parts: [1, 2] },
    { subject: 'Science', parts: [1, 2] },
    { subject: 'Social Science', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  7: [
    { subject: 'Physical Education', parts: [1, 2] },
    { subject: 'Science', parts: [1, 2] },
    { subject: 'Social Science', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  8: [
    { subject: 'Physical Education', parts: [1, 2] },
    { subject: 'Science', parts: [1, 2] },
    { subject: 'Social Science', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1, 2] }
  ],
  9: [
    { subject: 'English Physical Education', parts: [1, 2] },
    { subject: 'English Science', parts: [1, 2] },
    { subject: 'English Social Science', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1] },
    { subject: 'English Mathematics', parts: [2] }
  ],
  10: [
    { subject: 'English Physical Education', parts: [1, 2] },
    { subject: 'English Science', parts: [1, 2] },
    { subject: 'English Social Science', parts: [1, 2] },
    { subject: 'Mathematics', parts: [1] },
    { subject: 'English Mathematics', parts: [2] }
  ]
};

function createMockTextbooks(classes: number[]): TextbookData[] {
  console.log('\n📚 Generating mock textbook data for books table only...');
  console.log('📖 Classes:', classes.join(', '));
  
  const textbooks: TextbookData[] = [];

  for (const classNum of classes) {
    console.log(`\n📖 Generating mock textbooks for Class ${classNum}:`);
    const classBooks = ENGLISH_MEDIUM_TEXTBOOKS[classNum] || [];
    
    for (const book of classBooks) {
      for (const part of book.parts) {
        console.log(`  - Creating: ${book.subject} Part ${part}`);
        textbooks.push({
          class: classNum,
          subject: book.subject,
          book_name: `Class ${classNum} ${book.subject} Part ${part}`,
          pdf_url: `https://example.com/placeholder-url-class-${classNum}-${book.subject.toLowerCase().replace(/\s+/g, '-')}-part-${part}.pdf`,
          academic_year: CURRENT_ACADEMIC_YEAR,
          language: 'English',
          part_number: part
        });
      }
    }
  }

  console.log(`\n✅ Generated ${textbooks.length} mock textbooks for books table\n`);
  return textbooks;
}

async function storeBooksInSupabase(textbooks: TextbookData[]) {
  let successCount = 0;
  let errorCount = 0;
  let skipCount = 0;

  for (const book of textbooks) {
    try {
      // Check if book already exists
      const { data: existingBooks } = await supabase
        .from('books')
        .select('book_id')
        .eq('class', book.class)
        .eq('subject', book.subject)
        .eq('part_number', book.part_number)
        .limit(1);

      // Skip if book already exists
      if (existingBooks && existingBooks.length > 0) {
        console.log(`✓ Book already exists: Class ${book.class} ${book.subject} Part ${book.part_number}`);
        skipCount++;
        continue;
      }

      // Insert only the book (no chapters or curriculum)
      const { error: bookError } = await supabase
        .from('books')
        .insert([{
          class: book.class,
          subject: book.subject,
          book_name: book.book_name,
          pdf_url: book.pdf_url,
          academic_year: book.academic_year,
          language: book.language,
          part_number: book.part_number
        }]);

      if (bookError) {
        console.error(`Error inserting book: ${book.book_name}`, bookError);
        errorCount++;
        continue;
      }

      console.log(`✓ Inserted book: ${book.book_name}`);
      successCount++;

    } catch (error) {
      console.error(`Error processing book ${book.book_name}:`, error);
      errorCount++;
    }
  }

  console.log(`\n📊 Books Import Summary:`);
  console.log(`- Total books processed: ${textbooks.length}`);
  console.log(`- New books inserted: ${successCount}`);
  console.log(`- Duplicates skipped: ${skipCount}`);
  console.log(`- Errors: ${errorCount}`);
  
  return { successCount, errorCount, skipCount };
}

export async function importMockBooksToSupabase(classesToImport: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]): Promise<void> {
  try {
    console.log('🚀 Starting mock books import process...');
    
    // Test Supabase connection first
    const { error } = await supabase.from('books').select('count');
    if (error) {
      console.error('❌ Supabase connection test failed:', error);
      throw new Error('Cannot connect to Supabase');
    }
    console.log('✅ Supabase connection test successful');

    const textbooks = createMockTextbooks(classesToImport);
    
    console.log(`📦 Processing ${textbooks.length} textbooks...`);
    const result = await storeBooksInSupabase(textbooks);
    
    if (result.errorCount === 0) {
      console.log('\n🎉 Books import completed successfully!');
      console.log('💡 You can now:');
      console.log('   1. Manually update the PDF URLs in Supabase with actual textbook links');
      console.log('   2. Later run a separate script to add chapters and curriculum');
      console.log('   3. This ensures data consistency between PDF content and database');
    } else {
      console.log('⚠️  Import completed with some errors.');
    }
  } catch (error) {
    console.error('❌ Error during import:', error);
    throw error;
  }
}

// Run the import if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('📚 Starting mock books importer...');
  importMockBooksToSupabase()
    .then(() => {
      console.log('✅ Mock books import process completed.');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Mock books import process failed:', error);
      process.exit(1);
    });
}