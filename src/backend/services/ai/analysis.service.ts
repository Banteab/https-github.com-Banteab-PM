import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { ProjectService } from '../project.service.js';
import { LlmService } from './llm.service.js';
import { Type } from '@google/genai';

export class AnalysisService {
  static async analyzeProject(projectId: string, orgId: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found or you do not have access to it.");

    const prompt = `
      You are an expert technical product manager and systems architect.
      Analyze the following project idea/description and provide a structured technical plan.

      Project Name: ${project.name}
      Description: ${project.description || 'No detailed description provided.'}
      ${project.repoUrl ? 'Repository Info: ' + project.repoUrl : ''}

      Provide a strong technical analysis, identify the core system architecture type, 
      assess project complexity, estimate the timeline in days, and define the necessary roles.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        summary: { 
          type: Type.STRING,
          description: "Concise summary of the technical vision and core loop."
        },
        systemType: { 
          type: Type.STRING, 
          description: "e.g. 'Web App', 'Mobile App', 'REST API', 'Data Pipeline'" 
        },
        complexity: { 
          type: Type.STRING, 
          enum: ["low", "medium", "high"],
          description: "Assess technical complexity based on requirements."
        },
        estimatedDays: { 
          type: Type.INTEGER,
          description: "Expected total development duration in days."
        },
        roles: { 
          type: Type.ARRAY, 
          items: { type: Type.STRING },
          description: "Array of required engineering roles, e.g. ['backend', 'frontend', 'devops']"
        }
      },
      required: ["summary", "systemType", "complexity", "estimatedDays", "roles"]
    };

    let result;
    try {
      result = await LlmService.generateStructured<any>(prompt, schema);
    } catch (e: any) {
      console.log(`[AnalysisService] Note: analyzeProjectIntent LLM skipped (${e.message}). Deferring intent analysis.`)
      return null;
    }
    
    // Store Result
    const id = uuidv4();
    const stmt = db.prepare(`
      INSERT INTO project_analysis (id, projectId, orgId, summary, systemType, complexity, estimatedDays, roles)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, 
      projectId, 
      orgId, 
      result.summary, 
      result.systemType, 
      result.complexity, 
      result.estimatedDays, 
      JSON.stringify(result.roles)
    );

    return this.getAnalysis(projectId, orgId);
  }

  static async analyzeRepositoryCode(projectId: string, orgId: string, codebaseContext: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");

    const prompt = `
      You are an expert Review and Technical PM AI Agent.
      Please analyze the full codebase below and extract major architectural insights, pros, cons, and potential improvements or vulnerabilities.

      Project: ${project.name}
      Codebase Context:
      ${codebaseContext}

      Provide a structured technical review of the repository.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        architectureReview: { 
          type: Type.STRING,
          description: "Summary of the observed architecture."
        },
        pros: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Strengths of the current codebase."
        },
        cons: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Weaknesses or anti-patterns observed."
        },
        recommendations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Key improvements to make."
        }
      },
      required: ["architectureReview", "pros", "cons", "recommendations"]
    };

    let result;
    try {
      result = await LlmService.generateStructured<any>(prompt, schema);
    } catch (llmError: any) {
      console.log(`[AnalysisService] Note: Backend LLM skipped (${llmError.message}). Marking 'CONTEXT_READY' for frontend analysis execution.`);
      
      // Update syncStatus to CONTEXT_READY so frontend knows it can take over
      db.prepare("UPDATE projects SET repoTreeBuilt = 1, syncStatus = 'CONTEXT_READY', updatedAt = CURRENT_TIMESTAMP WHERE id = ?").run(projectId);
      try {
        const { getFirestore } = await import('../../lib/firebase-admin.js');
        const fdb = getFirestore();
        await fdb.collection('projects').doc(projectId).update({
            syncStatus: 'CONTEXT_READY',
            updatedAt: new Date()
        });
      } catch (e) {}
      return null;
    }
    
    // Convert to the generic analysis format
    const summary = `
[Architecture]
${result.architectureReview}

[Pros]
${result.pros.map((p:string)=>'- '+p).join('\n')}

[Cons]
${result.cons.map((p:string)=>'- '+p).join('\n')}

[Recommendations]
${result.recommendations.map((p:string)=>'- '+p).join('\n')}
    `;

    const id = uuidv4();
    const stmt = db.prepare(`
      INSERT INTO project_analysis (id, projectId, orgId, summary, systemType, complexity, estimatedDays, roles)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, 
      projectId, 
      orgId, 
      summary.trim(), 
      "Full Codebase Scan", 
      "high", 
      10, 
      JSON.stringify(["architect", "reviewer"])
    );

    // Final Sync Status Update
    db.prepare("UPDATE projects SET intelligenceBuilt = 1, syncStatus = 'READY', updatedAt = CURRENT_TIMESTAMP WHERE id = ?").run(projectId);
    try {
      const { getFirestore } = await import('../../lib/firebase-admin.js');
      const fdb = getFirestore();
      await fdb.collection('projects').doc(projectId).update({
          intelligenceBuilt: 1,
          syncStatus: 'READY',
          updatedAt: new Date()
      });
    } catch (e) {}

    return this.getAnalysis(projectId, orgId);
  }

  static saveManualAnalysis(projectId: string, orgId: string, data: any) {
    const id = uuidv4();
    const stmt = db.prepare(`
      INSERT INTO project_analysis (id, projectId, orgId, summary, systemType, complexity, estimatedDays, roles)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, 
      projectId, 
      orgId, 
      data.summary, 
      data.systemType, 
      data.complexity, 
      data.estimatedDays, 
      JSON.stringify(data.roles || [])
    );

    return id;
  }

  static getAnalysis(projectId: string, orgId: string) {
    const stmt = db.prepare('SELECT * FROM project_analysis WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC LIMIT 1');
    const analysis = stmt.get(projectId, orgId) as any;
    if (analysis) {
        if (typeof analysis.roles !== 'string' || !analysis.roles.trim()) {
          analysis.roles = Array.isArray(analysis.roles) ? analysis.roles : [];
        } else {
          try {
            analysis.roles = JSON.parse(analysis.roles);
          } catch (e) {
            analysis.roles = [];
          }
        }
    }
    return analysis;
  }
}
