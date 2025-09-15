import React, { useState, useRef, useEffect } from 'react';
import { Bot, Plus, Send, Download, Languages } from 'lucide-react';
import { generateContent } from '~/api/generate';
import type { GenerateRequest } from '~/api/generate';

// Define TypeScript interfaces
interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  type: 'text' | 'worksheet' | 'image' | 'question';
  timestamp: Date;
  additionalData?: any;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
}

const SahayakChatApp = () => {
  const [sessions, setSessions] = useState<ChatSession[]>([
    {
      id: '1',
      title: 'New Chat',
      messages: [
        {
          id: '1',
          content: 'Hello! I\'m Sahayak, your AI teaching assistant. How can I help you today?',
          role: 'assistant',
          type: 'text',
          timestamp: new Date()
        }
      ],
      createdAt: new Date()
    }
  ]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('1');
  const [inputText, setInputText] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [selectedLanguage, setSelectedLanguage] = useState<string>('en');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const languages = [
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
    { code: 'ta', name: 'Tamil' },
    { code: 'te', name: 'Telugu' },
    { code: 'bn', name: 'Bengali' },
    { code: 'mr', name: 'Marathi' },
  ];

  const currentSession = sessions.find(session => session.id === currentSessionId) || sessions[0];

  // Debug useEffect
  useEffect(() => {
    console.log('ðŸ” DEBUG - Button state:');
    console.log('inputText:', `"${inputText}"`, 'length:', inputText.length);
    console.log('isProcessing:', isProcessing);
    console.log('Button should be enabled:', !isProcessing && inputText.length > 0);
  }, [inputText, isProcessing]);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentSession.messages]);

  const handleSendMessage = async () => {
    if (isProcessing) {
      console.log('Send prevented: Already processing');
      return;
    }

    const trimmedInput = inputText.trim();
    if (!trimmedInput) {
      console.log('Send prevented: Empty input');
      return;
    }

    console.log('Preparing to send message:', trimmedInput);
    setIsProcessing(true);

    const userMessage: Message = {
      id: Date.now().toString(),
      content: trimmedInput,
      role: 'user',
      type: 'text',
      timestamp: new Date()
    };

    // Add user message to current session
    const updatedSessions = sessions.map(session => {
      if (session.id === currentSessionId) {
        const newTitle = session.title === 'New Chat' 
          ? trimmedInput.slice(0, 30) + (trimmedInput.length > 30 ? '...' : '')
          : session.title;
        
        return {
          ...session,
          title: newTitle,
          messages: [...session.messages, userMessage]
        };
      }
      return session;
    });

    setSessions(updatedSessions);
    setInputText('');

    try {
      // Determine content type based on input
      let contentType: GenerateRequest['type'] = 'text';
      const lowerInput = trimmedInput.toLowerCase();
      
      if (lowerInput.includes('worksheet') || lowerInput.includes('exercise')) {
        contentType = 'worksheet';
      } else if (lowerInput.includes('image') || lowerInput.includes('diagram') || lowerInput.includes('picture')) {
        contentType = 'image';
      } else if (lowerInput.includes('question') || lowerInput.includes('explain') || lowerInput.includes('what') || lowerInput.includes('how')) {
        contentType = 'explanation';
      }

      // Create generate request
      const generateRequest: GenerateRequest = {
        prompt: trimmedInput,
        type: contentType,
        language: selectedLanguage,
        difficulty: 'medium',
        subject: 'general',
        gradeLevel: 'primary'
      };

      // Call the generate function
      const aiResponse = await generateContent(generateRequest);
      
      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: aiResponse.content,
        role: 'assistant',
        type: aiResponse.type as 'text' | 'worksheet' | 'image' | 'question',
        timestamp: new Date(),
        additionalData: aiResponse.additionalData
      };

      const finalSessions = updatedSessions.map(session => {
        if (session.id === currentSessionId) {
          return {
            ...session,
            messages: [...session.messages, aiMessage]
          };
        }
        return session;
      });

      setSessions(finalSessions);
    } catch (error) {
      console.error('Error generating content:', error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: error instanceof Error 
          ? `Error: ${error.message}` 
          : 'Sorry, I encountered an error while generating content. Please try again.',
        role: 'assistant',
        type: 'text',
        timestamp: new Date()
      };

      const finalSessions = updatedSessions.map(session => {
        if (session.id === currentSessionId) {
          return {
            ...session,
            messages: [...session.messages, errorMessage]
          };
        }
        return session;
      });

      setSessions(finalSessions);
    } finally {
      console.log('Processing complete, resetting state');
      setIsProcessing(false);
    }
  };

  const handleCreateNewChat = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Chat',
      messages: [
        {
          id: '1',
          content: 'Hello! I\'m Sahayak, your AI teaching assistant. How can I help you today?',
          role: 'assistant',
          type: 'text',
          timestamp: new Date()
        }
      ],
      createdAt: new Date()
    };

    setSessions([...sessions, newSession]);
    setCurrentSessionId(newSession.id);
  };

  const renderMessage = (message: Message) => {
    return (
      <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'} mb-4`}>
        <div className={`flex max-w-3/4 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
          <div className={`flex items-center justify-center h-8 w-8 rounded-full ${message.role === 'user' ? 'bg-blue-100 ml-3' : 'bg-indigo-100 mr-3'}`}>
            {message.role === 'user' ? (
              <span className="text-blue-600 font-semibold">Y</span>
            ) : (
              <Bot className="text-indigo-600" />
            )}
          </div>
          <div className={`px-4 py-2 rounded-lg ${message.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-800'}`}>
            <p className="whitespace-pre-wrap">{message.content}</p>
            
            {message.type === 'worksheet' && (
              <div className="mt-3 p-3 bg-white bg-opacity-20 rounded">
                <h4 className="font-semibold">Sample Worksheet</h4>
                <p className="text-sm mb-2">This worksheet has been customized for {message.additionalData?.gradeLevel || 'primary'} level students.</p>
                <ol className="list-decimal pl-5 mt-2 space-y-2">
                  <li>What is the main idea of the text?</li>
                  <li>Explain this concept in your own words.</li>
                  <li>Draw a diagram that represents this idea.</li>
                  <li>How would you apply this in real life?</li>
                </ol>
                <button className="mt-3 flex items-center text-sm bg-white text-blue-600 px-3 py-1 rounded">
                  <Download size={16} />
                  <span className="ml-1">Download Worksheet</span>
                </button>
              </div>
            )}
            
            {message.type === 'image' && (
              <div className="mt-3">
                <img 
                  src={message.additionalData?.imageUrl || "https://placehold.co/600x400/e2e8f0/1f2937?text=Generated+Visual+Aid"} 
                  alt="Generated visual aid" 
                  className="rounded-lg border border-gray-300 max-w-full h-auto"
                />
                <p className="text-sm mt-2 italic">{message.additionalData?.description || "This diagram helps explain the concept visually."}</p>
                <button className="mt-2 flex items-center text-sm bg-white bg-opacity-20 text-white px-3 py-1 rounded">
                  <Download size={16} />
                  <span className="ml-1">Download Image</span>
                </button>
              </div>
            )}
            
            <span className={`text-xs block mt-1 ${message.role === 'user' ? 'text-blue-200' : 'text-gray-500'}`}>
              {message.timestamp.toLocaleTimeString()}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="w-64 bg-gray-900 text-white flex flex-col">
        <div className="p-4">
          <button 
            onClick={handleCreateNewChat}
            className="flex items-center justify-center w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 px-4 rounded-lg mb-4"
          >
            <Plus size={18} />
            <span className="ml-2">New Chat</span>
          </button>
          
          <div className="mt-6">
            <h3 className="text-xs uppercase tracking-wider text-gray-400 mb-2">Chat History</h3>
            <div className="space-y-1">
              {sessions.map(session => (
                <button
                  key={session.id}
                  onClick={() => setCurrentSessionId(session.id)}
                  className={`w-full text-left py-2 px-3 rounded-lg ${session.id === currentSessionId ? 'bg-gray-800' : 'hover:bg-gray-800'}`}
                >
                  <div className="truncate">{session.title}</div>
                  <div className="text-xs text-gray-400">
                    {session.messages.length} messages
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
        
        <div className="mt-auto p-4 border-t border-gray-800">
          <div className="flex items-center mb-3">
            <Languages size={18} />
            <select 
              value={selectedLanguage} 
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="bg-gray-800 text-white border-none rounded py-1 px-2 ml-2 text-sm"
            >
              {languages.map(lang => (
                <option key={lang.code} value={lang.code}>{lang.name}</option>
              ))}
            </select>
          </div>
          <button className="text-sm text-gray-400 hover:text-gray-300">
            Settings
          </button>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="bg-white border-b border-gray-200 py-3 px-6">
          <h1 className="text-xl font-semibold">Sahayak AI Teaching Assistant</h1>
          <p className="text-sm text-gray-600">Helping you create engaging educational content</p>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 bg-white">
          <div className="max-w-3xl mx-auto">
            {currentSession.messages.map(renderMessage)}
            {isProcessing && (
              <div className="flex justify-start mb-4">
                <div className="flex">
                  <div className="flex items-center justify-center h-8 w-8 rounded-full bg-indigo-100 mr-3">
                    <Bot className="text-indigo-600" />
                  </div>
                  <div className="px-4 py-2 rounded-lg bg-gray-100 text-gray-800">
                    <div className="flex space-x-2">
                      <div className="w-2 h-2 rounded-full bg-gray-400 animate-bounce"></div>
                      <div className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                      <div className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0.4s' }}></div>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area */}
        <div className="border-t border-gray-200 bg-white p-4">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center">
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (inputText.trim()) {
                      void handleSendMessage();
                    }
                  }
                }}
                placeholder="Ask Sahayak to create educational content, worksheets, explanations, or visual aids..."
                rows={2}
                className="flex-1 px-4 py-3 border border-gray-300 rounded-lg text-black focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none "
              />
              <button
                onClick={() => {
                  if (inputText.trim()) {
                    void handleSendMessage();
                  }
                }}
                type="submit"
                disabled={isProcessing || inputText.length === 0}
                className={`
                  ml-3 flex items-center justify-center h-12 w-12 rounded-lg transition-colors duration-200
                  ${isProcessing || inputText.length === 0
                    ? 'bg-gray-300 cursor-not-allowed text-gray-400'
                    : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer text-white'
                  }
                `}
              >
                <Send size={20} />
              </button>
            </div>
            
            <div className="flex items-center mt-3 space-x-3 text-sm text-gray-500">
              <span>Try asking:</span>
              <button 
                onClick={() => setInputText('Create a worksheet about photosynthesis')}
                className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded-full"
              >
                Create a worksheet
              </button>
              <button 
                onClick={() => setInputText('Generate a diagram of the water cycle')}
                className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded-full"
              >
                Generate a diagram
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SahayakChatApp;