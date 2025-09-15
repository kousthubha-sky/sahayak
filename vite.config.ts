import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import type { ViteDevServer } from 'vite';
import fetch from 'node-fetch';

export default defineConfig({
  server: {
    port: 3000,
    strictPort: true // Fail if port is in use instead of trying the next one
  },
  plugins: [
    tailwindcss(),
    reactRouter(),
    tsconfigPaths(),
    {
      name: 'configure-server',
      configureServer(server: ViteDevServer) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url === '/api/generateContent' && req.method === 'POST') {
            const chunks: Buffer[] = [];
            req.on('data', chunk => chunks.push(chunk));
            req.on('end', async () => {
              try {
                const body = JSON.parse(Buffer.concat(chunks).toString());
                
                // Validate request body
                if (!body.teacher_id || typeof body.teacher_id !== 'string') {
                  res.statusCode = 400;
                  res.end(JSON.stringify({
                    error: 'Bad Request',
                    details: 'teacher_id is required and must be a string'
                  }));
                  return;
                }

                // Prepare prompt for the LLM
                const prompt = `
                  Class: 1
                  Subject: Math
                  Book: 1st Std English Math
                  Chapter: ${body.chapter_name || 'Full Book'}

                  Instructions:
                  Simplify the following content for Class 1 students and generate 5 practice questions with answers in JSON format.
                  Keep all content in English.

                  JSON output format:
                  {
                    "simplified_text": "",
                    "questions": [],
                    "answers": [],
                    "diagram_prompt": ""
                  }
                `;

                // Call OpenRouter LLM API
                interface OpenRouterResponse {
                  choices: Array<{
                    message: {
                      content: string;
                    };
                  }>;
                }

                const llmResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${process.env.VITE_OPENROUTER_API_KEY}`
                  },
                  body: JSON.stringify({
                    model: 'gpt-3.5-turbo',
                    messages: [{ role: 'user', content: prompt }]
                  })
                });

                const llmData = await llmResponse.json() as OpenRouterResponse;
                const generatedContent = llmData.choices[0].message.content;

                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ generatedContent }));
              } catch (error) {
                const errorMessage = error instanceof Error ? error.message : 'Unknown error';
                res.statusCode = 500;
                res.end(JSON.stringify({
                  error: 'Internal server error',
                  details: errorMessage
                }));
              }
            });
            return;
          }
          next();
        });
      }
    }
  ],
});
