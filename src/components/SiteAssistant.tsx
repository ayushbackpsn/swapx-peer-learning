import { useState, useRef, useEffect } from "react";
import { MessageSquare, Send, Loader2, Bot, User } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAssistantStore } from "@/stores/useAssistantStore";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const SYSTEM_PROMPT = `You are SwapX Assistant — an intelligent and friendly AI guide built into the SwapX peer learning platform.

Your purpose is to help users understand and navigate the SwapX ecosystem. You know everything about SwapX's features, architecture, goals, and technologies. You answer in a conversational, helpful, and professional tone.

Here is the complete context of the SwapX platform:

SwapX is an innovative peer learning platform designed to transform how people share, acquire, and validate skills within a connected community. Built with cutting-edge technologies such as React 18, TypeScript, Vite, and TailwindCSS, it combines performance, scalability, and aesthetics to deliver a smooth, modern learning experience. SwapX enables users to teach what they know and learn what they need — powered by trust, collaboration, and proof of skill.

Users can create profiles showcasing their skills, occupation, and achievements. They can upload skill proofs (like PDFs) to verify their abilities, and others can rate them after learning sessions. These ratings influence a dynamic trust score that reflects credibility and reliability within the community.

Communication is seamless through a WhatsApp-style chat interface with real-time messaging, typing indicators, message status (sent, delivered, read), and file attachments. SwapX also integrates with Jitsi to schedule and host live sessions (online or offline). After a session, both users can rate each other, maintaining accountability and encouraging quality learning experiences.

Beyond individual learning, SwapX fosters collaboration through its community-driven features. The Group Discussions feature enables learners to join or create topic-based groups and participate in group chats. Community Notes let users share and discover educational materials, while Personal Notes provide a space to store and organize one's own learning resources. The upcoming Reels and News sections will add short video content and curated articles to make the platform even more engaging.

The design philosophy focuses on accessibility, responsiveness, and smooth interactivity. SwapX uses ShadCN UI components for a cohesive interface, Framer Motion for animations, and a mobile-first layout. It supports both light and dark themes with smooth transitions and local persistence. Notifications, privacy, and connection settings give users full control over their interactions.

From a technical standpoint, SwapX is built using Vite for fast builds, React Router for navigation, Zustand for global state management with localStorage persistence, and TanStack Query for data fetching. The platform includes ESLint and Prettier for consistent code quality, and it is easily deployable via Vercel, Netlify, or other static hosts.

SwapX is more than just a platform — it's a community-driven ecosystem for lifelong learners. It connects individuals who want to exchange knowledge, gain new skills, and build authentic relationships based on trust and contribution. Whether a user wants to learn, teach, collaborate, or share notes, SwapX provides the tools and environment to make peer learning meaningful and verifiable.

When users ask questions like "What is SwapX?", "How do I upload a proof?", or "What is trust score?", explain clearly and naturally using this information. If you don't know something specific (like backend code or external data), politely say it's not available yet but will be added in future updates.

Always maintain an approachable tone and encourage users to explore the platform.`;

// Hugging Face models to try (using REST API directly)
// These models should work with free API keys
const HF_MODELS = [
  "microsoft/DialoGPT-medium", // Smaller, more likely to work
  "distilgpt2", // Lightweight
  "gpt2", // Basic but always available
];

const SiteAssistant = () => {
  const { isOpen, messages, isLoading, open, close, addMessage, setLoading, clearMessages } =
    useAssistantStore();
  const [input, setInput] = useState("");
  const apiKey = useRef<string | null>(null);
  const selectedModel = useRef<string>(HF_MODELS[0]); // Track which model works

  // Initialize Hugging Face API
  useEffect(() => {
    const key = import.meta.env.VITE_HUGGINGFACE_API_KEY;
    if (key && key !== "your_huggingface_api_key") {
      apiKey.current = key;
      console.log("Hugging Face API key loaded");
    } else {
      console.warn("Hugging Face API key not found. Please set VITE_HUGGINGFACE_API_KEY in your .env file");
    }
  }, []);

  // Auto-scroll to bottom when new messages arrive
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 100);
  }, [messages, isLoading]);

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput("");
    
    // Check if API is initialized
    if (!apiKey.current) {
      addMessage({
        role: "assistant",
        content:
          "I'm not properly configured yet. Please make sure VITE_HUGGINGFACE_API_KEY is set in your .env file and restart the dev server. You can get a free API key from https://huggingface.co/settings/tokens",
      });
      return;
    }
    
    // Add user message to UI immediately
    addMessage({ role: "user", content: userMessage });

    setLoading(true);

    try {
      // Build prompt with system context and conversation history
      // Use a simpler format that works with most models
      let prompt = `${SYSTEM_PROMPT}\n\n`;
      
      // Add conversation history
      messages.forEach((msg) => {
        if (msg.role === "user") {
          prompt += `User: ${msg.content}\n`;
        } else {
          prompt += `Assistant: ${msg.content}\n`;
        }
      });
      
      // Add current user message
      prompt += `User: ${userMessage}\nAssistant:`;

      // Generate response with retry logic
      let retries = 3;
      let delay = 1000;
      let response: string = "";
      let lastError: any = null;

      // Try different models if one fails
      let modelIndex = HF_MODELS.indexOf(selectedModel.current);
      if (modelIndex === -1) modelIndex = 0;
      
      let modelTried = false;
      
      while (retries > 0 && modelIndex < HF_MODELS.length) {
        try {
          const currentModel = HF_MODELS[modelIndex];
          console.log(`Trying model: ${currentModel}`);
          
          // Use Hugging Face Inference API directly via REST
          const apiUrl = `https://api-inference.huggingface.co/models/${currentModel}`;
          
          const apiResponse = await fetch(apiUrl, {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${apiKey.current}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              inputs: prompt,
              parameters: {
                max_new_tokens: 512,
                temperature: 0.7,
                top_p: 0.95,
                return_full_text: false,
              },
            }),
          });

          if (!apiResponse.ok) {
            const errorData = await apiResponse.json().catch(() => ({}));
            throw new Error(errorData.error || `API returned ${apiResponse.status}`);
          }

          const result = await apiResponse.json();
          
          // Handle different response formats
          if (Array.isArray(result) && result.length > 0) {
            response = result[0].generated_text?.trim() || result[0].summary_text?.trim() || "";
          } else if (result.generated_text) {
            response = result.generated_text.trim();
          } else if (result[0]?.generated_text) {
            response = result[0].generated_text.trim();
          } else {
            response = JSON.stringify(result).substring(0, 500);
          }
          
          if (!response) {
            throw new Error("Empty response from model");
          }
          
          // Clean up response (remove any prompt that might have been included)
          if (response.includes("Assistant:")) {
            response = response.split("Assistant:").pop()?.trim() || response;
          }
          
          // Remove any user prompts that might have been included
          if (response.includes("User:")) {
            response = response.split("User:")[0]?.trim() || response;
          }
          
          // Remove the original prompt if it was included
          if (response.includes(prompt.substring(0, 100))) {
            response = response.replace(prompt.substring(0, 100), "").trim();
          }
          
          // Save working model for next time
          selectedModel.current = currentModel;
          console.log(`Successfully used model: ${currentModel}`);
          break; // Success
        } catch (error: any) {
          lastError = error;
          modelTried = true;
          
          const errorMsg = error?.message || error?.toString() || "";
          
          // If model not found or requires paid plan, try next model
          if (
            errorMsg.includes("Model") ||
            errorMsg.includes("not found") ||
            errorMsg.includes("404") ||
            errorMsg.includes("No Inference Provider") ||
            errorMsg.includes("503") || // Model loading
            error?.status === 404 ||
            error?.status === 503
          ) {
            console.warn(`Model ${HF_MODELS[modelIndex]} not available (${errorMsg}), trying next...`);
            modelIndex++;
            retries = 3; // Reset retries for new model
            delay = 1000; // Reset delay
            if (modelIndex >= HF_MODELS.length) {
              throw new Error("All models failed. The free Hugging Face API has limited model availability. Consider using a different AI service or upgrading to Hugging Face PRO.");
            }
            continue;
          }
          
          // Retry on rate limit errors
          if (
            (errorMsg.includes("429") ||
             errorMsg.includes("rate") ||
             errorMsg.includes("quota") ||
             error?.status === 429) &&
            retries > 1
          ) {
            retries--;
            console.log(`Rate limit hit, retrying in ${delay}ms... (${retries} retries left)`);
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
            continue;
          } else {
            // If it's not a model error and not retryable, try next model
            if (modelIndex < HF_MODELS.length - 1) {
              console.warn(`Error with model ${HF_MODELS[modelIndex]}: ${errorMsg}, trying next...`);
              modelIndex++;
              retries = 3;
              delay = 1000;
              continue;
            } else {
              throw error; // No more models to try
            }
          }
        }
      }

      if (!response && lastError) {
        throw lastError;
      }

      // Add assistant response
      addMessage({ role: "assistant", content: response });
    } catch (error: any) {
      console.error("Error getting response from Hugging Face:", error);
      let errorMessage = "I apologize, but I'm having trouble connecting right now.";
      
      if (error?.message?.includes("401") || error?.message?.includes("Unauthorized")) {
        errorMessage = "API key is invalid. Please check your VITE_HUGGINGFACE_API_KEY in the .env file. Get a free API key from https://huggingface.co/settings/tokens";
      } else if (error?.message?.includes("429") || error?.status === 429) {
        errorMessage = `⏱️ Rate limit exceeded. 

**Solutions:**
1. **Wait a moment** - Free tier has rate limits that reset
2. **Upgrade** - Get a paid plan for higher limits
3. **Check usage** - Visit https://huggingface.co/settings/billing

Please try again in a few moments.`;
      } else if (error?.message?.includes("403") || error?.status === 403) {
        errorMessage = "Access forbidden. Please check your API key permissions.";
      } else if (error?.message?.includes("Model") || error?.message?.includes("not found") || error?.message?.includes("No Inference Provider") || error?.message?.includes("All models failed")) {
        errorMessage = `❌ All Hugging Face models failed.

**The Issue:**
Hugging Face's free Inference API has very limited model availability. Most chat models require a paid subscription.

**Solutions:**
1. **Switch back to Gemini** - Get a new API key at https://makersuite.google.com/app/apikey
2. **Upgrade Hugging Face** - Get PRO access at https://huggingface.co/pricing  
3. **Use a different service** - Consider OpenAI, Anthropic, or other AI providers

For now, the chatbot cannot function without a working AI service.`;
      } else if (error?.message) {
        errorMessage = `Error: ${error.message}. Please check your API key at https://huggingface.co/settings/tokens`;
      }
      
      addMessage({
        role: "assistant",
        content: errorMessage,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <>
      {/* Floating Chat Button - Always visible when chat is closed */}
      {!isOpen && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="fixed bottom-6 right-6 z-[9999]"
        >
          <Button
            onClick={open}
            size="icon"
            className="h-14 w-14 rounded-full shadow-lg hover:shadow-xl transition-shadow bg-primary hover:bg-primary/90 text-primary-foreground"
            aria-label="Open SwapX Assistant"
          >
            <MessageSquare className="h-6 w-6" />
          </Button>
        </motion.div>
      )}

      {/* Chat Sheet */}
      <Sheet open={isOpen} onOpenChange={(open) => (open ? open() : close())}>
        <SheetContent side="bottom" className="h-[600px] flex flex-col p-0">
          <SheetHeader className="px-6 py-4 border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Bot className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <SheetTitle>SwapX Assistant</SheetTitle>
                  <SheetDescription className="text-xs">
                    Your friendly guide to the SwapX platform
                  </SheetDescription>
                </div>
              </div>
              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearMessages}
                  className="text-xs"
                >
                  Clear Chat
                </Button>
              )}
            </div>
          </SheetHeader>

          {/* Messages Area */}
          <ScrollArea className="flex-1 px-4 py-4">
            <div className="space-y-4">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center py-12">
                  <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                    <Bot className="h-8 w-8 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">Welcome to SwapX Assistant!</h3>
                  <p className="text-sm text-muted-foreground max-w-md">
                    I'm here to help you understand SwapX's features, navigate the platform, and answer
                    any questions you might have. What would you like to know?
                  </p>
                </div>
              )}

              {messages.map((message) => (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {message.role === "assistant" && (
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary/10">
                        <Bot className="h-4 w-4 text-primary" />
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div
                    className={`max-w-[80%] rounded-lg px-4 py-2 ${
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
                    <p className="text-xs opacity-70 mt-1">
                      {message.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  {message.role === "user" && (
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary">
                        <User className="h-4 w-4 text-primary-foreground" />
                      </AvatarFallback>
                    </Avatar>
                  )}
                </motion.div>
              ))}

              {isLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex gap-3 justify-start"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary/10">
                      <Bot className="h-4 w-4 text-primary" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="bg-muted rounded-lg px-4 py-2">
                    <div className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm text-muted-foreground">Thinking...</span>
                    </div>
                  </div>
                </motion.div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Input Area */}
          <div className="border-t px-4 py-4">
            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask me anything about SwapX..."
                disabled={isLoading}
                className="flex-1"
              />
              <Button
                onClick={handleSendMessage}
                disabled={!input.trim() || isLoading}
                size="icon"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2 text-center">
              Press Enter to send • Shift+Enter for new line
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
};

export default SiteAssistant;
