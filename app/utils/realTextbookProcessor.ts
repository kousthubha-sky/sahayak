import { supabase } from '../lib/supabase';
import fetch from 'node-fetch';
import pdfParse from 'pdf-parse';

interface Chapter {
  title: string;
  startPage: number;
  endPage: number;
  content: string;
}

interface CurriculumStandard {
  subject: string;
  topics: string[];
  objectives: string[];
  skills: string[];
  grade_level: number;
}

async function extractChaptersFromPDF(pdfText: string): Promise<Chapter[]> {
  // Split the PDF text into lines
  const lines = pdfText.split('\n');
  const chapters: Chapter[] = [];
  let currentChapter: Partial<Chapter> | null = null;
  let pageNumber = 1;
  let contentBuffer: string[] = [];

  for (const line of lines) {
    // Look for chapter headings (common patterns in textbooks)
    const chapterMatch = line.match(/^(Chapter|Unit|Lesson)\s+\d+[.:]\s*(.*)/i);
    
    if (chapterMatch) {
      // If we were processing a chapter, save it
      if (currentChapter) {
        chapters.push({
          title: currentChapter.title!,
          startPage: currentChapter.startPage!,
          endPage: pageNumber - 1,
          content: contentBuffer.join('\n')
        });
        contentBuffer = [];
      }

      // Start new chapter
      currentChapter = {
        title: chapterMatch[2].trim(),
        startPage: pageNumber,
      };
    } else if (line.includes('Page') || line.includes('page')) {
      // Try to track page numbers
      const pageMatch = line.match(/[Pp]age\s*(\d+)/);
      if (pageMatch) {
        pageNumber = parseInt(pageMatch[1]);
      }
    } else if (currentChapter) {
      // Collect content for current chapter
      contentBuffer.push(line);
    }
  }

  // Don't forget to save the last chapter
  if (currentChapter) {
    chapters.push({
      title: currentChapter.title!,
      startPage: currentChapter.startPage!,
      endPage: pageNumber,
      content: contentBuffer.join('\n')
    });
  }

  return chapters;
}

async function analyzeChapterContent(chapter: Chapter, subject: string, classLevel: number): Promise<CurriculumStandard> {
  // Here you would integrate with OpenRouter API to analyze the chapter content
  // and extract curriculum standards. For now, we'll create a basic structure
  const topics = [];
  const objectives = [];
  const skills = [];

  // Extract key topics (looking for bold or highlighted text)
  const topicMatches = chapter.content.match(/\*\*(.*?)\*\*|§(.*?)§/g);
  if (topicMatches) {
    topics.push(...topicMatches.map(m => m.replace(/\*\*|§/g, '').trim()));
  }

  // Look for learning objectives (often start with "Students will...")
  const objectiveMatches = chapter.content.match(/students\s+will\s+[^\\.]+\\./gi);
  if (objectiveMatches) {
    objectives.push(...objectiveMatches.map(m => m.trim()));
  }

  // Extract skills (often mentioned with words like "practice", "develop", "learn")
  const skillMatches = chapter.content.match(/(practice|develop|learn|master)\s+[^\\.]+\\./gi);
  if (skillMatches) {
    skills.push(...skillMatches.map(m => m.trim()));
  }

  return {
    subject,
    topics: topics.length > 0 ? topics : [chapter.title],
    objectives: objectives.length > 0 ? objectives : [`Understand ${chapter.title}`],
    skills: skills.length > 0 ? skills : [`Master ${chapter.title}`],
    grade_level: classLevel
  };
}

export async function processRealTextbook(bookId: number, pdfUrl: string): Promise<void> {
  try {
    console.log(`Processing textbook ${bookId} from ${pdfUrl}...`);

    // Fetch book info
    const { data: book, error: bookError } = await supabase
      .from('books')
      .select('class, subject, book_name')
      .eq('book_id', bookId)
      .single();

    if (bookError || !book) {
      throw new Error(`Error fetching book info: ${bookError?.message}`);
    }

    // Download and parse PDF
    console.log('Downloading PDF...');
    const pdfBuffer = await fetch(pdfUrl).then(r => r.arrayBuffer());
    console.log('Parsing PDF...');
    const pdfData = await pdfParse(Buffer.from(pdfBuffer));

    // Extract chapters
    console.log('Extracting chapters...');
    const chapters = await extractChaptersFromPDF(pdfData.text);
    console.log(`Found ${chapters.length} chapters`);

    // Process each chapter
    for (const chapter of chapters) {
      console.log(`Processing chapter: ${chapter.title}`);

      // Analyze chapter content for curriculum standards
      const curriculumStandard = await analyzeChapterContent(chapter, book.subject, book.class);

      // Store chapter information
      const { error: chapterError } = await supabase
        .from('chapters')
        .insert([{
          book_id: bookId,
          title: chapter.title,
          start_page: chapter.startPage,
          end_page: chapter.endPage,
          content: chapter.content
        }]);

      if (chapterError) {
        console.error(`Error storing chapter ${chapter.title}:`, chapterError);
        continue;
      }

      // Store curriculum standards
      const { error: curriculumError } = await supabase
        .from('curriculum_standards')
        .insert([{
          book_id: bookId,
          chapter_title: chapter.title,
          subject: curriculumStandard.subject,
          topics: curriculumStandard.topics,
          objectives: curriculumStandard.objectives,
          skills: curriculumStandard.skills,
          grade_level: curriculumStandard.grade_level
        }]);

      if (curriculumError) {
        console.error(`Error storing curriculum standards for ${chapter.title}:`, curriculumError);
      }
    }

    console.log(`✅ Successfully processed textbook ${bookId}`);

  } catch (error) {
    console.error(`❌ Error processing textbook ${bookId}:`, error);
    throw error;
  }
}
