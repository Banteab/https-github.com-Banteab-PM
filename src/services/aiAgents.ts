import { GoogleGenAI, Type } from "@google/genai";
import { db } from "../lib/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";

const getAi = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'undefined' || apiKey === 'null') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

export interface AgentResponse {
  role: string;
  content: string;
  metadata?: any;
}

const logActivity = async (orgId: string, nodeName: string, action: string, type: string, projectId?: string) => {
  try {
    await addDoc(collection(db, 'agent_activity'), {
      orgId,
      nodeName,
      action,
      type,
      projectId: projectId || null,
      createdAt: serverTimestamp()
    });
  } catch (e) {
    console.error("Failed to log agent activity:", e);
  }
};

export const AIAgents = {
  /**
   * The Architect: Decomposes high-level requirements into structured tasks.
   */
  architect: async (requirements: string, orgId: string, projectId?: string): Promise<any[]> => {
    await logActivity(orgId, 'Architect-Core', 'Analyzing Requirements', 'architect', projectId);
    
    const ai = getAi();
    if (!ai) throw new Error("AI service is not configured. Please ensure GEMINI_API_KEY is set in the AI Studio Secrets panel.");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Decompose the following engineering requirements into a detailed list of implementation tasks:
      
      Requirements: ${requirements}`,
      config: {
        systemInstruction: "You are a Senior Software Architect. Decompose complex requirements into small, actionable technical tasks. Focus on clear boundaries and dependencies.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              priority: { type: Type.STRING, enum: ["high", "medium", "low"] },
              estimatedHours: { type: Type.NUMBER },
              dependencies: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ["title", "description", "priority", "estimatedHours"]
          }
        }
      }
    });

    try {
      const text = response.text;
      const cleaned = text.replace(/```json\n?|```/g, '').trim();
      return cleaned ? JSON.parse(cleaned) : [];
    } catch (e) {
      console.error("Architect parsing failed:", e);
      return [];
    }
  },

  /**
   * The Coder: Generates implementation logic or pseudo-code for a specific task.
   */
  coder: async (task: any, orgId: string, codebaseContext?: string, projectId?: string): Promise<string> => {
    await logActivity(orgId, 'Nexus-Coder', `Implementing Task: ${task.title || 'Unknown'}`, 'coder', projectId);

    const ai = getAi();
    if (!ai) throw new Error("AI service is not configured. Please ensure GEMINI_API_KEY is set in the AI Studio Secrets panel.");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Generate an implementation plan and code snippets for this task.
      
      Task: ${JSON.stringify(task)}
      Codebase Context: ${codebaseContext || "New feature"}`,
      config: {
        systemInstruction: "You are an expert Software Engineer. Provide production-ready code patterns and clear implementation steps. Adhere to modern best practices and clean code principles."
      }
    });

    return response.text || "Failed to generate plan.";
  },

  /**
   * The Reviewer: Audits code for security, performance, and style.
   */
  reviewer: async (code: string, orgId: string, projectId?: string): Promise<any> => {
    await logActivity(orgId, 'Sentinel-Reviewer', 'Performing Code Audit', 'review', projectId);

    const ai = getAi();
    if (!ai) throw new Error("AI service is not configured. Please ensure GEMINI_API_KEY is set in the AI Studio Secrets panel.");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Review the following code for security vulnerabilities, performance bottlenecks, and style inconsistencies:
      
      Code: ${code}`,
      config: {
        systemInstruction: "You are a Principal Security Engineer and Performance Guru. Be critical but constructive. Identify specific lines of concern and suggest fixes.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: { type: Type.STRING, enum: ["approved", "changes_requested", "blocker"] },
            findings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, enum: ["security", "performance", "style"] },
                  severity: { type: Type.STRING, enum: ["critical", "high", "medium", "low"] },
                  description: { type: Type.STRING },
                  suggestion: { type: Type.STRING }
                }
              }
            },
            overallScore: { type: Type.NUMBER }
          }
        }
      }
    });

    try {
      const text = response.text;
      const cleaned = text.replace(/```json\n?|```/g, '').trim();
      return cleaned ? JSON.parse(cleaned) : { status: "error" };
    } catch (e) {
      return { status: "error", message: "Review failed" };
    }
  },

  /**
   * The Strategist: Proposes high-level engineering decisions based on project context.
   */
  strategist: async (projectContext: string, orgId: string, projectId: string): Promise<any[]> => {
    await logActivity(orgId, 'Strategist-Main', 'Evaluating Architectural Options', 'architect', projectId);

    const ai = getAi();
    if (!ai) throw new Error("AI service is not configured. Please ensure GEMINI_API_KEY is set in the AI Studio Secrets panel.");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Propose 3-5 high-level engineering or architectural decisions for this project.
      
      Project Context: ${projectContext}`,
      config: {
        systemInstruction: `You are a Principal Software Architect. Propose strategic technical decisions. 
        Each decision should have a title, an impact (low, medium, high, critical), a detailed description, 
        and the technical reasoning behind it.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              impact: { type: Type.STRING, enum: ["low", "medium", "high", "critical"] },
              description: { type: Type.STRING },
              reasoning: { type: Type.STRING }
            },
            required: ["title", "impact", "description", "reasoning"]
          }
        }
      }
    });

    try {
      const text = response.text;
      const cleaned = text.replace(/```json\n?|```/g, '').trim();
      return cleaned ? JSON.parse(cleaned) : [];
    } catch (e) {
      console.error("Strategist failed:", e);
      return [];
    }
  }
};
