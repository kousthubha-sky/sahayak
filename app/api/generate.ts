// app/utils/generate.ts
export interface GenerateRequest {
  prompt: string;
  type: 'text' | 'worksheet' | 'image' | 'explanation' | 'question';
  language: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  context?: string;
  subject?: string;
  gradeLevel?: string;
}

export interface GenerateResponse {
  content: string;
  type: string;
  additionalData?: any;
  error?: string;
}

// OpenRouter API configuration
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Get API key from environment variable (make sure this is set in your .env file)
const OPENROUTER_API_KEY = import.meta.env.VITE_OPENROUTER_API_KEY;

/**
 * Generate content using OpenRouter API
 */
async function generateWithOpenRouter(
  prompt: string, 
  systemPrompt: string, 
  language: string
): Promise<string> {
  if (!OPENROUTER_API_KEY) {
    throw new Error('OpenRouter API key not configured. Please check your environment variables.');
  }

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'https://sahayak-teacher-assistant.vercel.app',
        'X-Title': 'Sahayak Teacher Assistant',
      },
      body: JSON.stringify({
        model: 'openai/gpt-3.5-turbo', // Using a free model
        messages: [
          {
            role: 'system',
            content: systemPrompt + (language !== 'en' ? ` Respond in ${getLanguageName(language)} language.` : '')
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 1500,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenRouter API error:', response.status, errorText);
      throw new Error(`API error: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || 'No response generated';
  } catch (error) {
    console.error('Error generating content with OpenRouter:', error);
    throw error;
  }
}

/**
 * Get language name from code
 */
function getLanguageName(code: string): string {
  const languages: Record<string, string> = {
    'en': 'English',
    'hi': 'Hindi',
    'ta': 'Tamil',
    'te': 'Telugu',
    'bn': 'Bengali',
    'mr': 'Marathi',
  };
  return languages[code] || 'English';
}

/**
 * Generate worksheet content
 */
async function generateWorksheet(
  prompt: string, 
  language: string, 
  difficulty: string = 'medium',
  subject?: string,
  gradeLevel?: string
): Promise<string> {
  const systemPrompt = `You are Sahayak, an AI teaching assistant for Indian primary school teachers. 
  Create a differentiated worksheet based on the user's request. The worksheet should be appropriate for 
  ${gradeLevel || 'primary school'} students studying ${subject || 'various subjects'}.
  
  Format the worksheet with:
  1. A clear title
  2. 3-5 questions of varying difficulty (${difficulty} level)
  3. Include multiple choice, short answer, and drawing prompts
  4. Make it engaging and age-appropriate
  5. Leave space for students to write answers
  
  Return the worksheet in a clean, printable format.`;

  return generateWithOpenRouter(prompt, systemPrompt, language);
}

/**
 * Generate educational content (stories, explanations)
 */
async function generateEducationalContent(
  prompt: string, 
  language: string, 
  subject?: string,
  gradeLevel?: string
): Promise<string> {
  const systemPrompt = `You are Sahayak, an AI teaching assistant for Indian primary school teachers. 
  Create engaging educational content that is appropriate for ${gradeLevel || 'primary school'} students 
  studying ${subject || 'various subjects'}.
  
  Your content should be:
  - Clear and easy to understand
  - Culturally relevant to Indian students
  - Engaging and interactive
  - pedagogically sound
  - Suitable for the specified grade level
  
  Format your response in a way that's easy for teachers to use directly in their classrooms.`;

  return generateWithOpenRouter(prompt, systemPrompt, language);
}

/**
 * Generate answers to questions
 */
async function generateExplanation(
  prompt: string, 
  language: string, 
  subject?: string,
  gradeLevel?: string
): Promise<string> {
  const systemPrompt = `You are Sahayak, an AI teaching assistant for Indian primary school teachers. 
  Provide clear, accurate explanations to teacher's questions that are appropriate for 
  ${gradeLevel || 'primary school'} students studying ${subject || 'various subjects'}.
  
  Your explanations should be:
  - Factually correct and pedagogically sound
  - Appropriate for the student's grade level
  - Culturally relevant to Indian context
  - Easy for teachers to understand and explain further
  - Include examples when helpful
  
  Structure your response in a way that helps teachers deliver the content effectively.`;

  return generateWithOpenRouter(prompt, systemPrompt, language);
}

/**
 * Generate image description for visual aids (we'll use a placeholder for actual images)
 */
async function generateVisualAidDescription(
  prompt: string, 
  language: string
): Promise<string> {
  const systemPrompt = `You are Sahayak, an AI teaching assistant. Describe a visual aid that would help 
  explain the concept requested by the teacher. Your description should be detailed enough that someone 
  could create the visual based on your description.
  
  Include:
  - What the visual should depict
  - Key elements to include
  - Colors, labels, or annotations needed
  - How it explains the concept
  
  The visual should be appropriate for classroom use and easy to understand.`;

  return generateWithOpenRouter(prompt, systemPrompt, language);
}

/**
 * Main content generation function
 */
export async function generateContent(request: GenerateRequest): Promise<GenerateResponse> {
  try {
    const { prompt, type, language, difficulty, context, subject, gradeLevel } = request;
    let content: string;

    switch (type) {
      case 'worksheet':
        content = await generateWorksheet(prompt, language, difficulty, subject, gradeLevel);
        return {
          content,
          type: 'worksheet',
          additionalData: {
            difficulty,
            subject,
            gradeLevel
          }
        };

      case 'text':
        content = await generateEducationalContent(prompt, language, subject, gradeLevel);
        return {
          content,
          type: 'text',
          additionalData: {
            subject,
            gradeLevel
          }
        };

      case 'explanation':
      case 'question':
        content = await generateExplanation(prompt, language, subject, gradeLevel);
        return {
          content,
          type: 'explanation',
          additionalData: {
            subject,
            gradeLevel
          }
        };

      case 'image':
        content = await generateVisualAidDescription(prompt, language);
        return {
          content,
          type: 'image',
          additionalData: {
            imageUrl: 'https://placehold.co/600x400/e2e8f0/1f2937?text=Visual+Aid+Placeholder',
            description: content
          }
        };

      default:
        throw new Error(`Unknown content type: ${type}`);
    }
  } catch (error) {
    console.error('Error in generateContent:', error);
    return {
      content: 'Sorry, I encountered an error while generating content. Please try again.',
      type: 'error',
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Simple function to test the API connection
 */
export async function testApiConnection(): Promise<boolean> {
  try {
    const response = await generateContent({
      prompt: 'Test connection',
      type: 'text',
      language: 'en'
    });
    return !response.error;
  } catch (error) {
    console.error('API connection test failed:', error);
    return false;
  }
}