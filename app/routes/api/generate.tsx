// app/routes/generate.tsx - Updated API
import type { ActionFunction } from '@remix-run/node';
import { json } from '@remix-run/node';
import { supabase } from '~/lib/supabase';
import { generateContent } from '~/api/generate';

export const action: ActionFunction = async ({ request }) => {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const { chapter_id, type, language, difficulty } = await request.json();

    // 1. Get REAL chapter data with curriculum
    const { data: chapter, error } = await supabase
      .from('chapters')
      .select(`
        *,
        books (subject, class),
        curriculum_standards (topics, objectives, skills)
      `)
      .eq('chapter_id', chapter_id)
      .single();

    if (error || !chapter) {
      return json({ error: 'Chapter not found' }, { status: 404 });
    }

    // 2. Prepare prompt based on REAL data
    let prompt = '';
    let systemPrompt = '';

    switch (type) {
      case 'worksheet':
        prompt = `Create a worksheet for Class ${chapter.books.class} ${chapter.books.subject} about: ${chapter.title}`;
        systemPrompt = `
          Create a differentiated worksheet with 5 questions based on:
          CHAPTER: ${chapter.title}
          CONTENT: ${chapter.content.substring(0, 1000)}...
          CURRICULUM: ${JSON.stringify(chapter.curriculum_standards[0])}
          Difficulty: ${difficulty || 'medium'}
        `;
        break;
      
      case 'explanation':
        prompt = `Explain this concept to Class ${chapter.books.class} students: ${chapter.title}`;
        systemPrompt = `
          Provide a clear, engaging explanation suitable for ${chapter.books.class}th grade:
          CONTENT: ${chapter.content.substring(0, 800)}...
          Key topics: ${chapter.curriculum_standards[0]?.topics?.join(', ')}
        `;
        break;
      
      case 'visual':
        prompt = `Create a visual aid for: ${chapter.title}`;
        systemPrompt = `
          Describe a visual aid/diagram for:
          CONCEPT: ${chapter.title}
          CONTENT: ${chapter.content.substring(0, 600)}...
          Grade level: Class ${chapter.books.class}
        `;
        break;
    }

    // 3. Generate content using REAL chapter data
    const generated = await generateContent({
      prompt,
      type,
      language,
      difficulty,
      subject: chapter.books.subject,
      gradeLevel: `Class ${chapter.books.class}`,
      context: chapter.content.substring(0, 1500) // First 1500 chars for context
    });

    return json({
      content: generated.content,
      type: generated.type,
      metadata: {
        chapter: chapter.title,
        subject: chapter.books.subject,
        class: chapter.books.class,
        curriculum: chapter.curriculum_standards[0]
      }
    });

  } catch (error) {
    console.error('API Error:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};