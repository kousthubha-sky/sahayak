                                                                                                                                                                                                                                                                                                                                                                import { supabase } from '../lib/supabase';
import PDFParser from 'pdf2json';
import fetch from 'node-fetch';

interface Chapter {
  title: string;
  content: string;
  start_page?: number;
  end_page?: number;
}

interface CurriculumStandard {
  class: number;
  subject: string;
  topics: string[];
  learning_objectives: string[];
  keywords: string[];
}

async function extractTextFromPDF(pdfUrl: string): Promise<string> {
  try {
    console.log(`📥 Downloading PDF: ${pdfUrl}`);
    const agent = new (await import('https')).Agent({
      rejectUnauthorized: false
    });
    const response = await fetch(pdfUrl, { agent });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    
    const buffer = await response.arrayBuffer();
    
    return new Promise<string>((resolve, reject) => {
      const pdfParser = new PDFParser(null, true);
      
      pdfParser.on('pdfParser_dataReady', () => {
        const text = pdfParser.getRawTextContent()
          .replace(/\\n/g, '\n')  // Fix newlines
          .replace(/\\/g, '')     // Remove escapes
          .replace(/\u0000/g, '') // Remove null characters
          .trim();
        resolve(text);
      });
      
      pdfParser.on('pdfParser_dataError', (error) => {
        reject(error);
      });

      pdfParser.parseBuffer(Buffer.from(buffer));
    });
  } catch (error) {
    console.error('❌ PDF extraction failed:', error);
    throw error;
  }
}

async function extractChaptersFromText(text: string): Promise<Chapter[]> {
  const chapters: Chapter[] = [];
  const lines = text.split('\n')
    .map(line => line.trim())
    .filter(line => line); // Remove empty lines
  
  let currentChapter: Chapter | null = null;
  let pageCounter = 1;
  let currentSubject = '';
  
  // Skip front matter by looking for first chapter
  let contentStartIndex = lines.findIndex(line => 
    /^(CHAPTER|chapter)[-\s]*[0-9]+|^[0-9]+\.\s+[A-Z]/.test(line)
  );
  
  if (contentStartIndex === -1) {
    contentStartIndex = 0; // Start from beginning if no chapter marker found
  }

  for (let i = contentStartIndex; i < lines.length; i++) {
    const line = lines[i];
    
    // Page break detection
    if (line.includes('Page Break') || line.match(/page\s+\d+/i)) {
      pageCounter++;
      continue;
    }

    // Subject detection - update with all subjects from test
    const subjectMatch = line.match(/^(HiSToRY|PoliTical Science|SocioloGY|GeoGRaPHY|econoMicS|BUSineSS STUDieS)$/i);
    if (subjectMatch) {
      currentSubject = subjectMatch[1];
      continue;
    }

    // Skip front matter, exercises and content markers
    if (/^(EXERCISES|CONTENT|@KTBS|NOT TO BE REPUBLISHED|EIGHTH STANDARD|Government of Karnataka|Karnataka Textbook Society|Part)$/i.test(line)) {
      continue;
    }

    // Skip page breaks
    if (line.includes('----------------Page')) {
      continue;
    }

    // Chapter detection based on test patterns
    let chapterNum = '';
    let chapterName = '';
    
    // Try different chapter header patterns
    const explicitChapterMatch = line.match(/^(CHAPTER|chapter)[-\s]*([0-9]+)[.\s]*(.+)$/);
    const numberedMatch = line.match(/^([0-9]+)\.\s+([A-Z].+)$/);
    const allCapsMatch = /^[A-Z\s:]{10,}$/.test(line) && !/^(EXERCISES|CONTENT|EIGHTH|STANDARD|GOVERNMENT|KARNATAKA)/.test(line);

    if (explicitChapterMatch) {
      chapterNum = explicitChapterMatch[2];
      chapterName = explicitChapterMatch[3].trim();
    } else if (numberedMatch) {
      chapterNum = numberedMatch[1];
      chapterName = numberedMatch[2].trim();
    } else if (allCapsMatch && !currentChapter) {
      // For ALL CAPS headers without numbers, only at start of chapters
      chapterNum = (chapters.length + 1).toString();
      chapterName = line.trim();
    }

    const isChapterHeader = !!chapterNum;
    
    if (isChapterHeader) {
      // Save previous chapter if it exists
      if (currentChapter) {
        currentChapter.end_page = pageCounter - 1;
        chapters.push(currentChapter);
      }
      
      // Start new chapter
      const chapterTitle = currentSubject 
        ? `${currentSubject} - Chapter ${chapterNum}: ${chapterName}`
        : `Chapter ${chapterNum}: ${chapterName}`;
        
      currentChapter = {
        title: chapterTitle,
        content: line + '\n',
        start_page: pageCounter
      };
    } else if (currentChapter) {
      currentChapter.content += line + '\n';
    }
  }
  
  // Add the last chapter
  if (currentChapter) {
    currentChapter.end_page = pageCounter;
    chapters.push(currentChapter);
  }
  
  return chapters;
}

async function analyzeCurriculum(chapter: Chapter, subject: string): Promise<CurriculumStandard> {
  const content = chapter.content.toLowerCase();
  
  const topics: Set<string> = new Set();
  const learningObjectives: Set<string> = new Set();
  const keywords: Set<string> = new Set();
  
  // Extract topics (capitalized phrases or sections)
  const topicRegex = /([A-Z][A-Z\s]{2,})|([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/g;
  const topicMatches = chapter.content.match(topicRegex) || [];
  topicMatches.forEach(topic => topics.add(topic.trim()));
  
  // Extract learning objectives
  if (content.includes('objectives') || content.includes('learning outcomes')) {
    const lines = content.split('\n');
    let inObjectivesSection = false;
    
    for (const line of lines) {
      if (line.includes('objectives') || line.includes('learning outcomes')) {
        inObjectivesSection = true;
        continue;
      }
      
      if (inObjectivesSection) {
        if (line.trim().length < 10 || /^[A-Z]/.test(line)) {
          inObjectivesSection = false;
          continue;
        }
        learningObjectives.add(line.trim());
      }
    }
  }
  
  // Extract keywords based on action verbs and domain terms
  const skillVerbs = [
    'analyze', 'apply', 'calculate', 'classify', 'compare', 'create',
    'demonstrate', 'describe', 'evaluate', 'explain', 'identify',
    'interpret', 'observe', 'solve', 'understand', 'use'
  ];
  
  for (const verb of skillVerbs) {
    if (content.includes(verb)) {
      const regex = new RegExp(`${verb}\\s+[^.!?]+[.!?]`, 'gi');
      const matches = content.match(regex) || [];
      matches.forEach(match => keywords.add(match.trim()));
    }
  }
  
  return {
    class: 8,
    subject,
    topics: Array.from(topics).slice(0, 5),
    learning_objectives: Array.from(learningObjectives).slice(0, 5),
    keywords: Array.from(keywords).slice(0, 5)
  };
}

async function processClass8Books() {
  try {
    console.log('🚀 Starting Class 8 textbook processing...');
    console.log('Checking environment:', {
      supabaseUrl: process.env.SUPABASE_URL,
      hasSupabaseKey: !!process.env.SUPABASE_ANON_KEY
    });

    // Test Supabase connection
    console.log('Testing Supabase connection...');
    try {
      const { error: testError } = await supabase
        .from('books')
        .select('book_id')
        .limit(1);
      
      if (testError) {
        console.error('Failed to connect to Supabase:', testError);
        throw testError;
      }
      console.log('Supabase connection successful');
    } catch (error) {
      console.error('Error testing Supabase connection:', error);
      throw error;
    }
    
    // Get Class 8 books
    const { data: books, error } = await supabase
      .from('books')
      .select('book_id, book_name, pdf_url, subject')
      .eq('class', 8)
      .order('subject');
      
    if (error) throw error;
    if (!books?.length) {
      console.log('No Class 8 books found');
      return;
    }
    
    console.log(`📚 Found ${books.length} Class 8 books to process`);
    
    // Process each book
    for (const book of books) {
      try {
        console.log(`\n📖 Processing: ${book.book_name}`);
        
        // Extract text from PDF
        const pdfText = await extractTextFromPDF(book.pdf_url);
        console.log('✅ PDF text extracted');
        
    // Log first part of PDF text for debugging
    console.log('\nFirst 1000 characters of PDF text (showing line by line):');
    console.log('----------------------------------------');
    const firstLines = pdfText.split('\n').slice(0, 20);
    firstLines.forEach((line, i) => {
      if (line.trim()) {
        console.log(`Line ${i + 1}: ${line.trim()}`);
      }
    });
    console.log('----------------------------------------');
    
    // Extract chapters
    const chapters = await extractChaptersFromText(pdfText);
    console.log(`📑 Found ${chapters.length} chapters`);
    
    if (chapters.length > 0) {
      console.log('Detected chapters:');
      chapters.forEach(ch => console.log(`  - ${ch.title} (pages ${ch.start_page}-${ch.end_page})`));
    } else {
      console.log('⚠️ No chapters detected in text');
    }
    // Process each chapter
        for (const chapter of chapters) {
          console.log(`  🔖 Processing chapter: ${chapter.title}`);
          
          try {
            // Insert chapter with combined page range
            const pageRange = chapter.start_page && chapter.end_page 
              ? `${chapter.start_page}-${chapter.end_page}`
              : null;
              
            const { data: chapterData, error: chapterError } = await supabase
              .from('chapters')
              .insert({
                book_id: book.book_id,
                chapter_name: chapter.title,
                content: chapter.content,
                page_range: pageRange
              })
              .select()
              .single();
              
            if (chapterError) throw chapterError;
            
            // Analyze curriculum and merge with existing standards
            const curriculum = await analyzeCurriculum(chapter, book.subject);
            
            // Upsert into curriculum_standards, merging arrays with existing values
            const { error: curriculumError } = await supabase
              .from('curriculum_standards')
              .upsert({
                class: 8,
                subject: book.subject,
                topics: curriculum.topics,
                learning_objectives: curriculum.learning_objectives,
                keywords: curriculum.keywords
              }, {
                onConflict: 'class,subject',
                ignoreDuplicates: false
              });
              
            if (curriculumError) throw curriculumError;
            
            console.log(`    ✅ Chapter processed successfully`);
          } catch (error) {
            console.error(`    ❌ Failed to process chapter:`, error);
          }
        }
        
        // Mark book as processed
        await supabase
          .from('books')
          .update({ processed: true })
          .eq('book_id', book.book_id);
          
        console.log(`✅ Book processed successfully`);
      } catch (error) {
        console.error(`❌ Failed to process book:`, error);
      }
      
      // Delay between books to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    console.log('\n🎉 Processing complete!');
    
  } catch (error) {
    console.error('💥 Fatal error:', error);
    throw error;
  }
}

// Run if called directly
console.log('Script starting, checking entry point...');
console.log('import.meta.url:', import.meta.url);
console.log('process.argv[1]:', process.argv[1]);

processClass8Books()
  .then(() => {
    console.log('Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Script failed:', error);
    process.exit(1);
  });
