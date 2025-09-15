import { decode } from 'html-entities';

export interface Chapter {
    title: string;
    content: string;
    start_page?: number;
    end_page?: number;
    section?: string;
    subsection?: string;
}

export interface ProcessedText {
    chapters: Chapter[];
    tableOfContents?: string[];
    metadata: {
        totalPages: number;
        hasIndex: boolean;
        language: string;
    };
}

// Improved chapter pattern detection
const CHAPTER_PATTERNS = [
    // Standard chapter headers
    /^(?:Chapter|CHAPTER|Unit|UNIT|Lesson|LESSON)\s*[-:]?\s*(\d+|[IVXLCDM]+)\s*[.:]\s*(.+)/i,
    // Numbered sections with titles
    /^(\d+(?:\.\d+)?)\s+([A-Z][A-Za-z\s'"-]{10,})/,
    // Special unit markers
    /^(Unit|UNIT)\s+([A-Z][A-Za-z\s'"-]{5,})/,
    // Chapter without numbers but with clear titles
    /^([A-Z][A-Za-z\s'"-]{15,})\s*$/
];

// Content cleaning patterns
const NOISE_PATTERNS = [
    // Page numbers
    /^\s*\d+\s*$/,
    // Headers and footers
    /^.*(?:All rights reserved|Copyright|Published by).*$/i,
    // Empty or whitespace lines
    /^\s*$/,
    // Single characters or short fragments
    /^.{1,4}$/,
    // Common artifacts
    /^(?:Table of Contents|Index|Glossary)$/i
];

export function cleanText(text: string): string {
    // Decode HTML entities
    text = decode(text);
    
    // Remove common PDF artifacts
    text = text
        .replace(/\\u[0-9a-f]{4}/gi, ' ')  // Unicode escape sequences
        .replace(/\([^)]*\)/g, '')          // Content in parentheses
        .replace(/[^\S\r\n]+/g, ' ')        // Multiple spaces to single space
        .replace(/\n{3,}/g, '\n\n');        // Multiple newlines to double newlines
        
    // Remove lines matching noise patterns
    const lines = text.split('\n');
    const cleanedLines = lines.filter(line => !NOISE_PATTERNS.some(pattern => pattern.test(line)));
    
    return cleanedLines.join('\n');
}

export function detectChapters(text: string): Chapter[] {
    const lines = text.split('\n');
    const chapters: Chapter[] = [];
    let currentChapter: Partial<Chapter> | null = null;
    let currentContent: string[] = [];
    let currentSection = '';
    let pageNumber = 1;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        
        // Skip empty lines
        if (!line) continue;

        // Try to detect page numbers
        const pageMatch = line.match(/^(?:Page|PAGE)\s*(\d+)/i);
        if (pageMatch) {
            pageNumber = parseInt(pageMatch[1]);
            continue;
        }

        // Check for chapter patterns
        let isChapterStart = false;
        let chapterTitle = '';
        let sectionName = '';

        for (const pattern of CHAPTER_PATTERNS) {
            const match = line.match(pattern);
            if (match) {
                isChapterStart = true;
                chapterTitle = match[2] ? `${match[1]}: ${match[2]}` : match[1];
                break;
            }
        }

        // Section detection (for sub-chapters)
        if (line.match(/^\d+\.\d+\s+[A-Z]/)) {
            sectionName = line.trim();
        }

        if (isChapterStart) {
            // Save previous chapter if exists
            if (currentChapter && currentContent.length > 0) {
                chapters.push({
                    title: currentChapter.title!,
                    content: currentContent.join('\n'),
                    start_page: currentChapter.start_page,
                    end_page: pageNumber - 1,
                    section: currentChapter.section,
                    subsection: currentChapter.subsection
                });
            }

            // Start new chapter
            currentChapter = {
                title: chapterTitle,
                start_page: pageNumber,
                section: currentSection,
                subsection: ''
            };
            currentContent = [];
        } else if (currentChapter) {
            // Add content to current chapter
            if (sectionName) {
                currentChapter.subsection = sectionName;
            }
            currentContent.push(line);
        }
    }

    // Don't forget to add the last chapter
    if (currentChapter && currentContent.length > 0) {
        chapters.push({
            title: currentChapter.title!,
            content: currentContent.join('\n'),
            start_page: currentChapter.start_page,
            end_page: pageNumber,
            section: currentChapter.section,
            subsection: currentChapter.subsection
        });
    }

    return chapters.filter(chapter => 
        chapter.content.length > 200 && // Minimum content length
        chapter.title.length > 5        // Minimum title length
    );
}

export function detectLanguage(text: string): string {
    // Simple language detection based on character frequency
    const englishPattern = /[a-zA-Z]/g;
    const totalChars = text.length;
    const englishChars = (text.match(englishPattern) || []).length;
    
    return englishChars / totalChars > 0.5 ? 'English' : 'Unknown';
}

export function extractTableOfContents(text: string): string[] {
    const lines = text.split('\n');
    const toc: string[] = [];
    let inTOC = false;

    for (const line of lines) {
        if (line.match(/^(?:Table of Contents|Contents|Index)/i)) {
            inTOC = true;
            continue;
        }

        if (inTOC) {
            // Look for patterns like "1. Chapter Title..........23"
            if (line.match(/^\s*\d+[\.\)]\s+.*\.{2,}\s*\d+\s*$/)) {
                toc.push(line.trim());
            }
            // End TOC at first chapter or unit
            if (CHAPTER_PATTERNS.some(pattern => pattern.test(line))) {
                break;
            }
        }
    }

    return toc;
}

export function postProcessChapter(chapter: Chapter): Chapter {
    // Remove noise from title
    chapter.title = chapter.title
        .replace(/\s+/g, ' ')
        .trim();

    // Clean up content
    chapter.content = cleanText(chapter.content);

    // Ensure content is properly formatted
    chapter.content = chapter.content
        .split('\n')
        .filter(line => line.trim().length > 0)
        .join('\n');

    return chapter;
}
