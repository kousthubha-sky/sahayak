// processAllRealTextbooks.ts - UPDATED VERSION (using pdf2json)
import { supabase } from '../lib/supabase';
import PDFParser from 'pdf2json';

interface Chapter {
  title: string;
  content: string;
  start_page?: number;
  end_page?: number;
}

interface CurriculumStandard {
  subject: string;
  topics: string[];
  objectives: string[];
  skills: string[];
  grade_level: number;
}

async function extractTextFromPDF(pdfUrl: string): Promise<string> {
  try {
    console.log(`📥 Downloading PDF: ${pdfUrl}`);
    const response = await fetch(pdfUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    
    const buffer = await response.arrayBuffer();
    
    // Use pdf2json instead of pdf-parse
    const pdfParser = new PDFParser(null, true);
    
    const pdfText = await new Promise<string>((resolve, reject) => {
      pdfParser.on('pdfParser_dataReady', (pdfData) => {
        const text = pdfParser.getRawTextContent();
        resolve(text);
      });
      
      pdfParser.on('pdfParser_dataError', (error) => {
        reject(error);
      });

      pdfParser.parseBuffer(Buffer.from(buffer));
    });
    
    return pdfText;
  } catch (error) {
    console.error('❌ PDF extraction failed:', error);
    throw error;
  }
}

// Rest of the file remains the same...
async function extractChaptersFromText(text: string): Promise<Chapter[]> {
  const chapters: Chapter[] = [];
  const lines = text.split('\n');
  let currentChapter: Chapter | null = null;
  
  for (const line of lines) {
    // Enhanced chapter detection - adjust patterns as needed
    const chapterMatch = line.match(/^(CHAPTER|Chapter|UNIT|Unit|LESSON|Lesson)\s+(\d+)[.:]\s*(.+)/i);
    
    if (chapterMatch) {
      // Save previous chapter
      if (currentChapter) {
        chapters.push(currentChapter);
      }
      
      // Start new chapter
      currentChapter = {
        title: `${chapterMatch[1]} ${chapterMatch[2]}: ${chapterMatch[3].trim()}`,
        content: line + '\n'
      };
    } else if (currentChapter) {
      currentChapter.content += line + '\n';
    }
  }
  
  // Add the last chapter
  if (currentChapter) {
    chapters.push(currentChapter);
  }
  
  return chapters;
}

// ... rest of the file remains unchanged

async function analyzeChapterForCurriculum(
  chapter: Chapter, 
  subject: string, 
  classLevel: number
): Promise<CurriculumStandard> {
  // Simple analysis - you can enhance this with AI later
  const content = chapter.content.toLowerCase();
  
  const topics: string[] = [];
  const objectives: string[] = [];
  const skills: string[] = [];
  
  // Extract potential topics (words in ALL CAPS or followed by colon)
  const topicMatches = content.match(/([A-Z][A-Z\s]+[A-Z])|([^:]+):/g) || [];
  topics.push(...topicMatches.map(t => t.replace(':', '').trim()));
  
  // Basic educational objectives based on content
  if (content.includes('calculate') || content.includes('solve')) {
    objectives.push('Develop problem-solving skills');
    skills.push('Numerical computation');
  }
  if (content.includes('explain') || content.includes('describe')) {
    objectives.push('Improve explanatory skills');
    skills.push('Verbal communication');
  }
  if (content.includes('identify') || content.includes('recognize')) {
    objectives.push('Enhance identification skills');
    skills.push('Pattern recognition');
  }
  
  // Fallbacks
  if (topics.length === 0) topics.push(chapter.title);
  if (objectives.length === 0) objectives.push(`Understand ${chapter.title}`);
  if (skills.length === 0) skills.push('Critical thinking');
  
  return {
    subject,
    topics: topics.slice(0, 5), // Limit to 5 topics
    objectives: objectives.slice(0, 3), // Limit to 3 objectives
    skills: skills.slice(0, 3), // Limit to 3 skills
    grade_level: classLevel
  };
}

async function processSingleTextbook(book: any): Promise<void> {
  try {
    console.log(`\n📖 Processing: ${book.book_name}`);
    
    // 1. Extract text from PDF
    const pdfText = await extractTextFromPDF(book.pdf_url);
    
    // 2. Extract chapters
    const chapters = await extractChaptersFromText(pdfText);
    console.log(`   Found ${chapters.length} chapters`);
    
    // 3. Process each chapter
    for (const chapter of chapters) {
      console.log(`   📑 Processing chapter: ${chapter.title}`);
      
      // 4. Analyze for curriculum standards
      const curriculum = await analyzeChapterForCurriculum(
        chapter, 
        book.subject, 
        book.class
      );
      
      // 5. Insert into chapters table
      const { data: chapterData, error: chapterError } = await supabase
        .from('chapters')
        .insert({
          book_id: book.book_id,
          title: chapter.title,
          content: chapter.content,
          start_page: chapter.start_page,
          end_page: chapter.end_page
        })
        .select()
        .single();
      
      if (chapterError) {
        console.error(`   ❌ Chapter insert error: ${chapterError.message}`);
        continue;
      }
      
      // 6. Insert into curriculum_standards
      const { error: curriculumError } = await supabase
        .from('curriculum_standards')
        .insert({
          book_id: book.book_id,
          chapter_id: chapterData.chapter_id,
          chapter_title: chapter.title,
          subject: curriculum.subject,
          topics: curriculum.topics,
          objectives: curriculum.objectives,
          skills: curriculum.skills,
          grade_level: curriculum.grade_level
        });
      
      if (curriculumError) {
        console.error(`   ❌ Curriculum insert error: ${curriculumError.message}`);
      }
    }
    
    console.log(`   ✅ Completed: ${book.book_name}`);
    
  } catch (error) {
    console.error(`   💥 Failed to process ${book.book_name}:`, error);
  }
}

export async function processAllRealTextbooks(): Promise<void> {
  try {
    console.log('🚀 Starting COMPLETE textbook processing...');
    
    // 1. Get all books with real PDF URLs
    const { data: books, error } = await supabase
      .from('books')
      .select('book_id, book_name, pdf_url, subject, class')
      .order('class');
    
    if (error) throw error;
    if (!books?.length) throw new Error('No books found');
    
    console.log(`📚 Found ${books.length} books to process`);
    
    // 2. Clear existing chapters and curriculum (optional)
    console.log('🧹 Clearing existing chapters and curriculum...');
    await supabase.from('curriculum_standards').delete().neq('chapter_id', 0);
    await supabase.from('chapters').delete().neq('chapter_id', 0);
    
    // 3. Process each book
    let successCount = 0;
    let errorCount = 0;
    
    for (const book of books) {
      try {
        await processSingleTextbook(book);
        successCount++;
      } catch (error) {
        console.error(`❌ Failed to process book ${book.book_id}:`, error);
        errorCount++;
      }
      
      // Delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    console.log(`\n🎉 PROCESSING COMPLETE!`);
    console.log(`✅ Successful: ${successCount} books`);
    console.log(`❌ Failed: ${errorCount} books`);
    
  } catch (error) {
    console.error('💥 Fatal error in processAllRealTextbooks:', error);
    throw error;
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  processAllRealTextbooks()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}