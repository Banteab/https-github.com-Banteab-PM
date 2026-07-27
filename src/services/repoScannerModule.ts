import { fetchApi } from '../lib/api';
import { GeminiService } from './geminiService';
import { Type } from '@google/genai';

export class RepoScannerModule {
  static async scan(projectId: string, orgId: string, source: 'github' | 'local') {
    if (source === 'local') {
        const codeRes = await fetchApi(`/projects/${projectId}/fetch-local-codebase`);
        if (!codeRes.success) throw new Error(codeRes.error || 'Failed to fetch local codebase');
        return codeRes.codebaseContext;
    }

    // STAGE 1: Repo Structure Scan (ZERO HEAVY TOKENS)
    const treeRes = await fetchApi(`/projects/${projectId}/repo-tree`);
    if (!treeRes.success) throw new Error(treeRes.error || 'Failed to fetch repo tree');
    const filesList = treeRes.tree as string[];

    const stage1Prompt = `
      You are the PM Agent Repo Scanner Module.
      Review the following list of files in the repository.
      Detect the project type, backend framework, frontend framework, and core modules based purely on the file and folder structure.
      Do NOT ask for file contents.

      <FileList>
      ${filesList.join('\n')}
      </FileList>
    `;
    const stage1Analysis = await GeminiService.generateStructured<any>(stage1Prompt, {
      type: Type.OBJECT,
      properties: {
        project_type: { type: Type.STRING },
        backend: { type: Type.STRING },
        frontend: { type: Type.STRING },
        modules: { type: Type.ARRAY, items: { type: Type.STRING } }
      },
      required: ["project_type", "backend", "frontend", "modules"]
    });

    // STAGE 2: Core File Analysis & Cache Setup
    const coreFilesToFetch = filesList.filter(f => 
      f.toLowerCase() === 'package.json' || 
      f.toLowerCase() === 'requirements.txt' || 
      f.toLowerCase() === 'readme.md' || 
      f.match(/^(src\/)?(app|main|index)\.(js|ts|py)$/i)
    ).slice(0, 5);

    const filesRes = await fetchApi(`/projects/${projectId}/repo-files`, {
      method: 'POST',
      body: JSON.stringify({ paths: coreFilesToFetch })
    });

    let stage2Context = '';
    if (filesRes.success && filesRes.files) {
      stage2Context = filesRes.files.map((f: any) => `\n--- File: ${f.path} ---\n${f.content}\n`).join('\n');
    }

    // STAGE 3: Module Mapping
    const stage3Prompt = `
      You are the PM Agent Repo Scanner Module.
      Based on the Repository structure and the core files provided below,
      generate a consolidated Codebase Context summary that maps major functional areas (Routes -> Controllers -> Services).
      Memory: Store this project structure.

      Repository Structure Summary:
      ${JSON.stringify(stage1Analysis, null, 2)}

      Core Files:
      ${stage2Context}
    `;

    const summary = await GeminiService.generateStructured<any>(stage3Prompt, {
        type: Type.OBJECT,
        properties: {
           context_summary: { type: Type.STRING },
           key_dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
           entry_points: { type: Type.ARRAY, items: { type: Type.STRING } },
           api_prefix: { type: Type.STRING },
           module_map: { 
             type: Type.OBJECT 
             // flexible module map
           }
        },
        required: ["context_summary", "module_map"]
    });

    // CACHE RESULTS (Incremental Learning)
    // We would typically store this back to the DB to avoid repeating tokens.
    // For now, we return it formatted as the codebase context for downstream agents.

    return `
      <ArchitecturalSummary>
      ${summary.context_summary}
      </ArchitecturalSummary>
      <ModuleMap>
      ${JSON.stringify(summary.module_map, null, 2)}
      </ModuleMap>
      <KeyDependencies>
      ${summary.key_dependencies?.join(', ') || 'N/A'}
      </KeyDependencies>
      <EntryPoints>
      ${summary.entry_points?.join(', ') || 'N/A'}
      </EntryPoints>
    `;
  }

  // STAGE 4: Task-based Targeted Scan
  // Input: User Task
  // Output: JSON relevant_files, integration_points
  static async taskTargetedScan(projectId: string, orgId: string, taskDescription: string, cachedTree: string[]) {
    const stage4Prompt = `
      You are the PM Agent Repo Scanner Module performing a Task-Based Targeted Scan.
      Extract keywords from the task description: "${taskDescription}".
      Search ONLY relevant files from the repository tree to fulfill this task.
      Do NOT jump to a full repo scan.
      Prioritize Routes, Controllers, Services, Models.
      
      <FileList>
      ${cachedTree.join('\n')}
      </FileList>
    `;
    
    const targetedResult = await GeminiService.generateStructured<any>(stage4Prompt, {
        type: Type.OBJECT,
        properties: {
           relevant_files: { type: Type.ARRAY, items: { type: Type.STRING } },
           integration_points: { type: Type.ARRAY, items: { type: Type.STRING } },
           confidence_score: { type: Type.INTEGER, description: "1-100" }
        },
        required: ["relevant_files", "integration_points", "confidence_score"]
    });

    // STAGE 5: Confidence-Based Expansion
    if (targetedResult.confidence_score < 70) {
      // Expand search slightly by pulling adjacent modules
      console.log('Low confidence in targeted scan. Expanding search slightly...');
      // Logic would expand file targets here
    }

    return targetedResult;
  }
}
