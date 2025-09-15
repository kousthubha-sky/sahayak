import { supabase } from '../lib/supabase';
import PDFParser from 'pdf2json';
import fetch from 'node-fetch';

async function extractTextFromPDF(pdfUrl: string): Promise<string> {
  try {
    console.log(`Downloading PDF: ${pdfUrl}`);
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
          .replace(/\\n/g, '\n')
          .replace(/\\/g, '')
          .replace(/\u0000/g, '')
          .replace(/----------------Page \(\d+\) Break----------------/g, '\n\n')
          .trim();
        resolve(text);
      });
      
      pdfParser.on('pdfParser_dataError', (error) => {
        reject(error);
      });

      pdfParser.parseBuffer(Buffer.from(buffer));
    });
  } catch (error) {
    console.error('PDF extraction failed:', error);
    throw error;
  }
}

async function testBookProcessing() {
  try {
    // Get one Class 8 Social Science book
    const { data: book, error } = await supabase
      .from('books')
      .select('book_id, book_name, pdf_url')
      .eq('class', 8)
      .eq('subject', 'Social Science')
      .eq('part_number', 1)
      .single();
      
    if (error || !book) {
      console.error('Failed to get book:', error);
      return;
    }

    console.log('Processing book:', book.book_name);
    const text = await extractTextFromPDF(book.pdf_url);

    // Write the text to a file for inspection
    const fs = await import('fs');
    await fs.promises.writeFile('extracted_text.txt', text);
    console.log('Extracted text saved to extracted_text.txt');

    // Split into lines and clean up
    const lines = text.split('\n')
      .map(line => line.trim())
      .filter(line => line); // Remove empty lines

    // Skip front matter by looking for first chapter
    let contentStartIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^(CHAPTER|chapter)[-\s]*[0-9]+|^[0-9]+\.\s+[A-Z]/.test(lines[i])) {
        contentStartIndex = i;
        break;
      }
    }

    if (contentStartIndex === -1) {
      console.log('Could not find start of content');
      return;
    }

    // Extract chapters
    console.log('\nDetected Chapters:');
    console.log('------------------');
    
    const chapters = [];
    let currentChapter = null;
    
    for (let i = contentStartIndex; i < lines.length; i++) {
      const line = lines[i];
      
      // Look for chapter headers using multiple patterns
      const isChapterHeader = (
        // Explicit chapter markers
        /^(CHAPTER|chapter)[-\s]*[0-9]+/.test(line) ||
        // Numbered headings like "1. SOURCES"
        /^[0-9]+\.\s+[A-Z]/.test(line) ||
        // ALL CAPS headings over 10 chars that aren't EXERCISES
        (/^[A-Z\s:]{10,}$/.test(line) && !/^(EXERCISES|CONTENT)/.test(line))
      );

      type Chapter = {
        title: string;
        startLine: number;
        content: string[];
      };

      if (isChapterHeader) {
        if (currentChapter) {
          chapters.push(currentChapter);
        }
        currentChapter = {
          title: line,
          startLine: i,
          content: []
        } as Chapter;
      } else if (currentChapter) {
        currentChapter.content.push(line);
      }
    }

    if (currentChapter) {
      chapters.push(currentChapter);
    }

    // Print detected chapters
    chapters.forEach((chapter, i) => {
      console.log(`\nChapter ${i + 1}: ${chapter.title}`);
      console.log('First few lines:');
      chapter.content.slice(0, 3).forEach(line => console.log(`  ${line}`));
      console.log(`Total lines in chapter: ${chapter.content.length}`);
    });

    // Store chapter info
    const chapterInfo = chapters.map((chapter, i) => ({
      number: i + 1,
      title: chapter.title,
      startLine: chapter.startLine,
      length: chapter.content.length,
      preview: chapter.content.slice(0, 3)
    }));

    await fs.promises.writeFile(
      'chapter_info.json', 
      JSON.stringify(chapterInfo, null, 2)
    );

    console.log('\nText statistics:');
    console.log('---------------');
    console.log('Total lines:', lines.length);
    console.log('Number of chapters found:', chapters.length);
    console.log('Average lines per chapter:', 
      Math.round(chapters.reduce((sum, ch) => sum + ch.content.length, 0) / chapters.length));
  } catch (error) {
    console.error('Error:', error);
  }
}

testBookProcessing().then(() => console.log('Done'));
